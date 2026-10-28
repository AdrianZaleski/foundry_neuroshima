import assert from "node:assert/strict";
import { test } from "node:test";
import { ammunitionStock, magazineError, weaponAmmunitionUpdateError, initializeWeaponAmmunitionGuard } from "../scripts/combat/ammunition-stock.mjs";
import { weaponHandlingState, usableFirearms } from "../scripts/combat/weapon-handling-state.mjs";
import { prepareWeaponGuidance } from "../scripts/sheets/weapon-guidance.mjs";
import { fixture } from "./burst-test-fixture.mjs";
import { fireFixture } from "./fire-control-test-fixture.mjs";
import { startWeaponShot } from "../scripts/combat/ranged-shot.mjs";
import { advanceSegmentTurn } from "../scripts/combat/segments.mjs";
import { requestWeaponHandling } from "../scripts/combat/weapon-handling.mjs";

test("magazynek: odrzucenie 15/2, ujemnych i ułamkowych wartości; dopuszczalne 0/0 i 2/2", () => {
  for (const [currentAmmunition, magazineCapacity] of [[15,2],[-1,2],[1.5,2],[1,0],[0,-2]]) {
    assert.ok(magazineError({ currentAmmunition, magazineCapacity }));
  }
  assert.equal(magazineError({ currentAmmunition: 0, magazineCapacity: 0 }), "");
  assert.equal(magazineError({ currentAmmunition: 2, magazineCapacity: 2 }), "");
});

test("zapas to suma zgodnej amunicji, bez nabojów w broni, innych rodzin i pozycji kompendium", () => {
  const f = fixture(); f.ammo.system.quantity = 15;
  f.actor.items.push({ type: "ammunition", system: { ammunitionSymbol: " 9mm ", quantity: 4 } },
    { type: "ammunition", system: { ammunitionSymbol: "12 gauge", quantity: 50 } },
    { type: "weapon", system: { ammunitionCode: "9mm", currentAmmunition: 10 } });
  assert.equal(ammunitionStock(f.actor, f.gun), 19);
  assert.equal(ammunitionStock(null, f.gun), 0);
  f.gun.system.ammunitionCode = "";
  assert.equal(ammunitionStock(f.actor, f.gun), 0);
});

test("zapis: walidacja zmian płaskich i zagnieżdżonych, zmniejszenia pojemności i naprawy starszych danych", () => {
  const f = fixture(); Object.assign(f.gun.system, { currentAmmunition: 2, magazineCapacity: 2 });
  for (const update of [{ "system.currentAmmunition": 15 }, { system: { currentAmmunition: 15 } }, { "system.magazineCapacity": 1 }]) {
    assert.ok(weaponAmmunitionUpdateError(f.gun, update));
  }
  assert.equal(weaponAmmunitionUpdateError(f.gun, { system: { currentAmmunition: 1, magazineCapacity: 1 } }), "");
  f.gun.system.currentAmmunition = 15;
  assert.equal(weaponAmmunitionUpdateError(f.gun, { name: "Obrzyn" }), "");
  assert.equal(weaponAmmunitionUpdateError(f.gun, { "system.currentAmmunition": 2 }), "");
  assert.equal(f.gun.system.currentAmmunition, 15); // Bez cichego usuwania/przenoszenia nadmiaru.
});

test("starsza broń z 15/2 jest widoczna, ale nie może strzelać; karta pokazuje powód i osobny zapas", () => {
  const f = fixture(); f.actor.system.hands.right = "gun";
  Object.assign(f.gun.system, { prepared: true, currentAmmunition: 15, magazineCapacity: 2 });
  assert.equal(weaponHandlingState(f.actor, f.gun).canShoot, false);
  assert.equal(usableFirearms(f.actor).length, 0);
  const guide = prepareWeaponGuidance(f.actor, f.gun, { canDeclareAction: true }, true);
  assert.equal(guide.disabled, true); assert.match(guide.unavailable, /15.*2/);
  assert.equal(guide.ammunitionReserve, 20);
});

test("walidacja dokumentów odrzuca utworzenie i aktualizację poza kartą, pozwala poprawić stary wpis", () => {
  const f = fixture(); const hooks = {};
  globalThis.Hooks = { on(name, handler) { hooks[name] = handler; } };
  initializeWeaponAmmunitionGuard();
  Object.assign(f.gun.system, { currentAmmunition: 15, magazineCapacity: 2 });
  assert.equal(hooks.preCreateItem(f.gun), false);
  assert.equal(hooks.preUpdateItem(f.gun, { "system.currentAmmunition": 14 }), false);
  assert.equal(hooks.preUpdateItem(f.gun, { "system.currentAmmunition": 2 }), undefined);
  assert.equal(hooks.preCreateItem(f.ammo), undefined);
  assert.equal(f.warnings.length, 2);
});

test("Obrzyn: dwa strzały opróżniają broń, trzeci jest blokowany; przeładowanie przenosi 2 z 15 nabojów", async () => {
  const f = await fireFixture({ natural: 18, ammo: 2 });
  Object.assign(f.gun.system, { weaponClass: "SHOTGUN", attackTypes: "S", magazineCapacity: 2 });
  f.actor.system.skills.karabiny = { base: 1 }; f.ammo.system.quantity = 15;
  const Roll = foundry.dice.Roll;
  foundry.dice.Roll = class extends Roll { async evaluate() {
    await super.evaluate(); this.dice[0].results.forEach(die => die.result = 18); return this;
  } };
  delete f.combatant.flags.neuroshima.segmentAction;
  for (const remaining of [1,0]) {
    f.reply({ shotType: "shot", targetTokenId: "a" },
      { skillKey: "karabiny", ammunitionKind: "buckshot", distanceMeters: 4 }, { die0Points: 0 });
    assert.equal(await startWeaponShot(f.actor, "gun"), true);
    assert.equal(f.gun.system.currentAmmunition, remaining);
    assert.equal(f.ammo.system.quantity, 15);
    await advanceSegmentTurn(f.combat);
  }
  const rolls = f.rolls();
  assert.equal(await startWeaponShot(f.actor, "gun"), false);
  assert.equal(f.rolls(), rolls);
  f.reply({ ammunitionId: "ammo", amount: 2 });
  assert.equal(await requestWeaponHandling(f.actor, "changeMagazine", "gun"), true);
  assert.equal(f.gun.system.currentAmmunition, 0); assert.equal(f.ammo.system.quantity, 15);
  await advanceSegmentTurn(f.combat); await advanceSegmentTurn(f.combat);
  assert.equal(f.gun.system.currentAmmunition, 2); assert.equal(f.ammo.system.quantity, 13);
  assert.equal(weaponHandlingState(f.actor, f.gun).canShoot, true);
});
