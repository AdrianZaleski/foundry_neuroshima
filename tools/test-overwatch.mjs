import assert from "node:assert/strict";
import { test } from "node:test";
import { fireFixture } from "./fire-control-test-fixture.mjs";
import { prepareOverwatch, activateOverwatch, useOverwatch, endOverwatch, overwatchAction, initializeOverwatch } from "../scripts/combat/overwatch-interface.mjs";
import { getWatch, getReaction, watchSegments, inWatchSector, saveShotAction, overwatchCardContext } from "../scripts/combat/overwatch.mjs";
import { advanceSegmentTurn, advanceSegmentRound, rewindSegmentTurn, rewindSegmentRound, declareSegmentAction, prepareActorCombatStatus } from "../scripts/combat/segments.mjs";
import { resolveSingleShot } from "../scripts/combat/ranged-shot.mjs";
import { assertCombatAction } from "../scripts/combat/action-access.mjs";

async function setup({ angle = 45, spotted = true, natural = 19, buckshot = false, activate = true } = {}) {
  const f = await fireFixture({ natural, ammo: 4 });
  delete f.combatant.flags.neuroshima.segmentAction;
  Object.assign(f.actor.system.attributes, { percepcja: { base: 14 } });
  Object.assign(f.actor.system.skills, { pistolety: { base: 1 }, karabiny: { base: 1 }, wypatrywanie: { base: 1 } });
  f.actor.type = "character";
  if (buckshot) Object.assign(f.gun.system, { weaponClass: "SHOTGUN", attackTypes: "S" });
  const source = { id: "source", actor: f.actor, center: { x: 0, y: 0 } };
  f.combatant.token = { object: source };
  f.actor.getActiveTokens = () => [source];
  f.a.center = { x: 120, y: 0 }; f.b.center = { x: -120, y: 0 };
  canvas.tokens.placeables.unshift(source);
  canvas.scene = { id: "scene", grid: { size: 100, distance: 5, units: "m" } };
  f.reply({ weaponId: "gun", angle, direction: 0 });
  assert.equal(await prepareOverwatch(f.actor), true);
  foundry.documents.ChatMessage.getWhisperRecipients = () => [{ id: "gm" }];
  // A different participant is currently acting. Reactions must leave their action and the clock alone.
  const other = { id: "other", actor: f.b.actor, getFlag: () => null };
  f.combat.combatant = other;
  f.combat.combatants.push(other); f.combat.turns.push(other);
  if (activate) {
    f.reply({ targetTokenId: "a", alreadySeen: spotted });
    assert.equal(await activateOverwatch(f.actor), true);
  }
  const conditions = { skillKey: buckshot ? "karabiny" : "pistolety", includeRange: false,
    distanceMeters: 6, ammunitionKind: buckshot ? "buckshot" : "projectile" };
  return { ...f, source, other, conditions };
}

test("sektory 45/90: budżet, granice i kierunek przez 0°", () => {
  assert.equal(watchSegments(45), 2); assert.equal(watchSegments(90), 1); assert.equal(watchSegments(60), 0);
  const watch = { origin: { x: 0, y: 0 }, angle: 45, direction: 0 };
  const point = angle => ({ x: 100*Math.cos(angle*Math.PI/180), y: 100*Math.sin(angle*Math.PI/180) });
  for (const angle of [-22.5, 0, 22.5, 350]) assert.equal(inWatchSector(watch, point(angle)), true);
  for (const angle of [-22.6, 22.6, 180]) assert.equal(inWatchSector(watch, point(angle)), false);
  assert.equal(inWatchSector(watch, { x: 0, y: 0 }), false);
  assert.equal(inWatchSector({ ...watch, angle: 90 }, point(44)), true);
});

test("MG przygotowuje sektor; anulowanie i niegotowa broń nie zmieniają zapisu", async () => {
  const f = await setup({ activate: false }); const before = structuredClone(getWatch(f.actor));
  f.reply(null); assert.equal(await prepareOverwatch(f.actor), false);
  assert.deepEqual(getWatch(f.actor), before);
  f.gun.system.safetyOn = true;
  assert.equal(await activateOverwatch(f.actor), false);
  game.user.isGM = false;
  assert.equal(await overwatchAction(f.actor, "prepare"), false);
  assert.equal(await overwatchAction(f.actor, "end"), false);
  assert.deepEqual(getWatch(f.actor), before);
  assert.ok(f.dialogs.every(dialog => !dialog.modal && dialog.window.minimizable));
});

test("cel spoza sektora nie może uruchomić reakcji", async () => {
  const f = await setup({ activate: false });
  f.reply({ targetTokenId: "b", alreadySeen: true });
  assert.equal(await activateOverwatch(f.actor), false);
  assert.equal(getReaction(), null); assert.ok(getWatch(f.actor));
});

