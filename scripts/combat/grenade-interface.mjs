import { GRENADE_ACTIONS, GRENADE_KINDS, grenadeKind, grenadeNextAction, validateGrenadeAction,
  grenadeRangePenalty, grenadeScatter, grenadeFragmentDamage, grenadeVictimDefaults,
  grenadePixelsPerMeter, grenadeCandidates, grenadeCenter } from "./grenades.mjs";
import { prepareActorCombatStatus, declareSegmentAction, getSegmentAction, getCombatSegment,
  calculateSegmentTick, markCurrentSegmentActionResolved } from "./segments.mjs";
import { allowCombatAction, isUnconscious } from "./action-access.mjs";
import { calculateAttributeValue, calculateSkillValue, collectTestModifierSources, sumModifierSources } from "../effects/modifiers.mjs";
import { calculateWoundPenaltyPercent, DIFFICULTY_LABELS, calculateDifficultyIndexFromPercentage } from "../rolls/roll-helpers.mjs";
import { calculateArmorPenaltyPercent } from "./armor.mjs";
import { calculateAvailableCombatSkillPoints, calculateRangedShotResult, selectSpentSkillPoints } from "./ranged-shot.mjs";
import { getHitLocation, HIT_LOCATION_LABELS } from "./damage-resolution.mjs";
import { resolveProjectileInjury } from "./projectile-injury.mjs";
import { gmOnlyMessageData } from "../rolls/roll-visibility.mjs";
import { rollAttribute } from "../rolls/attribute-roll.mjs";

const scope = "neuroshima", busy = new Set();
const escape = value => foundry.utils.escapeHTML(String(value ?? ""));
const input = (title, content, label, extra = {}) => foundry.applications.api.DialogV2.input({
  classes: ["neuroshima-grenade-dialog"], window: { title, resizable: true, minimizable: true },
  position: { width: 660 }, content, ok: { label }, modal: false, rejectClose: false, ...extra
});
const checked = value => value === true || value === "on" || value === "true";
const fmt = value => Number(value).toLocaleString("pl-PL", { maximumFractionDigits: 2 });
const participant = actor => game.combat?.getCombatantsByActor(actor)?.[0];
const tick = () => calculateSegmentTick(game.combat?.round, getCombatSegment(game.combat));
const tokenFor = actor => participant(actor)?.token?.object ?? actor.getActiveTokens?.()?.[0];
export const grenadeExplosions = actor => Object.values(actor.getFlag(scope, "grenadeExplosions") ?? {}).filter(e => !e.completed);
const readExplosion = (actor, id) => actor.getFlag(scope, "grenadeExplosions")?.[id];
const saveExplosion = (actor, state) => actor.update({ [`flags.${scope}.grenadeExplosions.${state.id}`]: structuredClone(state) });
const chat = (actor, content, privateRoll = false) => foundry.documents.ChatMessage.create({
  ...gmOnlyMessageData(privateRoll), speaker: foundry.documents.ChatMessage.getSpeaker({ actor }), content
});
async function guarded(key, operation) {
  if (busy.has(key)) return false;
  busy.add(key);
  try { return await operation(); }
  catch (error) { console.error("Neuroshima | Granaty", error); ui.notifications.warn(error.message); return false; }
  finally { busy.delete(key); }
}
function assertGM() { if (!game.user.isGM) throw new Error("Wybuch i osłony rozlicza MG."); }
function access(actor) {
  if (!actor.isOwner || !allowCombatAction(actor)) throw new Error("Postać nie może teraz wykonać tej czynności.");
  if (grenadeExplosions(actor).some(e => !e.ready)) throw new Error("Najpierw dokończ zapis zużycia poprzedniego granatu w panelu wybuchów.");
  const inCombat = Boolean(game.combat?.started);
  if (inCombat && !prepareActorCombatStatus(actor).canDeclareAction) throw new Error("Zadeklaruj czynność w wolnym segmencie swojej kolejki.");
  return inCombat;
}
function scale() {
  if (!canvas.ready || !canvas.scene) throw new Error("Otwórz mapę taktyczną.");
  return grenadePixelsPerMeter({ size: canvas.grid.size, distance: canvas.scene.grid.distance, units: canvas.scene.grid.units });
}

