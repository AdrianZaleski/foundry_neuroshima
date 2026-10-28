import { getWatch, getReaction, reactionFor, saveWatch, saveReaction, watchReady, watchSegments,
  normalizeDirection, inWatchSector, reactionTargetReady } from "./overwatch.mjs";
import { usableFirearms } from "./weapon-handling-state.mjs";
import { getSegmentAction, calculateSegmentTick, getCombatSegment } from "./segments.mjs";
import { findTrackedDuel } from "./melee-tracker.mjs";
import { resolveSingleShot } from "./ranged-shot.mjs";
import { rollSkill } from "../rolls/skill-roll.mjs";
import { COMBAT_ACTIONS } from "./action-catalog.mjs";
import { buckshotBandPoints } from "./buckshot-area.mjs";
import { hasPendingBuckshotDamage } from "./buckshot.mjs";

const busy = new Set();
const escape = value => foundry.utils.escapeHTML(String(value));
const input = (title, content, label, extra = {}) => foundry.applications.api.DialogV2.input({
  classes: ["neuroshima-overwatch-dialog"], window: { title, minimizable: true, resizable: true },
  position: { width: 560 }, content, ok: { label }, rejectClose: false, modal: false, ...extra
});
const participant = actor => {
  const matches = game.combat?.getCombatantsByActor(actor) ?? [];
  const tokenId = getWatch(actor)?.tokenId ?? reactionFor(actor)?.watch.tokenId;
  return tokenId ? matches.find(entry => (entry.token?.id ?? entry.token?.object?.id) === tokenId) : matches[0];
};
const tick = () => calculateSegmentTick(game.combat?.round, getCombatSegment(game.combat));
function occupied(actor) {
  const action = getSegmentAction(participant(actor));
  return Boolean(game.combat?.started && (findTrackedDuel(game.combat, actor.id)
    || (action && action.actionCode !== "pass" && !action.interrupted && action.endsAtTick >= tick())));
}
function assertGM() { if (!game.user.isGM) throw new Error("Przygotowanie i reakcję zatwierdza MG."); }

// The overlay is local, has no collision/visibility behaviour, and adds no public document.
function sectorPreview(watch) {
  if (!globalThis.PIXI || canvas.scene?.id !== watch.sceneId || !canvas.interface?.addChild) return () => {};
  const radius = Math.hypot(canvas.dimensions?.width ?? 2000, canvas.dimensions?.height ?? 2000);
  const graphic = new PIXI.Graphics(); graphic.eventMode = "none";
  graphic.position.set(watch.origin.x, watch.origin.y);
  graphic.lineStyle(2, 0xe6ba62, 0.9).beginFill(0xe6ba62, 0.12)
    .drawPolygon(buckshotBandPoints({ ...watch, pixelsPerMeter: 1 }, { min: 0, max: radius })).endFill();
  canvas.interface.addChild(graphic);
  const clear = () => {
    if (!graphic.destroyed) { graphic.parent?.removeChild(graphic); graphic.destroy(); }
    if (teardown !== undefined) Hooks.off("canvasTearDown", teardown);
  };
  const teardown = globalThis.Hooks?.on("canvasTearDown", clear);
  return clear;
}