test("ustawienia alertów: limit odległości, wyłączenie i błędna wartość bez nadpisania czuwania", async () => {
  const f = await setup({ activate: false });
  f.reply({ weaponId: "gun", angle: 90, direction: 0, alertsEnabled: true, alertRangeMeters: "12,5", alertAllies: true });
  assert.equal(await prepareOverwatch(f.actor), true);
  assert.equal(getWatch(f.actor).alertRangeMeters, 12.5);
  assert.equal(getWatch(f.actor).alertsEnabled, true); assert.equal(getWatch(f.actor).alertAllies, true);
  const before = structuredClone(getWatch(f.actor));
  f.reply({ weaponId: "gun", angle: 90, direction: 0, alertRangeMeters: "-5" });
  assert.equal(await prepareOverwatch(f.actor), false); assert.deepEqual(getWatch(f.actor), before);
  f.reply({ weaponId: "gun", angle: 90, direction: 0, alertsEnabled: false, alertRangeMeters: "" });
  assert.equal(await prepareOverwatch(f.actor), true);
  assert.equal(getWatch(f.actor).alertsEnabled, false); assert.equal(getWatch(f.actor).alertRangeMeters, null);
});

test("reakcja blokuje normalne akcje i zegar; zakończenie przywraca tę samą kolejkę", async () => {
  const f = await setup();
  assert.equal(prepareActorCombatStatus(f.actor).canDeclareAction, false);
  assert.equal(await declareSegmentAction(f.actor, "Strzał", 1), false);
  assert.throws(() => assertCombatAction(f.actor), /Trwa przygotowany/);
  for (const advance of [advanceSegmentTurn, advanceSegmentRound, rewindSegmentTurn, rewindSegmentRound]) await advance(f.combat);
  assert.equal(f.combat.round, 1); assert.equal(f.combat.flags.combatSegment, 1); assert.equal(f.combat.combatant, f.other);
  assert.equal(await endOverwatch(f.actor), true); assert.equal(getReaction(), null);
  assert.equal(f.combat.combatant, f.other); assert.doesNotThrow(() => assertCombatAction(f.actor));
});

test("45°: dwa zwykłe strzały poza kolejką; każdy kosztuje segment i nabój", async () => {
  const f = await setup();
  f.reply({ mode: "shot" }, f.conditions, { die0Points: 0 });
  assert.equal(await useOverwatch(f.actor), true);
  assert.equal(getReaction().remaining, 1); assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(f.action(), undefined); assert.equal(f.combat.combatant, f.other);
  assert.equal(await resolveSingleShot(f.actor), false);
  assert.equal(getReaction().remaining, 1);
  // A miss on the second attack avoids the injury dialogs.
  f.actor.system.attributes.zrecznosc.base = 1;
  f.reply({ mode: "shot" }, f.conditions, { die0Points: 0 });
  assert.equal(await useOverwatch(f.actor), true);
  assert.equal(getReaction().remaining, 0); assert.equal(f.gun.system.currentAmmunition, 2);
  assert.equal(await useOverwatch(f.actor), false);
  assert.equal(f.rolls(), 2);
});

test("45°: celowany strzał zużywa oba segmenty, jeden nabój i rzuca 2k20", async () => {
  const f = await setup(); const formulas = [];
  const Roll = foundry.dice.Roll;
  foundry.dice.Roll = class extends Roll { constructor(formula) { super(formula); formulas.push(formula); } };
  f.reply({ mode: "aimingOne" }, f.conditions, { die0Points: 0, die1Points: 0 });
  assert.equal(await useOverwatch(f.actor), true);
  assert.deepEqual(formulas, ["2d20"]); assert.equal(getReaction().remaining, 0);
  assert.equal(f.gun.system.currentAmmunition, 3);
  await saveShotAction(f.combatant, getReaction().action);
  assert.equal(getReaction().remaining, 0);
});

test("90°: nie pozwala na celowanie za dwa segmenty", async () => {
  const f = await setup({ angle: 90 });
  f.reply({ mode: "aimingOne" }); assert.equal(await useOverwatch(f.actor), false);
  assert.equal(getReaction().remaining, 1); assert.equal(f.rolls(), 0);
  f.reply({ mode: "shot" }, f.conditions, { die0Points: 0 });
  assert.equal(await useOverwatch(f.actor), true); assert.equal(getReaction().remaining, 0);
});

test("Wypatrywanie: anulowanie bez kosztu, sukces kosztuje segment, później można strzelić", async () => {
  const f = await setup({ spotted: false, natural: 8 });
  f.reply(null); assert.equal(await useOverwatch(f.actor), false); assert.equal(getReaction().remaining, 2);
  f.reply({ difficultyIndex: 1 });
  assert.equal(await useOverwatch(f.actor), true);
  assert.equal(getReaction().spotted, true); assert.equal(getReaction().remaining, 1);
  assert.deepEqual(f.messages.at(-1).whisper, ["gm"]);
  f.actor.system.attributes.zrecznosc.base = 1;
  f.reply({ mode: "shot" }, f.conditions, { die0Points: 0 });
  assert.equal(await useOverwatch(f.actor), true); assert.equal(getReaction().remaining, 0);
});

