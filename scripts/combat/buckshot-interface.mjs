import { buckshotHits, buckshotProfile, supportsBuckshot, hasPendingBuckshotDamage } from "./buckshot.mjs";
import { getSegmentAction, calculateSegmentTick, getCombatSegment } from "./segments.mjs";
import { calculateAvailableCombatSkillPoints, calculateRangedShotResult, selectSpentSkillPoints, selectHitDie, classifyJamSeverity, describeJamCheck, JAM_STATE_LABELS } from "./ranged-shot.mjs";
import { calculateAttributeValue, calculateSkillValue } from "../effects/modifiers.mjs";
import { usableFirearms } from "./weapon-handling-state.mjs";
import { allowCombatAction, isUnconscious } from "./action-access.mjs";
import { resolveProjectileInjury } from "./projectile-injury.mjs";
import { HIT_LOCATION_LABELS } from "./damage-resolution.mjs";
import { collectBuckshotTargets } from "./buckshot-targets.mjs";
import { gmOnlyMessageData } from "../rolls/roll-visibility.mjs";
import { getShotAction, isShotTurn, reactionFor, reactionShotReady, saveShotAction } from "./overwatch.mjs";

const scope = "neuroshima";
const escape = value => foundry.utils.escapeHTML(String(value));
const snapshot = weapon => JSON.stringify(weapon.system);

export async function resolveBuckshot(actor, configuration = null, expectedAction = null) {
  try { return await resolve(actor, configuration, expectedAction); }
  catch (error) { ui.notifications.warn(`Nie zakończono strzału śrutem: ${error.message} Wznów rozliczenie na karcie strzelca.`); return false; }
}

