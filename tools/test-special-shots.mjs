import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture } from "./burst-test-fixture.mjs";
import { canDrawAndShoot, supportsSniperShot, specialShotModifiers } from "../scripts/combat/special-shots.mjs";
import { startWeaponShot, resolveSingleShot, configureAiming } from "../scripts/combat/ranged-shot.mjs";
import { prepareActorCombatStatus, finishSegmentAction, interruptSegmentAction, selectSegmentAction } from "../scripts/combat/segments.mjs";
import { evaluateShotConfiguration } from "../scripts/combat/shot-conditions-interface.mjs";
import { prepareWeaponGuidance } from "../scripts/sheets/weapon-guidance.mjs";

function setup({ sniper = false, inCombat = true, natural = 19 } = {}) {
  const f = fixture({ inCombat });
  Object.assign(f.gun.system, { prepared: true, currentAmmunition: 5, misfireRoll: 20, attackTypes: "S", damageCode: "D_C",
    weaponClass: sniper ? "SNIPER" : "PISTOL", hasOpticalSight: sniper });
  Object.assign(f.actor.system, { attributes: { zrecznosc: { base: 10 } }, skills: { pistolety: { base: 1 }, karabiny: { base: 1 } }, background: {}, activeModifiers: [] });
  if (sniper) f.actor.system.hands.right = f.gun.id;
  const target = { id: "target", name: "Cel" };
  globalThis.canvas = { tokens: { placeables: [target], get: id => id === target.id ? target : null } };
  game.user.targets = new Set([target]);
  const rolls = [];
  foundry.dice = { Roll: class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { rolls.push(this.formula); this.dice = [{ results: Array.from({ length: Number(this.formula.split("d")[0]) }, () => ({ result: rolls.length === 1 ? natural : 5 })) }]; return this; }
    async toMessage(data) { f.messages.push(data); }
  } };
  const conditions = { skillKey: sniper ? "karabiny" : "pistolety", includeRange: false, shooterMovement: "still", useOpticalSight: sniper };
  const select = mode => ({ shotType: mode, targetTokenId: "target", grip: "right" });
  return { ...f, rolls, conditions, select };
}

test("biodro: dobycie i jeden strzał po 2 segmentach, +60%, bez ponownego zużycia", async () => {
  const f = setup();
  assert.equal(prepareWeaponGuidance(f.actor, f.gun, prepareActorCombatStatus(f.actor), true).canHipShot, true);
  f.reply(f.select("hipShot"));
  assert.equal(await startWeaponShot(f.actor, "gun", "hipShot"), true);
  assert.equal(f.action().duration, 2);
  assert.equal(f.actor.system.hands.right, "");
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(await finishSegmentAction(f.actor), false);
  assert.equal(f.rolls.length, 0);
  f.combat.flags.combatSegment = 2;
  f.reply(f.conditions, { die0Points: 0 });
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.deepEqual(f.rolls, ["1d20"]);
  assert.equal(f.actor.system.hands.right, "gun");
  assert.equal(f.gun.system.currentAmmunition, 4);
  assert.ok(f.messages.some(m => m.flavor?.includes("Strzał z biodra +60%")));
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.gun.system.currentAmmunition, 4);
});

test("biodro: przerwanie nie dobywa broni; zajęta dłoń w czasie akcji blokuje jej zakończenie", async () => {
  const f = setup(); f.reply(f.select("hipShot"));
  await startWeaponShot(f.actor, "gun", "hipShot");
  assert.equal(await interruptSegmentAction(f.actor), true);
  assert.equal(f.actor.system.hands.right, "");
  assert.equal(f.gun.system.currentAmmunition, 5);
  const g = setup(); g.reply(g.select("hipShot")); await startWeaponShot(g.actor, "gun", "hipShot");
  g.actor.system.hands.right = "ammo";
  g.combat.flags.combatSegment = 2;
  assert.equal(await resolveSingleShot(g.actor), false);
  assert.equal(g.rolls.length, 0);
  assert.equal(g.actor.system.hands.right, "ammo");
});

