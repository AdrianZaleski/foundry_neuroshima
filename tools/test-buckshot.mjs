import assert from "node:assert/strict";
import { test } from "node:test";
import { fireFixture } from "./fire-control-test-fixture.mjs";
import { supportsBuckshot, buckshotProfile, buckshotHits } from "../scripts/combat/buckshot.mjs";
import { evaluateShotConfiguration } from "../scripts/combat/shot-conditions-interface.mjs";
import { resolveSingleShot, startWeaponShot, calculateRangedShotResult, describeJamCheck } from "../scripts/combat/ranged-shot.mjs";
import { advanceSegmentTurn, prepareActorCombatStatus, interruptSegmentAction, cancelCurrentSegmentActionDeclaration,
  configureCurrentAiming, interruptUnconsciousActions } from "../scripts/combat/segments.mjs";

const config = (distanceMeters = 2, extra = {}) => ({ skillKey: "karabiny", ammunitionKind: "buckshot", distanceMeters, ...extra });
async function setup({ natural = 7, dexterity = 10, distance = 2, ammo = 4, ...extra } = {}) {
  const f = await fireFixture({ natural, dexterity, ammo, ...extra });
  f.actor.system.skills.karabiny = { base: 1 };
  Object.assign(f.gun.system, { weaponClass: "SHOTGUN", attackTypes: "S", armorPenetration: 9 });
  f.combatant.flags.neuroshima.segmentAction = { ...f.action(), actionCode: "shot", name: "Strzał", duration: 1,
    endsAtTick: 1, aimingBonusDice: 0 };
  f.reply(config(distance), { die0Points: 0 }, ...Array(30).fill({}));
  return f;
}

test("śrut: dokładne granice 2/5/10/20 m i walidacja dystansu", () => {
  for (const [distance, damage] of [[0,"D_K"],[2,"D_K"],[2.01,"D_C"],[5,"D_C"],[5.01,"D_L"],[10,"D_L"],[10.01,null],[20,null]]) {
    assert.equal(buckshotProfile(distance).damageCode, damage);
  }
  for (const distance of [null, undefined, "", " ", -1, NaN, Infinity, 20.01]) assert.throws(() => buckshotProfile(distance));
  assert.ok(supportsBuckshot({ system: { weaponClass: "SHOTGUN", attackTypes: "S" } }));
  assert.ok(supportsBuckshot({ system: { attackTypes: "S;V" } }));
  assert.equal(supportsBuckshot({ system: { attackTypes: "SV" } }), false);
});

test("śrut: PS draśnięć, malejące lokacje z naturalnej kości, a nie po Umiejętności", () => {
  const hitDie = { naturalResult: 7, adjustedResult: 5, pointsDifference: 5, succeeded: true };
  const hits = buckshotHits({ distanceMeters: 2, hitDie });
  assert.deepEqual(hits.map(hit => hit.damageCode), ["D_K", "D_D", "D_D", "D_D", "D_D", "D_D"]);
  assert.deepEqual(hits.map(hit => hit.locationRoll), [7, 7, 6, 5, 4, 3]);
  assert.deepEqual(hits.map(hit => hit.location), ["torso", "torso", "leftArm", "leftArm", "rightArm", "rightArm"]);
  assert.equal(buckshotHits({ distanceMeters: 20, hitDie }).length, 5);
  assert.equal(buckshotHits({ distanceMeters: 2, hitDie: { ...hitDie, succeeded: false } }).length, 0);
  assert.equal(buckshotHits({ distanceMeters: 2, hitDie: { ...hitDie, naturalResult: 20 } }).length, 0);
});

test("śrut: 0 PS to sama rana główna do 10 m; powyżej 10 m brak ran", () => {
  const hitDie = { naturalResult: 10, pointsDifference: 0, succeeded: true };
  assert.equal(buckshotHits({ distanceMeters: 10, hitDie }).length, 1);
  assert.equal(buckshotHits({ distanceMeters: 10.01, hitDie }).length, 0);
});

test("śrut: lokacja wybrana dotyczy rany głównej; draśnięcia poza tabelą czekają na MG", () => {
  const hits = buckshotHits({ distanceMeters: 2, calledLocation: "leftLeg",
    hitDie: { naturalResult: 2, pointsDifference: 4, succeeded: true } });
  assert.deepEqual(hits.map(hit => hit.location), ["leftLeg", "head", "head", null, null]);
});

