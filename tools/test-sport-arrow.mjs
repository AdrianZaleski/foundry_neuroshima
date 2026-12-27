import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateRangeModifier } from "../scripts/combat/range.mjs";
import { evaluateShotConfiguration } from "../scripts/combat/shot-conditions-interface.mjs";
import { calculateRangedShotResult } from "../scripts/combat/ranged-shot.mjs";
import { projectileArmorPenetration } from "../scripts/combat/archery-ammunition.mjs";
import { resolveDamage } from "../scripts/combat/damage-resolution.mjs";

const bow = variant => ({ name: "Łuk", system: { weaponClass: "PROJECTILE", ammunitionCode: "AMMO_ARROW",
  range: 100, loadedAmmunitionSourceCode: variant, accuracyModifier: 0 } });

test("metalowy bełt poszerza zasięg lekkiej kuszy i osłabia skuteczną redukcję pancerza", () => {
  const crossbow = variant => ({ system: { weaponClass: "PROJECTILE", ammunitionCode: "AMMMO_BOLT",
    range: 50, loadedAmmunitionSourceCode: variant, armorPenetration: 1 } });
  const normal = crossbow("AMMMO_BOLT"), metal = crossbow("AMMO_BOLT_CNC");
  assert.equal(calculateRangeModifier(normal, 65).inRange, false);
  assert.equal(calculateRangeModifier(metal, 70).inRange, true);
  assert.equal(calculateRangeModifier(metal, 71).inRange, false);
  const damage = weapon => resolveDamage({ damageCode: "D_L", naturalResult: 10,
    armorReduction: 3, armorPenetration: projectileArmorPenetration(weapon) });
  for (const weapon of [normal, metal]) assert.equal(calculateRangeModifier(weapon, 20).modifierPercent, 20);
  assert.equal(damage(normal).prevented, true);
  assert.equal(damage(metal).effectiveArmorReduction, 1);
  assert.equal(damage(metal).finalDamageCode, "D_D");
});

test("sportowa strzała zmienia maksymalny zasięg i celność, zachowując karę dystansu", () => {
  const normal = bow("AMMO_ARROW"), sport = bow("AMMO_ARROW_SPORT");
  assert.equal(calculateRangeModifier(normal, 110).inRange, false);
  assert.equal(calculateRangeModifier(sport, 120).inRange, true);
  assert.equal(calculateRangeModifier(sport, 121).inRange, false);
  const evaluate = (weapon, includeRange = true) => evaluateShotConfiguration(
    { distanceMeters: "20", includeRange }, { weapon, skillLevel: 1, actionCode: "bowShot" });
  assert.equal(evaluate(normal).totalDifficultyPercentage, 40);
  assert.equal(evaluate(sport).totalDifficultyPercentage, 30);
  assert.equal(evaluate(sport, false).totalDifficultyPercentage, -10);
});

test("naturalna 20 jest porażką łuku bez zacięcia", () => {
  const options = { dexterity: 40, naturalResults: [20], difficultyPercentage: 0,
    skillLevel: 0, spentSkillPointsByDie: [0], reliabilityThreshold: 20 };
  const arrow = calculateRangedShotResult({ ...options, canJam: false });
  assert.equal(arrow.testPassed, false);
  assert.equal(arrow.requiresJamRoll, false);
  assert.equal(calculateRangedShotResult(options).requiresJamRoll, true);
});

test("pusta broń nie dostaje premii z zapamiętanego wariantu", () => {
  const emptyBow = bow("AMMO_ARROW_SPORT");
  emptyBow.system.currentAmmunition = 0;
  assert.equal(calculateRangeModifier(emptyBow, 20).maximumDistance, 100);
  const shot = evaluateShotConfiguration({ distanceMeters: "20", includeRange: true },
    { weapon: emptyBow, skillLevel: 1, actionCode: "bowShot" });
  assert.equal(shot.totalDifficultyPercentage, 40);
  const emptyCrossbow = { system: { weaponClass: "PROJECTILE", ammunitionCode: "AMMMO_BOLT",
    currentAmmunition: 0, loadedAmmunitionSourceCode: "AMMO_BOLT_CNC", range: 50, armorPenetration: 1 } };
  assert.equal(calculateRangeModifier(emptyCrossbow, 20).maximumDistance, 50);
  assert.equal(projectileArmorPenetration(emptyCrossbow), 1);
});
