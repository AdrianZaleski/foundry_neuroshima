import { getWatch, inWatchSector } from "./overwatch.mjs";
import { usableFirearms } from "./weapon-handling-state.mjs";
import { convertSceneDistanceToMeters } from "./range.mjs";

const scope = "neuroshima";
const alertFlag = "overwatchAlert";
let runtimeMonitor = null;
let lastEvent = null;
export const activeAlertGM = () => [...(game.users ?? [])].filter(user => user.active && user.isGM)
  .sort((a, b) => a.id.localeCompare(b.id))[0];
// Foundry animates the prepared document fields after updateToken/moveToken.
// Read the committed destination, not the previous/interpolated visual position.
const center = token => token.getCenterPoint(token._source ?? {});

function candidateBlockReason(source, target, watch, scene) {
  if (!target.actor || target.actor.type !== "character" || source.id === target.id
    || source.actor?.uuid === target.actor.uuid) return "notOtherCharacter";
  const sourceDisposition = Number(source.disposition ?? 0), targetDisposition = Number(target.disposition ?? 0);
  // Foundry disposition is relative to the players, not a faction identifier.
  // Two hostile (or secret) tokens need not be allies of one another.
  const allied = sourceDisposition === 1 && targetDisposition === 1;
  if (allied && !watch.alertAllies) return "friendlyPair";
  const point = center(target);
  if (!inWatchSector(watch, point)) return "outsideSector";
  if (watch.alertRangeMeters > 0) {
    const size = Number(scene.grid?.size), distance = Number(scene.grid?.distance);
    if (!(size > 0 && distance > 0)) return "invalidGrid";
    const meters = convertSceneDistanceToMeters(Math.hypot(point.x-watch.origin.x, point.y-watch.origin.y) / size * distance, scene.grid.units);
    if (meters > watch.alertRangeMeters + 1e-7) return "outsideRange";
  }
  return null;
}

export function alertCandidate(source, target, watch, scene) {
  return candidateBlockReason(source, target, watch, scene) === null;
}

function watchBlockReason(source, watch, scene) {
  if (!watch) return "noWatch";
  if (watch.alertsEnabled === false) return "alertsDisabled";
  if (watch.sceneId !== scene.id || watch.tokenId !== source.id) return "differentTokenOrScene";
  const actor = source.actor, point = center(source);
  if (actor.statuses?.has("unconscious")) return "unconscious";
  if (JSON.stringify(actor.system.hands) !== watch.hands) return "handsChanged";
  if (!(Math.hypot(point.x-watch.origin.x, point.y-watch.origin.y) < 0.01)) return "sourceMoved";
  if (!usableFirearms(actor).some(weapon => weapon.id === watch.weaponId)) return "weaponNotReady";
  return null;
}
const ready = (source, watch, scene) => watchBlockReason(source, watch, scene) === null;

export function playerMayReceiveAlert(source, target, scene) {
  // A GM's canvas visibility includes hidden tokens. Never use isVisible here.
  if (target.hidden || target.disposition === -2 || source.hidden || canvas.scene?.id !== scene.id) return false;
  const backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sight;
  if (!backend?.testCollision) return false;
  try {
    return !backend.testCollision({ ...center(source), elevation: source._source?.elevation ?? source.elevation ?? 0 },
      { ...center(target), elevation: target._source?.elevation ?? target.elevation ?? 0 }, { type: "sight", mode: "any" });
  } catch { return false; }
}

export function alertRecipients(actor) {
  return {
    gm: [...game.users].filter(user => user.isGM).map(user => user.id),
    players: [...game.users].filter(user => !user.isGM && actor.testUserPermission(user, "OWNER")).map(user => user.id)
  };
}

async function announce(source, target, { gm, players, watchId, initial }) {
  if (activeAlertGM()?.id !== game.user.id) return;
  const watch = getWatch(source.actor), scene = source.parent;
  if (watch?.id !== watchId || !ready(source, watch, scene) || !alertCandidate(source, target, watch, scene)) return;
  players = players && playerMayReceiveAlert(source, target, scene);
  const recipients = alertRecipients(source.actor), escape = value => foundry.utils.escapeHTML(String(value));
  const speaker = foundry.documents.ChatMessage.getSpeaker({ actor: source.actor });
  if (gm && recipients.gm.length) {
    const notice = `${source.name}: ${target.name} ${initial ? "znajduje się w obserwowanym sektorze" : "wszedł w obserwowany sektor"}. Sprawdź możliwość przygotowanego strzału.`;
    await foundry.documents.ChatMessage.create({ speaker, whisper: recipients.gm,
      content: `<strong>Przygotowany strzał — sygnał dla MG</strong><p>${escape(notice)}</p><p>To sprawdzenie sektora, nie wynik Wypatrywania. Oceń widoczność i uruchom reakcję na karcie strzelca.</p>`,
      flags: { [scope]: { [alertFlag]: { notice } } } });
  }
  if (players && recipients.players.length && getWatch(source.actor)?.id === watchId && playerMayReceiveAlert(source, target, scene)) {
    const notice = `${source.name}: możliwa okazja do przygotowanego strzału. Poproś MG o rozstrzygnięcie Wypatrywania.`;
    // No target name, id, coordinates or hidden-token metadata in the player message.
    await foundry.documents.ChatMessage.create({ speaker, whisper: recipients.players,
      content: `<strong>Ruch w obserwowanym sektorze</strong><p>${escape(notice)}</p><p>Powiadomienie nie oznacza wykrycia przeciwnika ani trafienia. Poczekaj na decyzję MG.</p>`,
      flags: { [scope]: { [alertFlag]: { notice } } } });
  }
}

