import {
  DIFFICULTY_LABELS,
  DIFFICULTY_MODIFIERS,
  calculateDifficultyIndexFromPercentage,
  calculateFinalDifficultyIndex,
  calculateWoundPenaltyPercent
} from "../rolls/roll-helpers.mjs";
import {
  calculateSegmentTick,
  configureCurrentAiming,
  getCombatSegment,
  getSegmentAction,
  markCurrentSegmentActionResolved
} from "./segments.mjs";
import { damageNamesBySymbol } from "../catalogs/combat-reference.mjs";
import {
  promptToCreateInjuryFromRoll,
  rollPainResistanceForInjury
} from "../rolls/injury-roll.mjs";
import { getHitLocation, resolveDamage } from "./damage-resolution.mjs";
import {
  applyArmorDurabilityLoss,
  calculateArmorPenaltyPercent,
  selectArmorForHit
} from "./armor.mjs";
import {
  calculateAttributeValue,
  calculateSkillValue,
  collectAttributeModifierSources,
  collectSkillModifierSources,
  collectTestModifierSources,
  describeModifierSources,
  sumModifierSources
} from "../effects/modifiers.mjs";
import {
  measureTokenDistanceMeters
} from "./range.mjs";
import { usableFirearms } from "./weapon-handling-state.mjs";
import { archeryAmmunition, isBow, isCrossbow, projectileArmorPenetration } from "./archery-ammunition.mjs";
import { opticalSightForShot } from "./optical-sight.mjs";
import { declareSegmentAction, prepareActorCombatStatus, cancelCurrentSegmentActionDeclaration } from "./segments.mjs";
import { COMBAT_ACTIONS } from "./action-catalog.mjs";
import { shotConditionsHtml, evaluateShotConfiguration, bindShotConfiguration } from "./shot-conditions-interface.mjs";
import { shotPercent } from "./shot-conditions.mjs";
import { BURST_MODES, isBurstAction, supportsBurstMode, burstWeaponPenalty, burstSegmentPlan } from "./burst-fire.mjs";
import { allowCombatAction, isUnconscious } from "./action-access.mjs";
import { supportsBuckshot } from "./buckshot.mjs";
import { buckshotAreaHtml, createBuckshotAreaController } from "./buckshot-area-interface.mjs";
import { weaponsForShot, canDrawAndShoot, supportsSniperShot, supportsHipShot, hipShotGrip, specialShotPreparation, isSpecialShot } from "./special-shots.mjs";
import { applyWeaponHandling } from "./weapon-handling.mjs";
import { getShotAction, isShotTurn, reactionFor, reactionShotReady } from "./overwatch.mjs";

const SYSTEM_ID = "neuroshima";
const SKILL_USAGE_FLAG = "combatSkillUsage";

const RANGED_SKILLS = {
  pistolety: "Pistolety",
  karabiny: "Karabiny",
  bronMaszynowa: "Broń maszynowa",
  luk: "Łuk",
  kusza: "Kusza",
  proca: "Proca"
};

export const JAM_STATE_LABELS = {
  ready: "Sprawna",
  minor: "Lekkie zacięcie",
  serious: "Poważne zacięcie",
  critical: "Krytyczne zacięcie"
};

function checkboxIsSelected(value) {
  return value === true || value === "true" || value === "on";
}

function getActorCombatant(actor) {
  const reaction = reactionFor(actor);
  if (reaction) return game.combat?.combatants.find(entry => entry.id === reaction.combatantId) ?? null;
  return game.combat?.getCombatantsByActor(actor)[0] ?? null;
}

function getDefaultRangedSkillKey(weapon) {
  if (isBow(weapon)) return "luk";
  if (isCrossbow(weapon)) return "kusza";
  const weaponClass = weapon?.system?.weaponClass;
  if (["PISTOL", "REVOLVER"].includes(weaponClass)) return "pistolety";
  if (["MPISTOL", "MACHINEGUN"].includes(weaponClass)) return "bronMaszynowa";
  if (weaponClass === "BLACKPOWDER") {
    return weapon.name.toLocaleLowerCase("pl").includes("pistolet")
      ? "pistolety"
      : "karabiny";
  }
  return "karabiny";
}

function prepareSkillOptions(actor, selectedSkillKey = "") {
  return Object.entries(RANGED_SKILLS).map(([skillKey, skillName]) => {
    const skillLevel = Math.max(0, calculateSkillValue(actor, skillKey));
    const selected = skillKey === selectedSkillKey ? " selected" : "";
    return `<option value="${skillKey}"${selected}>${skillName} (${skillLevel})</option>`;
  }).join("");
}

function prepareWeaponOptions(weapons, selectedWeaponId = "") {
  return weapons.map((weapon) => (
    `<option value="${weapon.id}" ${weapon.id === selectedWeaponId ? "selected" : ""}>${foundry.utils.escapeHTML(weapon.name)} — ${weapon.system.currentAmmunition}/${weapon.system.magazineCapacity}</option>`
  )).join("");
}

function prepareTargetOptions(targets, selectedTargetId = "") {
  return targets.map((target) => {
    const selected = target.id === selectedTargetId ? " selected" : "";
    return `<option value="${target.id}"${selected}>${foundry.utils.escapeHTML(target.name)}</option>`;
  }).join("");
}

function getAvailableShotTargets(combatant, actor = combatant?.actor) {
  const shooterTokenId = combatant?.tokenId ?? combatant?.token?.id ?? actor?.getActiveTokens?.()[0]?.id ?? null;
  return (canvas.tokens?.placeables ?? []).filter((token) => (
    token.id && token.id !== shooterTokenId
  ));
}

function getUsableFirearms(actor) {
  return usableFirearms(actor);
}

function getCurrentSkillUsage(combatant, round) {
  const storedUsage = combatant.getFlag(SYSTEM_ID, SKILL_USAGE_FLAG);
  if (!storedUsage || storedUsage.round !== round) {
    return { round, spentBySkill: {} };
  }

  return {
    round,
    spentBySkill: { ...storedUsage.spentBySkill }
  };
}

function getUsedSkillKeys(skillUsage) {
  return Object.entries(skillUsage.spentBySkill)
    .filter(([, spentPoints]) => spentPoints > 0)
    .map(([skillKey]) => skillKey);
}

