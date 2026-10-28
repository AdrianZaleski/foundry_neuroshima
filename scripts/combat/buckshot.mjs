import { getHitLocation } from "./damage-resolution.mjs";

// Katalog strzelb zawiera zwykle S (także dla nabojów z breneką).
export function supportsBuckshot(weapon) {
  return weapon?.system?.weaponClass === "SHOTGUN"
    || String(weapon?.system?.attackTypes ?? "").split(/[,;\s]+/).includes("V");
}

export function buckshotProfile(distance) {
  if (distance === null || distance === undefined || String(distance).trim() === ""
    || !Number.isFinite(Number(distance)) || Number(distance) < 0) {
    throw new Error("Wpisz odległość do celu — jest potrzebna do obrażeń śrutu, także bez modyfikatora zasięgu.");
  }
  const meters = Number(distance);
  if (meters > 20) throw new Error("Cel jest dalej niż 20 m. Podręcznik nie określa obrażeń śrutu na tym dystansie; rozpatrz je z MG.");
  const damageCode = meters <= 2 ? "D_K" : meters <= 5 ? "D_C" : meters <= 10 ? "D_L" : null;
  const label = meters <= 2 ? "rana Krytyczna + draśnięcia" : meters <= 5 ? "rana Ciężka + draśnięcia"
    : meters <= 10 ? "rana Lekka + draśnięcia" : "tylko draśnięcia";
  return { damageCode, label };
}

export function buckshotHits({ distanceMeters, hitDie, calledLocation = null }) {
  const profile = buckshotProfile(distanceMeters);
  if (!hitDie?.succeeded || hitDie.naturalResult === 20) return [];
  const points = hitDie.pointsDifference;
  if (!Number.isSafeInteger(points) || points < 0) throw new Error("Nieprawidłowa liczba Punktów Sukcesu śrutu.");
  const natural = hitDie.naturalResult;
  const location = roll => roll >= 1 && roll <= 19 ? getHitLocation(roll) : null;
  const hits = profile.damageCode ? [{ label: "Rana główna", damageCode: profile.damageCode,
    locationRoll: natural, location: calledLocation ?? location(natural) }] : [];
  for (let index = 0; index < points; index++) {
    hits.push({ label: `Śrut — draśnięcie ${index + 1}`, damageCode: "D_D",
      locationRoll: natural - index, location: location(natural - index) });
  }
  return hits.map((hit, index) => ({ ...hit, bullet: index + 1 }));
}

export function hasPendingBuckshotDamage(action, actor) {
  const state = action?.buckshot;
  return Boolean(state && !action.resolved
    && actor.items.get(action.aimingConfiguration?.weaponId)?.getFlag("neuroshima", "buckshotReceipt") === state.id);
}