async function resolve(actor, configuration, expectedAction) {
  const combat = game.combat;
  const reaction = reactionFor(actor);
  const combatant = reaction ? combat?.combatants.find(entry => entry.id === reaction.combatantId) : combat?.getCombatantsByActor(actor)[0];
  const action = getShotAction(combatant, getSegmentAction(combatant));
  const tick = calculateSegmentTick(combat?.round, getCombatSegment(combat));
  if (!actor.isOwner || !combatant || !isShotTurn(combatant)
    || action?.effectCode !== "rangedShot" || action.resolved || action.interrupted || action.endsAtTick !== tick
    || (expectedAction && (action.startedAtTick !== expectedAction.startedAtTick || action.actionCode !== expectedAction.actionCode
      || action.aimingConfiguration?.weaponId !== expectedAction.aimingConfiguration?.weaponId
      || action.aimingConfiguration?.targetTokenId !== expectedAction.aimingConfiguration?.targetTokenId))) return false;
  if (!hasPendingBuckshotDamage(action, actor) && !allowCombatAction(actor, { reaction: Boolean(action.reactionId) })) return false;
  const weapon = actor.items.get(action.aimingConfiguration?.weaponId);
  if (!weapon) throw new Error("Przywróć broń używaną do tego strzału.");
  const current = () => {
    const latest = getShotAction(combatant, getSegmentAction(combatant));
    return actor.isOwner && game.combat === combat && isShotTurn(combatant)
      && latest?.reactionId === action.reactionId
      && calculateSegmentTick(combat.round, getCombatSegment(combat)) === tick
      && latest?.startedAtTick === action.startedAtTick && latest.actionCode === action.actionCode
      && latest.aimingConfiguration?.weaponId === action.aimingConfiguration.weaponId
      && latest.aimingConfiguration?.targetTokenId === action.aimingConfiguration.targetTokenId
      && !latest.resolved && !latest.interrupted;
  };
  let state = action.buckshot ? structuredClone(action.buckshot) : null;
  let jamRoll = null;
  const save = async (changes = {}) => {
    if (!current()) throw new Error("Bieżąca akcja lub segment zmieniły się.");
    await saveShotAction(combatant, { ...getShotAction(combatant, getSegmentAction(combatant)), ...changes, buckshot: structuredClone(state) });
  };
  if (!state) {
    const target = canvas.tokens?.get(action.aimingConfiguration.targetTokenId);
    if (!configuration || configuration.weapon !== weapon || configuration.ammunitionKind !== "buckshot"
      || !supportsBuckshot(weapon) || !usableFirearms(actor).includes(weapon)) throw new Error("Wybierz gotową broń i warunki strzału śrutem.");
    if (target?.actor?.type !== "character") throw new Error("Wybierz cel z kartą postaci.");
    buckshotProfile(configuration.distanceMeters);
    const area = configuration.buckshotArea;
    if (area && (canvas.scene?.id !== area.sceneId || !canvas.tokens?.get(area.sourceId))) {
      throw new Error("Mapa lub token strzelca zmieniły się. Otwórz ponownie warunki strzału.");
    }
    const targets = area ? collectBuckshotTargets(area, canvas.tokens.placeables, {
      shooterUuid: actor.uuid, isGM: game.user.isGM,
      excludedTokenIds: game.user.isGM ? area.excludedTokenIds ?? [] : []
    }) : [{ targetUuid: target.actor.uuid, targetName: target.name, distanceMeters: configuration.distanceMeters }];
    const before = weapon.system.currentAmmunition, weaponSnapshot = snapshot(weapon);
    const assertReady = () => {
      if (!current() || (action.reactionId && !reactionShotReady(actor)) || isUnconscious(actor) || snapshot(weapon) !== weaponSnapshot || !usableFirearms(actor).includes(weapon)) {
        throw new Error("Stan strzelca, broni lub akcji zmienił się podczas rzutu. Nie zużyto naboju.");
      }
    };
    const skillKey = configuration.skillKey;
    const skillLevel = Math.max(0, calculateSkillValue(actor, skillKey));
    const stored = combatant.getFlag(scope, "combatSkillUsage");
    const usage = stored?.round === combat.round ? structuredClone(stored) : { round: combat.round, spentBySkill: {} };
    const available = calculateAvailableCombatSkillPoints(actor, usage, skillKey);
    if (available.blockedByPreviousSpending) throw new Error("Wcześniejsze wydatki przekroczyły limit wspólnej puli Umiejętności.");
    const diceCount = 1 + Math.max(0, Math.min(Number(action.aimingBonusDice) || 0, 2));
    const roll = await new foundry.dice.Roll(`${diceCount}d20`).evaluate();
    const naturalResults = roll.dice[0].results.map(die => die.result);
    const spent = await selectSpentSkillPoints(actor, "strzelanie śrutem", available.availablePoints, naturalResults);
    assertReady();
    const result = calculateRangedShotResult({ dexterity: calculateAttributeValue(actor, "zrecznosc"), naturalResults,
      difficultyPercentage: configuration.totalDifficultyPercentage, skillLevel, spentSkillPointsByDie: spent,
      reliabilityThreshold: weapon.system.misfireRoll });
    usage.spentBySkill[skillKey] = (usage.spentBySkill[skillKey] ?? 0) + spent.reduce((sum, value) => sum + value, 0);
    state = { id: foundry.utils.randomID(), before, weaponSnapshot, targetUuid: target.actor.uuid, targetName: target.name,
      weaponName: weapon.name, distanceMeters: configuration.distanceMeters, calledLocation: configuration.conditions.calledLocation,
      result, usage, hits: null, jam: null, area: area ?? null, targets };
    // Wynik zapisujemy przed wyborem kości obrażeń i przed pobraniem naboju.
    await save();
    await roll.toMessage({ speaker: foundry.documents.ChatMessage.getSpeaker({ actor }), flavor:
      `<strong>Strzał śrutem: ${escape(weapon.name)} → ${escape(target.name)}</strong><br>Dystans celu testu: ${state.distanceMeters.toLocaleString("pl-PL", { maximumFractionDigits: 2 })} m; PP pancerza: 0.<br>${state.area ? `Obszar na mapie: kąt ${state.area.angle}°, kierunek ${state.area.direction}°, zasięg 20 m. Wspólny wynik testu i PS dla postaci w stożku; rany według odległości każdej postaci i jej pancerza.<br>` : ""}Kości: ${naturalResults.join(", ")}; wydane punkty Umiejętności: ${spent.join(", ")}; próg: ${result.successThreshold}.<br>Modyfikatory: ${configuration.breakdown.map(entry => `${escape(entry.label)} ${entry.percent}%`).join("; ")}.<br>${escape(describeJamCheck(naturalResults, weapon.system.misfireRoll))}<br>${result.requiresJamRoll ? "Zacięcie — broń nie wystrzeliła. Dodatkowy rzut k20 określa rodzaj zacięcia." : result.testPassed ? "Trafienie — obrażenia z jednej wybranej kości." : "Pudło."}` });
  }
  if (!state.usageApplied) {
    if (!current()) throw new Error("Bieżąca akcja zmieniła się.");
    await combatant.setFlag(scope, "combatSkillUsage", state.usage);
    state.usageApplied = true; await save();
  }
  if (!state.hits) {
    if (state.result.requiresJamRoll) {
      const roll = await new foundry.dice.Roll("1d20").evaluate();
      jamRoll = roll;
      const result = roll.dice[0].results[0].result;
      state.jam = { result, state: classifyJamSeverity(result), roll: roll.toJSON?.() ?? null };
      state.hits = [];
    } else {
      const hitDie = await selectHitDie(state.result.evaluatedDice);
      state.hitDie = hitDie;
      // Starsze rozpoczęte strzały zachowują pojedynczy cel.
      const targets = state.targets ?? [{ targetUuid: state.targetUuid, distanceMeters: state.distanceMeters }];
      state.hits = targets.flatMap(target => buckshotHits({ distanceMeters: target.distanceMeters, hitDie,
        calledLocation: target.targetUuid === state.targetUuid ? state.calledLocation : null })
        .map(hit => ({ ...hit, id: foundry.utils.randomID(), targetUuid: target.targetUuid,
          privateRoll: Boolean(target.privateRoll) })));
    }
    await save();
  }
  if (weapon.getFlag(scope, "buckshotReceipt") !== state.id) {
    if (!allowCombatAction(actor, { reaction: Boolean(action.reactionId) })) return false;
    if (!current() || (action.reactionId && !reactionShotReady(actor)) || snapshot(weapon) !== state.weaponSnapshot || !usableFirearms(actor).includes(weapon)) {
      throw new Error("Broń lub amunicja zmieniły się przed wystrzałem. Przywróć poprzedni stan albo przerwij akcję.");
    }
    await weapon.update({ "system.currentAmmunition": state.before - (state.jam ? 0 : 1),
      ...(state.jam ? { "system.jamState": state.jam.state, "system.jamSeverityRoll": state.jam.result }
        : { "system.needsCycling": Boolean(weapon.system.requiresCycling) }),
      [`flags.${scope}.buckshotReceipt`]: state.id });
  }
  if (state.jam && !state.jam.announced) {
    const message = { speaker: foundry.documents.ChatMessage.getSpeaker({ actor }), flavor:
      `<strong>Zacięcie: ${escape(state.weaponName)}</strong><br>Rodzaj zacięcia — k20: ${state.jam.result}.<br><strong>${JAM_STATE_LABELS[state.jam.state]}</strong><br>Broń nie wystrzeliła. Nie zużyto naboju; brak obrażeń. Usuń zacięcie przed kolejnym strzałem.` };
    const roll = jamRoll ?? (state.jam.roll ? foundry.dice.Roll.fromData(state.jam.roll) : null);
    if (roll) await roll.toMessage(message);
    else await foundry.documents.ChatMessage.create({ speaker: message.speaker, content: message.flavor });
    state.jam.announced = true;
    await save();
  }
  const blocked = new Set();
  for (let index = 0; index < state.hits.length; index++) {
    const hit = state.hits[index];
    if (hit.completed) continue;
    const targetUuid = hit.targetUuid ?? state.targetUuid;
    if (blocked.has(targetUuid)) continue;
    const target = await fromUuid(targetUuid);
    if (!target?.isOwner || (hit.privateRoll && !game.user.isGM)) { blocked.add(targetUuid); continue; }
    const done = await resolveProjectileInjury(hit, target,
      { name: state.weaponName, damageCode: hit.damageCode, armorPenetration: 0, injurySource: "strzał śrutem", privateRoll: hit.privateRoll },
      async updated => { state.hits[index] = updated; await save(); });
    if (!done) return false;
  }
  if (blocked.size) {
    ui.notifications.warn("Pozostałe obrażenia śrutu oczekują na MG. MG może wybrać „Dokończ rozliczenie śrutu” na karcie strzelca.");
    return false;
  }
  const resolution = state.jam ? `Zacięcie (${state.jam.result}) — brak wystrzału`
    : !state.result.testPassed ? "Śrut — pudło" : `Śrut — rozliczono ${state.hits.length} ran przed pancerzem`;
  await save({ resolved: true, resolution });
  const targets = state.targets ?? [{ targetUuid: state.targetUuid, targetName: state.targetName, distanceMeters: state.distanceMeters }];
  const sections = [];
  for (const target of targets) {
    const hits = state.hits.filter(hit => (hit.targetUuid ?? state.targetUuid) === target.targetUuid);
    const name = target.privateRoll ? (await fromUuid(target.targetUuid))?.name ?? target.targetName : target.targetName;
    const content = `<h4>${escape(name)} — ${Number(target.distanceMeters.toFixed(2))} m</h4>`
      + (hits.length ? `<ul>${hits.map(hit => `<li>${escape(hit.label)}: ${HIT_LOCATION_LABELS[hit.location]}, ${hit.damage.prevented ? "zatrzymane przez pancerz" : escape(hit.damage.finalDamageName)}; Redukcja ${hit.damage.armorReduction}, PP 0${hit.damage.headBonus ? "; głowa: +1 poziom obrażeń" : ""}.</li>`).join("")}</ul>`
        : `<p>${state.jam ? "Zacięcie — brak trafień." : state.result.testPassed ? "0 PS na dystansie powyżej 10 m: brak rany głównej i draśnięć." : "Pudło — brak ran."}</p>`);
    if (target.privateRoll) await foundry.documents.ChatMessage.create({ ...gmOnlyMessageData(true),
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }), content: `<strong>Śrut — rozliczenie dla MG</strong>${content}` });
    else sections.push(content);
  }
  await foundry.documents.ChatMessage.create({ speaker: foundry.documents.ChatMessage.getSpeaker({ actor }), content:
    `<strong>Śrut — rozliczenie strzału</strong><p>${state.hitDie ? `${state.hitDie.pointsDifference} PS wybranej kości; ` : ""}${state.jam ? `zacięcie: ${JAM_STATE_LABELS[state.jam.state]}, k20 = ${state.jam.result}; nie zużyto naboju` : "zużyto 1 nabój"}.</p>${sections.join("") || "<p>Brak jawnych celów do rozliczenia.</p>"}` });
  return true;
}