export function calculateAvailableCombatSkillPoints(actor, skillUsage, selectedSkillKey) {
  const usedSkillKeys = getUsedSkillKeys(skillUsage);
  const skillKeysAfterSelection = usedSkillKeys.includes(selectedSkillKey)
    ? usedSkillKeys
    : [...usedSkillKeys, selectedSkillKey];
  const divisor = Math.max(1, skillKeysAfterSelection.length);

  // Wprowadzenie drugiej albo trzeciej Umiejętności obniża limit również dla
  // wcześniej używanych pul. Nie pozwalamy zrobić tego po wydaniu zbyt wielu
  // punktów, ponieważ wcześniejszych wyników kości nie można już cofnąć.
  for (const skillKey of usedSkillKeys) {
    const skillLevel = Math.max(0, calculateSkillValue(actor, skillKey));
    const revisedLimit = Math.floor(skillLevel / divisor);
    if ((skillUsage.spentBySkill[skillKey] ?? 0) > revisedLimit) {
      return {
        availablePoints: 0,
        divisor,
        blockedByPreviousSpending: true
      };
    }
  }

  const selectedSkillLevel = Math.max(0, calculateSkillValue(actor, selectedSkillKey));
  const selectedSkillLimit = Math.floor(selectedSkillLevel / divisor);
  const alreadySpent = skillUsage.spentBySkill[selectedSkillKey] ?? 0;

  return {
    availablePoints: Math.max(0, selectedSkillLimit - alreadySpent),
    divisor,
    blockedByPreviousSpending: false
  };
}

export function calculateSingleShotResult({
  dexterity,
  naturalResult,
  difficultyPercentage,
  skillLevel,
  spentSkillPoints,
  reliabilityThreshold
}) {
  const rangedResult = calculateRangedShotResult({
    dexterity,
    naturalResults: [naturalResult],
    difficultyPercentage,
    skillLevel,
    spentSkillPointsByDie: [spentSkillPoints],
    reliabilityThreshold
  });
  const [evaluatedDie] = rangedResult.evaluatedDice;

  return {
    ...rangedResult,
    adjustedResult: evaluatedDie.adjustedResult,
    automaticFailure: evaluatedDie.automaticFailure
  };
}

export function calculateRangedShotResult({
  dexterity,
  naturalResults,
  difficultyPercentage,
  skillLevel,
  spentSkillPointsByDie,
  reliabilityThreshold, canJam = true
}) {
  const difficultyAfterPercentage = calculateDifficultyIndexFromPercentage(
    difficultyPercentage
  );
  const difficultyBeforeNaturalResult = skillLevel > 0
    ? difficultyAfterPercentage
    : Math.min(difficultyAfterPercentage + 1, DIFFICULTY_LABELS.length - 1);
  const finalDifficultyIndex = calculateFinalDifficultyIndex(
    naturalResults,
    difficultyBeforeNaturalResult
  );
  const successThreshold = dexterity - DIFFICULTY_MODIFIERS[finalDifficultyIndex];
  const evaluatedDice = naturalResults.map((naturalResult, dieIndex) => {
    const spentSkillPoints = Math.max(0, spentSkillPointsByDie[dieIndex] ?? 0);
    const adjustedResult = naturalResult - spentSkillPoints;
    const automaticFailure = naturalResult === 20;
    const succeeded = !automaticFailure && adjustedResult <= successThreshold;
    return {
      naturalResult,
      adjustedResult,
      spentSkillPoints,
      automaticFailure,
      succeeded,
      pointsDifference: successThreshold - adjustedResult
    };
  });
  const successfulDice = evaluatedDice.filter((die) => die.succeeded);
  const ordinaryFailedDice = evaluatedDice.filter(
    (die) => !die.succeeded && !die.automaticFailure
  );
  const testPassed = successfulDice.length > 0;
  const pointsDifference = testPassed
    ? Math.max(...successfulDice.map((die) => die.pointsDifference))
    : ordinaryFailedDice.length > 0
      ? Math.max(...ordinaryFailedDice.map((die) => die.pointsDifference))
      : 0;

  return {
    evaluatedDice,
    testPassed,
    pointsDifference,
    successThreshold,
    finalDifficultyIndex,
    requiresJamRoll: canJam && naturalResults.some(
      // Pechowa 20-tka (podręcznik, s. 183) zacina także broń z progiem 20.
      (naturalResult) => naturalResult === 20 || naturalResult > reliabilityThreshold
    )
  };
}

export function describeJamCheck(naturalResults, reliabilityThreshold) {
  if (naturalResults.includes(20)) return `Niezawodność: ${reliabilityThreshold}. Naturalna 20 — zacięcie niezależnie od progu niezawodności.`;
  const risky = naturalResults.filter(result => result > reliabilityThreshold);
  return risky.length ? `Niezawodność: ${risky.join(", ")} > ${reliabilityThreshold} — zacięcie.`
    : `Niezawodność: wszystkie kości ≤ ${reliabilityThreshold} — brak zacięcia.`;
}

export function classifyJamSeverity(jamRollResult) {
  if (jamRollResult <= 10) return "minor";
  if (jamRollResult <= 18) return "serious";
  return "critical";
}

