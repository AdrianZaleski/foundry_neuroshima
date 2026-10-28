import assert from "node:assert/strict";
import { test } from "node:test";
import { fireFixture } from "./fire-control-test-fixture.mjs";
import { collectBuckshotTargets } from "../scripts/combat/buckshot-targets.mjs";
import { createBuckshotArea } from "../scripts/combat/buckshot-area.mjs";
import { resolveBuckshot } from "../scripts/combat/buckshot-interface.mjs";
import { resolveSingleShot } from "../scripts/combat/ranged-shot.mjs";
import { evaluateShotConfiguration } from "../scripts/combat/shot-conditions-interface.mjs";

async function setup({ natural = 8, aDistance = 4, bDistance = 8, ...options } = {}) {
  const f = await fireFixture({ natural, ammo: 4, ...options });
  f.actor.system.skills.karabiny = { base: 1 };
  Object.assign(f.gun.system, { weaponClass: "SHOTGUN", attackTypes: "S", armorPenetration: 9 });
  f.combatant.flags.neuroshima.segmentAction = { ...f.action(), actionCode: "shot", name: "Strzał", duration: 1,
    endsAtTick: 1, aimingBonusDice: 0 };
  const source = { id: "source", actor: f.actor, center: { x: 0, y: 0 }, isVisible: true };
  for (const [token, distance] of [[f.a, aDistance], [f.b, bDistance]]) {
    Object.assign(token, { center: { x: distance * 20, y: 0 }, isVisible: true, document: { hidden: false } });
  }
  canvas.tokens.placeables.unshift(source);
  canvas.scene = { id: "scene", grid: { size: 100, distance: 5, units: "m" } };
  const area = { ...createBuckshotArea({ origin: source.center, direction: 0, grid: canvas.scene.grid }),
    sourceId: source.id, sceneId: canvas.scene.id };
  const configuration = { ...evaluateShotConfiguration({ skillKey: "karabiny", ammunitionKind: "buckshot", distanceMeters: aDistance },
    { weapon: f.gun, skillLevel: 1, woundPenalty: 0, armorPenalty: 0, testModifierPercent: 0 }),
    weapon: f.gun, skillKey: "karabiny", buckshotArea: area };
  f.reply({ die0Points: 0 }, ...Array(30).fill({}));
  foundry.documents.ChatMessage.getWhisperRecipients = () => [{ id: "gm" }];
  return { ...f, source, area, configuration, shoot: () => resolveBuckshot(f.actor, configuration, f.action()) };
}
const injuries = actor => actor.items.filter(item => item.type === "injury");

test("stożek: wspólny strzał, osobne rany i ból każdej postaci, tylko jeden nabój", async () => {
  const f = await setup();
  f.b.actor.statuses = new Set(["unconscious"]);
  assert.equal(await f.shoot(), true);
  assert.deepEqual(injuries(f.a.actor).map(item => item.system.injuryType), ["serious", "abrasion", "abrasion"]);
  assert.deepEqual(injuries(f.b.actor).map(item => item.system.injuryType), ["light", "abrasion", "abrasion"]);
  assert.equal(f.rolls(), 7); // Jeden atak + sześć testów bólu.
  assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(new Set(f.action().buckshot.hits.map(hit => hit.id)).size, 6);
  assert.match(f.messages.at(-1).content, /Cel A — 4 m.*Cel B — 8 m/s);
});

test("stożek: pancerz tylko jednej postaci nie chroni pozostałych; PP śrutu wynosi 0", async () => {
  const f = await setup();
  f.a.actor.items.push({ ...f.gun, id: "armor", type: "armor", flags: {},
    system: { equipped: true, torso: { protected: true, currentDurability: 4, reduction: 4, coverageChance: 100 } } });
  assert.equal(await f.shoot(), true);
  assert.equal(injuries(f.a.actor).length, 0);
  assert.equal(injuries(f.b.actor).length, 3);
  assert.ok(f.action().buckshot.hits.every(hit => hit.damage.armorPenetration === 0));
});

