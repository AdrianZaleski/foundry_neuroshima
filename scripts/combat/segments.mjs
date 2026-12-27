import {
  prepareCombatActionOptions,
  resolveCombatAction
} from "./action-catalog.mjs";
import { findTrackedDuel, meleeTrackerAction, meleeRoundSpent, blocksMeleeAdvance, trackedDuels, MELEE_DUELS_FLAG } from "./melee-tracker.mjs";
import { usableFirearms } from "./weapon-handling-state.mjs";
import { isBurstAction, supportsAutomaticFire, supportsThreeRoundBurst, supportsBurstMode, burstSegmentPending } from "./burst-fire.mjs";
import { isUnconscious, allowCombatAction } from "./action-access.mjs";
import { hasPendingBuckshotDamage } from "./buckshot.mjs";
import { isSpecialShot, weaponsForShot } from "./special-shots.mjs";
import { getReaction, reactionFor, saveShotAction } from "./overwatch.mjs";
import { REACTION_ACTION_MESSAGE } from "./action-access.mjs";

const SYSTEM_ID = "neuroshima";
const COMBAT_SEGMENT_FLAG = "combatSegment";
const COMBATANT_ACTION_FLAG = "segmentAction";
const AIMING_PREPARATION_FLAG = "aimingPreparation";
const SKILL_USAGE_FLAG = "combatSkillUsage";
const SEGMENTS_PER_ROUND = 3;

function forcedFlagDeletion() {
  return new foundry.data.operators.ForcedDeletion();
}

async function deleteCombatantFlag(combatant, flagKey) {
  return combatant.update({
    flags: {
      [SYSTEM_ID]: {
        [flagKey]: forcedFlagDeletion()
      }
    }
  });
}

function clampSegment(segment) {
  return Math.max(1, Math.min(Number(segment) || 1, SEGMENTS_PER_ROUND));
}

function escapeForChat(value) {
  return foundry.utils.escapeHTML(String(value ?? ""));
}

async function createCombatMessage(content, actor = null) {
  await foundry.documents.ChatMessage.create({
    speaker: foundry.documents.ChatMessage.getSpeaker(actor ? { actor } : {}),
    content
  });
}

export function calculateSegmentTick(round, segment) {
  const safeRound = Math.max(1, Number(round) || 1);
  return ((safeRound - 1) * SEGMENTS_PER_ROUND) + clampSegment(segment);
}

export function getCombatSegment(combat) {
  return clampSegment(combat?.getFlag(SYSTEM_ID, COMBAT_SEGMENT_FLAG));
}

export function getSegmentAction(combatant) {
  const melee = meleeTrackerAction(combatant?.parent ?? globalThis.game?.combat, combatant?.actor?.id);
  if (melee) return melee;
  return combatant?.getFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG) ?? null;
}

function findActorCombatant(combat, actor) {
  if (!combat || !actor) return null;
  return combat.getCombatantsByActor(actor)[0] ?? null;
}

function actionConsumesTick(action, currentTick) {
  if (!action) return false;
  return currentTick >= action.startedAtTick && currentTick <= action.endsAtTick;
}

function hasPendingRangedDamage(action, actor) {
  const state = action?.burst;
  return hasPendingBuckshotDamage(action, actor) || Boolean(state?.segment && !state.segment.completed
    && actor.items.get(action.aimingConfiguration?.weaponId)?.getFlag(SYSTEM_ID, "burstReceipt") === `${state.id}_${state.segment.tick}`);
}

function describeActionTiming(action, currentTick) {
  const remainingAfterCurrentSegment = Math.max(0, action.endsAtTick - currentTick);

  if (remainingAfterCurrentSegment === 0) {
    if (action.resolved) {
      return "Akcja została rozstrzygnięta. Bieżący segment jest wykorzystany.";
    }
    return "Akcja zajmuje bieżący segment.";
  }

  const segmentWord = remainingAfterCurrentSegment === 1 ? "segment" : "segmenty";
  return `Po bieżącym pozostanie: ${remainingAfterCurrentSegment} ${segmentWord}.`;
}