test("biodro: zamknięcie warunków po dobyciu pozwala wznowić bez drugiego dobycia", async () => {
  const f = setup(); f.reply(f.select("hipShot")); await startWeaponShot(f.actor, "gun", "hipShot");
  f.combat.flags.combatSegment = 2;
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.actor.system.hands.right, "gun");
  assert.equal(f.gun.system.currentAmmunition, 5);
  f.reply(f.conditions, { die0Points: 0 });
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.gun.system.currentAmmunition, 4);
});

test("biodro: naturalna 20 zacina broń, pozostawia nabój i broń w dłoni", async () => {
  const f = setup({ natural: 20 }); f.reply(f.select("hipShot")); await startWeaponShot(f.actor, "gun", "hipShot");
  f.combat.flags.combatSegment = 2; f.reply(f.conditions);
  await resolveSingleShot(f.actor);
  assert.deepEqual(f.rolls, ["1d20", "1d20"]);
  assert.equal(f.gun.system.jamState, "minor");
  assert.equal(f.gun.system.currentAmmunition, 5);
  assert.equal(f.actor.system.hands.right, "gun");
});

test("biodro: tylko schowana, sprawna broń krótka i wolna dłoń", () => {
  const f = setup(); assert.equal(canDrawAndShoot(f.actor, f.gun), true);
  for (const [key, value] of [["safetyOn", true], ["prepared", false], ["currentAmmunition", 0], ["currentAmmunition", 15], ["jamState", "minor"], ["requiredHands", 2], ["weaponClass", "SHOTGUN"]]) {
    const before = f.gun.system[key]; f.gun.system[key] = value;
    assert.equal(canDrawAndShoot(f.actor, f.gun), false, key); f.gun.system[key] = before;
  }
  f.actor.system.hands.right = "gun";
  assert.equal(canDrawAndShoot(f.actor, f.gun), false);
  f.actor.system.hands = { left: "ammo", right: "ammo" };
  assert.equal(canDrawAndShoot(f.actor, f.gun), false);
});

test("katalog akcji: biodro wybiera schowaną broń oraz dłoń, snajperski trwa 4 segmenty", async () => {
  const f = setup(); f.reply({ actionCode: "hipShot" });
  assert.equal(await selectSegmentAction(f.actor), true);
  f.reply({ weaponId: "gun", targetTokenId: "target", grip: "left" });
  assert.equal(await configureAiming(f.actor), true);
  assert.equal(f.action().aimingConfiguration.hipDraw.grip, "left");
  const g = setup({ sniper: true }); g.reply({ actionCode: "sniperShot" });
  assert.equal(await selectSegmentAction(g.actor), true);
  assert.equal(g.action().duration, 4);
  assert.equal(g.action().aimingBonusDice, 2);
});

test("snajperski: pełne 3 segmenty mierzenia, strzał 3k20 w następnej rundzie", async () => {
  const f = setup({ sniper: true });
  f.combat.flags.combatSegment = 2;
  f.reply(f.select("sniperShot"));
  await startWeaponShot(f.actor, "gun", "sniperShot");
  assert.equal(f.action().startedAtTick, 2);
  assert.equal(f.action().endsAtTick, 5);
  assert.equal(prepareActorCombatStatus(f.actor).action.canFinishEarly, false);
  assert.equal(await finishSegmentAction(f.actor), false);
  for (const [round, segment] of [[1, 2], [1, 3], [2, 1]]) {
    f.combat.round = round; f.combat.flags.combatSegment = segment;
    assert.equal(await resolveSingleShot(f.actor), false);
  }
  assert.equal(f.rolls.length, 0);
  f.combat.flags.combatSegment = 2; f.reply(f.conditions, { die0Points: 0, die1Points: 0, die2Points: 0 });
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.deepEqual(f.rolls, ["3d20"]);
  assert.equal(f.gun.system.currentAmmunition, 4);
  assert.ok(f.messages.some(m => m.flavor?.includes("Celownik optyczny -40%")));
  assert.equal(f.combatant.getFlag("neuroshima", "combatSkillUsage").round, 2);
});