// Local preview: no public scene data and no hidden-token information for players.
function drawArea(kind, point, pixelsPerMeter) {
  if (!point || !globalThis.PIXI || !canvas.interface) return () => {};
  const group = new PIXI.Container(); group.eventMode = "none";
  const graphic = new PIXI.Graphics(); group.addChild(graphic);
  const radii = kind === "defensive" ? [30, 25, 20, 15, 10, 5] : [4, 3, 2, 1];
  const step = kind === "defensive" ? 5 : 1;
  for (const radius of radii) {
    const color = radius <= step ? 0xd94438 : radius <= step * 2 ? 0xef8b35 : radius <= step * 3 ? 0xedcd57 : 0x77b8bd;
    graphic.lineStyle(2, color, 0.85).beginFill(color, 0.04).drawCircle(point.x, point.y, radius * pixelsPerMeter).endFill();
    const effect = radius === step ? "K + C + L" : radius === step * 2 ? "C + L" : radius === step * 3 ? "L" : radius === step * 4 ? "oszołomienie" : "odłamki";
    const label = new PIXI.Text(`${radius} m — ${effect}`, { fontFamily: "Arial", fontSize: 14, fill: 0xffffff, stroke: 0x111111, strokeThickness: 4 });
    label.position.set(point.x + 8, point.y - radius * pixelsPerMeter); group.addChild(label);
  }
  graphic.lineStyle(2, 0xff5533, 1).moveTo(point.x - 8, point.y).lineTo(point.x + 8, point.y)
    .moveTo(point.x, point.y - 8).lineTo(point.x, point.y + 8);
  canvas.interface.addChild(group);
  const clear = () => { if (!group.destroyed) { group.parent?.removeChild(group); group.destroy({ children: true }); } };
  return clear;
}

async function pointDialog({ title, kind, point = null, origin = null, text = "", form = "", actor = null, label = "Zatwierdź punkt" }) {
  const sceneId = canvas.scene.id, pixelsPerMeter = scale();
  let selected = point ? { ...point } : null, clear = () => {}, stop = () => {};
  const teardown = Hooks.on("canvasTearDown", () => { stop(); clear(); });
  try {
    const areaDescription = kind === "defensive"
      ? "Zewnętrzny okrąg: odłamki do 30 m od wybuchu (średnica 60 m). Rany stref: do 5 m K + C + L, do 10 m C + L, do 15 m L; przewrócenie i oszołomienie do 20 m. Liczba odłamków maleje z odległością."
      : "Zewnętrzny okrąg: przewrócenie i oszołomienie do 4 m od wybuchu (średnica 8 m). Rany stref: do 1 m K + C + L, do 2 m C + L, do 3 m L. Brak dodatkowych odłamków.";
    const answer = await input(title, `<p><strong>${escape(GRENADE_KINDS[kind])}</strong> — ${areaDescription}</p>
      <p>K = rana krytyczna, C = ciężka, L = lekka. Okręgi pokazują różne skutki zależnie od odległości.</p>
      <p>${text}</p><button type="button" data-grenade-pick>Wskaż punkt na mapie</button>
      <input type="text" name="pointChosen" value="${selected ? "Wybrano punkt" : ""}" readonly required aria-label="Wybrany punkt">
      <p data-grenade-position>Najpierw wskaż punkt na mapie. Okno można zwinąć.</p>${form}`, label, {
      render: (_event, dialog) => {
        const root = dialog.element;
        if (root.dataset.grenadeBound) return;
        root.dataset.grenadeBound = "true";
        const update = () => {
          clear();
          if (!selected || canvas.scene?.id !== sceneId) return;
          clear = drawArea(kind, selected, pixelsPerMeter);
          root.querySelector('[name="pointChosen"]').value = "Wybrano punkt";
          const distance = origin ? Math.hypot(selected.x - origin.x, selected.y - origin.y) / pixelsPerMeter : null;
          const additional = Number(root.querySelector('[name="additional"]')?.value) || 0;
          let description = "Punkt wybrany na mapie. ";
          if (distance !== null) description += `Odległość ${fmt(distance)} m. `;
          if (actor && distance !== null) {
            const range = grenadeRangePenalty(distance, calculateAttributeValue(actor, "budowa"));
            const penalties = grenadePenalties(actor);
            const total = range + penalties + additional;
            const level = Math.min(DIFFICULTY_LABELS.length - 1, calculateDifficultyIndexFromPercentage(total) + (calculateSkillValue(actor, "rzucanie") > 0 ? 0 : 1));
            description += `Odległość i Budowa: ${fmt(range)}%; rany, pancerz i efekty: ${fmt(penalties)}%. Razem ${fmt(total)}% → ${DIFFICULTY_LABELS[level]}${calculateSkillValue(actor, "rzucanie") > 0 ? "" : " (+1 PT za brak Rzucania)"}.`;
          }
          root.querySelector("[data-grenade-position]").textContent = description;
        };
        root.addEventListener("input", update);
        root.querySelector("[data-grenade-pick]").addEventListener("click", async () => {
          stop();
          const stage = canvas.stage;
          const restore = () => { stop(); void dialog.maximize(); };
          const pointer = event => {
            if (event.button !== 0) { restore(); return; }
            if (canvas.scene?.id !== sceneId) { restore(); return; }
            const p = event.getLocalPosition(stage); selected = { x: p.x, y: p.y };
            update(); restore();
          };
          const key = event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); restore(); } };
          stop = () => { stage.off("pointerdown", pointer); document.removeEventListener("keydown", key, true); };
          stage.on("pointerdown", pointer); document.addEventListener("keydown", key, true);
          await dialog.minimize();
        });
        update();
      }
    });
    if (!answer) return null;
    if (!selected || canvas.scene?.id !== sceneId) throw new Error("Mapa zmieniła się lub nie wskazano punktu. Wskaż go ponownie.");
    return { ...answer, point: selected, sceneId, pixelsPerMeter };
  } finally { stop(); clear(); Hooks.off("canvasTearDown", teardown); }
}
function grenadePenalties(actor) {
  return calculateWoundPenaltyPercent(actor) + calculateArmorPenaltyPercent(actor, "zrecznosc")
    + sumModifierSources(collectTestModifierSources(actor, { attributeKey: "zrecznosc", skillKey: "rzucanie" }));
}