export function showOverwatchAlert(message) {
  const alert = message.getFlag?.(scope, alertFlag);
  const author = message.author ?? game.users.get(message.user?.id ?? message.user);
  if (!alert || !author?.isGM || !message.whisper?.some(user => (user.id ?? user) === game.user.id)) return;
  ui.notifications.info(foundry.utils.escapeHTML(String(alert.notice)));
}

// Only one GM publishes. Membership is updated synchronously, before awaiting chat writes,
// so repeated movement events and animation frames do not create duplicate alerts.
export function createOverwatchAlertMonitor({ publish = announce, visible = playerMayReceiveAlert } = {}) {
  const occupants = new Map();
  const diagnostics = { scans: 0, queued: 0, published: 0, lastError: null, lastScan: null };
  let queue = Promise.resolve();
  function scan(scene, { seed = false } = {}) {
    diagnostics.scans++;
    diagnostics.lastScan = { sceneId: scene?.id ?? null, seed, publisherId: activeAlertGM()?.id ?? null,
      currentUserId: game.user?.id, canvasSceneId: canvas.scene?.id ?? null, at: new Date().toISOString() };
    if (!scene || activeAlertGM()?.id !== game.user.id || canvas.scene?.id !== scene.id) return queue;
    const live = new Set();
    for (const source of scene.tokens) {
      const watch = getWatch(source.actor);
      if (!watch || !ready(source, watch, scene)) continue;
      const key = `${scene.id}:${source.id}:${watch.id}`;
      live.add(key);
      const previous = occupants.get(key), current = new Map();
      for (const target of scene.tokens) {
        if (!alertCandidate(source, target, watch, scene)) continue;
        const players = visible(source, target, scene);
        current.set(target.id, players);
        if (!seed) {
          const gm = !previous?.has(target.id), playerEntry = players && previous?.get(target.id) !== true;
          if (gm || playerEntry) {
            diagnostics.queued++;
            queue = queue.then(async () => {
              await publish(source, target, { gm, players: playerEntry, watchId: watch.id, initial: !previous });
              diagnostics.published++;
            }).catch(error => {
              diagnostics.lastError = String(error.message ?? error);
              console.error("Neuroshima | Powiadomienie czuwania", error);
              ui.notifications.warn("Nie udało się zapisać powiadomienia czuwania.");
            });
          }
        }
      }
      occupants.set(key, current);
    }
    for (const key of occupants.keys()) if (!live.has(key)) occupants.delete(key);
    return queue;
  }
  return { scan, reset() { occupants.clear(); }, settled: () => queue,
    diagnostics: () => ({ ...diagnostics, occupants: [...occupants].map(([key, targets]) => ({ key, targets: [...targets] })) }) };
}

export function initializeOverwatchAlerts() {
  const monitor = createOverwatchAlertMonitor();
  runtimeMonitor = monitor;
  const on = (event, callback) => Hooks.on(event, (...args) => {
    lastEvent = { event, at: new Date().toISOString() };
    return callback(...args);
  });
  const seed = () => { monitor.reset(); return monitor.scan(canvas.scene, { seed: true }); };
  on("ready", seed);
  on("canvasReady", seed);
  on("canvasTearDown", () => monitor.reset());
  on("updateUser", (_user, changes) => {
    if (Object.hasOwn(changes, "active") || Object.hasOwn(changes, "viewedScene")) return seed();
  });
  on("userConnected", seed);
  on("updateActor", () => monitor.scan(canvas.scene));
  // Foundry 14 also exposes completed document movement through moveToken.
  // The membership map deduplicates it against updateToken for the same move.
  for (const hook of ["createToken", "updateToken", "moveToken", "deleteToken"]) on(hook, token => monitor.scan(token.parent));
  Hooks.on("createChatMessage", showOverwatchAlert);
}

export function overwatchAlertDiagnostics(scene) {
  // Candidate positions and exclusions can include secret tokens: GM export only.
  if (!game.user.isGM || !scene) return null;
  const gm = activeAlertGM();
  const tokens = [...(scene.tokens ?? [])];
  const position = token => ({ tokenId: token.id, name: token.name, disposition: token.disposition,
    hidden: Boolean(token.hidden), center: center(token) });
  return {
    runtime: runtimeMonitor ? { lastEvent, ...runtimeMonitor.diagnostics() } : null,
    publisherId: gm?.id ?? null, publisherViewedScene: gm?.viewedScene ?? null,
    currentUserId: game.user.id, currentUserPublishes: gm?.id === game.user.id,
    watches: tokens.filter(source => getWatch(source.actor)).map(source => {
      const watch = getWatch(source.actor);
      return { ...position(source), watchId: watch.id, blockReason: watchBlockReason(source, watch, scene),
        candidates: tokens.filter(target => target.id !== source.id).map(target => ({
          ...position(target), blockReason: candidateBlockReason(source, target, watch, scene),
          playerVisible: playerMayReceiveAlert(source, target, scene)
        })) };
    })
  };
}
