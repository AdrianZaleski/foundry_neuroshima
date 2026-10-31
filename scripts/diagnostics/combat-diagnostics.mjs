import { calculateSkillValue, collectSkillModifierSources } from "../effects/modifiers.mjs";
import { prepareActorCombatStatus, getSegmentAction } from "../combat/segments.mjs";
import { findTrackedDuel, trackedDuels, meleeRoundSpent, blocksMeleeAdvance } from "../combat/melee-tracker.mjs";
import { getWatch, getReaction } from "../combat/overwatch.mjs";
import { overwatchAlertDiagnostics } from "../combat/overwatch-alerts.mjs";
const SYSTEM_ID = "neuroshima";

export function prepareFeatureDiagnostics(actor) {
  return {
    features: [...(actor.items ?? [])].filter(item => ["trait", "perk"].includes(item.type)).map(item => ({
      id: item.id, name: item.name, type: item.type,
      sourceCode: item.system.sourceCode,
      applyMechanicalEffects: item.system.applyMechanicalEffects,
      requirements: item.system.requirements,
      effects: item.system.effects
    })),
    skills: Object.fromEntries(Object.entries(actor.system.skills ?? {}).map(([key, skill]) => [key, {
      base: skill.base, modelValue: skill.value,
      calculatedValue: calculateSkillValue(actor, key),
      sources: collectSkillModifierSources(actor, key)
    }]))
  };
}

function serializeWeapon(item) {
  return {
    id: item.id,
    name: item.name,
    weaponClass: item.system.weaponClass,
    currentAmmunition: item.system.currentAmmunition,
    magazineCapacity: item.system.magazineCapacity,
    jamState: item.system.jamState,
    range: item.system.range,
    accuracyModifier: item.system.accuracyModifier
  };
}

function serializeCombatant(combatant, combat) {
  const actor = combatant.actor;
  const status = actor ? prepareActorCombatStatus(actor, combat) : null;
  const duel = actor ? findTrackedDuel(combat, actor.id) : null;
  return {
    id: combatant.id,
    name: combatant.name,
    actorId: combatant.actor?.id ?? null,
    tokenId: combatant.tokenId ?? combatant.token?.id ?? null,
    initiative: combatant.initiative,
    segmentAction: combatant.getFlag(SYSTEM_ID, "segmentAction") ?? null,
    effectiveSegmentAction: getSegmentAction(combatant),
    actorCombatStatus: status,
    preparedWatch: actor ? getWatch(actor) : null,
    grenadeExplosions: game.user.isGM ? actor?.getFlag?.(SYSTEM_ID, "grenadeExplosions") ?? {} : undefined,
    meleeDuelHostId: duel?.hostId ?? null,
    meleeRoundSpent: actor ? meleeRoundSpent(combat, actor.id) : false,
    actionBlockReason: !actor ? "missingActor" : !status?.inCombat ? "actorNotMatched"
      : !status.started ? "combatNotStarted" : getReaction(combat) ? "preparedReaction" : !status.isActiveTurn ? "otherTurn"
      : status.consumesCurrentSegment ? "segmentOccupied" : duel ? "activeMeleeDuel" : null,
    combatSkillUsage: combatant.getFlag(SYSTEM_ID, "combatSkillUsage") ?? null,
    weapons: combatant.actor?.items
      .filter((item) => item.type === "weapon")
      .map(serializeWeapon) ?? []
  };
}

export function prepareCombatDiagnostics(actor) {
  const combat = game.combat;
  return {
    generatedAt: new Date().toISOString(),
    foundryVersion: game.version,
    system: {
      id: game.system.id,
      version: game.system.version
    },
    worldId: game.world?.id ?? null,
    overwatchAlerts: overwatchAlertDiagnostics(canvas.scene),
    scene: canvas.scene ? {
      id: canvas.scene.id,
      name: canvas.scene.name,
      gridDistance: canvas.scene.grid?.distance ?? null,
      gridUnits: canvas.scene.grid?.units ?? canvas.grid?.units ?? null
    } : null,
    inspectedActor: actor ? {
      id: actor.id,
      name: actor.name,
      combatStatus: combat ? prepareActorCombatStatus(actor, combat) : null,
      standaloneMeleeDuel: actor.getFlag?.(SYSTEM_ID, "meleeDuel") ?? null,
      preparedWatch: getWatch(actor),
      grenadeExplosions: game.user.isGM ? actor.getFlag?.(SYSTEM_ID, "grenadeExplosions") ?? {} : undefined,
      ...prepareFeatureDiagnostics(actor)
    } : null,
    targets: [...game.user.targets].map((token) => ({
      id: token.id,
      name: token.name,
      actorId: token.actor?.id ?? null
    })),
    combat: combat ? {
      id: combat.id,
      started: combat.started,
      round: combat.round,
      turn: combat.turn,
      segment: combat.getFlag(SYSTEM_ID, "combatSegment") ?? null,
      activeCombatantId: combat.combatant?.id ?? null,
      turnOrder: combat.turns.map(participant => participant.id),
      meleeDuels: trackedDuels(combat),
      meleeBlocksAdvance: blocksMeleeAdvance(combat),
      preparedReaction: game.user.isGM ? getReaction(combat) : getReaction(combat) ? { active: true } : null,
      combatants: combat.combatants.map(participant => serializeCombatant(participant, combat))
    } : null
  };
}

export function downloadCombatDiagnostics(actor) {
  const diagnostics = prepareCombatDiagnostics(actor);
  const json = JSON.stringify(diagnostics, null, 2);
  const timestamp = diagnostics.generatedAt.replaceAll(":", "-").replaceAll(".", "-");
  foundry.utils.saveDataToFile(
    json,
    "application/json",
    `neuroshima-diagnostyka-walki-${timestamp}.json`
  );
  ui.notifications.info("Pobrano plik diagnostyczny walki.");
}