test("90°: próba Wypatrywania wyczerpuje reakcję, nie daje darmowego strzału", async () => {
  const f = await setup({ angle: 90, spotted: false, natural: 19 });
  f.reply({ difficultyIndex: 1 }); assert.equal(await useOverwatch(f.actor), true);
  assert.equal(getReaction().spotted, false); assert.equal(getReaction().remaining, 0);
  assert.equal(await useOverwatch(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 4);
});

test("zamknięcie warunków i podwójne kliknięcie nie powielają strzału", async () => {
  const f = await setup();
  f.reply({ mode: "shot" }, null); assert.equal(await overwatchAction(f.actor, "use"), false);
  assert.equal(getReaction().remaining, 2); assert.equal(f.gun.system.currentAmmunition, 4);
  f.reply(f.conditions, { die0Points: 0 });
  assert.deepEqual(await Promise.all([overwatchAction(f.actor, "use"), overwatchAction(f.actor, "use")]), [true, false]);
  assert.equal(getReaction().remaining, 1); assert.equal(f.gun.system.currentAmmunition, 3);
});

test("naturalna 20 zacina broń, zużywa segment, pozostawia nabój", async () => {
  const f = await setup({ natural: 20 });
  f.reply({ mode: "shot" }, f.conditions);
  assert.equal(await useOverwatch(f.actor), true);
  assert.equal(f.gun.system.jamState, "minor"); assert.equal(f.gun.system.currentAmmunition, 4);
  assert.equal(getReaction().remaining, 1); assert.equal(f.rolls(), 2);
  assert.equal(await useOverwatch(f.actor), false);
});

test("zmiana stanu podczas okna nie zużywa segmentów ani amunicji", async () => {
  for (const change of [f => f.actor.statuses = new Set(["unconscious"]), f => f.source.center.x = 10,
    f => f.a.center.x = -120, f => f.gun.system.safetyOn = true]) {
    const f = await setup(); let count = 0;
    foundry.applications.api.DialogV2.input = async () => {
      count++; if (count === 1) return { mode: "shot" };
      change(f); return f.conditions;
    };
    assert.equal(await useOverwatch(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 4);
    assert.equal(getReaction().remaining, 2);
  }
});

test("śrut w reakcji: wznowienie obrażeń po utracie przytomności bez ponownego naboju", async () => {
  const f = await setup({ buckshot: true, natural: 8 });
  f.reply({ mode: "shot" }, f.conditions, { die0Points: 0 }, null);
  assert.equal(await useOverwatch(f.actor), false);
  assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(await endOverwatch(f.actor), false);
  f.actor.statuses = new Set(["unconscious"]);
  f.reply(...Array(8).fill({}));
  assert.equal(await useOverwatch(f.actor), true);
  assert.equal(getReaction().remaining, 1); assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(f.a.actor.items.filter(i => i.type === "injury").length, 3);
  assert.equal(await endOverwatch(f.actor), true);
});

test("gracz nie rozliczy reakcji MG nawet bezpośrednio przez przycisk strzału", async () => {
  const f = await setup(); f.reply({ mode: "shot" }, null); await useOverwatch(f.actor);
  game.user.isGM = false;
  f.reply(f.conditions, { die0Points: 0 });
  assert.equal(await resolveSingleShot(f.actor), false); assert.equal(f.gun.system.currentAmmunition, 4);
  assert.equal(overwatchCardContext(f.actor).isGM, false);
});

test("haki: start walki zachowuje czuwanie, ruch kasuje je trwale; zmiana w reakcji nie odzyskuje budżetu", async () => {
  const f = await setup({ activate: false }); const hooks = {};
  globalThis.Hooks = { on: (name, callback) => hooks[name] = callback };
  initializeOverwatch();
  await hooks.updateCombatant(f.combatant, { flags: { neuroshima: { segmentAction: new foundry.data.operators.ForcedDeletion() } } });
  assert.ok(getWatch(f.actor));
  await hooks.updateToken({ id: "different", actor: f.actor }, { x: 10 }); assert.ok(getWatch(f.actor));
  await hooks.updateToken(f.source, { x: 10 }); assert.equal(getWatch(f.actor), null);
  const g = await setup();
  await hooks.updateToken(g.source, { x: 10 }); assert.equal(getReaction().invalidated, true);
  assert.equal(await useOverwatch(g.actor), false); assert.equal(getReaction().remaining, 2);
  delete globalThis.Hooks;
});
