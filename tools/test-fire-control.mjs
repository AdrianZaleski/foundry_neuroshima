import test from "node:test";
import assert from "node:assert/strict";
import { correctionLimit, createFireControl, simulateFireControl } from "../scripts/combat/fire-control.mjs";

const target = { tokenId: "a", uuid: "Actor.a", name: "Cel A", calledLocation: null };
const initial = (overrides = {}) => createFireControl({ naturalResult: 12, adjustedResult: 12, successThreshold: 10, limit: 8, target, ...overrides });

test("przykład podręcznika: 12 pocisków, 2 PP, trafienia pociskami 7 i 11", () => {
  const result = simulateFireControl(initial(), { count: 12 });
  assert.deepEqual(result.hits.map(hit => hit.bullet), [7,11]);
  assert.equal(result.state.correctedPoints, 3);
  assert.equal(result.state.correctionProgress, 1);
  assert.equal(result.correctionBullets, 10);
});
test("limit korekty: Budowa + Broń maszynowa − wymagana Budowa, minimum zero", () => {
  assert.equal(correctionLimit(14,4,13),5);
  assert.equal(correctionLimit(10,0,13),0);
  assert.throws(() => correctionLimit(10,2,undefined));
});
test("korekta przechodzi przez granicę segmentów bez utraty i powtórzenia pocisków", () => {
  const first = simulateFireControl(initial(), { count: 4 });
  assert.equal(first.state.correctedPoints,1);
  assert.equal(first.state.correctionProgress,1);
  const next = simulateFireControl(first.state,{count:8});
  assert.deepEqual(next.hits.map(hit=>hit.bullet),[7,11]);
  assert.deepEqual(next.state,simulateFireControl(initial(),{count:12}).state);
});
test("wyczerpanie limitu blokuje dalszą korektę, ale pociski nadal zużywają się", () => {
  const result=simulateFireControl(initial({limit:1}),{count:12});
  assert.equal(result.hits.length,0);assert.equal(result.correctedPoints,1);
  assert.equal(result.correctionBullets,3);assert.equal(result.misses,9);
});
test("niekorygowana seria zachowuje PS+1 i przesuwanie lokacji", () => {
  const result=simulateFireControl(initial({naturalResult:2,adjustedResult:2,successThreshold:5}),{count:8,correct:false});
  assert.deepEqual(result.hits.map(hit=>hit.location),["head","rightArm","rightArm","leftArm"]);
  assert.equal(result.misses,4);
});
test("naturalnej 20 nie można naprawić korektą", () => {
  const result=simulateFireControl(initial({naturalResult:20,adjustedResult:20}),{count:12});
  assert.equal(result.hits.length,0);assert.equal(result.correctedPoints,0);assert.equal(result.misses,12);
});
test("przeniesienie przypisuje trafienia nowemu celowi i kosztuje 3 pociski za PP", () => {
  const result=simulateFireControl(initial(),{count:4,target:{...target,tokenId:"b",uuid:"Actor.b",name:"Cel B"},transferPP:1});
  assert.equal(result.hits.length,1);assert.equal(result.hits[0].bullet,4);
  assert.equal(result.hits[0].targetUuid,"Actor.b");assert.equal(result.correctionBullets,3);
});

test("przeniesienie nie zachowuje zapasu PS poprzedniego celu; koszt zero od razu trafia", () => {
  const next = { ...target, tokenId: "b" };
  const withSuccess = initial({ naturalResult: 2, adjustedResult: 2 });
  assert.equal(simulateFireControl(withSuccess, { count: 3, target: next, transferPP: 1 }).hits.length, 0);
  assert.equal(simulateFireControl(withSuccess, { count: 1, target: next, transferPP: 0 }).hits.length, 1);
});

test("zmiana celu odrzuca niedokończoną korektę, lecz zachowuje wykorzystany limit", () => {
  const partial = simulateFireControl(initial(), { count: 5 }).state;
  assert.equal(partial.correctionProgress, 2);
  const next = simulateFireControl(partial, { count: 2, target: { ...target, tokenId: "b" }, transferPP: 1 });
  assert.equal(next.hits.length, 0); assert.equal(next.state.correctedPoints, 1);
  assert.equal(next.state.correctionProgress, 2);
});
test("trudniejszy cel dodaje PP wynikające ze spadku progu; limit wspólny dla serii", () => {
  const first=simulateFireControl(initial(),{count:7});
  const next=simulateFireControl(first.state,{count:10,target:{...target,tokenId:"b"},threshold:8,transferPP:1});
  assert.equal(next.difficultyPP,2);assert.equal(next.hits.length,1);
  assert.equal(next.state.correctedPoints,5);
});
test("planowanie nie zmienia wejściowego stanu i odrzuca błędne wartości", () => {
  const state=initial(), before=structuredClone(state);
  simulateFireControl(state,{count:4});assert.deepEqual(state,before);
  assert.throws(()=>simulateFireControl(state,{count:0}));
  assert.throws(()=>simulateFireControl(state,{count:4,transferPP:1}));
  assert.throws(()=>simulateFireControl(state,{count:4,transferPP:-1}));
});