export function prepareGrenades(actor) {
  const status = prepareActorCombatStatus(actor);
  return {
    items: actor.items.filter(item => grenadeKind(item)).map(item => {
      const code = grenadeNextAction(actor, item);
      return { id: item.id, name: item.name, quantity: item.system.quantity, kind: GRENADE_KINDS[grenadeKind(item)],
        code, next: GRENADE_ACTIONS[code].name, duration: GRENADE_ACTIONS[code].duration,
        armed: Boolean(item.getFlag(scope, "grenadeArmed")), isGM: game.user.isGM,
        disabled: item.system.quantity < 1 || status.unconscious || (game.combat?.started && !status.canDeclareAction) };
    }),
    explosions: grenadeExplosions(actor).map(e => ({ ...e, isGM: game.user.isGM })),
    stunned: Boolean(actor.getFlag(scope, "grenadeStun")), isGM: game.user.isGM
  };
}

export async function requestGrenadeAction(actor, code = "", itemId = "") {
  return guarded(`request:${actor.uuid}`, async () => {
    const inCombat = access(actor);
    let item = actor.items.get(itemId);
    if (!item) {
      const items = actor.items.filter(i => grenadeKind(i) && i.system.quantity > 0);
      if (!items.length) throw new Error("Dodaj granat w zakładce Ekwipunek.");
      const answer = await input("Wybierz granat", `<label>Granat<select name="id">${items.map(i => `<option value="${escape(i.id)}">${escape(i.name)} (${i.system.quantity})</option>`).join("")}</select></label>`, "Dalej");
      if (!answer) return false;
      item = actor.items.get(answer.id);
    }
    code ||= grenadeNextAction(actor, item);
    const definition = GRENADE_ACTIONS[code];
    if (!definition) return false;
    const configuration = { id: foundry.utils.randomID(), itemId: item.id, kind: grenadeKind(item), name: item.name, code };
    if (code === "drawGrenade") {
      const choices = ["right", "left"].filter(hand => !actor.system.hands?.[hand]);
      if (!choices.length) throw new Error("Najpierw odłóż przedmiot, aby zwolnić dłoń.");
      const answer = await input(definition.name, `<label>Dłoń<select name="hand">${choices.map(hand => `<option value="${hand}">${hand === "left" ? "Lewa" : "Prawa"}</option>`).join("")}</select></label><p>Koszt: 2 segmenty.</p>`, inCombat ? "Zadeklaruj dobycie" : "Dobądź");
      if (!answer) return false;
      configuration.hand = answer.hand;
    } else if (code === "armGrenade") {
      validateGrenadeAction(actor, item, code);
      if (!await input("Wyciągnięcie zawleczki", "<p>Koszt: 1 segment. Następnie rzut kosztuje 2 segmenty. Podstawka wspomina o wybuchu przeważnie po 6 sekundach. Moment wybuchu zatwierdza MG; także gdy granat pozostanie w dłoni.</p>", "Wyciągnij zawleczkę")) return false;
    } else {
      validateGrenadeAction(actor, item, code);
      if (!inCombat) throw new Error("Rzut granatem rozliczamy w segmentach. Dodaj postać do walki i rozpocznij ją; przygotowanie granatu jest dostępne również poza walką.");
      const token = tokenFor(actor), origin = grenadeCenter(token);
      if (!origin) throw new Error("Umieść token rzucającego na mapie.");
      const answer = await pointDialog({ title: `Rzut granatem: ${item.name}`, kind: configuration.kind, origin, actor,
        text: "Wskaż miejsce, w które rzucasz. Test Rzucania na 1k20 nastąpi w drugim segmencie. Okręgi pokazują strefy wybuchu, a nie maksymalny zasięg rzutu.",
        form: '<label>Dodatkowe utrudnienie lub ułatwienie (%)<input name="additional" type="number" step="any" value="0" required></label><p>Dodatnie = utrudnienie, ujemne = ułatwienie. Rzut na ślepo, przeszkody i warunki ustal z MG.</p>', label: "Zadeklaruj rzut — 2 segmenty" });
      if (!answer) return false;
      Object.assign(configuration, { point: answer.point, sceneId: answer.sceneId, additional: Number(answer.additional), tokenId: token.id });
    }
    if (access(actor) !== inCombat) throw new Error("Stan walki zmienił się. Ponów deklarację.");
    validateGrenadeAction(actor, item, code, configuration.hand);
    if (grenadeKind(item) !== configuration.kind) throw new Error("Zmieniono rodzaj granatu. Ponów deklarację.");
    if (!inCombat) return applyPreparation(actor, configuration);
    const declared = await declareSegmentAction(actor, `${definition.name}: ${item.name}`, definition.duration,
      { ...definition, actionCode: code, grenadeConfiguration: configuration });
    if (declared && definition.duration === 1) await resolveGrenadeAction(actor);
    return declared;
  });
}
async function applyPreparation(actor, config) {
  const item = actor.items.get(config.itemId);
  const receipt = config.code === "drawGrenade" ? actor : item;
  if (receipt?.getFlag(scope, "grenadePreparationReceipt") === config.id) return true;
  validateGrenadeAction(actor, item, config.code, config.hand);
  if (config.code === "drawGrenade") await actor.update({ [`system.hands.${config.hand}`]: item.id, [`flags.${scope}.grenadePreparationReceipt`]: config.id });
  else await item.update({ [`flags.${scope}.grenadeArmed`]: true, [`flags.${scope}.grenadePreparationReceipt`]: config.id });
  return true;
}