export async function selectShotConfiguration(actor, target, shotPreparation, sourceToken, {
  burst = false, fireControlAvailable = false, initialValues = null, confirmationLabel = "Rzuć", windowTitle = null
} = {}) {
  if (!allowCombatAction(actor, { reaction: shotPreparation?.reactionId === reactionFor(actor)?.id && reactionShotReady(actor) })) return null;
  const weapon = actor.items.get(String(shotPreparation?.weaponId ?? ""));
  const actionCode = shotPreparation?.actionCode;
  const bow = isBow(weapon);
  const crossbow = isCrossbow(weapon);
  const ammunition = archeryAmmunition(weapon);
  const sight = opticalSightForShot(weapon, actionCode, burst);
  if (weapon && bow !== (actionCode === "bowShot")) {
    ui.notifications.warn("Wybierz akcję strzału odpowiednią do tej broni.");
    return null;
  }
  if (!weapon || !getUsableFirearms(actor).includes(weapon)) {
    ui.notifications.warn("Broń nie jest gotowa do strzału. Sprawdź panel „Broń — co dalej?” na karcie.");
    return null;
  }

  const woundPenalty = calculateWoundPenaltyPercent(actor);
  const armorPenalty = calculateArmorPenaltyPercent(actor, "zrecznosc");
  const globalTestModifierSources = collectTestModifierSources(actor);
  const globalTestModifierPercent = sumModifierSources(globalTestModifierSources);
  const getPreviewContext = skillKey => {
    if (!Object.hasOwn(RANGED_SKILLS, skillKey) || (burst && skillKey !== "bronMaszynowa")
      || (bow && skillKey !== "luk") || (crossbow && skillKey !== "kusza")) throw new Error("Wybierz Umiejętność odpowiednią do strzału.");
    return { weapon, woundPenalty, armorPenalty, burst, actionCode, modeModifier: burst ? burstWeaponPenalty(weapon) : 0,
      build: calculateAttributeValue(actor, "budowa"),
      skillLevel: Math.max(0, calculateSkillValue(actor, skillKey)),
      testModifierPercent: sumModifierSources(collectTestModifierSources(actor, { attributeKey: "zrecznosc", skillKey })) };
  };
  const measuredDistance = measureTokenDistanceMeters(sourceToken, target);
  const areaController = !burst && supportsBuckshot(weapon) ? createBuckshotAreaController(actor, sourceToken, target) : null;
  let formData;
  try { formData = await foundry.applications.api.DialogV2.input({
    classes: ["neuroshima-shot-dialog"],
    window: { title: windowTitle ?? `Strzał: ${actor.name} → ${target.name}`, resizable: true, minimizable: true },
    position: { width: 680 },
    render: (event, dialog) => {
      if (initialValues && !dialog.element.dataset.shotSeeded) {
        for (const field of dialog.element.querySelectorAll("[name]")) {
          if (!Object.hasOwn(initialValues, field.name)) continue;
          if (field.type === "checkbox") field.checked = checkboxIsSelected(initialValues[field.name]);
          else field.value = initialValues[field.name] ?? "";
        }
        dialog.element.dataset.shotSeeded = "true";
      }
      bindShotConfiguration(dialog.element, getPreviewContext);
      areaController?.bind(dialog.element);
    },
    content: `
      <p>
        Broń: <strong>${foundry.utils.escapeHTML(weapon.name)}</strong><br>
        ${ammunition.name ? `Amunicja: <strong>${ammunition.name}</strong><br>` : ""}
        Cel: <strong>${foundry.utils.escapeHTML(target.name)}</strong>
      </p>
      <p class="ns-shot-hint">Dwuklik paska tytułu zwija lub rozwija okno. Ustawienia i podgląd obszaru zostają zachowane.</p>
      ${actionCode === "hipShot" ? '<p><strong>Strzał z biodra: +60%, 1k20.</strong> Strzał w ramach dobycia broni, bez celowania.</p>' : ""}
      ${actionCode === "sniperShot" ? `<fieldset><legend>Strzał snajperski</legend>
        <p>Spokojne mierzenie, strzał 3k20. W walce: 3 segmenty mierzenia i kolejny na strzał. Poza walką czas ustalasz z MG.</p>
        <p>Przy bardzo dużej odległości MG może zażądać testu Percepcji, a pod presją nacierającego przeciwnika — Charakteru. Rozstrzygnij wymagane testy z karty przed strzałem; możesz zwinąć to okno.</p>
      </fieldset>` : ""}
      ${sight || actionCode === "sniperShot" ? `<label><input type="checkbox" name="useOpticalSight"
        ${!sight ? "disabled" : sight.id === null ? "checked" : ""}> Używam celownika optycznego (−40%)</label>
        ${sight ? `<p>Celownik: ${foundry.utils.escapeHTML(sight.name)}</p>` : ""}` : ""}
      <div class="form-group">
        <label for="neuroshima-shot-skill">Umiejętność</label>
        <select id="neuroshima-shot-skill" name="skillKey">
          ${bow ? '<option value="luk">Łuk</option>' : crossbow ? '<option value="kusza">Kusza</option>' : burst ? '<option value="bronMaszynowa">Broń maszynowa — seria / ogień ciągły</option>' : prepareSkillOptions(actor, getDefaultRangedSkillKey(weapon))}
        </select>
      </div>
      ${fireControlAvailable ? `<div class="form-group"><label><input type="checkbox" name="fireControlEnabled"> Korygowanie i przenoszenie ognia</label><small>Reguła dodatkowa: po rzucie zaplanujesz pociski i cele każdego segmentu. Korekta 1 PP kosztuje 3 pociski.</small></div>` : ""}
      ${!burst && supportsBuckshot(weapon) ? `<div class="form-group"><label for="neuroshima-shot-ammunition-kind">Załadowany pocisk</label>
        <select id="neuroshima-shot-ammunition-kind" name="ammunitionKind"><option value="buckshot">Śrut (V)</option><option value="projectile">Pojedynczy pocisk / breneka</option></select>
        <small>Wskaż faktycznie załadowany nabój. Ten wybór nie przeładowuje broni. Śrut zużywa 1 nabój.</small></div>
        <p data-shot-damage aria-live="polite"></p>
        <p class="ns-shot-hint">Lokacje draśnięć: naturalny wynik wybranej kości, następnie o 1 mniej dla każdego kolejnego. Wybór miejsca trafienia dotyczy rany głównej. Wynik poza tabelą wymaga ustalenia lokacji z MG.</p>` : ""}
      <hr>
      <div class="form-group">
        <label for="neuroshima-shot-distance">Odległość do celu</label>
        <input id="neuroshima-shot-distance" type="number" name="distanceMeters"
          value="${measuredDistance ?? ""}" min="0" step="0.1" placeholder="metry" aria-describedby="neuroshima-shot-range">
        <span>m</span>
        <small id="neuroshima-shot-range" data-shot-range aria-live="polite">Modyfikator zasięgu dla wpisanej odległości.</small>
        <small>${measuredDistance === null ? "Brak pomiaru z mapy — wpisz odległość ręcznie." : `Pomiar z mapy: ${measuredDistance.toLocaleString("pl-PL")} m. Dla śrutu z obszarem używamy odległości z mapy; w pozostałych strzałach możesz ją zmienić ręcznie.`}</small>
      </div>
      <div class="form-group">
        <label><input type="checkbox" name="includeRange" checked> Uwzględnij modyfikator zasięgu</label>
      </div>
      ${areaController ? buckshotAreaHtml() : ""}
      ${shotConditionsHtml()}
      <details class="ns-shot-other"><summary>Pozostałe modyfikatory i efekty</summary>
      <div class="form-group">
        <label><input type="checkbox" name="includeWounds" checked> Uwzględnij rany (${woundPenalty}%)</label>
      </div>
      <div class="form-group">
        <label><input type="checkbox" name="includeArmor" checked> Uwzględnij pancerz (${armorPenalty}%)</label>
      </div>
      <div class="form-group">
        <label><input type="checkbox" name="includeEffects" checked> Uwzględnij aktywne efekty (globalne ${globalTestModifierPercent}%; pełna wartość zależy od Umiejętności)</label>
        <small>${describeModifierSources(globalTestModifierSources, "%")}</small>
      </div>
      <div class="form-group">
        <label for="neuroshima-shot-modifier">Pozostałe modyfikatory — ustala MG</label>
        <input id="neuroshima-shot-modifier" type="number" name="customModifier" value="0" step="1"> %
      </div>
      <p class="ns-shot-hint">Dodatnie wartości utrudniają, ujemne ułatwiają. Wpisz tu np. wpływ nietypowego rozmiaru celu. Nie powtarzaj kar wybranych powyżej.</p>
      </details>
      <section class="ns-shot-summary" aria-live="polite">
        <strong data-shot-summary>Podsumowanie warunków</strong>
        <details><summary>Skąd ten wynik?</summary><p data-shot-breakdown></p></details>
        <p data-shot-error role="alert"></p>
        <small>PT przed rzutem. Naturalne 1 i 20 mogą jeszcze go zmienić. Pancerz celu rozpatrujemy dopiero po trafieniu.</small>
      </section>
    `,
    ok: {
      label: confirmationLabel,
      icon: "fas fa-crosshairs"
    },
    rejectClose: false,
    modal: false
  }); } finally { areaController?.destroy(); }

  if (!formData) return null;
  if (checkboxIsSelected(formData.useOpticalSight) && (!sight || opticalSightForShot(weapon, actionCode, burst)?.id !== sight.id)) {
    ui.notifications.warn("Celownik zmienił się. Otwórz warunki strzału ponownie.");
    return null;
  }

  const skillKey = String(formData.skillKey);
  let evaluated;
  try { evaluated = evaluateShotConfiguration(formData, getPreviewContext(skillKey)); }
  catch (error) { ui.notifications.warn(error.message); return null; }
  if (evaluated.blockers.length) {
    ui.notifications.warn(evaluated.blockers.join(" "));
    return null;
  }
  const testModifierSources = collectTestModifierSources(actor, {
    attributeKey: "zrecznosc",
    skillKey
  });
  return {
    ...evaluated,
    weapon,
    opticalSight: checkboxIsSelected(formData.useOpticalSight) ? sight : null,
    skillKey,
    inputs: { ...formData },
    buckshotArea: evaluated.ammunitionKind === "buckshot" ? areaController?.snapshot() ?? null : null,
    fireControlEnabled: fireControlAvailable && checkboxIsSelected(formData.fireControlEnabled),
    testModifierSources: checkboxIsSelected(formData.includeEffects)
      ? testModifierSources
      : []
  };
}