export function prepareActorCombatStatus(actor, combat = game.combat) {
  const unconscious = isUnconscious(actor);
  const combatant = findActorCombatant(combat, actor);

  if (!combatant) {
    return {
      inCombat: false,
      started: false, unconscious
    };
  }

  const segment = getCombatSegment(combat);
  const round = Math.max(1, Number(combat.round) || 1);
  const currentTick = calculateSegmentTick(round, segment);
  const action = getSegmentAction(combatant);
  const consumesCurrentSegment = actionConsumesTick(action, currentTick);
  const isActiveTurn = combat.started && !getReaction(combat) && combat.combatant?.id === combatant.id;

  return {
    inCombat: true,
    started: combat.started,
    combatantId: combatant.id,
    round,
    segment,
    isActiveTurn,
    unconscious,
    canDeclareAction: !unconscious && isActiveTurn && !consumesCurrentSegment && !findTrackedDuel(combat, actor.id),
    consumesCurrentSegment,
    action: action ? {
      ...action,
      durationLabel: action.duration === 1
        ? "1 segment"
        : `${action.duration} segmenty`,
      isCurrent: consumesCurrentSegment,
      isPending: consumesCurrentSegment && action.endsAtTick > currentTick,
      canFinishEarly: isActiveTurn
        && action.effectCode !== "grenade"
        && !isSpecialShot(action)
        && !unconscious
        && !action.buckshot
        && !isBurstAction(action)
        && consumesCurrentSegment
        && action.endsAtTick > currentTick
        && action.effectCode !== "melee"
        && action.actionCode !== "bowShot"
        && action.effectCode !== "weaponHandling"
        && action.effectCode !== "clearMinorJam",
      canInterrupt: isActiveTurn
        && !action.grenadeResult
        && !hasPendingRangedDamage(action, actor)
        && consumesCurrentSegment
        && !action.resolved
        && (
          action.endsAtTick > currentTick
          || ["rangedShot", "clearMinorJam", "weaponHandling", "grenade"].includes(action.effectCode)
        ),
      finishEarlyLabel: action.effectCode === "rangedShot"
        ? "Zakończ wcześniej i strzel"
        : "Zakończ wcześniej",
      interruptLabel: isBurstAction(action) ? "Przerwij dalszy ogień" : action.effectCode === "rangedShot"
        ? "Przerwij akcję bez strzału"
        : "Przerwij akcję",
      canResolveShot: isActiveTurn
        && (!unconscious || hasPendingRangedDamage(action, actor))
        && consumesCurrentSegment
        && action.effectCode === "rangedShot"
        && (isBurstAction(action) ? burstSegmentPending(action, currentTick) : action.endsAtTick === currentTick)
        && Boolean(action.aimingConfiguration)
        && !action.interrupted
        && !action.resolved,
      canConfigureAiming: isActiveTurn
        && !unconscious
        && consumesCurrentSegment
        && action.effectCode === "rangedShot"
        && !action.aimingConfiguration,
      canCancelUnconfiguredShot: isActiveTurn
        && consumesCurrentSegment
        && action.effectCode === "rangedShot"
        && !action.aimingConfiguration
        && !action.resolved,
      canConfigureJamClearing: isActiveTurn
        && !unconscious
        && consumesCurrentSegment
        && action.effectCode === "clearMinorJam"
        && !action.jamClearingConfiguration,
      canResolveHandling: !unconscious && isActiveTurn && consumesCurrentSegment
        && action.effectCode === "weaponHandling" && action.endsAtTick === currentTick
        && Boolean(action.handlingConfiguration) && !action.interrupted && !action.resolved,
      canResolveGrenade: isActiveTurn && consumesCurrentSegment && (!unconscious || Boolean(action.grenadeResult))
        && action.effectCode === "grenade" && action.endsAtTick === currentTick
        && Boolean(action.grenadeConfiguration) && !action.interrupted && !action.resolved,
      canAdvanceAfterAction: isActiveTurn
        && consumesCurrentSegment
        && (action.endsAtTick === currentTick || action.burst?.lastTick === currentTick)
        && (
          action.burst?.lastTick === currentTick
          ||
          action.resolved
          || action.interrupted
          || !["rangedShot", "clearMinorJam", "weaponHandling", "grenade"].includes(action.effectCode)
        ),
      resolveShotLabel: action.buckshot ? "Dokończ rozliczenie śrutu" : isBurstAction(action) ? "Rozlicz pociski bieżącego segmentu" : "Rozstrzygnij strzał",
      burstDescription: action.burst ? `Wystrzelono: ${action.burst.totalFired}; trafienia: ${action.burst.totalHits}. ${action.burst.fireControl ? `Cel: ${action.burst.fireControl.target.name}; korekta ${action.burst.fireControl.correctedPoints}/${action.burst.fireControl.limit} PP. ` : ""}${action.burst.segment && !action.burst.segment.completed ? "Dokończ oczekujące obrażenia." : ""}` : "",
      timingDescription: consumesCurrentSegment
        ? describeActionTiming(action, currentTick)
        : "Poprzednia akcja jest zakończona."
    } : null
  };
}

async function requireActiveCombatant(actor) {
  const combat = game.combat;
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return null; }
  const combatant = findActorCombatant(combat, actor);

  if (!combat || !combatant) {
    ui.notifications.warn("Postać nie uczestniczy w aktywnej walce.");
    return null;
  }

  if (!combat.started) {
    ui.notifications.warn("Najpierw rozpocznij walkę w Combat Trackerze.");
    return null;
  }

  if (combat.combatant?.id !== combatant.id) {
    ui.notifications.warn("Teraz działa inny uczestnik walki.");
    return null;
  }

  return { combat, combatant };
}

