import { locateInBuckshotArea } from "./buckshot-area.mjs";

// Rozliczenie obejmuje także sojuszników, nieprzytomnych i ukryte tokeny.
// Jeden powiązany aktor otrzymuje rany raz, według najbliższego tokenu.
export function collectBuckshotTargets(area, tokens, { shooterUuid, excludedTokenIds = [], isGM = false } = {}) {
  const excluded = new Set(excludedTokenIds);
  const actors = new Map();
  for (const token of tokens) {
    if (token.id === area.sourceId || token.actor?.type !== "character" || !token.actor.uuid
      || token.actor.uuid === shooterUuid || excluded.has(token.id)) continue;
    const located = locateInBuckshotArea(area, token.center);
    if (!located) continue;
    const previous = actors.get(token.actor.uuid);
    if (previous && previous.distanceMeters <= located.distanceMeters) continue;
    const privateRoll = Boolean(token.document?.hidden || (!isGM && token.isVisible !== true));
    // Tolerancja geometrii nie może przenieść trafienia do następnej strefy.
    const distanceMeters = Math.min(located.distanceMeters, located.band.max);
    actors.set(token.actor.uuid, { targetUuid: token.actor.uuid, tokenId: token.id,
      targetName: privateRoll ? "Ukryty cel" : token.name, privateRoll, distanceMeters });
  }
  return [...actors.values()].sort((a, b) => a.distanceMeters - b.distanceMeters);
}
