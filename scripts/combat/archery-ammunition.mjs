export function isBow(weapon) {
  return weapon?.system?.weaponClass === "PROJECTILE" && weapon.system.ammunitionCode === "AMMO_ARROW";
}

export function isCrossbow(weapon) {
  return weapon?.system?.weaponClass === "PROJECTILE" && weapon.system.ammunitionCode === "AMMMO_BOLT";
}

export function archeryAmmunition(weapon) {
  const variant = weapon?.system?.currentAmmunition === 0 ? "" : weapon?.system?.loadedAmmunitionSourceCode;
  const profile = { name: "", rangeBonus: 0, accuracyPenalty: 0, penetrationBonus: 0 };
  if (isCrossbow(weapon)) {
    // Arkusz AMMO, wiersz 22. Kod rodziny pochodzi z istniejącego katalogu.
    if (variant === "AMMO_BOLT_CNC") return { ...profile, name: "Bełt metalowy", rangeBonus: 20, penetrationBonus: 1 };
    return { ...profile, name: variant === "AMMMO_BOLT" ? "Bełt zwykły" : "Bełt (wariant nieokreślony)" };
  }
  if (!isBow(weapon)) return profile;
  // Arkusz AMMO, wiersz 25. Premia celności zmniejsza sumę utrudnień.
  if (variant === "AMMO_ARROW_SPORT") {
    return { ...profile, name: "Strzała sportowa", rangeBonus: 20, accuracyPenalty: -10 };
  }
  return { ...profile, name: variant === "AMMO_ARROW" ? "Strzała zwykła" : "Strzała (wariant nieokreślony)" };
}

export function projectileArmorPenetration(weapon) {
  return (Number(weapon.system.armorPenetration) || 0) + archeryAmmunition(weapon).penetrationBonus;
}