export async function declareSegmentAction(actor, actionName, duration, metadata = {}) {
  if (!allowCombatAction(actor)) return false;
  const activeParticipant = await requireActiveCombatant(actor);
  if (!activeParticipant) return false;

  const { combat, combatant } = activeParticipant;
  if (findTrackedDuel(combat, actor.id)) {
    ui.notifications.warn("Postać uczestniczy w pojedynku wręcz. Rozstrzygnij akcję w panelu MG.");
    return false;
  }
  const safeName = String(actionName ?? "").trim();
  const requestedDuration = Number(duration);
  if (metadata.effectCode === "weaponHandling" && (!Number.isSafeInteger(requestedDuration) || requestedDuration < 1)) return false;
  const safeDuration = metadata.actionCode === "sniperShot" ? 4 : metadata.actionCode === "hipShot" ? 2
    : metadata.effectCode === "weaponHandling" ? requestedDuration
    : Math.max(1, Math.min(requestedDuration || 1, SEGMENTS_PER_ROUND));
  const segment = getCombatSegment(combat);
  const round = Math.max(1, Number(combat.round) || 1);
  const currentTick = calculateSegmentTick(round, segment);
  const previousAction = getSegmentAction(combatant);

  if (!safeName) {
    ui.notifications.warn("Podaj nazwę wykonywanej akcji.");
    return false;
  }

  if (actionConsumesTick(previousAction, currentTick)) {
    ui.notifications.warn("Bieżący segment jest już zajęty przez wcześniej zadeklarowaną akcję.");
    return false;
  }

  const action = {
    name: safeName,
    duration: safeDuration,
    actionCode: metadata.actionCode ?? "custom",
    requiresTest: Boolean(metadata.requiresTest),
    isCustom: Boolean(metadata.isCustom),
    effectCode: metadata.effectCode ?? "",
    aimingBonusDice: metadata.actionCode === "sniperShot" ? 2 : metadata.actionCode === "hipShot" ? 0 : Number(metadata.aimingBonusDice) || 0,
    ...(metadata.handlingConfiguration ? { handlingConfiguration: metadata.handlingConfiguration } : {}),
    ...(metadata.grenadeConfiguration ? { grenadeConfiguration: metadata.grenadeConfiguration } : {}),
    startedRound: round,
    startedSegment: segment,
    startedAtTick: currentTick,
    endsAtTick: currentTick + safeDuration - 1
  };

  // Stary, osobny zapis przygotowanego celowania nie jest już używany.
  // Strzał przechowuje broń, cel i liczbę kości we własnej akcji.
  await deleteCombatantFlag(combatant, AIMING_PREPARATION_FLAG);

  // setFlag scala obiekty: nowa deklaracja nie może odziedziczyć wyniku,
  // przerwania ani konfiguracji broni i celu poprzedniej akcji.
  await deleteCombatantFlag(combatant, COMBATANT_ACTION_FLAG);
  await combatant.setFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG, action);

  const endingDescription = safeDuration === 1
    ? "Akcja kończy się w tym segmencie."
    : `Akcja potrwa ${safeDuration} segmenty.`;
  await createCombatMessage([
    `<strong>${escapeForChat(actor.name)}: ${escapeForChat(safeName)}</strong>`,
    `Runda ${round}, segment ${segment}.`,
    endingDescription,
    action.requiresTest ? "Rozstrzygnięcie wymaga testu." : "Akcja nie wymaga testu."
  ].join("<br>"), actor);

  return true;
}

export async function passSegment(actor) {
  return declareSegmentAction(actor, "Pas", 1, {
    actionCode: "pass",
    requiresTest: false
  });
}

