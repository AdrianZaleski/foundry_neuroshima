import assert from "node:assert/strict";
import { test } from "node:test";
import { fixture } from "./burst-test-fixture.mjs";
import { saveWatch, getWatch, getReaction } from "../scripts/combat/overwatch.mjs";
import { createOverwatchAlertMonitor, alertCandidate, playerMayReceiveAlert, showOverwatchAlert, initializeOverwatchAlerts, overwatchAlertDiagnostics } from "../scripts/combat/overwatch-alerts.mjs";

async function setup({ hidden = false, range = null, angle = 45 } = {}) {
  const f = fixture();
  f.actor.system.hands.right = "gun";
  Object.assign(f.gun.system, { prepared: true, currentAmmunition: 2 });
  const users = [{ id: "gm", active: true, isGM: true }, { id: "gm2", active: true, isGM: true },
    { id: "owner", active: true, isGM: false }, { id: "observer", active: true, isGM: false }, { id: "offlineOwner", active: false, isGM: false }];
  users.get = id => users.find(user => user.id === id);
  game.users = users; game.user = users[0];
  f.actor.testUserPermission = (user, level) => level === "OWNER" && ["owner", "offlineOwner"].includes(user.id);
  foundry.utils.escapeHTML = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const source = { id: "source", name: "Strzelec", actor: f.actor, x: 0, y: 0, elevation: 0, disposition: 1,
    getCenterPoint() { return { x: this.x, y: this.y }; } };
  const target = { ...source, id: "enemy", name: "Ukryty <cel>", actor: { type: "character", uuid: "Actor.enemy" },
    x: -500, hidden, disposition: -1 };
  const scene = { id: "scene", grid: { size: 100, distance: 1, units: "m" }, tokens: [source, target] };
  source.parent = scene; target.parent = scene;
  globalThis.canvas = { scene };
  globalThis.CONFIG = { Canvas: { polygonBackends: { sight: { testCollision: () => false } } } };
  const watch = { id: "watch", sceneId: scene.id, tokenId: source.id, origin: { x: 0, y: 0 }, angle, direction: 0,
    hands: JSON.stringify(f.actor.system.hands), weaponId: "gun", alertRangeMeters: range, alertsEnabled: true };
  await saveWatch(f.actor, watch);
  const monitor = createOverwatchAlertMonitor(); await monitor.scan(scene, { seed: true });
  return { ...f, source, target, scene, watch, monitor, enter: async () => { target.x = 500; await monitor.scan(scene); } };
}

test("wejście wysyła prywatny alert do MG i właścicieli, bez nazw celu dla gracza", async () => {
  const f = await setup(); await f.enter();
  assert.equal(f.messages.length, 2);
  assert.deepEqual(f.messages[0].whisper, ["gm", "gm2"]);
  assert.deepEqual(f.messages[1].whisper, ["owner", "offlineOwner"]);
  assert.match(f.messages[0].content, /Ukryty &lt;cel&gt;/);
  assert.ok(!JSON.stringify(f.messages[1]).includes("Ukryty"));
  assert.ok(!JSON.stringify(f.messages[1]).includes("enemy"));
  assert.equal(f.gun.system.currentAmmunition, 2); assert.deepEqual(getWatch(f.actor), f.watch); assert.equal(getReaction(), null);
});

test("kolejne ruchy wewnątrz i równoległe zdarzenia nie powtarzają alertu; ponowne wejście powtarza", async () => {
  const f = await setup(); f.target.x = 500;
  await Promise.all([f.monitor.scan(f.scene), f.monitor.scan(f.scene), f.monitor.scan(f.scene)]);
  f.target.x = 600; await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  f.target.x = -500; await f.monitor.scan(f.scene); await f.enter(); assert.equal(f.messages.length, 4);
});

test("ukryty token tylko dla MG; ujawnienie wewnątrz sektora powiadamia gracza raz", async () => {
  const f = await setup({ hidden: true }); await f.enter(); assert.equal(f.messages.length, 1);
  assert.deepEqual(f.messages[0].whisper, ["gm", "gm2"]);
  f.target.hidden = false; await f.monitor.scan(f.scene);
  assert.equal(f.messages.length, 2); assert.deepEqual(f.messages[1].whisper, ["owner", "offlineOwner"]);
  await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
});