export async function selectSpentSkillPoints(actor, skillName, availablePoints, naturalResults) {
  if (availablePoints <= 0 || naturalResults.every((result) => result === 20)) {
    return naturalResults.map(() => 0);
  }

  const dieInputs = naturalResults.map((naturalResult, dieIndex) => {
    const disabled = naturalResult === 20 ? "disabled" : "";
    return `
      <div class="form-group">
        <label for="neuroshima-shot-skill-points-${dieIndex}">Kość ${dieIndex + 1}: ${naturalResult}</label>
        <input id="neuroshima-shot-skill-points-${dieIndex}" type="number"
          name="die${dieIndex}Points" value="0" min="0" max="${availablePoints}" step="1" ${disabled}>
      </div>
    `;
  }).join("");

  const formData = await foundry.applications.api.DialogV2.input({
    window: { title: `Umiejętność: ${skillName}`, minimizable: true },
    content: `
      <p>Naturalne wyniki strzału: <strong>${naturalResults.join(", ")}</strong></p>
      <p>Dostępne punkty Umiejętności w tej rundzie: <strong>${availablePoints}</strong></p>
      <p>Rozdziel maksymalnie tę pulę pomiędzy kości. Naturalnej 20 nie można poprawić.</p>
      ${dieInputs}
    `,
    ok: { label: "Zastosuj" },
    rejectClose: false,
    modal: false
  });

  if (!formData) return naturalResults.map(() => 0);

  let remainingPoints = availablePoints;
  return naturalResults.map((naturalResult, dieIndex) => {
    if (naturalResult === 20) return 0;
    const requestedPoints = Math.max(0, Number(formData[`die${dieIndex}Points`]) || 0);
    const assignedPoints = Math.min(requestedPoints, remainingPoints);
    remainingPoints -= assignedPoints;
    return assignedPoints;
  });
}

export async function configureAiming(actor) {
  if (!allowCombatAction(actor)) return false;
  const combatant = getActorCombatant(actor);
  const action = getSegmentAction(combatant);
  if (!combatant || game.combat?.combatant?.id !== combatant.id) {
    ui.notifications.warn("Strzał może przygotować tylko aktualnie działająca postać.");
    return false;
  }
  if (action?.effectCode !== "rangedShot" || action.aimingConfiguration) {
    ui.notifications.warn("Bieżąca akcja nie oczekuje wyboru broni i celu.");
    return false;
  }

  const weapons = weaponsForShot(actor, action).filter(weapon => !isBurstAction(action) || supportsBurstMode(weapon, action.actionCode));
  if (weapons.length === 0) {
    ui.notifications.warn("Brak gotowej broni w dłoniach. Sprawdź stan broni na karcie.");
    return false;
  }

  const availableTargets = getAvailableShotTargets(combatant);
  if (availableTargets.length === 0) {
    ui.notifications.warn("Na scenie nie ma dostępnego celu strzału.");
    return false;
  }
  const targetedTokens = [...game.user.targets];
  const selectedTarget = targetedTokens.length === 1
    ? availableTargets.find((target) => target.id === targetedTokens[0].id)
    : null;
  const formData = await foundry.applications.api.DialogV2.input({
    window: { title: `Przygotowanie strzału: ${actor.name}`, minimizable: true },
    content: `
      <div class="form-group">
        <label for="neuroshima-aiming-weapon">Broń</label>
        <select id="neuroshima-aiming-weapon" name="weaponId">
          ${prepareWeaponOptions(weapons)}
        </select>
      </div>
      <div class="form-group">
        <label for="neuroshima-aiming-target">Cel</label>
        <select id="neuroshima-aiming-target" name="targetTokenId">
          ${prepareTargetOptions(availableTargets, selectedTarget?.id)}
        </select>
      </div>
      <p>
        Czas akcji: <strong>${action.duration} ${action.duration === 1 ? "segment" : "segmenty"}</strong><br>
        ${isBurstAction(action) ? action.actionCode === "burstThree" ? 'Jeden rzut 1k20, do 3 pocisków w jednym segmencie. Umiejętność: Broń maszynowa.' : 'Jeden rzut 1k20 w pierwszym segmencie. Kolejne pociski rozliczane w następnych segmentach.' : `Rzut po zakończeniu: <strong>${1 + action.aimingBonusDice}k20</strong>`}
      </p>
      ${action.actionCode === "hipShot" ? `<label>Dobycie do dłoni<select name="grip"><option value="right" ${hipShotGrip(actor) === "right" ? "selected" : ""}>Prawa</option><option value="left" ${hipShotGrip(actor) === "left" ? "selected" : ""}>Lewa</option></select></label><p>Dłoń musi być wolna. Dobycie i strzał kosztują łącznie 2 segmenty; utrudnienie +60%.</p>` : ""}
    `,
    ok: { label: "Zapisz broń i cel", icon: "fas fa-crosshairs" },
    rejectClose: false,
    modal: false
  });
  if (!formData) return false;

  const weapon = actor.items.get(String(formData.weaponId));
  if (!weapon || !weaponsForShot(actor, action).includes(weapon) || (isBurstAction(action) && !supportsBurstMode(weapon, action.actionCode))) return false;
  const targetTokenId = String(formData.targetTokenId);
  const target = availableTargets.find((candidate) => candidate.id === targetTokenId);
  if (!target) {
    ui.notifications.warn("Wybrany cel nie jest już dostępny na tej scenie.");
    return false;
  }

  let special;
  try { special = specialShotPreparation(actor, weapon, action, String(formData.grip ?? "")); }
  catch (error) { ui.notifications.warn(error.message); return false; }
  return configureCurrentAiming(actor, {
    ...special,
    weaponId: weapon.id,
    weaponName: weapon.name,
    targetTokenId: target.id,
    targetName: target.name
  });
}