async function changeCurrentAction(actor, changeType) {
  if (changeType === "finished" && !allowCombatAction(actor)) return false;
  const activeParticipant = await requireActiveCombatant(actor);
  if (!activeParticipant) return false;

  const { combat, combatant } = activeParticipant;
  const action = getSegmentAction(combatant);
  if (action?.effectCode === "melee") return false;
  if (action?.grenadeResult) {
    ui.notifications.warn("Rzut granatem już wykonano. Dokończ jego zapis bez powtarzania kości.");
    return false;
  }
  if (hasPendingBuckshotDamage(action, actor)) {
    ui.notifications.warn("Śrut już wystrzelono. Dokończ jego obrażenia na karcie strzelca.");
    return false;
  }
  if (isBurstAction(action) && (changeType === "finished" || hasPendingRangedDamage(action, actor))) {
    ui.notifications.warn("Dokończ obrażenia oddanych pocisków. Możesz potem przerwać dalszy ogień; serii nie można przyspieszyć.");
    return false;
  }
  if (changeType === "finished" && (action?.actionCode === "bowShot" || isSpecialShot(action) || ["weaponHandling", "clearMinorJam", "grenade"].includes(action?.effectCode))) {
    ui.notifications.warn("Tej czynności nie można skrócić. Możesz ją przerwać bez wykonania.");
    return false;
  }
  const segment = getCombatSegment(combat);
  const round = Math.max(1, Number(combat.round) || 1);
  const currentTick = calculateSegmentTick(round, segment);
  const canInterruptUnresolvedShotAtEnd = changeType === "interrupted"
    && ["rangedShot", "clearMinorJam", "weaponHandling", "grenade"].includes(action?.effectCode)
    && !action.resolved
    && action.endsAtTick === currentTick;

  if (
    !actionConsumesTick(action, currentTick)
    || (action.endsAtTick <= currentTick && !canInterruptUnresolvedShotAtEnd)
  ) {
    ui.notifications.warn("Postać nie wykonuje obecnie wielosegmentowej akcji.");
    return false;
  }

  const changedAction = {
    ...action,
    endsAtTick: currentTick,
    manuallyFinished: changeType === "finished",
    interrupted: changeType === "interrupted",
    ...(action.effectCode === "rangedShot" && changeType === "finished"
      ? { aimingBonusDice: Math.min(2, currentTick - action.startedAtTick) }
      : {}),
    ...(action.effectCode === "rangedShot" && changeType === "interrupted"
      ? { resolved: true, resolution: isBurstAction(action) ? `Przerwano dalszy ogień: ${action.burst?.totalFired ?? 0} nabojów, ${action.burst?.totalHits ?? 0} trafień` : "Przerwano — brak strzału" }
      : {})
  };
  await combatant.setFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG, changedAction);

  const resultLabel = changeType === "finished" ? "zakończona wcześniej" : "przerwana";
  await createCombatMessage(
    `<strong>${escapeForChat(actor.name)}</strong>: akcja „${escapeForChat(action.name)}” została ${resultLabel}.`,
    actor
  );

  return true;
}

export async function finishSegmentAction(actor) {
  return changeCurrentAction(actor, "finished");
}

export async function interruptSegmentAction(actor) {
  return changeCurrentAction(actor, "interrupted");
}

export async function markCurrentSegmentActionResolved(actor, resolution) {
  const combat = game.combat;
  const reaction = reactionFor(actor);
  const combatant = reaction ? combat?.combatants.find(entry => entry.id === reaction.combatantId) : findActorCombatant(combat, actor);
  const action = reaction?.action ?? getSegmentAction(combatant);
  if (!combatant || !action) return;

  await saveShotAction(combatant, {
    ...action,
    resolved: true,
    resolution
  });
}

export async function cancelCurrentSegmentActionDeclaration(actor) {
  const activeParticipant = await requireActiveCombatant(actor);
  if (!activeParticipant) return false;
  const action = getSegmentAction(activeParticipant.combatant);
  if (action?.burst || action?.buckshot || action?.grenadeConfiguration) return false;
  await deleteCombatantFlag(activeParticipant.combatant, COMBATANT_ACTION_FLAG);
  return true;
}

export async function configureCurrentAiming(actor, aimingConfiguration) {
  if (!allowCombatAction(actor)) return false;
  const activeParticipant = await requireActiveCombatant(actor);
  if (!activeParticipant) return false;

  const { combat, combatant } = activeParticipant;
  const action = getSegmentAction(combatant);
  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  if (
    !actionConsumesTick(action, currentTick)
    || action.effectCode !== "rangedShot"
    || action.burst
    || action.buckshot
  ) {
    ui.notifications.warn("Bieżąca akcja nie jest przygotowywanym strzałem.");
    return false;
  }

  const configuredAction = { ...action, aimingConfiguration };
  await combatant.setFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG, configuredAction);

  return true;
}

export async function configureCurrentJamClearing(actor, jamClearingConfiguration) {
  if (!allowCombatAction(actor)) return false;
  const activeParticipant = await requireActiveCombatant(actor);
  if (!activeParticipant) return false;

  const { combat, combatant } = activeParticipant;
  const action = getSegmentAction(combatant);
  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  if (
    !actionConsumesTick(action, currentTick)
    || action.effectCode !== "clearMinorJam"
  ) {
    ui.notifications.warn("Bieżąca akcja nie jest usuwaniem lekkiego zacięcia.");
    return false;
  }

  const configuredDuration = Math.max(
    1,
    Math.min(Number(jamClearingConfiguration.duration) || action.duration, 3)
  );
  await combatant.setFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG, {
    ...action,
    duration: configuredDuration,
    endsAtTick: action.startedAtTick + configuredDuration - 1,
    jamClearingConfiguration
  });
  return true;
}

