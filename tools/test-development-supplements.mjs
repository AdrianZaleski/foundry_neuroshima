import assert from "node:assert/strict";
import { test } from "node:test";
import { quoteSupplement, supplementUpdate, buyPerk, changeReputation } from "../scripts/development/supplements.mjs";
import { setupItemAddition } from "./helpers/item-addition-fixture.mjs";
import { openItemAddition } from "../scripts/sheets/item-addition.mjs";
import { confirmPerkAddition } from "../scripts/sheets/feature-requirements.mjs";

function setup() {
  const fixture = setupItemAddition();
  fixture.actor.uuid = "Actor.development";
  fixture.actor.system.development = { session: 1, experiencePoints: 500, history: [], reputation: [] };
  globalThis.game.user = { id: "gm", isGM: true };
  ui.notifications.info = () => {};
  fixture.actor.update = async update => {
    for (const [key, value] of Object.entries(update)) fixture.actor.system.development[key.split(".").at(-1)] = value;
  };
  return fixture;
}
const meta = { id: "test", timestamp: "2026-11-06", userId: "gm", label: "Reputacja" };

test("PR są przypisane miejscu; nagrody i zakupy mają wspólny limit także między miejscami", async () => {
  const { actor } = setup();
  await actor.update(supplementUpdate(actor, quoteSupplement(actor, "reputation", { place: "Teksas", amount: 3, mode: "award" }), meta));
  assert.equal(actor.system.development.experiencePoints, 500);
  const quote = quoteSupplement(actor, "reputation", { place: "Detroit", amount: 2 });
  await actor.update(supplementUpdate(actor, quote, meta));
  assert.equal(actor.system.development.experiencePoints, 450);
  assert.deepEqual(actor.system.development.reputation, [{ place: "Teksas", points: 3 }, { place: "Detroit", points: 2 }]);
  assert.throws(() => quoteSupplement(actor, "reputation", { place: "Vegas" }), /pozostało 0/);
  actor.system.development.session++;
  const next = quoteSupplement(actor, "reputation", { place: " teksas ", amount: 1 });
  assert.equal(next.from, 3);
  assert.equal(next.place, "Teksas");
});

test("korekta MG nie resetuje zużytego limitu, gracz nie może przyznać ani korygować PR", async () => {
  const { actor } = setup();
  actor.system.development.history = [{ kind: "reputation", session: 1, from: 0, to: 5 }];
  await actor.update(supplementUpdate(actor, quoteSupplement(actor, "reputation", { place: "Detroit", amount: 1, mode: "set" }), meta));
  assert.throws(() => quoteSupplement(actor, "reputation", { place: "Detroit" }), /pozostało 0/);
  game.user.isGM = false;
  for (const mode of ["award", "set"]) assert.throws(() => quoteSupplement(actor, "reputation", { place: "Detroit", mode }), /Tylko MG/);
});

test("brak PD, niepoprawne wartości i nieaktualny podgląd blokują zapis", () => {
  const { actor } = setup();
  for (const amount of [-1, 0, 1.5, NaN]) assert.throws(() => quoteSupplement(actor, "reputation", { place: "Detroit", amount }));
  assert.throws(() => quoteSupplement(actor, "reputation"), /miejsce/);
  const quote = quoteSupplement(actor, "reputation", { place: "Detroit" });
  actor.system.development.experiencePoints--;
  assert.throws(() => supplementUpdate(actor, quote, meta), /zmieniły/);
  actor.system.development.experiencePoints = 0;
  assert.throws(() => quoteSupplement(actor, "perk"), /Za mało/);
});

test("zakup sztuczki przez formularz zapisuje Item, PD i historię; druga sztuczka jest zablokowana", async () => {
  const { actor, saved } = setup();
  const sheet = await openItemAddition(actor, "perk", { developmentPurchase: true });
  sheet.formData = { name: "Testowa sztuczka" };
  await sheet.confirmAddition();
  assert.equal(saved.length, 1);
  assert.equal(actor.system.development.experiencePoints, 300);
  assert.equal(actor.system.development.history[0].kind, "perk");
  assert.equal(actor.system.development.history[0].key, "saved1");
  assert.throws(() => quoteSupplement(actor, "perk"), /kupiono już/);
});

test("anulowanie obu zakupów i nieudany zapis rozliczenia nie pobierają PD", async () => {
  const { actor, saved } = setup();
  foundry.applications.api.DialogV2.confirm = async () => false;
  assert.equal(await buyPerk(actor, { type: "perk", name: "Próba" }), null);
  foundry.applications.api.DialogV2.input = async () => ({ place: "Detroit", amount: "2", mode: "buy" });
  await changeReputation(actor);
  assert.equal(saved.length, 0);
  assert.equal(actor.system.development.experiencePoints, 500);
  const removed = [];
  actor.deleteEmbeddedDocuments = async (type, ids) => removed.push(...ids);
  actor.update = async () => { throw new Error("Błąd zapisu PD"); };
  foundry.applications.api.DialogV2.confirm = async () => true;
  await assert.rejects(() => buyPerk(actor, { type: "perk", name: "Próba", system: {} }), /Błąd zapisu PD/);
  assert.deepEqual(removed, ["saved1"]);
  assert.equal(actor.system.development.experiencePoints, 500);
});

test("kupowanie wymaga spełnionych wymagań; zwykłe dodawanie zachowuje uzgodniony wyjątek", async () => {
  const { actor, saved } = setup();
  game.user.isGM = false;
  const data = { name: "Próba", type: "perk", system: { requirements: "Zręczność 14+" } };
  assert.equal(await confirmPerkAddition(actor, data, { purchase: true }), false);
  assert.equal(await confirmPerkAddition(actor, data), true);
  await assert.rejects(() => buyPerk(actor, data), /Wymagania/);
  assert.equal(saved.length, 0);
});