test("ściana i brak mechanizmu widoczności nie ujawniają graczom celu", async () => {
  const f = await setup(); const calls = [];
  CONFIG.Canvas.polygonBackends.sight.testCollision = (...args) => { calls.push(args); return true; };
  await f.enter(); assert.equal(f.messages.length, 1);
  assert.deepEqual(calls[0][2], { type: "sight", mode: "any" });
  delete CONFIG.Canvas.polygonBackends.sight;
  assert.equal(playerMayReceiveAlert(f.source, f.target, f.scene), false);
});

test("zasięg alertów jest osobny od broni; granica promienia i oba sektory", async () => {
  const f = await setup({ range: 10 }); f.gun.system.range = 1;
  f.target.x = 1100; await f.monitor.scan(f.scene); assert.equal(f.messages.length, 0);
  f.target.x = 1000; await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  f.target.x = 100; f.target.y = 80;
  assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), false);
  assert.equal(alertCandidate(f.source, f.target, { ...f.watch, angle: 90 }, f.scene), true);
  f.scene.grid.units = "ft"; f.target.y = 0; f.target.x = 3000;
  assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), true);
});

test("nastawienie: sojusznicy domyślnie pomijani, neutralni uwzględnieni, własny aktor pominięty", async () => {
  const f = await setup(); f.target.x = 500; f.target.disposition = 1;
  assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), false);
  assert.equal(alertCandidate(f.source, f.target, { ...f.watch, alertAllies: true }, f.scene), true);
  f.target.disposition = 0; assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), true);
  f.source.disposition = 0; assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), true);
  f.target.actor = f.actor; assert.equal(alertCandidate(f.source, f.target, f.watch, f.scene), false);
});

test("jeden MG publikuje, inni gracze i drugi MG nie duplikują wiadomości", async () => {
  const f = await setup(); game.user = game.users.get("gm2"); await f.enter(); assert.equal(f.messages.length, 0);
  game.user = game.users.get("owner"); await f.monitor.scan(f.scene); assert.equal(f.messages.length, 0);
  game.user = game.users.get("gm"); await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
});

test("odświeżenie mapy nie powtarza alertów; nowe czuwanie zgłasza postacie już w sektorze", async () => {
  const f = await setup(); f.target.x = 500;
  f.monitor.reset(); await f.monitor.scan(f.scene, { seed: true }); await f.monitor.scan(f.scene);
  assert.equal(f.messages.length, 0);
  await saveWatch(f.actor, { ...f.watch, id: "new-watch" }); await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  assert.match(f.messages[0].content, /znajduje się w obserwowanym sektorze/);
  await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  f.target.x = -500; await f.monitor.scan(f.scene); await f.enter(); assert.equal(f.messages.length, 4);
});

test("regresja raportu MG: dwa Wrogie tokeny, sektor 45° / 184°, mapa bez siatki", async () => {
  const f = await setup();
  f.scene.grid = { type: 0, size: 100, distance: 1, units: "" };
  Object.assign(f.source, { x: 2228, y: 1209, disposition: -1 });
  Object.assign(f.target, { x: 1374, y: 1172, disposition: -1 });
  await saveWatch(f.actor, { ...f.watch, origin: { x: 2228, y: 1209 }, direction: 184, alertAllies: false });
  f.monitor.reset(); await f.monitor.scan(f.scene, { seed: true });
  f.target.y = 200; await f.monitor.scan(f.scene);
  f.target.y = 1172; await f.monitor.scan(f.scene);
  assert.equal(f.messages.length, 2);
  assert.deepEqual(f.messages[0].whisper, ["gm", "gm2"]);
  assert.deepEqual(f.messages[1].whisper, ["owner", "offlineOwner"]);
  f.target.x -= 5; await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
});

test("tajne nastawienie obu tokenów nie wycisza MG ani nie ujawnia celu graczom", async () => {
  const f = await setup(); f.source.disposition = -2; f.target.disposition = -2;
  await f.enter(); assert.equal(f.messages.length, 1);
  assert.deepEqual(f.messages[0].whisper, ["gm", "gm2"]);
});