export async function prepareOverwatch(actor) {
  assertGM();
  if (getReaction() || occupied(actor) || actor.statuses?.has("unconscious")) {
    ui.notifications.warn("Najpierw zakończ bieżącą akcję lub reakcję. Nieprzytomna postać nie może czuwać."); return false;
  }
  const token = canvas.tokens?.controlled?.find(t => t.actor?.uuid === actor.uuid)
    ?? participant(actor)?.token?.object ?? actor.getActiveTokens?.()[0];
  const weapons = usableFirearms(actor);
  if (!token?.center || !canvas.scene || !weapons.length) {
    ui.notifications.warn("Umieść token na mapie i przygotuj do strzału broń w dłoni."); return false;
  }
  const watch = { id: foundry.utils.randomID(), sceneId: canvas.scene.id, tokenId: token.id,
    origin: { x: token.center.x, y: token.center.y }, hands: JSON.stringify(actor.system.hands),
    angle: 45, direction: 0, weaponId: weapons[0].id };
  let clearPreview = () => {}, stopPicking = () => {};
  let answer;
  try {
    answer = await input("Przygotowany strzał — zatwierdza MG", `
      <p>MG potwierdza, że postać miała czas wycelować i czekać. Podręcznik nie określa kosztu przygotowania; jeśli trwa walka, wcześniej rozlicz czas jako zwykłą akcję ustaloną z MG.</p>
      <label>Broń<select name="weaponId">${weapons.map(w => `<option value="${escape(w.id)}">${escape(w.name)}</option>`).join("")}</select></label>
      <label>Obserwowany sektor<select name="angle"><option value="45">45° — 2 segmenty reakcji</option><option value="90">90° — 1 segment reakcji</option></select></label>
      <label>Kierunek (°)<input name="direction" type="number" min="0" max="359" step="any" value="0"></label>
      <label><input type="checkbox" name="alertsEnabled" checked> Powiadom gracza i MG o wejściu do sektora</label>
      <label>Zasięg powiadomień (m, opcjonalnie)<input name="alertRangeMeters" type="number" min="0.1" step="any" placeholder="Bez limitu odległości"></label>
      <label><input type="checkbox" name="alertAllies"> Powiadamiaj również między przyjaznymi tokenami</label>
      <p>Pomijamy tylko parę tokenów oznaczonych jako Przyjazne. Dwa tokeny oznaczone jako Wrogie też wywołują alert. Limit odległości ustala MG; nie jest zasięgiem broni ani automatycznym wykryciem. Ukryte tokeny i ruch za ścianą są zgłaszane tylko MG.</p>
      <button type="button" data-watch-pick>Wskaż kierunek na mapie</button>
      <p data-watch-status>0° = w prawo, 90° = w dół. Podgląd pokazuje kierunek, nie zasięg broni. Widoczność, osłony i wysokość ocenia MG.</p>
      <p>Po pojawieniu się celu MG uruchamia reakcję na karcie. Ruch, zmiana broni lub inna akcja przerywają czuwanie.</p>`, "Zatwierdź przygotowanie", {
      render: (_event, dialog) => {
        const root = dialog.element;
        if (root.dataset.watchBound) return;
        root.dataset.watchBound = "true";
        const update = () => {
          watch.angle = Number(root.querySelector('[name="angle"]').value);
          watch.direction = normalizeDirection(root.querySelector('[name="direction"]').value);
          clearPreview(); clearPreview = sectorPreview(watch);
        };
        root.addEventListener("input", update);
        root.querySelector("[data-watch-pick]").addEventListener("click", async () => {
          stopPicking();
          const stage = canvas.stage;
          if (!stage) return;
          const restore = () => {
            stopPicking();
            root.querySelector("[data-watch-status]").textContent = "Kierunek ustawiony. Podgląd pokazuje sektor obserwacji, nie zasięg broni.";
            void dialog.maximize();
          };
          const pointer = event => {
            if (event.button !== 0) { restore(); return; }
            const point = event.getLocalPosition(stage);
            root.querySelector('[name="direction"]').value = String(Math.round(normalizeDirection(Math.atan2(point.y-watch.origin.y, point.x-watch.origin.x)*180/Math.PI)) % 360);
            update(); restore();
          };
          const key = event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); restore(); } };
          const teardown = globalThis.Hooks?.on("canvasTearDown", () => stopPicking());
          stopPicking = () => {
            stage.off("pointerdown", pointer); document.removeEventListener("keydown", key, true);
            if (teardown !== undefined) Hooks.off("canvasTearDown", teardown);
          };
          stage.on("pointerdown", pointer); document.addEventListener("keydown", key, true);
          root.querySelector("[data-watch-status]").textContent = "Kliknij kierunek na mapie. Escape anuluje wskazywanie.";
          await dialog.minimize();
        });
        update();
      }
    });
  } finally { stopPicking(); clearPreview(); }
  if (!answer) return false;
  const rangeText = String(answer.alertRangeMeters ?? "").trim();
  const alertRangeMeters = rangeText ? Number(rangeText.replace(",", ".")) : null;
  if (rangeText && (!Number.isFinite(alertRangeMeters) || alertRangeMeters <= 0)) {
    ui.notifications.warn("Wpisz dodatni zasięg powiadomień albo pozostaw pole puste."); return false;
  }
  const selected = value => [true, "true", "on"].includes(value);
  Object.assign(watch, { weaponId: String(answer.weaponId), angle: Number(answer.angle), direction: normalizeDirection(answer.direction),
    alertsEnabled: selected(answer.alertsEnabled), alertRangeMeters, alertAllies: selected(answer.alertAllies) });
  if (!watchSegments(watch.angle) || !Number.isFinite(watch.direction) || !watchReady(actor, watch) || occupied(actor) || getReaction()) {
    ui.notifications.warn("Stan postaci lub mapy zmienił się. Przygotuj strzał ponownie."); return false;
  }
  await saveWatch(actor, watch); return true;
}