test("stożek: cel główny poza stożkiem nie dostaje ran; wybór lokacji nie przechodzi na inne cele", async () => {
  const f = await setup(); f.a.center.x = -80;
  f.configuration.conditions.calledLocation = "leftLeg";
  assert.equal(await f.shoot(), true);
  assert.equal(injuries(f.a.actor).length, 0);
  assert.equal(injuries(f.b.actor).length, 3);
  assert.ok(injuries(f.b.actor).every(item => item.system.location === "torso"));
});

test("stożek: odznaczenie przez MG wyłącza cel, gracz nie może wykluczyć celów", async () => {
  for (const isGM of [true, false]) {
    const f = await setup(); game.user.isGM = isGM;
    f.area.excludedTokenIds = ["b"];
    assert.equal(await f.shoot(), true);
    assert.equal(injuries(f.a.actor).length, 3);
    assert.equal(injuries(f.b.actor).length, isGM ? 0 : 3);
  }
});

test("stożek: duplikaty powiązanego aktora liczą się raz, strzelec nigdy", async () => {
  const f = await setup();
  const duplicate = { ...f.a, id: "a2", center: { x: 20, y: 0 } };
  const shooter = { ...f.source, id: "source2", center: { x: 50, y: 0 } };
  const targets = collectBuckshotTargets(f.area, [...canvas.tokens.placeables, duplicate, shooter],
    { shooterUuid: f.actor.uuid, isGM: true });
  assert.equal(targets.length, 2);
  assert.equal(targets[0].targetUuid, f.a.actor.uuid);
  assert.equal(targets[0].distanceMeters, 1);
});

test("stożek: granice z tolerancją geometrii zostają we właściwym przedziale obrażeń", async () => {
  const f = await setup({ aDistance: 2 + 1e-10, bDistance: 20 + 1e-10 });
  const targets = collectBuckshotTargets(f.area, canvas.tokens.placeables, { isGM: true });
  assert.deepEqual(targets.map(target => target.distanceMeters), [2, 20]);
});

test("stożek: 0 PS daje ranę do 10 m, lecz nie dalej; pudło i zacięcie nikogo nie ranią", async () => {
  for (const [natural, reliability, aCount, ammo] of [[10,20,1,3],[11,20,0,3],[20,18,0,4],[20,20,0,4]]) {
    const f = await setup({ natural, bDistance: 15 }); f.gun.system.misfireRoll = reliability;
    assert.equal(await f.shoot(), true);
    assert.equal(injuries(f.a.actor).length, aCount);
    assert.equal(injuries(f.b.actor).length, 0);
    assert.equal(f.gun.system.currentAmmunition, ammo);
  }
});