test("śrut: wyłączenie zasięgu nie pomija odległości dla obrażeń; breneka ma zwykłe zasady", async () => {
  const f = await setup();
  const context = { weapon: f.gun, skillLevel: 1, woundPenalty: 0, armorPenalty: 0, testModifierPercent: 0 };
  for (const distance of [null, 21]) assert.ok(evaluateShotConfiguration(config(distance), context).blockers.length);
  assert.equal(evaluateShotConfiguration(config(5), context).buckshot.damageCode, "D_C");
  assert.equal(evaluateShotConfiguration(config(null, { ammunitionKind: "projectile" }), context).blockers.length, 0);
  assert.ok(evaluateShotConfiguration(config(5), { ...context, burst: true }).blockers.length);
  f.gun.system.weaponClass = "PISTOL";
  assert.ok(evaluateShotConfiguration(config(5), context).blockers.length);
});

test("śrut: pojedynczy nabój, osobne rany i testy bólu, PP zawsze 0", async () => {
  const f = await setup();
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(f.a.actor.items.length, 4);
  assert.deepEqual(f.a.actor.items.map(item => item.system.injuryType), ["critical", "abrasion", "abrasion", "abrasion"]);
  assert.equal(f.rolls(), 4); // Jeden strzał, trzy testy bólu (rana K bez testu).
  assert.ok(f.action().buckshot.hits.every(hit => hit.damage.armorPenetration === 0));
  assert.match(f.messages.at(-1).content, /3 PS/);
  assert.equal(f.action().resolved, true);
  assert.equal(await resolveSingleShot(f.actor), false);
});

test("śrut: progi dystansu działają w pełnym rozliczeniu strzału", async () => {
  for (const [distance, type] of [[2,"critical"],[5,"serious"],[10,"light"],[20,null]]) {
    const f = await setup({ distance, natural: 10 });
    assert.equal(await resolveSingleShot(f.actor), true);
    assert.equal(f.gun.system.currentAmmunition, 3);
    assert.equal(f.a.actor.items.length, type ? 1 : 0);
    if (type) assert.equal(f.a.actor.items[0].system.injuryType, type);
  }
});

test("śrut: 20 i pudło nie tworzą ran; zacięcie nie zużywa naboju", async () => {
  for (const [natural, reliability, ammoAfter] of [[11,20,3],[20,20,4],[20,18,4]]) {
    const f = await setup({ natural }); f.gun.system.misfireRoll = reliability;
    assert.equal(await resolveSingleShot(f.actor), true);
    assert.equal(f.a.actor.items.length, 0); assert.equal(f.gun.system.currentAmmunition, ammoAfter);
    assert.equal(f.action().resolved, true);
  }
});

test("niezawodność: naturalna 20 zawsze zacina; pozostałe wyniki wymagają przekroczenia progu", () => {
  for (const [naturalResults, reliabilityThreshold, expected] of [
    [[20],20,true], [[20,7],20,true], [[19],19,false], [[19],18,true], [[18],20,false]
  ]) {
    const result = calculateRangedShotResult({ dexterity: 15, naturalResults, reliabilityThreshold,
      difficultyPercentage: 0, skillLevel: 3, spentSkillPointsByDie: naturalResults.map(() => 3) });
    assert.equal(result.requiresJamRoll, expected);
  }
  assert.match(describeJamCheck([20],20), /Naturalna 20/);
  assert.doesNotMatch(describeJamCheck([20],20), /20 > 20|brak zacięcia/);
});

test("Obrzyn i Dwururka: naturalna 20, widoczny rzut rodzaju zacięcia, brak ran i zużycia naboju", async () => {
  for (const [name, severity, jamState] of [["Obrzyn",5,"minor"],["Dwururka",15,"serious"],["Obrzyn",20,"critical"]]) {
    const f = await setup({ natural: 20 }); f.gun.name = name;
    const Roll = foundry.dice.Roll; let rolls = 0;
    foundry.dice.Roll = class extends Roll { async evaluate() {
      rolls++; this.dice = [{ results: [{ result: rolls === 1 ? 20 : severity }] }]; return this;
    } };
    assert.equal(await resolveSingleShot(f.actor), true);
    assert.equal(f.gun.system.jamState, jamState);
    assert.equal(f.gun.system.jamSeverityRoll, severity);
    assert.equal(f.gun.system.currentAmmunition, 4);
    assert.equal(f.a.actor.items.length, 0); assert.equal(rolls, 2);
    const attack = f.messages.find(message => message.flavor?.includes("Strzał śrutem:"));
    assert.match(attack.flavor, /Naturalna 20/); assert.doesNotMatch(attack.flavor, /Pudło\./);
    assert.equal(f.messages.filter(message => message.flavor?.includes(`<strong>Zacięcie: ${name}`)).length, 1);
    assert.equal(await resolveSingleShot(f.actor), false); assert.equal(rolls, 2);
  }
});

