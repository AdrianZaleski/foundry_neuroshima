import assert from "node:assert/strict";
import { test } from "node:test";
import { fireFixture } from "./fire-control-test-fixture.mjs";
import { burstSegmentPlan, supportsBurstMode } from "../scripts/combat/burst-fire.mjs";
import { resolveSingleShot, startWeaponShot, configureAiming } from "../scripts/combat/ranged-shot.mjs";
import { selectSegmentAction, advanceSegmentTurn } from "../scripts/combat/segments.mjs";

const setup = overrides => fireFixture({ mode: "burstThree", attackTypes: "S,B", rate: 0, natural: 7, ammo: 10, ...overrides });

test("B to stałe 3 pociski niezależnie od szybkostrzelności A, ograniczone magazynkiem", () => {
  for (const rate of [0, 1, 9, undefined]) {
    assert.deepEqual(burstSegmentPlan("burstThree", rate, 10), [3]);
    assert.deepEqual(burstSegmentPlan("burstThree", rate, 2), [2]);
    assert.deepEqual(burstSegmentPlan("burstThree", rate, 0), [0]);
  }
  assert.equal(supportsBurstMode({ system: { attackTypes: "S;B" } }, "burstThree"), true);
  assert.equal(supportsBurstMode({ system: { attackTypes: "S,A", fireRate: 3 } }, "burstThree"), false);
  assert.equal(supportsBurstMode({ system: { attackTypes: "S,B", fireRate: 3 } }, "burstShort"), false);
  assert.equal(supportsBurstMode({ system: { attackTypes: "BURST" } }, "burstThree"), false);
});

test("B: jeden segment, jeden rzut, trzy osobne trafienia i brak panelu korekty", async () => {
  const f = await setup(); assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.gun.system.currentAmmunition, 7); assert.equal(f.rolls(), 1);
  assert.equal(f.action().resolved, true); assert.equal(f.action().endsAtTick, 1);
  assert.equal(f.action().burst.fireControl, undefined); assert.equal(f.a.actor.items.length, 3);
  assert.deepEqual(f.action().burst.segment.hits.map(hit => hit.locationRoll), [7, 8, 9]);
  assert.doesNotMatch(f.dialogs[0].content, /name="fireControlEnabled"/);
  await advanceSegmentTurn(f.combat); assert.equal(f.gun.system.currentAmmunition, 7);
  assert.equal(await resolveSingleShot(f.actor), false);
});

test("B: sukces na styk daje jeden pocisk, chybienie zużywa całą serię", async () => {
  for (const [natural, hits] of [[10, 1], [11, 0]]) {
    const f = await setup({ natural }); assert.equal(await resolveSingleShot(f.actor), true);
    assert.equal(f.a.actor.items.length, hits); assert.equal(f.gun.system.currentAmmunition, 7);
  }
});

test("B: ostatni jeden lub dwa naboje dają tylko tyle trafień i zerowy magazynek", async () => {
  for (const ammo of [1, 2]) {
    const f = await setup({ ammo }); assert.equal(await resolveSingleShot(f.actor), true);
    assert.equal(f.gun.system.currentAmmunition, 0); assert.equal(f.a.actor.items.length, ammo);
    assert.equal(f.action().burst.totalFired, ammo);
  }
});

test("B: zacięcie nie pobiera nabojów, naturalna 20 nigdy nie trafia", async () => {
  const f = await setup({ natural: 20 }); f.gun.system.misfireRoll = 18;
  assert.equal(await resolveSingleShot(f.actor), true); assert.equal(f.gun.system.currentAmmunition, 10);
  assert.equal(f.gun.system.jamState, "minor"); assert.equal(f.a.actor.items.length, 0);
  assert.equal(f.action().resolved, true);
});

test("B: brak oznaczenia, pusta lub zabezpieczona broń oraz nieprzytomność blokują rzut", async () => {
  for (const change of [f => { f.gun.system.attackTypes = "S,A"; }, f => { f.gun.system.currentAmmunition = 0; },
    f => { f.gun.system.safetyOn = true; }, f => { f.actor.statuses = new Set(["unconscious"]); }]) {
    const f = await setup(); change(f); assert.equal(await resolveSingleShot(f.actor), false);
    assert.equal(f.rolls(), 0); assert.equal(f.a.actor.items.length, 0);
  }
});

test("B: zamknięcie testu bólu i wznowienie nie powtarza amunicji ani zapisanych ran", async () => {
  const f = await setup({ damage: "D_L" });
  f.reply({ skillKey: "bronMaszynowa" }, { die0Points: 0 }, null);
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 7);
  f.reply({}, {}, {}); assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.gun.system.currentAmmunition, 7); assert.equal(f.a.actor.items.length, 3);
  assert.equal(f.rolls(), 4);
});

test("B: anulowanie warunków i podwójne kliknięcie nie powielają rzutu", async () => {
  const f = await setup(); f.reply(null);
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.rolls(), 0);
  assert.equal(f.gun.system.currentAmmunition, 10);
  f.reply({ skillKey: "bronMaszynowa" }, { die0Points: 0 });
  assert.deepEqual(await Promise.all([resolveSingleShot(f.actor), resolveSingleShot(f.actor)]), [true, false]);
  assert.equal(f.rolls(), 1); assert.equal(f.gun.system.currentAmmunition, 7);
});

test("B: karta oferuje tylko zgodne tryby i faktyczny koszt, następnie wykonuje serię", async () => {
  const f = await setup({ ammo: 2 }); delete f.combatant.flags.neuroshima.segmentAction;
  f.reply(null); await startWeaponShot(f.actor, "gun");
  const menu = f.dialogs.at(-1);
  assert.match(menu.content, /Seria trzystrzałowa \(B\) — 1 seg., 2 nabojów/);
  assert.doesNotMatch(menu.content, /value="burstShort"/); assert.equal(menu.modal, false);
  f.reply({ shotType: "burstThree", targetTokenId: "a" }, { skillKey: "bronMaszynowa" }, { die0Points: 0 });
  assert.equal(await startWeaponShot(f.actor, "gun"), true);
  assert.equal(f.action().resolved, true); assert.equal(f.gun.system.currentAmmunition, 0);
});

test("B: lista akcji i wybór broni odróżniają B od A", async () => {
  const f = await setup(); delete f.combatant.flags.neuroshima.segmentAction;
  f.reply({ actionCode: "burstThree" }); assert.equal(await selectSegmentAction(f.actor), true);
  assert.match(f.dialogs.at(-1).content, /value="burstShort" disabled/);
  assert.doesNotMatch(f.dialogs.at(-1).content, /value="burstThree" disabled/);
  f.reply({ weaponId: "gun", targetTokenId: "a" }); assert.equal(await configureAiming(f.actor), true);
  assert.equal(f.action().aimingConfiguration.weaponId, "gun");
});

test("B: usunięcie trybu w czasie wyboru strzału odrzuca nieaktualną deklarację", async () => {
  const f = await setup(); delete f.combatant.flags.neuroshima.segmentAction;
  foundry.applications.api.DialogV2.input = async () => {
    f.gun.system.attackTypes = "S,A"; return { shotType: "burstThree", targetTokenId: "a" };
  };
  assert.equal(await startWeaponShot(f.actor, "gun"), false); assert.equal(f.action(), undefined);
  assert.equal(f.rolls(), 0); assert.equal(f.gun.system.currentAmmunition, 10);
});