test("stożek: przerwanie przy drugim celu i usunięcie tokenów nie zmienia zapisanych celów ani ran", async () => {
  const f = await setup(); f.reply({ die0Points: 0 }, {}, {}, {}, null);
  assert.equal(await f.shoot(), false);
  assert.equal(injuries(f.a.actor).length, 3);
  assert.equal(injuries(f.b.actor).length, 0);
  canvas.tokens.placeables = []; canvas.scene = null;
  f.reply({}, {}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(injuries(f.a.actor).length, 3);
  assert.equal(injuries(f.b.actor).length, 3);
  assert.equal(f.gun.system.currentAmmunition, 3);
  assert.equal(f.rolls(), 7);
});

test("stożek: utracona odpowiedź zapisu rany nie dubluje ran, testów i amunicji", async () => {
  const f = await setup();
  const create = f.b.actor.createEmbeddedDocuments; let fail = true;
  f.b.actor.createEmbeddedDocuments = async function(...args) {
    const result = await create.apply(this, args);
    if (fail) { fail = false; throw new Error("utracona odpowiedź"); }
    return result;
  };
  assert.equal(await f.shoot(), false);
  f.reply({}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(injuries(f.a.actor).length, 3); assert.equal(injuries(f.b.actor).length, 3);
  assert.equal(f.rolls(), 7); assert.equal(f.gun.system.currentAmmunition, 3);
});

test("stożek: brak uprawnień do jednego celu nie blokuje własnych celów; MG kończy pozostałe", async () => {
  const f = await setup(); f.a.actor.isOwner = false;
  assert.equal(await f.shoot(), false);
  assert.equal(injuries(f.a.actor).length, 0); assert.equal(injuries(f.b.actor).length, 3);
  f.a.actor.isOwner = true; f.reply({}, {}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(injuries(f.a.actor).length, 3); assert.equal(injuries(f.b.actor).length, 3);
  assert.equal(f.rolls(), 7); assert.equal(f.gun.system.currentAmmunition, 3);
});

test("stożek: ukryty cel otrzymuje rany, jego testy i wynik trafiają tylko do MG", async () => {
  const f = await setup(); f.b.document.hidden = true; f.b.name = f.b.actor.name = "Tajny przeciwnik";
  // Foundry v14 domyślnie wyczyści whisper, jeśli nie dostanie messageMode gm.
  const Roll = foundry.dice.Roll;
  foundry.dice.Roll = class extends Roll {
    async toMessage(data, options = {}) {
      if (options.messageMode !== "gm") delete data.whisper;
      return super.toMessage(data);
    }
  };
  assert.equal(await f.shoot(), true);
  assert.equal(injuries(f.b.actor).length, 3);
  assert.ok(injuries(f.b.actor).every(item => item.flags.neuroshima.privateInjury));
  assert.doesNotMatch(JSON.stringify(f.action()), /Tajny przeciwnik/);
  const privateMessages = f.messages.filter(message => message.whisper?.includes("gm"));
  assert.equal(privateMessages.length, 4); // Trzy testy bólu i podsumowanie.
  assert.match(privateMessages.at(-1).content, /Tajny przeciwnik/);
  assert.doesNotMatch(JSON.stringify(f.messages.filter(message => !message.whisper)), /Tajny przeciwnik/);
});

test("stożek: gracz nie pomija ukrytego celu; MG wznawia i zapisuje również ranę krytyczną", async () => {
  const f = await setup({ aDistance: 4, bDistance: 1 });
  f.b.document.hidden = true; game.user.isGM = false;
  assert.equal(await f.shoot(), false);
  assert.equal(injuries(f.a.actor).length, 3); assert.equal(injuries(f.b.actor).length, 0);
  game.user.isGM = true; f.reply({}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.deepEqual(injuries(f.b.actor).map(item => item.system.injuryType), ["critical", "abrasion", "abrasion"]);
  assert.equal(f.messages.filter(message => message.whisper?.includes("gm")).length, 4);
  assert.equal(f.gun.system.currentAmmunition, 3);
});

test("stożek: zmiana sceny przed strzałem nie zużywa naboju ani nie wykonuje rzutu", async () => {
  const f = await setup(); canvas.scene.id = "other";
  assert.equal(await f.shoot(), false);
  assert.equal(f.rolls(), 0); assert.equal(f.gun.system.currentAmmunition, 4);
});

test("stożek: stary zapis pojedynczego celu można wznowić po aktualizacji", async () => {
  const f = await setup(); f.area.excludedTokenIds = ["b"];
  f.reply({ die0Points: 0 }, null);
  assert.equal(await f.shoot(), false);
  delete f.action().buckshot.targets;
  for (const hit of f.action().buckshot.hits) delete hit.targetUuid;
  f.reply({}, {}, {});
  assert.equal(await resolveSingleShot(f.actor), true);
  assert.equal(injuries(f.a.actor).length, 3); assert.equal(injuries(f.b.actor).length, 0);
});