export async function activateOverwatch(actor) {
  assertGM();
  const watch = getWatch(actor), combat = game.combat, combatant = participant(actor);
  if (!combat?.started || !combatant || getReaction() || occupied(actor) || !watchReady(actor, watch)) {
    ui.notifications.warn("Rozpocznij walkę z tą postacią w Trackerze. Potrzebne jest ważne przygotowanie i zakończenie innych akcji."); return false;
  }
  const targets = () => canvas.tokens.placeables.filter(t => t.actor?.type === "character"
    && t.id !== watch.tokenId && inWatchSector(watch, t.center));
  if (!targets().length) { ui.notifications.warn("Brak celu w obserwowanym sektorze."); return false; }
  const clear = sectorPreview(watch);
  let answer;
  try { answer = await input("Cel pojawił się — reakcja (MG)", `
    <p>Wybierz cel, który właśnie się ujawnił. Lista według środka tokenu; MG ocenia przeszkody i widoczność oraz ustala kolejność kilku reagujących postaci.</p>
    <label>Cel<select name="targetTokenId">${targets().map(t => `<option value="${escape(t.id)}">${escape(t.name)}</option>`).join("")}</select></label>
    <label><input type="checkbox" name="alreadySeen"> Cel był już widziany i wychyla się z tego samego miejsca — bez nowego testu</label>
    <p>W przeciwnym razie najpierw Wypatrywanie (koszt 1 segmentu za próbę). Reakcja zatrzymuje zwykłą kolejność do jej zakończenia.</p>`, "Uruchom reakcję"); }
  finally { clear(); }
  if (!answer || game.combat !== combat || !combat.started || getReaction() || getWatch(actor)?.id !== watch.id
    || occupied(actor) || !watchReady(actor, watch) || !targets().some(t => t.id === String(answer.targetTokenId))) return false;
  await saveReaction(combat, { id: foundry.utils.randomID(), actorUuid: actor.uuid, combatantId: combatant.id,
    watch, targetTokenId: String(answer.targetTokenId), remaining: watchSegments(watch.angle),
    spotted: [true, "true", "on"].includes(answer.alreadySeen), action: null });
  await saveWatch(actor, null);
  return true;
}

export async function useOverwatch(actor) {
  assertGM();
  let reaction = reactionFor(actor);
  if (!reaction) return false;
  if (reaction.action && !reaction.action.resolved) return resolveSingleShot(actor);
  if (!reactionTargetReady(actor, reaction) || reaction.remaining < 1) {
    ui.notifications.warn("Brak segmentów albo warunków do dalszej reakcji. Zakończ reakcję na karcie."); return false;
  }
  const id = reaction.id;
  if (!reaction.spotted) {
    const result = await rollSkill(actor, "wypatrywanie", { fixedTestType: "open", modal: false, privateRoll: true,
      configurationTitle: "Wypatrywanie przed strzałem — 1 segment; PT ustala MG",
      testTitle: "Przygotowany strzał — Wypatrywanie",
      canRoll: () => reactionFor(actor)?.id === id && reactionTargetReady(actor) && reactionFor(actor).remaining > 0 });
    if (!result || reactionFor(actor)?.id !== id) return false;
    reaction = reactionFor(actor);
    await saveReaction(game.combat, { ...reaction, remaining: reaction.remaining - 1, spotted: result.testPassed });
    return true;
  }
  const answer = await input("Wykorzystaj segmenty przygotowanego strzału", `
    <p>Pozostało: ${reaction.remaining}. Cel został wypatrzony. Samo przygotowanie nie dodaje kości.</p>
    <label>Strzał<select name="mode"><option value="shot">Zwykły — 1 segment, 1k20</option>
    ${reaction.remaining >= 2 ? '<option value="aimingOne">Celowany — 2 segmenty, 2k20</option>' : ""}</select></label>`, "Warunki strzału");
  if (!answer || reactionFor(actor)?.id !== id || !reactionTargetReady(actor)) return false;
  reaction = reactionFor(actor);
  const definition = COMBAT_ACTIONS[answer.mode];
  if (!["shot", "aimingOne"].includes(answer.mode) || definition.duration > reaction.remaining) return false;
  const weapon = actor.items.get(reaction.watch.weaponId), target = canvas.tokens.get(reaction.targetTokenId);
  const action = { ...definition, name: "Przygotowany strzał", actionCode: answer.mode, reactionId: id,
    startedAtTick: tick(), endsAtTick: tick(), resolved: false, interrupted: false,
    aimingConfiguration: { weaponId: weapon.id, weaponName: weapon.name, targetTokenId: target.id, targetName: target.name } };
  await saveReaction(game.combat, { ...reaction, action });
  return resolveSingleShot(actor);
}

