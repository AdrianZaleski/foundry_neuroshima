import { BURST_MODES } from "./burst-fire.mjs";
import { GRENADE_ACTIONS } from "./grenades.mjs";

export const COMBAT_ACTIONS = {
  ...GRENADE_ACTIONS,
  hipShot: {
    name: "Dobądź i strzel z biodra (+60%)", duration: 2,
    requiresTest: true, effectCode: "rangedShot", aimingBonusDice: 0
  },
  sniperShot: {
    name: "Strzał snajperski (3 segmenty mierzenia + strzał)", duration: 4,
    requiresTest: true, effectCode: "rangedShot", aimingBonusDice: 2
  },
  shot: {
    name: "Strzał",
    duration: 1,
    requiresTest: true,
    effectCode: "rangedShot",
    aimingBonusDice: 0
  },
  aimingOne: {
    name: "Strzał celowany (+1k20)",
    duration: 2,
    requiresTest: true,
    effectCode: "rangedShot",
    aimingBonusDice: 1
  },
  aimingTwo: {
    name: "Strzał długo celowany (+2k20)",
    duration: 3,
    requiresTest: true,
    effectCode: "rangedShot",
    aimingBonusDice: 2
  },
  ...Object.fromEntries(Object.entries(BURST_MODES).map(([code, mode]) => [code, {
    name: mode.name, duration: mode.duration, requiresTest: true, effectCode: "rangedShot", aimingBonusDice: 0
  }])),
  clearMinorJam: {
    name: "Usunięcie lekkiego zacięcia",
    duration: 3,
    requiresTest: false,
    effectCode: "clearMinorJam"
  },
  safetyOff: {
    name: "Odbezpieczenie broni",
    duration: 1,
    requiresTest: false,
    effectCode: "weaponHandling"
  },
  pumpAction: {
    name: "Przeładowanie pompki",
    duration: 1,
    requiresTest: false,
    effectCode: "weaponHandling"
  },
  kneel: {
    name: "Przyklęknięcie",
    duration: 1,
    requiresTest: false
  },
  dropProne: {
    name: "Pad na ziemię",
    duration: 1,
    requiresTest: false
  },
  leanFromCover: {
    name: "Wychylenie zza osłony",
    duration: 1,
    requiresTest: false
  },
  returnToCover: {
    name: "Schowanie za osłonę",
    duration: 1,
    requiresTest: false
  },
  runOrJump: {
    name: "Bieg lub skok",
    duration: 1,
    requiresTest: false
  },
  crawl: {
    name: "Czołganie",
    duration: 1,
    requiresTest: false
  },
  spotHiddenTarget: {
    name: "Wypatrzenie ukrytego przeciwnika",
    duration: 1,
    requiresTest: true
  },
  bowShot: {
    name: "Strzał z łuku",
    duration: 2,
    requiresTest: true,
    effectCode: "rangedShot",
    aimingBonusDice: 0
  },
  throwKnife: {
    name: "Rzut nożem",
    duration: 2,
    requiresTest: true
  },
  drawWeapon: {
    name: "Dobycie broni",
    duration: 2,
    requiresTest: false,
    effectCode: "weaponHandling"
  },
  readyWeapon: {
    name: "Dodatkowe przygotowanie wymagane przez MG",
    duration: 2,
    requiresTest: false,
    effectCode: "weaponHandling"
  },
  standFromKneeling: {
    name: "Powstanie z przyklęku",
    duration: 2,
    requiresTest: false
  },
  changeMagazine: {
    name: "Przeładowanie / uzupełnienie magazynka",
    duration: 3,
    requiresTest: false,
    effectCode: "weaponHandling"
  },
  standFromProne: {
    name: "Podniesienie się z pozycji leżącej",
    duration: 3,
    requiresTest: false
  },
  loadSling: {
    name: "Załadowanie procy",
    duration: 3,
    requiresTest: false
  },
  nockArrow: {
    name: "Dobycie i założenie strzały",
    duration: 3,
    requiresTest: false
  },
  loadRevolverRound: {
    name: "Załadowanie jednego naboju do bębna",
    duration: 3,
    requiresTest: false,
    effectCode: "weaponHandling"
  }
};

export function prepareCombatActionOptions({ automaticFireAvailable = true, threeRoundBurstAvailable = true } = {}) {
  const groupedActions = new Map([
    [1, []],
    [2, []],
    [3, []], [4, []]
  ]);

  for (const [actionCode, action] of Object.entries(COMBAT_ACTIONS)) {
    if (actionCode === "changeMagazine") continue;
    groupedActions.get(action.duration).push({ actionCode, ...action });
  }

  const fixedGroups = [1, 2, 3, 4].map((duration) => {
    const options = groupedActions.get(duration).map((action) => {
      const testLabel = action.requiresTest ? " — wymaga testu" : "";
      const requiredMode = action.actionCode === "burstThree" ? "B" : "A";
      const unavailable = Object.hasOwn(BURST_MODES, action.actionCode)
        && !(action.actionCode === "burstThree" ? threeRoundBurstAvailable : automaticFireAvailable);
      const selected = action.actionCode === "shot" ? " selected" : "";
      return `<option value="${action.actionCode}"${selected}${unavailable ? " disabled" : ""}>${action.name}${unavailable ? ` — wymaga gotowej broni z trybem ${requiredMode}` : testLabel}</option>`;
    }).join("");
    return `<optgroup label="Akcje za ${duration} ${duration === 1 ? "segment" : "segmenty"}">${options}</optgroup>`;
  });

  return [
    ...fixedGroups,
    '<optgroup label="Czas z karty broni"><option value="changeMagazine">Przeładowanie / uzupełnienie magazynka</option></optgroup>',
    '<optgroup label="Koszt wybierany"><option value="custom">Własna akcja</option></optgroup>'
  ].join("");
}

export function resolveCombatAction(actionCode, customName, selectedDuration) {
  const catalogAction = COMBAT_ACTIONS[actionCode];
  const variableDuration = Math.max(1, Math.min(Number(selectedDuration) || 1, 3));

  if (!catalogAction) {
    return {
      actionCode: "custom",
      name: String(customName ?? "").trim(),
      duration: variableDuration,
      requiresTest: false,
      isCustom: true
    };
  }

  return {
    actionCode,
    name: catalogAction.name,
    duration: catalogAction.duration,
    requiresTest: catalogAction.requiresTest,
    effectCode: catalogAction.effectCode ?? "",
    aimingBonusDice: catalogAction.aimingBonusDice ?? 0,
    isCustom: false
  };
}