test("śrut: wznowienie po błędzie zapisu stanu broni nie losuje ponownie rodzaju zacięcia", async () => {
  const f = await setup({ natural: 20 });
  const Roll = foundry.dice.Roll;
  foundry.dice.Roll = class extends Roll {
    toJSON() { return { formula: this.formula, dice: this.dice, total: this.total }; }
    static fromData(data) { return Object.assign(new this(data.formula), data); }
  };
  const update = f.gun.update; let fail = true;
  f.gun.update = async function(data) { if (fail) { fail = false; throw new Error("błąd zapisu"); } return update.call(this, data); };
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.action().buckshot.jam.result, 5); assert.equal(f.rolls(), 2);
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.rolls(), 2); assert.equal(f.gun.system.currentAmmunition, 4);
  assert.equal(f.gun.system.jamState, "minor");
  assert.equal(f.messages.filter(message => message.flavor?.includes("<strong>Zacięcie:")).length, 1);
});

test("śrut: wznowienie po zamknięciu bólu nie powtarza naboju, rzutu ani wcześniejszej rany", async () => {
  const f = await setup(); f.reply(config(), { die0Points: 0 }, null);
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.a.actor.items.length, 1); assert.equal(f.gun.system.currentAmmunition, 3);
  assert.match(prepareActorCombatStatus(f.actor).action.resolveShotLabel, /Dokończ/);
  assert.equal(await interruptSegmentAction(f.actor), false);
  assert.equal(await cancelCurrentSegmentActionDeclaration(f.actor), false);
  assert.equal(await configureCurrentAiming(f.actor, { weaponId: "gun", targetTokenId: "b" }), false);
  await advanceSegmentTurn(f.combat);
  assert.equal(f.combat.flags.combatSegment, 1);
  f.reply({}, {}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.rolls(), 4); assert.equal(f.gun.system.currentAmmunition, 3); assert.equal(f.a.actor.items.length, 4);
});

test("śrut: pancerz rozliczany osobno; ponowna próba zapisu nie powiela rany ani zużycia", async () => {
  const f = await setup({ natural: 8 });
  const armor = { ...f.gun, id: "armor", type: "armor", flags: {},
    system: { equipped: true, torso: { protected: true, currentDurability: 4, reduction: 4, coverageChance: 100 } } };
  f.a.actor.items.push(armor);
  const save = armor.update; let fail = true;
  armor.update = async function(data) { await save.call(this, data); if (fail) { fail = false; throw new Error("utracona odpowiedź zapisu"); } };
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(armor.system.torso.currentDurability, 1);
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(armor.system.torso.currentDurability, 1);
  assert.ok(f.action().buckshot.hits.every(hit => hit.damage.prevented));
  assert.equal(f.a.actor.items.filter(item => item.type === "injury").length, 0);
  assert.equal(f.rolls(), 1); assert.equal(f.gun.system.currentAmmunition, 3);
});

test("śrut: nieprzytomny cel dostaje rany i testy bólu; strzelec kończy tylko oddany strzał", async () => {
  const f = await setup(); f.a.actor.statuses = new Set(["unconscious"]);
  f.reply(config(), { die0Points: 0 }, null);
  assert.equal(await resolveSingleShot(f.actor), false);
  f.actor.statuses = new Set(["unconscious"]);
  await interruptUnconsciousActions(f.combat);
  assert.ok(!f.action().resolved);
  assert.equal(prepareActorCombatStatus(f.actor).action.canResolveShot, true);
  f.reply({}, {}, {}); assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.a.actor.items.length, 4); assert.equal(f.rolls(), 4);
  assert.equal(prepareActorCombatStatus(f.actor).canDeclareAction, false);
});