export async function endOverwatch(actor) {
  assertGM();
  const reaction = reactionFor(actor);
  if (hasPendingBuckshotDamage(reaction?.action, actor)) {
    ui.notifications.warn("Najpierw dokończ zapisane rozliczenie śrutu."); return false;
  }
  if (reaction) await saveReaction(game.combat, null);
  await saveWatch(actor, null); return true;
}

export async function overwatchAction(actor, command) {
  const key = command === "preview" ? `preview:${actor.uuid}` : game.combat?.id ?? actor.uuid;
  if (busy.has(key)) {
    ui.notifications.warn("Dokończ lub zamknij otwarte okno przygotowanego strzału przed kolejną czynnością.");
    return false;
  }
  busy.add(key);
  try {
    if (command === "prepare") return await prepareOverwatch(actor);
    if (command === "activate") return await activateOverwatch(actor);
    if (command === "use") return await useOverwatch(actor);
    if (command === "end") return await endOverwatch(actor);
    if (command === "preview") {
      const watch = getWatch(actor) ?? reactionFor(actor)?.watch;
      if (!watch || !actor.isOwner) return false;
      const clear = sectorPreview(watch);
      try { await input("Obserwowany sektor", `<p>${watch.angle}°, kierunek ${watch.direction}°. Zwiń to okno, aby obejrzeć mapę. Zamknięcie usuwa podgląd.</p>`, "Zamknij podgląd"); }
      finally { clear(); }
    }
  } catch (error) { ui.notifications.warn(error.message); return false; }
  finally { busy.delete(key); }
}

export function initializeOverwatch() {
  const invalidate = async actor => {
    if (!game.user.isGM || !actor) return;
    if (getWatch(actor)) await saveWatch(actor, null);
    const reaction = reactionFor(actor);
    if (reaction && !reaction.invalidated) await saveReaction(game.combat, { ...reaction, invalidated: true });
  };
  const sourceChanged = token => {
    const sourceId = getWatch(token.actor)?.tokenId ?? reactionFor(token.actor)?.watch.tokenId;
    if (sourceId === token.id) return invalidate(token.actor);
  };
  Hooks.on("updateToken", (token, changes) => {
    if (["x", "y", "elevation", "rotation", "width", "height"].some(key => Object.hasOwn(changes, key))) return sourceChanged(token);
  });
  Hooks.on("deleteToken", sourceChanged);
  Hooks.on("updateActor", (actor, changes) => {
    if (actor.statuses?.has("unconscious") || changes.system?.hands
      || Object.keys(changes).some(key => key === "system.hands" || key.startsWith("system.hands."))) return invalidate(actor);
  });
  Hooks.on("updateItem", item => {
    if (item.type !== "weapon") return;
    if (getWatch(item.parent)?.weaponId === item.id) return invalidate(item.parent);
    if (reactionFor(item.parent)?.watch.weaponId === item.id && !usableFirearms(item.parent).includes(item)) return invalidate(item.parent);
  });
  Hooks.on("deleteItem", item => {
    if ([getWatch(item.parent)?.weaponId, reactionFor(item.parent)?.watch.weaponId].includes(item.id)) return invalidate(item.parent);
  });
  for (const hook of ["createActiveEffect", "updateActiveEffect"]) Hooks.on(hook, effect => {
    if (effect.statuses?.has("unconscious") || effect.parent?.statuses?.has("unconscious")) return invalidate(effect.parent);
  });
  Hooks.on("updateCombatant", (combatant, changes) => {
    const action = changes.flags?.neuroshima?.segmentAction ?? changes["flags.neuroshima.segmentAction"];
    if (action?.startedAtTick && action.actionCode !== "pass") return invalidate(combatant.actor);
  });
}