async function rollJamSeverity(actor, weapon) {
  const jamRoll = await new foundry.dice.Roll("1d20").evaluate();
  const jamRollResult = jamRoll.dice[0].results[0].result;
  const jamState = classifyJamSeverity(jamRollResult);

  await weapon.update({
    "system.jamState": jamState,
    "system.jamSeverityRoll": jamRollResult
  });
  return { jamState, jamRollResult, jamRoll };
}

export async function selectHitDie(evaluatedDice) {
  const successfulDice = evaluatedDice
    .map((die, dieIndex) => ({ ...die, dieIndex }))
    .filter((die) => die.succeeded);
  if (successfulDice.length <= 1) return successfulDice[0] ?? null;

  const defaultDie = successfulDice.reduce((bestDie, die) => (
    die.pointsDifference > bestDie.pointsDifference ? die : bestDie
  ));
  const options = successfulDice.map((die) => (
    `<option value="${die.dieIndex}" ${die.dieIndex === defaultDie.dieIndex ? "selected" : ""}>Kość ${die.dieIndex + 1}: naturalne ${die.naturalResult}, PS ${die.pointsDifference}</option>`
  )).join("");
  const formData = await foundry.applications.api.DialogV2.input({
    window: { title: "Wybierz kość trafienia", minimizable: true },
    content: `
      <p>Więcej niż jedna kość trafiła. Wybierz kość, której naturalny wynik określi lokację.</p>
      <div class="form-group">
        <label for="neuroshima-hit-die">Kość trafienia</label>
        <select id="neuroshima-hit-die" name="dieIndex">${options}</select>
      </div>
    `,
    ok: { label: "Wybierz" },
    rejectClose: false,
    modal: false
  });
  if (!formData) return defaultDie;
  return successfulDice.find(
    (die) => die.dieIndex === Number(formData.dieIndex)
  ) ?? defaultDie;
}

async function publishDamageResolution(
  shooter,
  target,
  weapon,
  hitDie,
  damageResult,
  armorSelection,
  appliedDurabilityLoss
) {
  const baseDamageName = damageNamesBySymbol[damageResult.baseDamageCode]
    ?? damageResult.baseDamageCode;
  const finalDamageDescription = damageResult.prevented
    ? "<strong>Pancerz zatrzymał obrażenia — brak rany.</strong>"
    : `<strong>Końcowy skutek: ${foundry.utils.escapeHTML(damageResult.finalDamageName)}</strong>`;
  const armorName = armorSelection?.covered
    ? foundry.utils.escapeHTML(armorSelection.item.name)
    : "brak ochrony";
  const coverageDescription = armorSelection?.coverageRoll !== null
    && armorSelection?.coverageRoll !== undefined
    ? `Test osłony pancerza: k20 = ${armorSelection.coverageRoll} — ${armorSelection.covered ? "chroni" : "nie chroni"}`
    : null;
  const armorDurabilityDescription = damageResult.armorReduction > 0
    && damageResult.armorDurabilityLoss > 0
    ? `Wytrzymałość pancerza: −${appliedDurabilityLoss}${appliedDurabilityLoss < damageResult.armorDurabilityLoss ? " (pełne zużycie elementu)" : ""}`
    : "Wytrzymałość pancerza: bez zmiany";

  await foundry.documents.ChatMessage.create({
    speaker: foundry.documents.ChatMessage.getSpeaker({ actor: shooter }),
    content: [
      `<strong>Skutek trafienia: ${foundry.utils.escapeHTML(target.name)}</strong>`,
      `Kość trafienia: ${hitDie.naturalResult}`,
      `Lokacja${damageResult.locationWasChosen ? " wybrana przed rzutem" : " z kości"}: <strong>${damageResult.locationLabel}</strong>`,
      `Obrażenia broni: ${foundry.utils.escapeHTML(baseDamageName)}`,
      damageResult.headBonus ? "Trafienie w głowę: obrażenia zwiększone o 1 poziom" : null,
      `Pancerz: ${armorName}`,
      coverageDescription,
      `Redukcja pancerza: ${damageResult.armorReduction}`,
      `Przebicie Pancerza: ${damageResult.armorPenetration}`,
      `Skuteczna Redukcja: ${damageResult.effectiveArmorReduction}`,
      armorDurabilityDescription,
      finalDamageDescription,
      damageResult.locationDescription
        ? `Skutek dla lokacji: ${foundry.utils.escapeHTML(damageResult.locationDescription)}`
        : null
    ].filter(Boolean).join("<br>")
  });
}

export async function resolveHitConsequences(shooter, target, weapon, shotResult, calledLocation = null,
  armorPenetration = projectileArmorPenetration(weapon)) {
  // Przy zadeklarowanej lokacji wybór kości niczego już nie zmienia.
  const hitDie = calledLocation
    ? shotResult.evaluatedDice.filter(die => die.succeeded).sort((a, b) => b.pointsDifference - a.pointsDifference)[0]
    : await selectHitDie(shotResult.evaluatedDice);
  if (!hitDie) return;
  const location = calledLocation ?? getHitLocation(hitDie.naturalResult);
  const targetActor = target.actor;
  const armorSelection = targetActor && location
    ? await selectArmorForHit(targetActor, location, "ballistic")
    : null;
  const armorReduction = armorSelection?.covered ? armorSelection.reduction : 0;
  const damageResult = resolveDamage({
    damageCode: weapon.system.damageCode,
    naturalResult: hitDie.naturalResult,
    hitLocation: calledLocation,
    armorReduction,
    armorPenetration
  });
  if (!damageResult) {
    ui.notifications.error("Nie można rozpatrzyć obrażeń: broń ma nieprawidłowy kod obrażeń.");
    return;
  }

  const appliedDurabilityLoss = targetActor?.isOwner
    ? await applyArmorDurabilityLoss(
      armorSelection,
      damageResult.location,
      damageResult.armorDurabilityLoss
    )
    : 0;
  await publishDamageResolution(
    shooter,
    target,
    weapon,
    hitDie,
    damageResult,
    armorSelection,
    appliedDurabilityLoss
  );
  if (damageResult.prevented) return;

  if (!targetActor || targetActor.type !== "character") {
    ui.notifications.warn("Cel nie jest Aktorem postaci — ranę rozpatrzono tylko w czacie.");
    return;
  }
  if (!targetActor.isOwner) {
    ui.notifications.warn("Nie masz uprawnień do wykonania testu ani dodania rany temu Aktorowi.");
    return;
  }

  const injuryResult = await rollPainResistanceForInjury(
    targetActor,
    damageResult.injuryType
  );
  if (!injuryResult) return;
  await promptToCreateInjuryFromRoll(targetActor, injuryResult, {
    location: damageResult.location,
    defaultName: damageResult.finalDamageName,
    additionalDescription: damageResult.locationDescription
  });
}