export async function selectSegmentAction(actor) {
  if (!allowCombatAction(actor)) return false;
  const formData = await foundry.applications.api.DialogV2.input({
    window: { title: `Akcja: ${actor.name}`, minimizable: true },
    content: `
      <div class="form-group">
        <label for="neuroshima-segment-action-code">Akcja</label>
        <select id="neuroshima-segment-action-code" name="actionCode" autofocus>
          ${prepareCombatActionOptions({ automaticFireAvailable: usableFirearms(actor).some(supportsAutomaticFire), threeRoundBurstAvailable: usableFirearms(actor).some(supportsThreeRoundBurst) })}
        </select>
      </div>
      <div class="form-group">
        <label for="neuroshima-segment-action-duration">Koszt własnej akcji</label>
        <select id="neuroshima-segment-action-duration" name="duration">
          <option value="1" selected>1 segment</option>
          <option value="2">2 segmenty</option>
          <option value="3">3 segmenty</option>
        </select>
      </div>
      <div class="form-group">
        <label for="neuroshima-segment-action-name">Nazwa własnej akcji</label>
        <input id="neuroshima-segment-action-name" type="text" name="customName"
          placeholder="Wypełnij tylko dla opcji Własna akcja">
      </div>
      <p><small>Przy akcjach katalogowych wybór liczby segmentów jest ignorowany.</small></p>
    `,
    ok: {
      label: "Zadeklaruj",
      icon: "fas fa-hourglass-start"
    },
    rejectClose: false,
    modal: false
  });

  if (!formData) return false;
  const selectedAction = resolveCombatAction(
    String(formData.actionCode),
    formData.customName,
    formData.duration
  );
  if (selectedAction.effectCode === "weaponHandling") {
    const { requestWeaponHandling } = await import("./weapon-handling.mjs");
    return requestWeaponHandling(actor, selectedAction.actionCode);
  }
  if (selectedAction.effectCode === "grenade") {
    const { requestGrenadeAction } = await import("./grenade-interface.mjs");
    return requestGrenadeAction(actor, selectedAction.actionCode);
  }
  if (selectedAction.effectCode === "rangedShot") {
    const readyWeapons = weaponsForShot(actor, selectedAction);
    const usableWeapons = readyWeapons.filter(weapon => !isBurstAction(selectedAction) || supportsBurstMode(weapon, selectedAction.actionCode));
    if (usableWeapons.length === 0) {
      ui.notifications.warn(
        isSpecialShot(selectedAction) ? selectedAction.actionCode === "hipShot"
          ? "Strzał z biodra wymaga schowanego, załadowanego pistoletu lub rewolweru i wolnej dłoni."
          : "Strzał snajperski wymaga gotowego karabinu lub karabinka w dłoniach."
        : isBurstAction(selectedAction) && readyWeapons.length
          ? selectedAction.actionCode === "burstThree" ? "Seria trzystrzałowa wymaga gotowej broni z trybem B."
            : "Broń jest gotowa do strzału, ale nie ma zapisanego trybu A lub poprawnej szybkostrzelności. Wybierz Strzał; seria i ogień ciągły wymagają trybu A."
          : "Brak gotowej broni w dłoniach. Sprawdź dobycie, przygotowanie, zabezpieczenie, zacięcia i amunicję."
      );
      return false;
    }
  }
  if (selectedAction.effectCode === "clearMinorJam") {
    const hasMinorJam = actor.items.some((item) => (
      item.type === "weapon" && item.system.jamState === "minor"
    ));
    if (!hasMinorJam) {
      ui.notifications.warn("Postać nie ma broni z lekkim zacięciem.");
      return false;
    }
    const hasQuickClearingPerk = actor.items.some((item) => (
      item.type === "perk"
      && item.system.sourceCode === "PERK_NOSTRZELAJZLOMIE"
    ));
    if (hasQuickClearingPerk) selectedAction.duration = 1;
  }
  return declareSegmentAction(
    actor,
    selectedAction.name,
    selectedAction.duration,
    selectedAction
  );
}

async function announceSegment(combat) {
  await createCombatMessage(
    `<strong>Runda ${Math.max(1, Number(combat.round) || 1)} — segment ${getCombatSegment(combat)} z ${SEGMENTS_PER_ROUND}</strong>`
  );
}