test("snajperski poza walką: 3k20 i jeden nabój, bez flag i segmentów Trackera", async () => {
  const f = setup({ sniper: true, inCombat: false });
  assert.equal(prepareWeaponGuidance(f.actor, f.gun).canSniperShot, true);
  f.reply(f.select("sniperShot"), f.conditions, { die0Points: 0 });
  assert.equal(await startWeaponShot(f.actor, "gun", "sniperShot"), true);
  assert.deepEqual(f.rolls, ["3d20"]);
  assert.equal(f.gun.system.currentAmmunition, 4);
  assert.equal(f.action(), undefined);
  assert.equal(f.combatant.getFlag("neuroshima", "combatSkillUsage"), undefined);
});

test("luneta: −40% tylko użyta i zamontowana, bez automatycznej premii za klasę broni", () => {
  const f = setup({ sniper: true });
  const context = { weapon: f.gun, actionCode: "sniperShot", skillLevel: 1 };
  assert.equal(evaluateShotConfiguration(f.conditions, context).totalDifficultyPercentage, -40);
  assert.equal(evaluateShotConfiguration({ ...f.conditions, useOpticalSight: false }, context).totalDifficultyPercentage, 0);
  assert.equal(evaluateShotConfiguration(f.conditions, { ...context, actionCode: "shot" }).totalDifficultyPercentage, 0);
  f.gun.system.hasOpticalSight = false;
  const result = evaluateShotConfiguration(f.conditions, context);
  assert.equal(result.totalDifficultyPercentage, 0);
  assert.match(result.blockers.join(" "), /nie ma.*celownika/);
  assert.ok(evaluateShotConfiguration({ ...f.conditions, shooterMovement: "running" }, context).blockers.length);
  for (const weaponClass of ["RIFLE", "ARIFLE", "REPEATER", "SNIPER"]) assert.equal(supportsSniperShot({ type: "weapon", system: { weaponClass } }), true);
  assert.equal(supportsSniperShot({ type: "weapon", system: { weaponClass: "SHOTGUN" } }), false);
  assert.equal(specialShotModifiers({}, { weapon: f.gun, actionCode: "hipShot" }).modifiers[0].percent, 60);
});

test("anulowanie deklaracji i nieprzytomność nie zużywają amunicji ani segmentów", async () => {
  const f = setup({ sniper: true });
  assert.equal(await startWeaponShot(f.actor, "gun", "sniperShot"), false);
  assert.equal(f.action(), undefined);
  f.actor.statuses = new Set(["unconscious"]);
  f.reply(f.select("sniperShot"));
  assert.equal(await startWeaponShot(f.actor, "gun", "sniperShot"), false);
  assert.equal(f.gun.system.currentAmmunition, 5);
  assert.equal(f.rolls.length, 0);
});

test("snajperski: przerwanie mierzenia nie wykonuje strzału", async () => {
  const f = setup({ sniper: true });
  f.reply(f.select("sniperShot"));
  await startWeaponShot(f.actor, "gun", "sniperShot");
  assert.equal(await interruptSegmentAction(f.actor), true);
  f.combat.round = 2;
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.gun.system.currentAmmunition, 5);
  assert.equal(f.rolls.length, 0);
});

test("snajperski: utrata lunety, uprawnień lub przytomności podczas wydawania punktów anuluje strzał", async () => {
  for (const change of [f => { f.gun.system.hasOpticalSight = false; },
    f => { f.actor.isOwner = false; }, f => { f.actor.statuses = new Set(["unconscious"]); }]) {
    const f = setup({ sniper: true, inCombat: false });
    f.reply(f.select("sniperShot"), f.conditions, { die0Points: 0 });
    const input = foundry.applications.api.DialogV2.input;
    foundry.applications.api.DialogV2.input = async options => {
      if (options.window.title.startsWith("Umiejętność:")) change(f);
      return input(options);
    };
    assert.equal(await startWeaponShot(f.actor, "gun", "sniperShot"), false);
    assert.equal(f.gun.system.currentAmmunition, 5);
    assert.ok(!f.messages.some(message => message.flavor));
  }
});

test("snajperski poza walką: własny token nie jest oferowany jako cel", async () => {
  const f = setup({ sniper: true, inCombat: false });
  const self = { id: "self", name: "Własny token" };
  f.actor.getActiveTokens = () => [self];
  canvas.tokens.placeables.push(self);
  await startWeaponShot(f.actor, "gun", "sniperShot");
  assert.ok(f.dialogs[0].content.includes('value="target"'));
  assert.ok(!f.dialogs[0].content.includes('value="self"'));
});