test("Foundry 14: zapisany cel ruchu wyzwala alert, choć animowane pola nadal wskazują poprzednią pozycję", async () => {
  const f = await setup();
  f.target._source = { x: -500, y: 0, elevation: 4 };
  f.target.getCenterPoint = function(data = {}) { return { x: data.x ?? this.x, y: data.y ?? this.y }; };
  const rays = [];
  CONFIG.Canvas.polygonBackends.sight.testCollision = (from, to) => { rays.push(to); return false; };
  f.target._source.x = 500; // updateToken/moveToken fire while this.x remains -500.
  await f.monitor.scan(f.scene);
  assert.equal(f.target.x, -500);
  assert.equal(f.messages.length, 2);
  assert.deepEqual(rays[0], { x: 500, y: 0, elevation: 4 });
  await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  f.target.x = 500; // Animation catches up without another document update.
  await f.monitor.scan(f.scene); assert.equal(f.messages.length, 2);
  f.target._source.x = -500; await f.monitor.scan(f.scene);
  f.target._source.x = 500; await f.monitor.scan(f.scene);
  assert.equal(f.messages.length, 4);
});

test("diagnostyka wyjaśnia odrzucenie celu i brak gotowości; szczegóły tylko dla MG", async () => {
  const f = await setup();
  let report = overwatchAlertDiagnostics(f.scene);
  assert.equal(report.publisherId, "gm");
  assert.equal(report.watches[0].blockReason, null);
  assert.equal(report.watches[0].candidates[0].blockReason, "outsideSector");
  f.target.x = 500; f.target.disposition = 1;
  assert.equal(overwatchAlertDiagnostics(f.scene).watches[0].candidates[0].blockReason, "friendlyPair");
  f.source.disposition = -1; f.target.disposition = -1;
  assert.equal(overwatchAlertDiagnostics(f.scene).watches[0].candidates[0].blockReason, null);
  f.gun.system.currentAmmunition = 0;
  assert.equal(overwatchAlertDiagnostics(f.scene).watches[0].blockReason, "weaponNotReady");
  game.user = game.users.get("owner");
  assert.equal(overwatchAlertDiagnostics(f.scene), null);
});

test("brak czuwania, nieprzytomność, ruch strzelca, wyłączone alerty i pusta broń wykluczają alarm", async () => {
  for (const change of [async f => saveWatch(f.actor, null), async f => f.actor.statuses = new Set(["unconscious"]),
    async f => f.source.x = 1, async f => saveWatch(f.actor, { ...f.watch, alertsEnabled: false }), async f => f.gun.system.currentAmmunition = 0]) {
    const f = await setup(); await change(f); await f.enter(); assert.equal(f.messages.length, 0);
  }
});

test("komunikat ekranowy tylko dla adresatów wiadomości utworzonej przez MG", async () => {
  const f = await setup(); await f.enter(); const message = f.messages[1], notices = [];
  ui.notifications.info = text => notices.push(text);
  const document = { ...message, author: game.users.get("gm"), getFlag: (scope, key) => message.flags[scope][key] };
  game.user = game.users.get("observer"); showOverwatchAlert(document); assert.equal(notices.length, 0);
  game.user = game.users.get("owner"); showOverwatchAlert(document); assert.equal(notices.length, 1);
  document.author = game.users.get("owner"); showOverwatchAlert(document); assert.equal(notices.length, 1);
});

test("integracja haków: zapis nowego czuwania, ruch, brak powtórzeń przy zwykłej edycji użytkownika", async () => {
  const f = await setup(); const hooks = {};
  globalThis.Hooks = { on: (name, handler) => hooks[name] = handler };
  initializeOverwatchAlerts(); await hooks.ready();
  f.target.x = 500; await hooks.moveToken(f.target); assert.equal(f.messages.length, 2);
  await hooks.updateToken(f.target); assert.equal(f.messages.length, 2);
  await hooks.updateUser(game.users[0], { name: "MG" });
  f.target.x = 550; await hooks.updateToken(f.target); assert.equal(f.messages.length, 2);
  f.scene.tokens = [f.source]; await hooks.deleteToken(f.target);
  f.scene.tokens.push(f.target); await hooks.createToken(f.target); assert.equal(f.messages.length, 4);
  await saveWatch(f.actor, { ...f.watch, id: "new-watch" }); await hooks.updateActor(f.actor);
  assert.equal(f.messages.length, 6);
  await hooks.updateToken(f.source); assert.equal(f.messages.length, 6);
  delete globalThis.Hooks;
});