export async function interruptUnconsciousActions(combat = game.combat) {
  if (!combat?.started) return;
  const tick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  for (const participant of combat.combatants ?? []) {
    if (!isUnconscious(participant.actor)) continue;
    if (!game.user?.isGM && !participant.actor?.isOwner) continue;
    const action = participant.getFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG);
    // Oddane pociski muszą dokończyć zadawanie obrażeń; nie wolno ich anulować.
    if (!action || action.resolved || action.interrupted || action.grenadeResult || hasPendingRangedDamage(action, participant.actor)) continue;
    await participant.setFlag(SYSTEM_ID, COMBATANT_ACTION_FLAG, { ...action,
      endsAtTick: Math.min(action.endsAtTick, tick), resolved: true, interrupted: true,
      resolution: `Przerwano z powodu nieprzytomności.${action.burst ? ` Oddano ${action.burst.totalFired} strzałów; zachowano ich skutki.` : ""}` });
  }
  const duels = trackedDuels(combat);
  const updated = duels.map(duel => !duel.ended && !duel.damageHits?.some(hit => !hit.completed)
    && duel.configurations.some(entry => [...(combat.combatants ?? [])].some(participant => participant.actor?.id === entry.id && isUnconscious(participant.actor)))
    ? { ...duel, ended: true, endReason: "Nieprzytomność uczestnika" } : duel);
  if (game.user?.isGM && updated.some((duel, index) => duel !== duels[index])) await combat.setFlag(SYSTEM_ID, MELEE_DUELS_FLAG, updated);
}

async function announceCompletedAction(combat) {
  await interruptUnconsciousActions(combat);
  const combatant = combat.combatant;
  let action = getSegmentAction(combatant);
  if (action?.effectCode === "melee") return;
  if (combatant?.actor && burstSegmentPending(action, calculateSegmentTick(combat.round, getCombatSegment(combat)))) {
    const { resolveSingleShot } = await import("./ranged-shot.mjs");
    await resolveSingleShot(combatant.actor);
    return;
  }
  if (!combatant?.actor || !action || action.duration <= 1) return;

  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  if (action.endsAtTick !== currentTick) return;

  if (action.effectCode === "grenade" && !action.interrupted && !action.resolved) {
    const { resolveGrenadeAction } = await import("./grenade-interface.mjs");
    await resolveGrenadeAction(combatant.actor);
    action = getSegmentAction(combatant) ?? action;
    if (!action.resolved) return;
  }

  if (action.effectCode === "weaponHandling" && !action.interrupted && !action.resolved) {
    const { resolveWeaponHandling } = await import("./weapon-handling.mjs");
    await resolveWeaponHandling(combatant.actor);
    action = getSegmentAction(combatant) ?? action;
    if (!action.resolved) return;
  }

  if (
    action.effectCode === "rangedShot"
    && action.aimingConfiguration
    && !action.interrupted
    && !action.resolved
  ) {
    const { resolveSingleShot } = await import("./ranged-shot.mjs");
    await resolveSingleShot(combatant.actor);
    action = getSegmentAction(combatant) ?? action;
  }

  if (
    action.effectCode === "clearMinorJam"
    && action.jamClearingConfiguration
    && !action.interrupted
    && !action.resolved
  ) {
    const { resolveMinorJamClearing } = await import("./weapon-jam.mjs");
    await resolveMinorJamClearing(combatant.actor);
    action = getSegmentAction(combatant) ?? action;
  }

  await createCombatMessage(
    `<strong>${escapeForChat(combatant.name)}</strong> kończy akcję „${escapeForChat(action.name)}”. Bieżący segment jest przez nią zajęty.`,
    combatant.actor
  );
}

function currentUnresolvedShot(combat) {
  const combatant = combat.combatant;
  const action = getSegmentAction(combatant);
  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  if (
    !combatant?.actor
    || !actionConsumesTick(action, currentTick)
    || action?.effectCode !== "rangedShot"
    || (isBurstAction(action) ? !burstSegmentPending(action, currentTick) : action.endsAtTick !== currentTick)
    || action.interrupted
    || action.resolved
  ) {
    return null;
  }
  return { actor: combatant.actor, action };
}

function preventAdvanceForUnresolvedShot(combat) {
  const unresolvedShot = currentUnresolvedShot(combat);
  if (!unresolvedShot) return false;

  ui.notifications.warn(
    `${unresolvedShot.actor.name} musi najpierw rozstrzygnąć zadeklarowany strzał.`
  );
  const actorSheet = unresolvedShot.actor.sheet;
  if (actorSheet?.rendered) actorSheet.render();
  return true;
}

function currentUnresolvedJamClearing(combat) {
  const combatant = combat.combatant;
  const action = getSegmentAction(combatant);
  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  if (
    !combatant?.actor
    || !actionConsumesTick(action, currentTick)
    || action?.effectCode !== "clearMinorJam"
    || action.endsAtTick !== currentTick
    || action.interrupted
    || action.resolved
  ) {
    return null;
  }
  return { actor: combatant.actor, action };
}

function preventAdvanceForUnresolvedJamClearing(combat) {
  const unresolvedClearing = currentUnresolvedJamClearing(combat);
  if (!unresolvedClearing) return false;

  ui.notifications.warn(
    `${unresolvedClearing.actor.name} musi dokończyć usuwanie lekkiego zacięcia.`
  );
  const actorSheet = unresolvedClearing.actor.sheet;
  if (actorSheet?.rendered) actorSheet.render();
  return true;
}