const pendingShots = new Set();
const pendingDeclarations = new Set();

export async function startWeaponShot(actor, weaponId, requestedMode = "") {
  if (!allowCombatAction(actor)) return false;
  const key = actor.uuid ?? actor.id;
  if (pendingDeclarations.has(key)) return false;
  pendingDeclarations.add(key);
  try {
    const weapon = actor.items.get(weaponId);
    const bow = isBow(weapon);
    const outsideCombat = !game.combat?.started && requestedMode === "sniperShot";
    const hip = requestedMode === "hipShot";
    if (!actor.isOwner || (!outsideCombat && !prepareActorCombatStatus(actor).canDeclareAction)
      || (hip ? !canDrawAndShoot(actor, weapon) : !usableFirearms(actor).includes(weapon))
      || (requestedMode === "sniperShot" && !supportsSniperShot(weapon))) {
      ui.notifications.warn("Sprawdź gotowość tej broni i poczekaj na wolny segment swojej kolejki.");
      return false;
    }
    const targets = getAvailableShotTargets(getActorCombatant(actor), actor);
    if (!targets.length) { ui.notifications.warn("Na scenie nie ma dostępnego celu strzału."); return false; }
    const selected = [...game.user.targets].find(token => targets.some(target => target.id === token.id));
    const answer = await foundry.applications.api.DialogV2.input({
      classes: ["neuroshima-weapon-handling-dialog"], window: { title: `Strzel: ${weapon.name}`, minimizable: true },
      content: `<p><strong>${foundry.utils.escapeHTML(weapon.name)}</strong> — ${weapon.system.currentAmmunition} nabojów.</p>
        <label>Cel<select name="targetTokenId">${prepareTargetOptions(targets, selected?.id)}</select></label>
        <label>Sposób strzału<select name="shotType">${bow ? '<option value="bowShot">Strzał z łuku — 2 segmenty, 1k20</option>' : hip ? '<option value="hipShot">Dobądź i strzel z biodra — 2 segmenty, +60%, 1k20</option>' : `${outsideCombat ? "" : `<option value="shot">Zwykły — 1 segment</option><option value="aimingOne">Celowany — 2 segmenty, +1k20</option><option value="aimingTwo">Długo celowany — 3 segmenty, +2k20</option>${Object.entries(BURST_MODES).filter(([code]) => supportsBurstMode(weapon, code)).map(([code, mode]) => `<option value="${code}">${mode.name} — ${mode.duration} seg., ${burstSegmentPlan(code, weapon.system.fireRate, weapon.system.currentAmmunition).reduce((a,b)=>a+b,0)} nabojów</option>`).join("")}`}${supportsSniperShot(weapon) ? `<option value="sniperShot" ${requestedMode === "sniperShot" ? "selected" : ""}>Snajperski — ${outsideCombat ? "spokojne mierzenie" : "3 segmenty mierzenia + strzał"}, 3k20</option>` : ""}`}</select></label>
        ${bow ? '<p>Strzał z łuku rozstrzygniesz w drugim segmencie.</p>' : hip ? `<label>Dobycie do dłoni<select name="grip"><option value="right" ${hipShotGrip(actor) === "right" ? "selected" : ""}>Prawa</option><option value="left" ${hipShotGrip(actor) === "left" ? "selected" : ""}>Lewa</option></select></label><p>Dłoń musi być wolna. Broń zostanie dobyta po 2 segmentach, wtedy rozstrzygniesz strzał z karą +60%.</p>` : outsideCombat ? '<p>Strzał bez pośpiechu, poza liczeniem segmentów. MG ustala, czy masz czas na spokojne mierzenie.</p>' : '<p>Strzał celowany nastąpi w ostatnim segmencie. Snajperski wymaga pełnych 3 segmentów mierzenia przed strzałem. Seria rozpoczyna się od razu; dalszy ogień można przerwać.</p>'}`,
      ok: { label: outsideCombat ? "Warunki strzału" : "Zadeklaruj strzał" }, rejectClose: false, modal: false
    });
    if (!answer) return false;
    if (!allowCombatAction(actor) || !actor.isOwner || (outsideCombat ? game.combat?.started : !prepareActorCombatStatus(actor).canDeclareAction)
      || (hip ? !canDrawAndShoot(actor, weapon) : !usableFirearms(actor).includes(weapon))) return false;
    const target = getAvailableShotTargets(getActorCombatant(actor), actor).find(token => token.id === String(answer.targetTokenId));
    const modes = bow ? ["bowShot"] : hip ? ["hipShot"] : outsideCombat ? ["sniperShot"] : ["shot", "aimingOne", "aimingTwo", ...(supportsSniperShot(weapon) ? ["sniperShot"] : []), ...Object.keys(BURST_MODES).filter(code => supportsBurstMode(weapon, code))];
    if (!target || !modes.includes(answer.shotType)) return false;
    const definition = COMBAT_ACTIONS[answer.shotType];
    let special;
    try { special = specialShotPreparation(actor, weapon, { actionCode: answer.shotType }, String(answer.grip ?? "")); }
    catch (error) { ui.notifications.warn(error.message); return false; }
    const preparation = { ...special, weaponId, weaponName: weapon.name, targetTokenId: target.id, targetName: target.name };
    if (outsideCombat) return resolveSingleShot(actor, { ...definition, actionCode: "sniperShot", aimingConfiguration: preparation });
    if (!(await declareSegmentAction(actor, `${definition.name}: ${weapon.name}`, definition.duration, { ...definition, actionCode: answer.shotType }))) return false;
    const configured = await configureCurrentAiming(actor, preparation);
    if (!configured) { await cancelCurrentSegmentActionDeclaration(actor); return false; }
    if (definition.duration === 1 || isBurstAction({ actionCode: answer.shotType })) await resolveSingleShot(actor);
    return true;
  } finally { pendingDeclarations.delete(key); }
}

