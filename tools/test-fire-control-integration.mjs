import assert from "node:assert/strict";
import { test } from "node:test";
import { fireFixture, portion } from "./fire-control-test-fixture.mjs";
import { resolveSingleShot } from "../scripts/combat/ranged-shot.mjs";
import { advanceSegmentTurn } from "../scripts/combat/segments.mjs";

test("korekta z podręcznika przez dwa segmenty: 12 nabojów, rany 7 i 11, jeden rzut", async () => {
  const f = await fireFixture(); f.plan(portion(4), portion(8));
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.gun.system.currentAmmunition, 8); assert.equal(f.a.actor.items.length, 0);
  await advanceSegmentTurn(f.combat);
  assert.equal(f.action().resolved, true); assert.equal(f.gun.system.currentAmmunition, 0);
  assert.deepEqual(f.action().burst.segment.hits.map(hit => hit.bullet), [7, 11]);
  assert.equal(f.a.actor.items.length, 2); assert.equal(f.b.actor.items.length, 0); assert.equal(f.rolls(), 1);
  assert.equal(f.action().burst.fireControl.correctedPoints, 3);
});

test("zamknięcie planu zachowuje rzut i punkty; nie zużywa amunicji", async () => {
  const f = await fireFixture(); f.plan(null);
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.rolls(), 1);
  assert.equal(f.gun.system.currentAmmunition, 12); assert.equal(f.a.actor.items.length, 0);
  f.plan(portion(4)); assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.rolls(), 1); assert.equal(f.gun.system.currentAmmunition, 8);
  assert.equal(f.combatant.getFlag("neuroshima", "combatSkillUsage").spentBySkill.bronMaszynowa, 0);
});

test("dwa cele w jednym segmencie: PP od MG, bez nowego rzutu, rany właściwych postaci", async () => {
  const f = await fireFixture({ natural: 7, rate: 6, ammo: 6 });
  f.reply({ skillKey: "bronMaszynowa", fireControlEnabled: true }, { die0Points: 0 }, { skillKey: "bronMaszynowa" });
  f.plan(portion(2, "a", { action: "add" }), portion(4, "b", { action: "conditions", transferPP: 1 }), portion(4, "b", { transferPP: 1 }));
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.rolls(), 1); assert.equal(f.a.actor.items.length, 2); assert.equal(f.b.actor.items.length, 1);
  const segment = f.action().burst.segment;
  assert.deepEqual(segment.hits.map(hit => hit.targetUuid), ["Actor.a", "Actor.a", "Actor.b"]);
  assert.equal(segment.portions[1].correctionBullets, 3); assert.equal(f.gun.system.currentAmmunition, 0);
  assert.match(f.messages.at(-1).content, /Cel B.*przeniesienie 1 PP/);
  assert.equal(f.dialogs.find(dialog => dialog.window.title.startsWith("Warunki celu:")).ok.label, "Zapisz warunki celu");
  assert.equal(f.dialogs.filter(dialog => dialog.window.title.startsWith("Kierowanie")).every(dialog => dialog.modal === false), true);
});

test("trudniejsze warunki nowego celu doliczają PP i są widoczne w zapisie", async () => {
  const f = await fireFixture({ natural: 7, rate: 6, ammo: 6 });
  f.reply({ skillKey: "bronMaszynowa", fireControlEnabled: true }, { die0Points: 0 }, { skillKey: "bronMaszynowa", targetPosture: "kneeling" });
  f.plan(portion(6, "b", { action: "conditions", transferPP: 1 }), portion(6, "b", { transferPP: 1 }));
  assert.equal(await resolveSingleShot(f.actor), true);
  const part = f.action().burst.segment.portions[0];
  assert.equal(part.totalDifficulty, 40); assert.ok(part.difficultyPP > 0); assert.equal(part.hits, 0);
  assert.equal(f.b.actor.items.length, 0); assert.equal(f.rolls(), 1);
});

test("cofnięcie odcinka nie zużywa limitu ani pocisków; pozostaje tylko końcowy plan", async () => {
  const f = await fireFixture();
  f.plan(portion(3, "a", { action: "add" }), { action: "undo" }, portion(4, "a", { correct: false }));
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.action().burst.fireControl.correctedPoints, 0); assert.equal(f.action().burst.segment.portions.length, 1);
  assert.equal(f.gun.system.currentAmmunition, 8);
});

test("utrata przytomności lub zmiana amunicji przy otwartym planie blokuje strzał", async () => {
  for (const change of [f => { f.actor.statuses = new Set(["unconscious"]); }, f => { f.gun.system.currentAmmunition = 9; }]) {
    const f = await fireFixture(); f.plan(() => { change(f); return portion(4); });
    assert.equal(await resolveSingleShot(f.actor), false);
    assert.equal(f.action().burst.totalFired, 0); assert.equal(f.a.actor.items.length, 0);
  }
});

test("wznowienie błędu zapisu zachowuje cel drugiej rany i nie pobiera amunicji ponownie", async () => {
  const f = await fireFixture({ natural: 7, rate: 2, ammo: 2 });
  f.reply({ skillKey: "bronMaszynowa", fireControlEnabled: true }, { die0Points: 0 }, { skillKey: "bronMaszynowa" });
  f.plan(portion(1, "a", { action: "add" }), portion(1, "b", { action: "conditions" }), portion(1, "b"));
  const original = f.b.actor.createEmbeddedDocuments; let fail = true;
  f.b.actor.createEmbeddedDocuments = async function (...args) { if (fail) { fail = false; throw new Error("brak połączenia"); } return original.apply(this, args); };
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.a.actor.items.length, 1); assert.equal(f.b.actor.items.length, 0);
  // Usunięcie tokenu nie usuwa aktora ani już zapisanej tożsamości trafienia.
  canvas.tokens.placeables = [];
  assert.equal(await resolveSingleShot(f.actor), true); assert.equal(f.a.actor.items.length, 1); assert.equal(f.b.actor.items.length, 1);
  assert.equal(f.gun.system.currentAmmunition, 0); assert.equal(f.rolls(), 1);
});

test("brak warunków lub błędny koszt nowego celu nie zatwierdza planu", async () => {
  const f = await fireFixture(); f.plan(portion(4, "b"), null);
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 12);
  assert.match(f.warnings.join(" "), /Warunki celu/);
});

test("pancerz nowego celu chroni tylko jego i zużywa się przy przypisanym trafieniu", async () => {
  const f = await fireFixture({ natural: 7, rate: 2, ammo: 2 });
  const armor = { ...f.gun, id: "armor", name: "Pancerz celu B", type: "armor", flags: {},
    system: { equipped: true, torso: { protected: true, currentDurability: 4, reduction: 4, coverageChance: 100 } } };
  f.b.actor.items.push(armor);
  f.reply({ skillKey: "bronMaszynowa", fireControlEnabled: true }, { die0Points: 0 }, { skillKey: "bronMaszynowa" });
  f.plan(portion(1, "a", { action: "add" }), portion(1, "b", { action: "conditions" }), portion(1, "b"));
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(f.a.actor.items.length, 1); assert.equal(f.b.actor.items.filter(item => item.type === "injury").length, 0);
  // Krytyczne obrażenia zwykłe zabierają 3 punkty Wytrzymałości (4 → 1).
  assert.equal(armor.system.torso.currentDurability, 1);
  assert.deepEqual(f.action().burst.segment.hits.map(hit => hit.damage.prevented), [false, true]);
});
