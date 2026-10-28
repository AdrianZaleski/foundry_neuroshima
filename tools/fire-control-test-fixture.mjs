import { fixture } from "./burst-test-fixture.mjs";
import { declareSegmentAction, configureCurrentAiming } from "../scripts/combat/segments.mjs";
import { BURST_MODES } from "../scripts/combat/burst-fire.mjs";

export async function fireFixture({ natural = 12, dexterity = 10, skill = 1, build = 14, required = 10,
  rate = 4, ammo = 12, damage = "D_K", mode = "fullAuto", attackTypes = "S,A" } = {}) {
  const f = fixture(); let rolls = 0;
  Object.assign(f.actor.system, { attributes: { zrecznosc: { base: dexterity }, budowa: { base: build } },
    skills: { bronMaszynowa: { base: skill } }, background: {}, activeModifiers: [] });
  f.actor.system.hands.right = "gun";
  Object.assign(f.gun.system, { magazineCapacity: 30, currentAmmunition: ammo, prepared: true, attackTypes, fireRate: rate,
    requiredStrength: required, misfireRoll: 20, damageCode: damage, armorPenetration: 0 });
  const target = (id, name) => {
    const items = []; items.get = id => items.find(item => item.id === id);
    return { id, name, actor: { id, name, uuid: `Actor.${id}`, type: "character", isOwner: true, items,
      system: { attributes: { charakter: { base: 12 } }, skills: { odpornoscNaBol: { base: 0 } }, background: {}, activeModifiers: [] },
      async createEmbeddedDocuments(type, records) {
        const added = records.map(record => ({ ...structuredClone(record), id: record._id })); items.push(...added); return added;
      } } };
  };
  const a = target("a", "Cel A"), b = target("b", "Cel B");
  globalThis.canvas = { tokens: { placeables: [a, b], get: id => canvas.tokens.placeables.find(token => token.id === id) } };
  globalThis.fromUuid = async uuid => [a, b].find(token => token.actor.uuid === uuid)?.actor;
  game.user.targets = new Set([a]);
  foundry.dice = { Roll: class {
    constructor(formula) { this.formula = formula; }
    async evaluate() { rolls++; this.total = rolls === 1 ? natural : 5;
      this.dice = [{ results: Array.from({ length: this.formula === "3d20" ? 3 : 1 }, () => ({ result: this.total })) }]; return this; }
    async toMessage(data) { f.messages.push(data); }
  } };
  let plans = [];
  foundry.applications.api.DialogV2.wait = async options => { f.dialogs.push(options); const answer = plans.shift(); return typeof answer === "function" ? answer(options) : answer ?? null; };
  await declareSegmentAction(f.actor, BURST_MODES[mode].name, BURST_MODES[mode].duration, { actionCode: mode, effectCode: "rangedShot" });
  await configureCurrentAiming(f.actor, { weaponId: "gun", targetTokenId: "a", targetName: "Cel A" });
  f.reply({ skillKey: "bronMaszynowa", includeRange: false, fireControlEnabled: true }, { die0Points: 0 });
  return { ...f, a, b, rolls: () => rolls, plan: (...answers) => { plans = answers; } };
}

export const portion = (count, targetTokenId = "a", extra = {}) => ({ action: "fire", targetTokenId, count, correct: true, transferPP: 0, ...extra });
