import { usableFirearms } from "./weapon-handling-state.mjs";

export const WATCH_FLAG = "preparedWatch";
export const REACTION_FLAG = "preparedReaction";
const scope = "neuroshima";
export const getWatch = actor => actor?.getFlag?.(scope, WATCH_FLAG)?.[0] ?? null;
export const getReaction = (combat = globalThis.game?.combat) => combat?.getFlag?.(scope, REACTION_FLAG)?.[0] ?? null;
export const watchSegments = angle => Number(angle) === 45 ? 2 : Number(angle) === 90 ? 1 : 0;
export const normalizeDirection = value => ((Number(value) % 360) + 360) % 360;

export function inWatchSector(watch, point) {
  if (!watch || !point || !watchSegments(watch.angle)) return false;
  const dx = point.x - watch.origin.x, dy = point.y - watch.origin.y;
  if (!Number.isFinite(dx + dy) || Math.hypot(dx, dy) < 0.001) return false;
  const direction = Math.atan2(dy, dx) * 180 / Math.PI;
  const difference = Math.abs(((direction - watch.direction + 540) % 360) - 180);
  return difference <= watch.angle / 2 + 1e-7;
}

export function watchReady(actor, watch = getWatch(actor)) {
  const scene = globalThis.canvas?.scene;
  const token = globalThis.canvas?.tokens?.get(watch?.tokenId);
  return Boolean(watch && scene?.id === watch.sceneId && token?.actor?.uuid === actor.uuid
    && !actor.statuses?.has("unconscious") && token.center
    && Math.hypot(token.center.x - watch.origin.x, token.center.y - watch.origin.y) < 0.01
    && JSON.stringify(actor.system.hands) === watch.hands
    && usableFirearms(actor).some(weapon => weapon.id === watch.weaponId));
}

// Arrays replace the whole state: Foundry's object flag merge would retain old shots.
export const saveWatch = (actor, watch) => actor.update({ [`flags.${scope}.${WATCH_FLAG}`]: watch ? [watch] : [] });
export const saveReaction = (combat, reaction) => combat.setFlag(scope, REACTION_FLAG, reaction ? [reaction] : []);
export function reactionFor(actor) {
  const reaction = getReaction();
  return reaction?.actorUuid === actor?.uuid ? reaction : null;
}
export function reactionTargetReady(actor, reaction = reactionFor(actor)) {
  const target = globalThis.canvas?.tokens?.get(reaction?.targetTokenId);
  return Boolean(globalThis.game?.user?.isGM && globalThis.game?.combat?.started && reaction && !reaction.invalidated
    && watchReady(actor, reaction.watch) && target && inWatchSector(reaction.watch, target.center));
}
export function isShotTurn(combatant) {
  const reaction = getReaction();
  return reaction ? Boolean(game.user.isGM && reaction.combatantId === combatant?.id)
    : game.combat?.combatant?.id === combatant?.id;
}
export function getShotAction(combatant, ordinaryAction) {
  const reaction = getReaction();
  return reaction?.combatantId === combatant?.id ? reaction.action : ordinaryAction;
}
export function reactionShotReady(actor) {
  const reaction = reactionFor(actor);
  return Boolean(reactionTargetReady(actor, reaction) && reaction.spotted && reaction.action
    && !reaction.action.resolved && reaction.remaining >= reaction.action.duration);
}
export async function saveShotAction(combatant, action) {
  const reaction = getReaction();
  if (action.reactionId && (reaction?.id !== action.reactionId || reaction.combatantId !== combatant?.id)) throw new Error("Reakcja zmieniła się.");
  if (reaction?.combatantId === combatant?.id) {
    if (!game.user.isGM || action.reactionId !== reaction.id) throw new Error("Reakcja zmieniła się.");
    const spent = action.resolved && !reaction.action?.resolved ? action.duration : 0;
    await saveReaction(game.combat, { ...reaction, remaining: Math.max(0, reaction.remaining - spent), action });
  } else await combatant.setFlag(scope, "segmentAction", action);
}

export function overwatchCardContext(actor) {
  const watch = getWatch(actor), reaction = reactionFor(actor);
  return {
    isGM: Boolean(game.user.isGM), watch, reaction,
    visible: Boolean(game.user.isGM || watch || getReaction()),
    segments: watchSegments(watch?.angle),
    ready: watchReady(actor),
    alertsEnabled: watch?.alertsEnabled !== false,
    weaponName: actor.items.get(watch?.weaponId ?? reaction?.watch.weaponId)?.name ?? "",
    reactionActive: Boolean(getReaction()),
    canActivate: Boolean(watchReady(actor) && game.combat?.started && !getReaction()),
    canUse: Boolean(reaction && ((reaction.action && !reaction.action.resolved)
      || (reaction.remaining > 0 && reactionTargetReady(actor, reaction)))),
    useLabel: reaction?.action && !reaction.action.resolved ? "Dokończ przygotowany strzał"
      : reaction?.spotted ? "Strzel w reakcji" : "Wypatruj — 1 segment"
  };
}