export async function resolveGrenadeAction(actor) {
  return guarded(`action:${actor.uuid}`, async () => {
    const combat = game.combat, combatant = participant(actor), action = getSegmentAction(combatant);
    const config = action?.grenadeConfiguration;
    if (!actor.isOwner || !config || action.resolved || action.interrupted || action.effectCode !== "grenade") return false;
    const current = () => game.combat === combat && combat.combatant?.id === combatant.id
      && tick() === action.endsAtTick && getSegmentAction(combatant)?.grenadeConfiguration?.id === config.id
      && !getSegmentAction(combatant)?.resolved && !getSegmentAction(combatant)?.interrupted;
    if (!current() || (!action.grenadeResult && !allowCombatAction(actor))) return false;
    const saveAction = async changes => {
      if (!current()) throw new Error("Bieżąca akcja zmieniła się.");
      await combatant.setFlag(scope, "segmentAction", { ...getSegmentAction(combatant), ...changes });
    };
    if (config.code !== "throwGrenade") {
      await applyPreparation(actor, config);
      await markCurrentSegmentActionResolved(actor, "Wykonano czynność granatu"); return true;
    }
    const item = actor.items.get(config.itemId);
    if (!item) throw new Error("Przywróć granat używany w tej akcji.");
    let result = action.grenadeResult ? structuredClone(action.grenadeResult) : null;
    if (!result) {
      validateGrenadeAction(actor, item, config.code);
      if (canvas.scene?.id !== config.sceneId || grenadeKind(item) !== config.kind) throw new Error("Przywróć mapę i rodzaj granatu z deklaracji.");
      const token = canvas.tokens.get(config.tokenId), origin = grenadeCenter(token);
      if (!origin || token.actor?.uuid !== actor.uuid) throw new Error("Nie znaleziono tokenu rzucającego.");
      const pixelsPerMeter = scale(), distance = Math.hypot(config.point.x - origin.x, config.point.y - origin.y) / pixelsPerMeter;
      const total = grenadeRangePenalty(distance, calculateAttributeValue(actor, "budowa")) + grenadePenalties(actor) + config.additional;
      const stored = combatant.getFlag(scope, "combatSkillUsage");
      const usage = stored?.round === combat.round ? structuredClone(stored) : { round: combat.round, spentBySkill: {} };
      const skill = calculateSkillValue(actor, "rzucanie"), available = calculateAvailableCombatSkillPoints(actor, usage, "rzucanie");
      if (available.blockedByPreviousSpending) throw new Error("Wcześniejsze wydatki nie pozwalają użyć kolejnej Umiejętności w tej turze.");
      const snapshot = JSON.stringify([item.system, actor.system.hands]);
      const roll = await new foundry.dice.Roll("1d20").evaluate();
      const natural = roll.dice[0].results[0].result;
      // Zapis wyniku przed oknem wydawania punktów zapobiega ponawianiu kości.
      result = { natural, distance, pixelsPerMeter, total, skill, dexterity: calculateAttributeValue(actor, "zrecznosc"),
        usage, available: available.availablePoints, snapshot, roll: roll.toJSON() };
      await saveAction({ grenadeResult: result });
    }
    if (!result.evaluated) {
      // Kość już zapisana: dokończenie fizycznie wykonanego rzutu nie jest
      // nową akcją, również jeśli postać w międzyczasie straci przytomność.
      const spent = isUnconscious(actor) ? [0] : await selectSpentSkillPoints(actor, "Rzucanie granatem", result.available, [result.natural]);
      if (!current()) return false;
      if (JSON.stringify([item.system, actor.system.hands]) !== result.snapshot) throw new Error("Stan granatu lub dłoni zmienił się. Przywróć stan z chwili rzutu, aby dokończyć wynik.");
      result.evaluated = calculateRangedShotResult({ dexterity: result.dexterity, naturalResults: [result.natural],
        difficultyPercentage: result.total, skillLevel: result.skill, spentSkillPointsByDie: spent, reliabilityThreshold: Infinity });
      // Granat nie jest bronią palną: naturalna 20 to porażka, nigdy zacięcie.
      result.evaluated.requiresJamRoll = false;
      result.usage.spentBySkill.rzucanie = (result.usage.spentBySkill.rzucanie ?? 0) + spent[0];
      result.failurePoints = result.evaluated.testPassed ? 0 : Math.max(0, -result.evaluated.evaluatedDice[0].pointsDifference);
      await saveAction({ grenadeResult: result });
    }
    if (!result.usageApplied) {
      await combatant.setFlag(scope, "combatSkillUsage", result.usage);
      result.usageApplied = true; await saveAction({ grenadeResult: result });
    }
    if (!result.announced) {
      await foundry.dice.Roll.fromData(result.roll).toMessage({ speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
        flavor: `<strong>Rzut granatem: ${escape(config.name)}</strong><p>${fmt(result.distance)} m; modyfikatory ${fmt(result.total)}%; próg ${result.evaluated.successThreshold}. ${result.evaluated.testPassed ? "Trafiono we wskazany punkt." : `Chybienie; ${result.failurePoints} PP${result.natural === 20 ? "; naturalna 20 — automatyczna porażka" : ""}. Kierunek i ostateczne miejsce wybuchu zatwierdza MG.`}</p>` });
      result.announced = true; await saveAction({ grenadeResult: result });
    }
    let explosion = readExplosion(actor, config.id);
    if (!explosion) {
      explosion = { id: config.id, name: config.name, kind: config.kind, itemId: item.id, sceneId: config.sceneId,
        point: config.point, pixelsPerMeter: result.pixelsPerMeter, distance: result.distance,
        failed: !result.evaluated.testPassed, failurePoints: result.failurePoints,
        automaticFailure: result.natural === 20, ready: false, thrownRound: combat.round, thrownSegment: getCombatSegment(combat) };
      await saveExplosion(actor, explosion);
    }
    await commitGrenade(actor, item, explosion);
    await markCurrentSegmentActionResolved(actor, "Granat rzucony — miejsce i moment wybuchu zatwierdza MG");
    return true;
  });
}

