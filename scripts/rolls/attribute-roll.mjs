import {
  DIFFICULTY_LABELS,
  DIFFICULTY_MODIFIERS,
  calculateFinalDifficultyIndex,
  prepareTestResultMessage,
  prepareTestVerdictMessage,
  selectTestConfiguration
} from "./roll-helpers.mjs";
import {
  calculateAttributeValue,
  describeModifierSources
} from "../effects/modifiers.mjs";
import { gmOnlyMessageData } from "./roll-visibility.mjs";

// Klucze są technicznymi nazwami zapisanymi w modelu danych,
// a wartości są polskimi nazwami wyświetlanymi użytkownikowi.
export const ATTRIBUTE_LABELS = {
  zrecznosc: "Zręczność",
  percepcja: "Percepcja",
  charakter: "Charakter",
  spryt: "Spryt",
  budowa: "Budowa"
};

function prepareDieResultsDescription(dieResults, successThreshold) {
  return dieResults
    .map((dieResult) => {
      const resultDescription = dieResult <= successThreshold ? "sukces" : "porażka";
      return `${dieResult} (${resultDescription})`;
    })
    .join(", ");
}

export async function rollAttribute(actor, attributeKey, {
  initialDifficultyIndex, fixedDifficultyIndex = null, fixedTestType = "",
  configurationTitle = "Ustawienia testu", testTitle: customTestTitle = "", testDescription = "",
  modal = true, canRoll = () => true, privateRoll = false
} = {}) {
  // Odczytujemy właściwy współczynnik na podstawie przycisku klikniętego na karcie.
  const attribute = actor.system.attributes[attributeKey];

  // To zabezpieczenie zatrzymuje rzut, gdy karta przekaże nieistniejący klucz.
  if (!attribute) {
    ui.notifications.error("Nie znaleziono wybranego współczynnika.");
    return;
  }

  const attributeLabel = ATTRIBUTE_LABELS[attributeKey];

  // Najpierw pytamy użytkownika o rodzaj i trudność testu.
  // Zamknięcie okna przerywa cały test.
  const testConfiguration = await selectTestConfiguration(actor, {
    attributeKey, initialDifficultyIndex, fixedDifficultyIndex, fixedTestType,
    windowTitle: configurationTitle, description: testDescription, modal
  });

  if (testConfiguration === null || !canRoll()) {
    return;
  }

  const {
    testType,
    startingDifficultyIndex,
    includedWoundPenaltyPercent,
    includedArmorPenaltyPercent,
    includedTestModifierPercent,
    customPenaltyPercent,
    totalPenaltyPercent,
    attributeModifierSources,
    testModifierSources,
    difficultyPercentageAfterPenalties,
    difficultyIndexAfterPercentagePenalties
  } = testConfiguration;
  const testTitle = customTestTitle || (testType === "open"
    ? `Otwarty test: ${attributeLabel}`
    : `Test: ${attributeLabel}`);

  // Foundry sam losuje trzy kości dwudziestościenne i przechowuje ich wyniki.
  const roll = await new foundry.dice.Roll("3d20").evaluate();

  // Pierwszy element tablicy "dice" zawiera wszystkie trzy wyniki z zapisu 3d20.
  const dieResults = roll.dice[0].results.map((dieResultData) => dieResultData.result);
  const finalDifficultyIndex = calculateFinalDifficultyIndex(
    dieResults,
    difficultyIndexAfterPercentagePenalties
  );
  const startingDifficultyLabel = DIFFICULTY_LABELS[startingDifficultyIndex];
  const difficultyLabelAfterPenalties = DIFFICULTY_LABELS[
    difficultyIndexAfterPercentagePenalties
  ];
  const finalDifficultyLabel = DIFFICULTY_LABELS[finalDifficultyIndex];
  const attributeValue = calculateAttributeValue(actor, attributeKey);
  const successThreshold = attributeValue - DIFFICULTY_MODIFIERS[finalDifficultyIndex];
  let resultDescriptionLines;
  let rollResult;

  if (testType === "open") {
    const sortedDieResults = [...dieResults].sort((firstResult, secondResult) => firstResult - secondResult);
    const consideredDieResults = sortedDieResults.slice(0, 2);
    const discardedDieResult = sortedDieResults[2];
    const decisiveDieResult = consideredDieResults[1];
    const pointsDifference = successThreshold - decisiveDieResult;
    const testPassed = pointsDifference >= 0;
    rollResult = { testPassed, pointsDifference, numberOfSuccesses: null };
    const pointsDescription = testPassed
      ? `Punkty Sukcesu: ${pointsDifference}`
      : `Punkty Porażki: ${Math.abs(pointsDifference)}`;

    resultDescriptionLines = [
      "Rodzaj testu: Otwarty",
      `Rozpatrywane kości: ${consideredDieResults.join(", ")}`,
      `Odrzucona najwyższa kość: ${discardedDieResult}`,
      `<strong>${pointsDescription}</strong>`,
      prepareTestVerdictMessage(testPassed)
    ];
  } else {
    const numberOfSuccesses = dieResults.filter((dieResult) => dieResult <= successThreshold).length;
    rollResult = { testPassed: numberOfSuccesses >= 2, pointsDifference: null, numberOfSuccesses };
    const dieResultsDescription = prepareDieResultsDescription(dieResults, successThreshold);

    resultDescriptionLines = [
      "Rodzaj testu: Zamknięty",
      `Kości: ${dieResultsDescription}`,
      `<strong>Liczba sukcesów: ${numberOfSuccesses}</strong>`,
      prepareTestResultMessage(numberOfSuccesses)
    ];
  }

  // Gotowy rzut publikujemy na czacie jako wiadomość przypisaną do postaci.
  await roll.toMessage({
    ...gmOnlyMessageData(privateRoll),
    speaker: foundry.documents.ChatMessage.getSpeaker({ actor }),
    flavor: [
      `<strong>${testTitle}</strong>`,
      `Wartość współczynnika: ${attribute.base} bazowa; modyfikatory: ${describeModifierSources(attributeModifierSources)}; razem ${attributeValue}`,
      `Początkowy poziom trudności: ${startingDifficultyLabel}`,
      `Kary procentowe: rany ${includedWoundPenaltyPercent}%, pancerz ${includedArmorPenaltyPercent}%, efekty ${includedTestModifierPercent}%, inne ${customPenaltyPercent}%`,
      `Źródła efektów testu: ${describeModifierSources(testModifierSources, "%")}`,
      `Suma kar procentowych: ${totalPenaltyPercent}%`,
      `Wartość procentowa PT po karach: ${difficultyPercentageAfterPenalties}%`,
      `Poziom trudności po karach: ${difficultyLabelAfterPenalties}`,
      `Ostateczny poziom trudności: ${finalDifficultyLabel}`,
      `Próg sukcesu: ${successThreshold}`,
      ...resultDescriptionLines
    ].join("<br>")
  }, privateRoll ? { messageMode: "gm" } : {});
  return { ...rollResult, testType, finalDifficultyIndex, successThreshold };
}
