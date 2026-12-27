export function supportsOpticalSight(weapon) {
  return weapon?.type === "weapon" && ["RIFLE", "ARIFLE", "REPEATER", "SNIPER"].includes(weapon.system.weaponClass);
}

export function mountedOpticalSight(weapon) {
  if (!supportsOpticalSight(weapon)) return null;
  const sight = weapon.parent?.items?.get(weapon.system.opticalSightId);
  return sight?.type === "equipment" && sight.system.opticalSight && sight.system.quantity === 1 ? sight : null;
}

export function opticalSightForShot(weapon, actionCode, burst = false) {
  if (burst) return null;
  const mounted = mountedOpticalSight(weapon);
  if (mounted && ["shot", "aimingOne", "aimingTwo", "sniperShot"].includes(actionCode)) {
    return { id: mounted.id, name: mounted.name };
  }
  if (actionCode === "sniperShot" && supportsOpticalSight(weapon)
    && !weapon.system.opticalSightId && weapon.system.hasOpticalSight) return { id: null, name: "Celownik optyczny" };
  return null;
}

export function availableOpticalSights(weapon) {
  if (!supportsOpticalSight(weapon)) return [];
  const items = [...(weapon.parent?.items ?? [])];
  const used = new Set(items.filter(item => item.type === "weapon").map(item => item.system.opticalSightId));
  return items.filter(item => item.type === "equipment" && item.system.opticalSight
    && item.system.quantity === 1 && !used.has(item.id));
}