test("śrut: broń po strzale wymaga cyklu; obrażenia można wznowić także bez tokenu celu", async () => {
  const f = await setup({ ammo: 1 }); f.gun.system.requiresCycling = true;
  f.reply(config(), { die0Points: 0 }, null);
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.gun.system.needsCycling, true); assert.equal(f.gun.system.currentAmmunition, 0);
  canvas.tokens.placeables = [];
  f.reply({}, {}, {}); assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.a.actor.items.length, 4); assert.equal(f.gun.system.currentAmmunition, 0);
});

test("śrut: lokacja spoza tabeli wymaga decyzji i można wznowić jej wybór", async () => {
  const f = await setup({ natural: 2, dexterity: 5, distance: 20 });
  f.reply(config(20), { die0Points: 0 }, {}, {}, null);
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(f.a.actor.items.length, 2); assert.equal(f.dialogs.at(-1).modal, false);
  assert.equal(f.action().buckshot.hits[2].location, null);
  f.reply({ location: "torso" }, {}); assert.equal(await resolveSingleShot(f.actor), true);
  assert.deepEqual(f.a.actor.items.map(item => item.system.location), ["head", "head", "torso"]);
  assert.deepEqual(f.a.actor.items.map(item => item.system.injuryType), ["light", "light", "abrasion"]);
});

test("śrut: celowanie wybiera jedną kość zarówno dla PS, jak i lokacji", async () => {
  const f = await setup({ distance: 20 }); f.action().aimingBonusDice = 1;
  let attackRolls = 0;
  const Roll = foundry.dice.Roll;
  foundry.dice.Roll = class extends Roll { async evaluate() {
    if (this.formula === "2d20") { attackRolls++; this.dice = [{ results: [{ result: 7 }, { result: 9 }] }]; return this; }
    return super.evaluate();
  } };
  f.reply(config(20), { die0Points: 0, die1Points: 0 }, { dieIndex: 1 }, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(attackRolls, 1); assert.equal(f.action().buckshot.hitDie.naturalResult, 9);
  assert.equal(f.a.actor.items.length, 1); assert.equal(f.gun.system.currentAmmunition, 3);
});

test("śrut: brak uprawnień do celu pozwala MG wznowić bez nowego strzału", async () => {
  const f = await setup(); f.a.actor.isOwner = false;
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 3);
  f.a.actor.isOwner = true; f.reply({}, {}, {});
  assert.equal(await resolveSingleShot(f.actor), true); assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(f.a.actor.items.length, 4);
});

test("śrut: zmiana stanu podczas testu, błędny dystans i anulowanie nie zużywają naboju", async () => {
  for (const change of [f => { f.actor.statuses = new Set(["unconscious"]); }, f => { f.gun.system.safetyOn = true; }]) {
    const f = await setup(); let calls = 0;
    foundry.applications.api.DialogV2.input = async () => { calls++; if (calls === 1) return config(); change(f); return { die0Points: 0 }; };
    assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 4);
    assert.equal(f.a.actor.items.length, 0);
  }
  for (const answer of [null, config(null), config(21)]) {
    const f = await setup(); f.reply(answer);
    assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.rolls(), 0); assert.equal(f.gun.system.currentAmmunition, 4);
  }
});

test("śrut: podwójne kliknięcie wykonuje tylko jeden strzał", async () => {
  const f = await setup();
  assert.deepEqual(await Promise.all([resolveSingleShot(f.actor), resolveSingleShot(f.actor)]), [true, false]);
  assert.equal(f.gun.system.currentAmmunition, 3); assert.equal(f.a.actor.items.length, 4);
});

test("śrut: Strzel z karty prowadzi do nieblokującego wyboru śrutu lub breneki", async () => {
  const f = await setup(); delete f.combatant.flags.neuroshima.segmentAction;
  f.reply({ shotType: "shot", targetTokenId: "a" }, config(), { die0Points: 0 }, {}, {}, {});
  assert.equal(await startWeaponShot(f.actor, "gun"), true);
  const dialog = f.dialogs.find(dialog => dialog.window.title.startsWith("Strzał:"));
  assert.equal(dialog.modal, false); assert.match(dialog.content, /value="buckshot"/); assert.match(dialog.content, /breneka/);
  assert.ok(f.dialogs.every(dialog => dialog.window.minimizable === true));
  assert.equal(f.action().resolved, true); assert.equal(f.gun.system.currentAmmunition, 3);
});
