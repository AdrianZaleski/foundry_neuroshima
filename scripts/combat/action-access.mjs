export const UNCONSCIOUS_ACTION_MESSAGE = "Postać jest nieprzytomna i nie może wykonywać akcji. MG musi najpierw zdjąć status Nieprzytomność.";
export const isUnconscious = actor => actor?.statuses?.has("unconscious") ?? false;
export const REACTION_ACTION_MESSAGE = "Trwa przygotowany strzał. MG musi najpierw rozliczyć lub zakończyć reakcję na karcie czuwającej postaci.";
export function reactionBlocksAction(actor, { reaction = false } = {}) {
  const active = globalThis.game?.combat?.getFlag?.("neuroshima", "preparedReaction")?.[0];
  return Boolean(active && !(reaction && game.user?.isGM && active.actorUuid === actor?.uuid));
}
export function allowCombatAction(actor, options = {}) {
  if (reactionBlocksAction(actor, options)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return false; }
  if (!isUnconscious(actor)) return true;
  ui.notifications.warn(UNCONSCIOUS_ACTION_MESSAGE);
  return false;
}
export function assertCombatAction(actor) {
  if (reactionBlocksAction(actor)) throw new Error(REACTION_ACTION_MESSAGE);
  if (isUnconscious(actor)) throw new Error(UNCONSCIOUS_ACTION_MESSAGE);
}