// Receipts are written together with inventory mutations. An interrupted save
// can be resumed without consuming a second grenade or repeating a throw.
async function commitGrenade(actor, item, explosion) {
  if (readExplosion(actor, explosion.id)?.ready) return;
  if (!grenadeKind(item)) throw new Error("Przywróć granat, aby dokończyć zapis jego zużycia.");
  if (item.getFlag(scope, "grenadeThrowReceipt") !== explosion.id) {
    if (item.system.quantity < 1) throw new Error("Brak granatu do rozliczenia. Przywróć jego ilość.");
    await item.update({ "system.quantity": item.system.quantity - 1, [`flags.${scope}.grenadeArmed`]: false,
      [`flags.${scope}.grenadeThrowReceipt`]: explosion.id });
  }
  const hands = Object.fromEntries(["left", "right"].filter(hand => actor.system.hands?.[hand] === item.id).map(hand => [`system.hands.${hand}`, ""]));
  await actor.update({ ...hands, [`flags.${scope}.grenadeExplosions.${explosion.id}.ready`]: true });
}

export async function detonateHeldGrenade(actor, itemId) {
  return guarded(`held:${actor.uuid}`, async () => {
    assertGM();
    const item = actor.items.get(itemId);
    if (!grenadeKind(item) || !item.getFlag(scope, "grenadeArmed") || item.system.quantity < 1) return false;
    const action = getSegmentAction(participant(actor));
    if (action?.grenadeResult && !action.resolved && action.grenadeConfiguration?.itemId === itemId) throw new Error("Najpierw dokończ rozpoczęty rzut tego granatu.");
    const token = tokenFor(actor), point = grenadeCenter(token);
    if (!point) throw new Error("Umieść token postaci na mapie.");
    if (!await input("Wybuch nierzuconego granatu (MG)", `<p>${escape(item.name)} pozostaje odbezpieczony. Rozliczyć wybuch przy postaci? W kolejnym oknie można poprawić punkt, np. gdy upuściła granat.</p>`, "Rozlicz granat")) return false;
    let explosion = grenadeExplosions(actor).find(e => e.itemId === itemId && e.held && !e.ready);
    explosion ??= { id: foundry.utils.randomID(), name: item.name, kind: grenadeKind(item), itemId, held: true,
      sceneId: canvas.scene.id, point: { x: point.x, y: point.y }, pixelsPerMeter: scale(), failed: false, ready: false };
    await saveExplosion(actor, explosion);
    await commitGrenade(actor, item, explosion);
    return true;
  });
}

