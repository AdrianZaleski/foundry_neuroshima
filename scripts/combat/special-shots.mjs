import { weaponHandlingState, handlingSnapshot, planWeaponHandling } from "./weapon-handling-state.mjs";
import { isBow, isCrossbow } from "./archery-ammunition.mjs";
import { opticalSightForShot } from "./optical-sight.mjs";

export const isSpecialShot = action => ["hipShot", "sniperShot"].includes(action?.actionCode);
export const supportsHipShot = weapon => weapon?.type === "weapon"
  && ["PISTOL", "REVOLVER"].includes(weapon.system.weaponClass) && weapon.system.requiredHands !== 2;
export const supportsSniperShot = weapon => weapon?.type === "weapon"
  && ["RIFLE", "ARIFLE", "REPEATER", "SNIPER"].includes(weapon.system.weaponClass);

export function hipShotGrip(actor) {
  return ["right", "left"].find(hand => !actor.items.get(actor.system.hands?.[hand])) ?? null;
}

export function canDrawAndShoot(actor, weapon) {
  if (!supportsHipShot(weapon) || weaponHandlingState(actor, weapon).heldHands) return false;
  const grip = hipShotGrip(actor);
  if (!grip) return false;
  const afterDraw = { ...actor, system: { ...actor.system, hands: { ...actor.system.hands, [grip]: weapon.id } } };
  return weaponHandlingState(afterDraw, weapon).canShoot;
}

export function weaponsForShot(actor, action) {
  return actor.items.filter(weapon => {
    if (action?.actionCode === "hipShot") return canDrawAndShoot(actor, weapon);
    if (action?.actionCode === "bowShot") return weapon.type === "weapon" && isBow(weapon) && weaponHandlingState(actor, weapon).canShoot;
    if (action?.actionCode === "sniperShot" && !supportsSniperShot(weapon)) return false;
    return weapon.type === "weapon" && (isCrossbow(weapon) || !["LAUNCHER", "PROJECTILE"].includes(weapon.system.weaponClass))
      && weaponHandlingState(actor, weapon).canShoot;
  });
}

export function specialShotPreparation(actor, weapon, action, grip) {
  if (action.actionCode !== "hipShot") return { actionCode: action.actionCode };
  if (!canDrawAndShoot(actor, weapon)) throw new Error("Strzał z biodra wymaga schowanego, załadowanego i sprawnego pistoletu lub rewolweru oraz wolnej dłoni.");
  if (!["left", "right"].includes(grip)) throw new Error("Wybierz wolną dłoń do dobycia broni.");
  const hipDraw = { id: foundry.utils.randomID(), code: "drawWeapon", weaponId: weapon.id, grip,
    snapshot: handlingSnapshot(actor, weapon) };
  planWeaponHandling(actor, hipDraw);
  return { actionCode: "hipShot", hipDraw };
}

export function specialShotModifiers(input, { weapon, actionCode, burst }) {
  const modifiers = [], blockers = [];
  if (actionCode === "hipShot") {
    if (!supportsHipShot(weapon)) blockers.push("Z biodra strzelamy tylko krótką, lekką bronią: pistoletem lub rewolwerem.");
    modifiers.push({ label: "Strzał z biodra", percent: 60 });
  }
  if (actionCode === "sniperShot") {
    if (!supportsSniperShot(weapon)) blockers.push("Strzał snajperski wymaga karabinu lub karabinka.");
    if (input.shooterMovement && input.shooterMovement !== "still") blockers.push("Strzał snajperski wymaga spokojnego mierzenia bez biegu.");
  }
  const optics = [true, "true", "on"].includes(input.useOpticalSight);
  if (optics && opticalSightForShot(weapon, actionCode, burst)) modifiers.push({ label: "Celownik optyczny", percent: -40 });
  else if (optics) blockers.push("Broń nie ma celownika dostępnego dla tego strzału.");
  return { modifiers, blockers };
}