export async function startSegmentCombat(combat) {
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return combat; }
  if (combat.turns.length === 0) {
    ui.notifications.warn("Nie można rozpocząć walki bez uczestników.");
    return combat;
  }

  const actionResets = combat.combatants.map((combatant) => ({
    _id: combatant.id,
    flags: {
      [SYSTEM_ID]: {
        [COMBATANT_ACTION_FLAG]: forcedFlagDeletion(),
        [AIMING_PREPARATION_FLAG]: forcedFlagDeletion(),
        [SKILL_USAGE_FLAG]: forcedFlagDeletion()
      }
    }
  }));

  if (actionResets.length > 0) {
    await combat.updateEmbeddedDocuments("Combatant", actionResets);
  }

  await combat.setFlag(SYSTEM_ID, COMBAT_SEGMENT_FLAG, 1);
  await combat.setFlag(SYSTEM_ID, MELEE_DUELS_FLAG, []);
  const startedCombat = await foundry.documents.Combat.prototype.startCombat.call(combat);
  await announceSegment(combat);
  return startedCombat;
}

function preventAdvanceForWeaponHandling(combat, wholeRound = false) {
  const participants = wholeRound ? combat.combatants : [combat.combatant];
  const currentTick = calculateSegmentTick(combat.round, getCombatSegment(combat));
  const nextRoundTick = calculateSegmentTick(Number(combat.round) + 1, 1);
  const pending = participants.find(participant => {
    const action = getSegmentAction(participant);
    return ["weaponHandling", "grenade"].includes(action?.effectCode) && !action.resolved && !action.interrupted
      && (wholeRound ? action.endsAtTick < nextRoundTick : action.endsAtTick <= currentTick);
  });
  if (!pending) return false;
  ui.notifications.warn(`${pending.actor?.name ?? pending.name}: dokończ albo przerwij obsługę broni lub granatu przed pominięciem segmentu.`);
  return true;
}

export async function advanceSegmentTurn(combat) {
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return combat; }
  // Przechodzimy wyłącznie przez kolejki już rozliczonych pojedynków.
  // Strzelców i pozostałe akcje nadal obsługujemy osobno w każdym segmencie.
  const startingRound = combat.round;
  const limit = combat.turns.length * SEGMENTS_PER_ROUND + 1;
  for (let step = 0; step < limit; step++) {
    const before = `${combat.round}:${getCombatSegment(combat)}:${combat.turn}`;
    await advanceSingleSegmentTurn(combat);
    if (`${combat.round}:${getCombatSegment(combat)}:${combat.turn}` === before) break;
    if (combat.round !== startingRound || !meleeRoundSpent(combat, combat.combatant?.actor?.id)) break;
  }
  return combat;
}

async function advanceSingleSegmentTurn(combat) {
  if (!combat.started || combat.turns.length === 0) return combat;
  await interruptUnconsciousActions(combat);
  if (blocksMeleeAdvance(combat)) {
    ui.notifications.warn("Najpierw rozstrzygnij trzy segmenty pojedynku i oczekujące obrażenia (panel MG).");
    return combat;
  }
  if (preventAdvanceForUnresolvedShot(combat)) return combat;
  if (preventAdvanceForUnresolvedJamClearing(combat)) return combat;
  if (preventAdvanceForWeaponHandling(combat)) return combat;

  const segment = getCombatSegment(combat);
  const isLastParticipant = combat.turn >= combat.turns.length - 1;

  if (!isLastParticipant) {
    const updatedCombat = await foundry.documents.Combat.prototype.nextTurn.call(combat);
    await announceCompletedAction(combat);
    return updatedCombat;
  }

  if (segment < SEGMENTS_PER_ROUND) {
    const updatedCombat = await combat.update({
      turn: 0,
      [`flags.${SYSTEM_ID}.${COMBAT_SEGMENT_FLAG}`]: segment + 1
    });
    await announceSegment(combat);
    await announceCompletedAction(combat);
    return updatedCombat;
  }

  await combat.setFlag(SYSTEM_ID, COMBAT_SEGMENT_FLAG, 1);
  const updatedCombat = await foundry.documents.Combat.prototype.nextRound.call(combat);
  await announceSegment(combat);
  await announceCompletedAction(combat);
  return updatedCombat;
}