async function confirmVictims(explosion) {
  const candidates = grenadeCandidates(explosion.kind, explosion.point, explosion.pixelsPerMeter, canvas.tokens.placeables);
  const defaults = candidates.map(grenadeVictimDefaults);
  const html = candidates.map((c, i) => `<fieldset><legend>${escape(c.name)} — ${fmt(c.distance)} m${c.privateRoll ? " (ukryty token)" : ""}</legend>
    <label><input name="include${i}" type="checkbox" data-include="${i}" checked> Uwzględnij postać</label>
    <p><strong>Wyliczone z odległości:</strong> ${c.wounds.map(code => ({ K: "1 rana krytyczna", C: "1 rana ciężka", L: "1 rana lekka" })[code]).join(" + ") || "brak ran stref"}; odłamki: ${c.fragments}.</p>
    ${!c.wounds.length && !c.fragments ? `<p><strong>Ta odległość nie powoduje ran.</strong> ${c.prone ? "Postać leży, więc nie otrzyma też przewrócenia ani oszołomienia." : "Pozostaje przewrócenie i oszołomienie."}</p>` : ""}
    <label><input name="blast${i}" type="checkbox" checked> Zastosuj rany stref (odznacz, jeśli osłona chroni przed nimi)</label>
    <div class="form-group"><label>Rany stref do nałożenia</label><div class="form-fields">
      ${Object.entries({ K: "Krytyczne", C: "Ciężkie", L: "Lekkie" }).map(([code, label]) => `<label>${label}<input name="wounds${code}${i}" type="number" min="0" max="1" step="1" value="${defaults[i].wounds[code]}" required></label>`).join("")}
    </div></div>
    <label><input name="prone${i}" type="checkbox" data-prone="${i}" data-fragments="${c.fragments}" ${c.prone ? "checked" : ""}> Postać leży — bez przewrócenia i oszołomienia</label>
    <label>Liczba odłamków do rozpatrzenia<input name="fragments${i}" type="number" min="0" max="${c.fragments}" step="1" value="${defaults[i].fragments}" required></label>
    <label><input name="stun${i}" type="checkbox" ${defaults[i].stunned ? "checked" : ""} ${c.stunned ? "" : "disabled"}> Przewrócenie i oszołomienie</label>
    <label>Ochrona pancerza — decyzja MG<select name="armor${i}"><option value="generic">Zwykła redukcja</option><option value="ballistic">Redukcja balistyczna</option><option value="none">Pancerz nie chroni</option></select></label>
    <label>Przebicie pancerza — ustala MG (0 = brak)<input name="penetration${i}" type="number" min="0" step="1" value="0" required></label>
  </fieldset>`).join("");
  const answer = await input("Wybuch — zatwierdź poszkodowanych (MG)", `<p>Osoby według środków tokenów w rzucie z góry, włącznie z rzucającym i sojusznikami. Ściany, wysokość, uskoki i osłony oceń przed zatwierdzeniem. Połączone tokeny tej samej postaci liczymy raz, według najbliższego.</p>
    <p><strong>Wartości są już uzupełnione.</strong> Zatwierdzenie uruchomi losowanie siły odłamków i lokacji, uwzględni pancerze oraz zapisze rany na kartach po rozpatrzeniu odporności na ból. MG może najpierw skorygować poniższe wartości.</p>
    <p>Leżący otrzymuje połowę odłamków. Nieparzystą połowę domyślnie zaokrąglamy w górę — to umowna propozycja, ponieważ podstawka nie określa zaokrąglania. MG może zmienić wynik; opis obok tabeli proponuje zamiast tego o 3 odłamki mniej.</p>
    <p>Domyślnie uwzględniamy zwykłą redukcję założonego pancerza i przebicie 0. MG może zmienić te ustawienia; podstawka nie podaje tu szczególnego PP.</p>${html || "<p><strong>Brak postaci w zasięgu — ten wybuch nie nałoży ran.</strong> Zamknij okno, jeśli chcesz najpierw sprawdzić pozycje tokenów.</p>"}`, candidates.length ? "Zastosuj wyliczone skutki" : "Zakończ wybuch bez poszkodowanych", {
    render: (_event, dialog) => {
      if (dialog.element.dataset.victimsBound) return;
      dialog.element.dataset.victimsBound = "true";
      dialog.element.addEventListener("change", event => {
        if (event.target.dataset.include !== undefined) {
          for (const field of event.target.closest("fieldset").querySelectorAll("input, select")) {
            if (field !== event.target) field.disabled = !event.target.checked || (field.name === `stun${event.target.dataset.include}` && !candidates[Number(event.target.dataset.include)].stunned);
          }
          return;
        }
        const i = event.target.dataset.prone;
        if (i === undefined) return;
        const n = Number(event.target.dataset.fragments), prone = event.target.checked;
        dialog.element.querySelector(`[name="fragments${i}"]`).value = String(prone ? Math.ceil(n / 2) : n);
        dialog.element.querySelector(`[name="stun${i}"]`).checked = !prone && candidates[Number(i)].stunned;
      });
    }
  });
  if (!answer) return null;
  if (canvas.scene?.id !== explosion.sceneId) throw new Error("Przywróć mapę wybuchu.");
  const latest = grenadeCandidates(explosion.kind, explosion.point, explosion.pixelsPerMeter, canvas.tokens.placeables);
  if (JSON.stringify(latest) !== JSON.stringify(candidates)) throw new Error("Tokeny zmieniły pozycję. Ponownie zatwierdź osoby w obszarze.");
  return candidates.flatMap((c, i) => {
    if (!checked(answer[`include${i}`])) return [];
    const fragments = Number(answer[`fragments${i}`]), penetration = Number(answer[`penetration${i}`]);
    if (String(answer[`fragments${i}`] ?? "").trim() === "" || String(answer[`penetration${i}`] ?? "").trim() === ""
      || !Number.isInteger(fragments) || fragments < 0 || fragments > c.fragments || !Number.isInteger(penetration) || penetration < 0
      || !["none", "generic", "ballistic"].includes(answer[`armor${i}`])) throw new Error("Podaj poprawną liczbę odłamków, przebicie i ochronę pancerza.");
    const wounds = checked(answer[`blast${i}`]) ? ["K", "C", "L"].flatMap(code => {
      const value = answer[`wounds${code}${i}`], count = Number(value);
      if (String(value ?? "").trim() === "" || !Number.isInteger(count) || count < 0 || count > 1) throw new Error("Podaj liczbę ran każdego rodzaju: 0 albo 1.");
      return Array(count).fill(code);
    }) : [];
    return [{ ...c, wounds, fragments,
      stunned: c.stunned && checked(answer[`stun${i}`]) && !checked(answer[`prone${i}`]),
      armor: answer[`armor${i}`], penetration, hits: [] }];
  });
}