export async function resolveSingleShot(actor, outsideAction = null) {
  const key = actor.uuid ?? actor.id;
  if (pendingShots.has(key)) return false;
  pendingShots.add(key);
  try { return await resolveSingleShotOnce(actor, outsideAction); }
  finally { pendingShots.delete(key); }
}

async function resolveSingleShotOnce(actor, outsideAction = null) {
  if (outsideAction && (game.combat?.started || outsideAction.actionCode !== "sniperShot" || !actor.isOwner)) return false;
  if (!outsideAction && getShotAction(getActorCombatant(actor), getSegmentAction(getActorCombatant(actor)))?.buckshot) {
    const { resolveBuckshot } = await import("./buckshot-interface.mjs");
    return resolveBuckshot(actor);
  }
  if (!outsideAction && !reactionFor(actor) && isBurstAction(getSegmentAction(getActorCombatant(actor)))) {
    const { resolveBurstFire } = await import("./burst-fire-interface.mjs");
    return resolveBurstFire(actor);
  }
  if (!allowCombatAction(actor, { reaction: Boolean(reactionFor(actor)) })) return false;
  const combatant = outsideAction ? null : getActorCombatant(actor);
  const action = outsideAction ?? getShotAction(combatant, getSegmentAction(combatant));
  if (!outsideAction && (!combatant || !isShotTurn(combatant))) {
    ui.notifications.warn("Strzał może rozstrzygnąć tylko aktualnie działająca postać.");
    return false;
  }
  const currentTick = calculateSegmentTick(
    game.combat?.round,
    getCombatSegment(game.combat)
  );
  if (
    action?.effectCode !== "rangedShot"
    || action.resolved
    || action.interrupted
    || (action.reactionId && !reactionShotReady(actor))
    || (!outsideAction && action.endsAtTick !== currentTick)
  ) {
    ui.notifications.warn("Bieżąca akcja nie jest nierozstrzygniętym strzałem.");
    return false;
  }

  const shotPreparation = action.aimingConfiguration;
  if (!shotPreparation) {
    ui.notifications.warn("Najpierw wybierz broń i cel strzału.");
    return false;
  }
  const target = canvas.tokens?.get(shotPreparation.targetTokenId) ?? null;
  if (!target) {
    ui.notifications.warn("Wybrany cel nie jest już dostępny na tej scenie.");
    return false;
  }
  if (action.actionCode === "hipShot") {
    if (!shotPreparation.hipDraw || !supportsHipShot(actor.items.get(shotPreparation.weaponId))) return false;
    try { await applyWeaponHandling(actor, shotPreparation.hipDraw); }
    catch (error) { ui.notifications.warn(error.message); return false; }
  }
  if (action.actionCode === "sniperShot" && !supportsSniperShot(actor.items.get(shotPreparation.weaponId))) return false;
  const weaponBeforeConfiguration = actor.items.get(shotPreparation.weaponId);
  const loadedVariant = weaponBeforeConfiguration?.system.loadedAmmunitionSourceCode;
  const configuration = await selectShotConfiguration(
    actor,
    target,
    { ...shotPreparation, actionCode: action.actionCode, reactionId: action.reactionId },
    combatant?.token?.object ?? actor.getActiveTokens?.()[0] ?? null
  );
  if (!configuration) return false;

  if (configuration.ammunitionKind === "buckshot") {
    const { resolveBuckshot } = await import("./buckshot-interface.mjs");
    return resolveBuckshot(actor, configuration, action);
  }

  const { weapon, skillKey } = configuration;
  const ammunition = archeryAmmunition(weapon);
  const armorPenetration = projectileArmorPenetration(weapon);
  const actionStillCurrent = () => {
    if (configuration.opticalSight && opticalSightForShot(weapon, action.actionCode)?.id !== configuration.opticalSight.id) return false;
    if (!actor.isOwner || (action.actionCode === "hipShot" && !supportsHipShot(weapon))
      || (action.actionCode === "sniperShot" && !supportsSniperShot(weapon))) return false;
    if (outsideAction) return !game.combat?.started && actor.isOwner && !isUnconscious(actor)
      && !action.resolved && supportsSniperShot(weapon) && getUsableFirearms(actor).includes(weapon);
    const current = getShotAction(combatant, getSegmentAction(combatant));
    return (!action.reactionId || (reactionFor(actor)?.id === action.reactionId && reactionShotReady(actor)))
      && !isUnconscious(actor) && isShotTurn(combatant)
      && calculateSegmentTick(game.combat.round, getCombatSegment(game.combat)) === currentTick
      && current?.startedAtTick === action.startedAtTick && !current.resolved && !current.interrupted
      && getUsableFirearms(actor).includes(weapon)
      && (!ammunition.name || weapon.system.loadedAmmunitionSourceCode === loadedVariant);
  };
  if (!actionStillCurrent()) {
    ui.notifications.warn("Stan broni albo bieżąca akcja zmieniły się. Strzał nie został wykonany.");
    return false;
  }
  const aimingBonusDice = Math.max(0, Math.min(action.aimingBonusDice, 2));
  const numberOfDice = 1 + aimingBonusDice;
  const skillLevel = Math.max(0, calculateSkillValue(actor, skillKey));
  const attributeModifierSources = collectAttributeModifierSources(actor, "zrecznosc");
  const skillModifierSources = collectSkillModifierSources(actor, skillKey);
  const skillUsage = outsideAction ? { round: 0, spentBySkill: {} } : getCurrentSkillUsage(combatant, game.combat.round);
  const skillAvailability = calculateAvailableCombatSkillPoints(
    actor,
    skillUsage,
    skillKey
  );
  if (skillAvailability.blockedByPreviousSpending) {
    ui.notifications.warn(
      "Nie można użyć kolejnej Umiejętności w tej rundzie: wcześniej wydano więcej punktów, niż pozwala nowy podział puli."
    );
  }

  const shotRoll = await new foundry.dice.Roll(`${numberOfDice}d20`).evaluate();
  const naturalResults = shotRoll.dice[0].results.map((die) => die.result);
  const spentSkillPointsByDie = await selectSpentSkillPoints(
    actor,
    RANGED_SKILLS[skillKey],
    skillAvailability.availablePoints,
    naturalResults
  );
  const totalSpentSkillPoints = spentSkillPointsByDie.reduce(
    (sum, spentPoints) => sum + spentPoints,
    0
  );
  if (!actionStillCurrent()) {
    ui.notifications.warn("Stan broni albo bieżąca akcja zmieniły się podczas rzutu. Nie zużyto amunicji.");
    return false;
  }

  const totalDifficultyPercentage = configuration.totalDifficultyPercentage;
  const result = calculateRangedShotResult({
    dexterity: calculateAttributeValue(actor, "zrecznosc"),
    naturalResults,
    difficultyPercentage: totalDifficultyPercentage,
    skillLevel,
    spentSkillPointsByDie,
    reliabilityThreshold: weapon.system.misfireRoll,
    canJam: !ammunition.name
  });
  const ammunitionAfterSuccessfulDischarge = Math.max(
    0,
    weapon.system.currentAmmunition - 1
  );

  const updatedSkillUsage = {
    round: skillUsage.round,
    spentBySkill: {
      ...skillUsage.spentBySkill,
      [skillKey]: (skillUsage.spentBySkill[skillKey] ?? 0) + totalSpentSkillPoints
    }
  };
  if (combatant) await combatant.setFlag(SYSTEM_ID, SKILL_USAGE_FLAG, updatedSkillUsage);

  let jamResult = null;
  if (result.requiresJamRoll) {
    jamResult = await rollJamSeverity(actor, weapon);
  } else {
    // Nabój odejmujemy wyłącznie wtedy, gdy broń rzeczywiście wystrzeliła.
    await weapon.update({
      "system.currentAmmunition": ammunitionAfterSuccessfulDischarge,
      "system.needsCycling": Boolean(weapon.system.requiresCycling)
    });
  }

  const allDiceAreAutomaticFailures = result.evaluatedDice.every(
    (die) => die.automaticFailure
  );
  const pointsLabel = result.testPassed
    ? `Punkty Sukcesu: ${Math.max(0, result.pointsDifference)}`
    : allDiceAreAutomaticFailures
      ? "Automatyczna porażka wszystkich kości"
      : `Punkty Porażki: ${Math.abs(Math.min(0, result.pointsDifference))}`;
  const shotDischarged = !jamResult;
  const resolution = jamResult
    ? "Zacięcie — broń nie wystrzeliła"
    : result.testPassed ? "Trafienie" : "Pudło";
  // Nabój został rozliczony: błąd późniejszego okna obrażeń nie może pozwolić
  // oddać drugiego strzału w ramach tej samej akcji.
  if (outsideAction) action.resolved = true;
  else await markCurrentSegmentActionResolved(actor, resolution);
  const diceDescription = result.evaluatedDice.map((die, dieIndex) => {
    const adjustedDescription = die.spentSkillPoints > 0
      ? `${die.naturalResult} → ${die.adjustedResult}`
      : String(die.naturalResult);
    const verdict = die.automaticFailure
      ? "pechowa 20"
      : die.succeeded ? "sukces" : "porażka";
    return `k${dieIndex + 1}: ${adjustedDescription} (${verdict})`;
  }).join(", ");
  await shotRoll.toMessage({
    speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
    flavor: [
      `<strong>Strzał: ${foundry.utils.escapeHTML(actor.name)} → ${foundry.utils.escapeHTML(target.name)}</strong>`,
      `Broń: ${foundry.utils.escapeHTML(weapon.name)}`,
      ammunition.name ? `${isBow(weapon) ? "Strzała" : "Bełt"}: ${ammunition.name}; zasięg maks. ${configuration.rangeResult?.maximumDistance ?? "nieustalony"} m${ammunition.rangeBonus ? ` (+${ammunition.rangeBonus} m)` : ""}` : null,
      isCrossbow(weapon) ? `Punkty Przebicia: ${armorPenetration}${ammunition.penetrationBonus ? ` (+${ammunition.penetrationBonus} z bełtu)` : ""}` : null,
      action.reactionId ? `Przygotowany strzał — koszt reakcji: ${action.duration} seg.` : null,
      isSpecialShot(action) ? `Tryb: ${foundry.utils.escapeHTML(COMBAT_ACTIONS[action.actionCode].name)}${outsideAction ? " — poza walką" : ""}` : null,
      `Celowanie: ${aimingBonusDice > 0 ? `+${aimingBonusDice}k20` : "brak"}`,
      `Umiejętność: ${RANGED_SKILLS[skillKey]} (${skillLevel}), użyto ${totalSpentSkillPoints}`,
      `Modyfikatory Zręczności: ${describeModifierSources(attributeModifierSources)}`,
      `Modyfikatory Umiejętności: ${describeModifierSources(skillModifierSources)}`,
      configuration.distanceMeters === null
        ? "Dystans: nieustalony"
        : `Dystans: ${configuration.distanceMeters} m; ${configuration.rangeResult?.rangeLabel ?? "tabela pominięta"}${configuration.rangeResult?.bandMaximum ? `; przedział do ${configuration.rangeResult.bandMaximum} m` : ""}`,
      `Warunki strzału: ${configuration.conditions.descriptions.map(text => foundry.utils.escapeHTML(text)).join("; ")}`,
      `Kary i modyfikatory: ${configuration.breakdown.map(entry => `${foundry.utils.escapeHTML(entry.label)} ${shotPercent(entry.percent)}`).join("; ")}`,
      `Źródła efektów testu: ${describeModifierSources(configuration.testModifierSources, "%")}`,
      `Suma kar i modyfikatorów: ${totalDifficultyPercentage}%`,
      `Ostateczny PT: ${DIFFICULTY_LABELS[result.finalDifficultyIndex]}`,
      `Próg sukcesu: ${result.successThreshold}`,
      `Kości: ${diceDescription}`,
      pointsLabel,
      ammunition.name ? null : describeJamCheck(naturalResults, weapon.system.misfireRoll),
      result.requiresJamRoll
        ? "Amunicja: nie odjęto naboju — broń nie wystrzeliła"
        : isBow(weapon) ? `Amunicja: zużyto 1 strzałę, w łuku pozostało ${ammunitionAfterSuccessfulDischarge}`
          : isCrossbow(weapon) ? `Amunicja: zużyto 1 bełt, w kuszy pozostało ${ammunitionAfterSuccessfulDischarge}`
          : `Amunicja: pozostało ${ammunitionAfterSuccessfulDischarge}`,
      jamResult ? `Stan broni: ${JAM_STATE_LABELS[jamResult.jamState]}` : "Stan broni: sprawna",
      jamResult ? "Pocisk nie opuścił broni — wynik trafienia nie zadaje obrażeń." : null,
      `<strong>${resolution}</strong>`
    ].filter(Boolean).join("<br>")
  });

  if (jamResult) {
    await jamResult.jamRoll.toMessage({
      speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
      flavor: [
        `<strong>Zacięcie: ${foundry.utils.escapeHTML(weapon.name)}</strong>`,
        `Wynik: ${jamResult.jamRollResult}`,
        `<strong>${JAM_STATE_LABELS[jamResult.jamState]}</strong>`
      ].join("<br>")
    });
  }

  if (shotDischarged && result.testPassed) {
    await resolveHitConsequences(actor, target, weapon, result, configuration.conditions.calledLocation, armorPenetration);
  }

  return true;
}