export async function rewindSegmentTurn(combat) {
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return combat; }
  if (!combat.started || combat.turns.length === 0) return combat;
  if (trackedDuels(combat).length) {
    ui.notifications.warn("Cofnięcie Trackera nie odtwarza zużytych kości pojedynku. Cofanie tej walki jest zablokowane.");
    return combat;
  }

  const segment = getCombatSegment(combat);

  if (combat.turn > 0) {
    return foundry.documents.Combat.prototype.previousTurn.call(combat);
  }

  if (segment > 1) {
    return combat.update({
      turn: Math.max(0, combat.turns.length - 1),
      [`flags.${SYSTEM_ID}.${COMBAT_SEGMENT_FLAG}`]: segment - 1
    });
  }

  if (combat.round <= 1) return combat;

  return combat.update({
    round: combat.round - 1,
    turn: Math.max(0, combat.turns.length - 1),
    [`flags.${SYSTEM_ID}.${COMBAT_SEGMENT_FLAG}`]: SEGMENTS_PER_ROUND
  });
}

export async function advanceSegmentRound(combat) {
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return combat; }
  await interruptUnconsciousActions(combat);
  const nextTick = calculateSegmentTick(Number(combat.round) + 1, 1);
  if (combat.combatants.some(participant => {
    const action = getSegmentAction(participant);
    return isBurstAction(action) && !action.resolved && !action.interrupted
      && (action.burst?.lastTick ?? action.startedAtTick - 1) + 1 < nextTick;
  })) {
    ui.notifications.warn("Rozlicz pociski bieżącej rundy lub przerwij dalszy ogień przed pominięciem segmentów.");
    return combat;
  }
  if (preventAdvanceForWeaponHandling(combat, true)) return combat;
  if (blocksMeleeAdvance(combat, true)) {
    ui.notifications.warn("Dokończ pojedynki wręcz przed przejściem do kolejnej rundy.");
    return combat;
  }
  if (preventAdvanceForUnresolvedShot(combat)) return combat;
  if (preventAdvanceForUnresolvedJamClearing(combat)) return combat;
  await combat.setFlag(SYSTEM_ID, COMBAT_SEGMENT_FLAG, 1);
  const updatedCombat = await foundry.documents.Combat.prototype.nextRound.call(combat);
  await announceSegment(combat);
  await announceCompletedAction(combat);
  return updatedCombat;
}

export async function rewindSegmentRound(combat) {
  if (getReaction(combat)) { ui.notifications.warn(REACTION_ACTION_MESSAGE); return combat; }
  if (trackedDuels(combat).length) {
    ui.notifications.warn("Cofnięcie rundy nie odtwarza kości pojedynku. Cofanie tej walki jest zablokowane.");
    return combat;
  }
  await combat.setFlag(SYSTEM_ID, COMBAT_SEGMENT_FLAG, 1);
  return foundry.documents.Combat.prototype.previousRound.call(combat);
}

function rerenderOpenCombatantSheets(combat) {
  for (const combatant of combat.combatants) {
    const actorSheet = combatant.actor?.sheet;
    if (actorSheet?.rendered) actorSheet.render();
  }
}

function renderCombatClock(combatTracker, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const combat = combatTracker.viewed ?? game.combat;
  if (!root || !combat?.started) return;

  root.querySelector("[data-neuroshima-combat-clock]")?.remove();

  const clock = document.createElement("div");
  clock.dataset.neuroshimaCombatClock = "true";
  clock.style.padding = "6px 8px";
  clock.style.textAlign = "center";
  clock.style.fontWeight = "bold";
  clock.style.borderBottom = "1px solid var(--color-border-light-primary)";
  clock.textContent = `Runda ${combat.round} — segment ${getCombatSegment(combat)} z ${SEGMENTS_PER_ROUND}`;
  const reaction = getReaction(combat);
  if (reaction) {
    const actor = combat.combatants.find(entry => entry.id === reaction.combatantId)?.actor;
    const hint = document.createElement("p");
    hint.textContent = `Przygotowany strzał — kolejność wstrzymana${game.user.isGM && actor ? `: ${actor.name}, ${reaction.remaining} seg.` : ""}`;
    clock.append(hint);
    if (game.user.isGM) {
      const button = document.createElement("button"); button.type = "button";
      button.textContent = actor ? "Otwórz kartę reagującej postaci" : "Zakończ reakcję usuniętego uczestnika";
      button.addEventListener("click", async () => {
        if (actor) actor.sheet.render(true);
        else if (getReaction(combat)?.id === reaction.id) {
          const { saveReaction } = await import("./overwatch.mjs");
          await saveReaction(combat, null);
        }
      });
      clock.append(button);
    }
  }

  const combatantList = root.querySelector(".combat-tracker, .directory-list");
  if (combatantList?.parentElement) {
    combatantList.parentElement.insertBefore(clock, combatantList);
  } else {
    root.prepend(clock);
  }
}

export function initializeSegmentCombatInterface() {
  Hooks.on("renderCombatTracker", renderCombatClock);
  Hooks.on("updateCombat", (combat) => rerenderOpenCombatantSheets(combat));
  Hooks.on("updateCombatant", (combatant) => {
    const actorSheet = combatant.actor?.sheet;
    if (actorSheet?.rendered) actorSheet.render();
  });
}