export async function resolveGrenadeExplosion(actor, id) {
  return guarded(`explosion:${actor.uuid}:${id}`, async () => {
    assertGM();
    let state = structuredClone(readExplosion(actor, id));
    if (!state || state.completed) return false;
    if (!state.ready) {
      await commitGrenade(actor, actor.items.get(state.itemId), state);
      state.ready = true;
    }
    if (canvas.scene?.id !== state.sceneId) throw new Error("Otwórz mapę, na której rzucono granat.");
    const save = async () => { assertGM(); await saveExplosion(actor, state); };
    if (!state.confirmedPoint) {
      const scatter = state.failed ? grenadeScatter(state.distance, state.failurePoints) : 0;
      const answer = await pointDialog({ title: `Wybuch (MG): ${state.name}`, kind: state.kind, point: state.point,
        text: `${state.failed ? `Chybienie: ${state.failurePoints} PP; odchylenie z tabeli ${fmt(scatter)} m. ${state.automaticFailure && !state.failurePoints ? "Naturalna 20 oznacza porażkę, ale nie daje dodatnich PP — rozstrzygnij miejsce zgodnie z sytuacją." : ""} Wskaż rzeczywisty punkt wybuchu, uwzględniając kierunek ustalony przez MG i przeszkody.` : "Rzut trafił we wskazany punkt (lub granat nie został rzucony). Możesz poprawić miejsce zgodnie z sytuacją."}
        Podstawka mówi o wybuchu przeważnie po 6 sekundach. Zatwierdź, gdy według MG następuje wybuch.`, label: "Teraz wybucha — wybierz poszkodowanych" });
      if (!answer) return false;
      state.point = answer.point; state.pixelsPerMeter = answer.pixelsPerMeter; state.confirmedPoint = true; await save();
    }
    if (!state.targets) {
      const clear = drawArea(state.kind, state.point, state.pixelsPerMeter);
      try { state.targets = await confirmVictims(state); } finally { clear(); }
      if (!state.targets) return false;
      await save();
    }
    for (const targetState of state.targets) {
      const target = await fromUuid(targetState.actorUuid);
      if (!target?.isOwner) throw new Error(`Przywróć postać ${targetState.name}, aby dokończyć wybuch.`);
      if (!targetState.generated) {
        targetState.hits = targetState.wounds.map((severity, i) => ({ id: foundry.utils.randomID(), severity, label: `Wybuch — rana strefy ${i + 1}` }));
        for (let i = 0; i < targetState.fragments; i++) targetState.hits.push({ id: foundry.utils.randomID(), fragment: true, label: `Odłamek ${i + 1}` });
        targetState.generated = true; await save();
      }
      for (let i = 0; i < targetState.hits.length; i++) {
        let hit = targetState.hits[i];
        if (hit.completed) continue;
        if (hit.fragment && !hit.fragmentRoll) {
          const roll = await new foundry.dice.Roll("1d20").evaluate();
          hit.fragmentRoll = roll.total; hit.severity = grenadeFragmentDamage(roll.total); await save();
          await roll.toMessage({ ...gmOnlyMessageData(targetState.privateRoll), speaker: foundry.documents.ChatMessage.getSpeaker({ actor: target }),
            flavor: `${escape(state.name)} — ${escape(hit.label)}: siła obrażeń` });
        }
        if (hit.severity === "GM") {
          const answer = await input(`${target.name} — odłamek: wynik 5`, '<p>Podstawka przypisuje 5 do przedziałów 1–5 (Ciężka) i 5–10 (Lekka). MG rozstrzyga ten wynik.</p><select name="severity" required><option value="" selected disabled>Wybierz obrażenia</option><option value="C">Ciężka</option><option value="L">Lekka</option></select>', "Zatwierdź");
          if (!answer || !["C", "L"].includes(answer.severity)) return false;
          hit.severity = answer.severity; await save();
        }
        if (!hit.severity) { hit.completed = true; hit.missed = true; await save(); continue; }
        if (!hit.locationRoll) {
          const roll = await new foundry.dice.Roll("1d20").evaluate();
          hit.locationRoll = roll.total; hit.location = getHitLocation(roll.total); await save();
          await roll.toMessage({ ...gmOnlyMessageData(targetState.privateRoll), speaker: foundry.documents.ChatMessage.getSpeaker({ actor: target }),
            flavor: `${escape(state.name)} — ${escape(hit.label)}: lokacja` });
        }
        const done = await resolveProjectileInjury(hit, target, { name: state.name, damageCode: `D_${hit.severity}`,
          armorPenetration: targetState.penetration, armorType: targetState.armor, privateRoll: targetState.privateRoll,
          injurySource: "wybuch granatu", locationExplanation: "Tabela lokacji kończy się na 19, a podstawka poleca rzut k20 dla ran granatu. Wynik 20 nie wskazuje automatycznie głowy. MG wybiera lokację." },
          async updated => { targetState.hits[i] = updated; await save(); });
        if (!done) {
          ui.notifications.info(`Wybuch nie został jeszcze w pełni rozliczony: ${targetState.name}, ${hit.label}. Użyj „Wybuch / dokończ obrażenia”, aby kontynuować.`);
          return false;
        }
      }
      if (targetState.stunned && !targetState.stunApplied) {
        // Repeated explosions refresh the same condition rather than stack +30%.
        if (target.getFlag(scope, "grenadeStunReceipts")?.[state.id] !== true) {
          await target.update({ [`flags.${scope}.grenadeStun`]: true, [`flags.${scope}.grenadeStunReceipts.${state.id}`]: true });
          if (target.toggleStatusEffect) await target.toggleStatusEffect("prone", { active: true });
        }
        targetState.stunApplied = true; await save();
      }
      if (!targetState.announced) {
        await chat(target, `<strong>${escape(state.name)} — ${escape(targetState.name)}, ${fmt(targetState.distance)} m</strong>
          ${!targetState.hits.length ? "<p>Brak ran i odłamków w zatwierdzonym rozliczeniu.</p>" : ""}
          <ul>${targetState.hits.map(hit => `<li>${escape(hit.label)}: ${hit.missed ? "nie zranił" : `${HIT_LOCATION_LABELS[hit.location]} — ${hit.damage?.prevented ? "zatrzymane przez pancerz" : escape(hit.damage?.finalDamageName)}`}</li>`).join("")}</ul>
          ${targetState.stunned ? "<p>Przewrócenie i oszołomienie: +30% do testów. Na początku tury można wykonać Przeciętny test Budowy.</p>" : ""}`, targetState.privateRoll);
        targetState.announced = true; await save();
      }
    }
    state.completed = true; await save();
    const hits = state.targets.flatMap(target => target.hits ?? []);
    const injuries = hits.filter(hit => hit.completed && !hit.missed && hit.damage && !hit.damage.prevented).length;
    const prevented = hits.filter(hit => hit.damage?.prevented).length;
    const stunned = state.targets.filter(target => target.stunApplied).length;
    ui.notifications.info(`Rozliczono wybuch: postacie ${state.targets.length}, nałożone rany ${injuries}, trafienia zatrzymane przez pancerz ${prevented}, oszołomienie ${stunned}.`);
    return true;
  });
}

