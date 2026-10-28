import { getHitLocation } from "./damage-resolution.mjs";

const integer = (value, label, min = 0) => {
  if (!Number.isSafeInteger(value) || value < min) throw new Error(`Nieprawidłowa wartość: ${label}.`);
  return value;
};

export function correctionLimit(build, skill, requiredStrength) {
  for (const value of [build, skill, requiredStrength]) {
    if (!Number.isFinite(value)) throw new Error("Brak poprawnej Budowy, Broni maszynowej lub wymagań broni.");
  }
  return Math.max(0, Math.floor(build + skill - requiredStrength));
}

export function createFireControl({ naturalResult, adjustedResult, successThreshold, limit, target }) {
  return { version: 1, originalNatural: naturalResult, aimResult: adjustedResult, locationRoll: naturalResult,
    threshold: successThreshold, limit: integer(limit, "limit korekty"), correctedPoints: 0, correctionProgress: 0,
    fired: 0, target: structuredClone(target) };
}

// Pociski korekty nie pogarszają celności: przykład z s. 189 to 6 na korektę,
// 1 trafienie, 3 na korektę, 1 trafienie. Nie jest to ponowny rzut.
export function simulateFireControl(previous, { count, correct = true, target = previous.target, threshold = previous.threshold, transferPP = 0 }) {
  integer(count, "liczba pocisków", 1);
  integer(transferPP, "PP za przeniesienie");
  if (!target?.tokenId || !Number.isFinite(threshold)) throw new Error("Wybierz cel i poprawne warunki strzału.");
  const state = structuredClone(previous);
  const transferred = target.tokenId !== state.target.tokenId;
  if (!transferred && transferPP) throw new Error("PP za przeniesienie dotyczą wyłącznie zmiany celu.");
  let difficultyPP = 0;
  if (transferred) {
    difficultyPP = Math.max(0, state.threshold - threshold);
    const aim = threshold + transferPP + difficultyPP;
    state.locationRoll += aim - state.aimResult;
    state.aimResult = aim;
    // Niedokończona korekta poprzedniego celu nie przechodzi na nowy cel.
    state.correctionProgress = 0;
  }
  state.threshold = threshold;
  state.target = structuredClone(target);
  const hits = [], bullets = [];
  const startingCorrection = state.correctedPoints;
  for (let index = 0; index < count; index++) {
    const bullet = ++state.fired;
    const points = state.threshold - state.aimResult;
    if (state.originalNatural !== 20 && points >= 0) {
      const location = state.target.calledLocation ?? (state.locationRoll >= 1 ? getHitLocation(state.locationRoll) : null);
      hits.push({ bullet, points, locationRoll: state.locationRoll, location,
        targetUuid: target.uuid, targetTokenId: target.tokenId, targetName: target.name });
      bullets.push({ bullet, kind: "hit" });
      state.aimResult++; state.locationRoll++; state.correctionProgress = 0;
    } else if (state.originalNatural !== 20 && correct && state.correctedPoints < state.limit) {
      state.correctionProgress++;
      bullets.push({ bullet, kind: "correction" });
      if (state.correctionProgress === 3) {
        state.aimResult--; state.locationRoll--;
        state.correctedPoints++; state.correctionProgress = 0;
      }
    } else {
      bullets.push({ bullet, kind: "miss" });
      state.aimResult++; state.locationRoll++; state.correctionProgress = 0;
    }
  }
  return { state, hits, bullets, transferred, transferPP, difficultyPP,
    correctedPoints: state.correctedPoints - startingCorrection,
    correctionBullets: bullets.filter(bullet => bullet.kind === "correction").length,
    misses: bullets.filter(bullet => bullet.kind === "miss").length };
}