export async function recoverGrenadeStun(actor) {
  return guarded(`stun:${actor.uuid}`, async () => {
    if (!actor.isOwner || !actor.getFlag(scope, "grenadeStun") || !allowCombatAction(actor)) return false;
    const combat = game.combat, combatant = participant(actor);
    const roundKey = combat?.started ? `${combat.id}:${combat.round}` : null;
    if (roundKey && (combat.combatant?.id !== combatant?.id || getCombatSegment(combat) !== 1)) throw new Error("Test ustąpienia oszołomienia wykonaj na początku swojej tury (segment 1).");
    if (roundKey && actor.getFlag(scope, "grenadeStunTest") === roundKey) throw new Error("Test wykonano już w tej turze.");
    const result = await rollAttribute(actor, "budowa", { fixedDifficultyIndex: 1, fixedTestType: "closed", modal: false,
      testTitle: "Ustąpienie oszołomienia po wybuchu", testDescription: "Przeciętny test Budowy na początku tury. Sukces usuwa oszołomienie; postać nadal leży.",
      canRoll: () => Boolean(actor.getFlag(scope, "grenadeStun")) && (!roundKey || (game.combat === combat && `${combat.id}:${combat.round}` === roundKey && getCombatSegment(combat) === 1 && combat.combatant?.id === combatant.id)) });
    if (!result) return false;
    await actor.update({ ...(roundKey ? { [`flags.${scope}.grenadeStunTest`]: roundKey } : {}), ...(result.testPassed ? { [`flags.${scope}.grenadeStun`]: false } : {}) });
    return result.testPassed;
  });
}
