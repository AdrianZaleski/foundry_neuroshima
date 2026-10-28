import { simulateFireControl } from "./fire-control.mjs";
import { selectShotConfiguration, calculateRangedShotResult } from "./ranged-shot.mjs";
import { measureTokenDistanceMeters } from "./range.mjs";

const escape = value => foundry.utils.escapeHTML(String(value));
const checked = value => value === true || value === "on" || value === "true";
const readFields = root => Object.fromEntries([...root.querySelectorAll("[name]")]
  .map(field => [field.name, field.type === "checkbox" ? field.checked : field.value]));
const balance = state => state.originalNatural === 20 ? "Naturalna 20 — brak trafień"
  : state.threshold >= state.aimResult ? `${state.threshold - state.aimResult} PS`
    : `${state.aimResult - state.threshold} PP`;

export function previewFirePortion(control, remaining, targets, input) {
  if (!remaining) return null;
  const target = targets.get(String(input.targetTokenId));
  if (!target) throw new Error("Wybierz cel i ustal jego warunki przyciskiem „Warunki celu”.");
  const count = Number(input.count);
  if (!Number.isSafeInteger(count) || count < 1 || count > remaining) throw new Error(`Wpisz od 1 do ${remaining} pocisków.`);
  const transferred = target.tokenId !== control.target.tokenId;
  if (transferred && String(input.transferPP ?? "").trim() === "") throw new Error("Wpisz PP za przeniesienie uzgodnione z MG (także 0).");
  return simulateFireControl(control, { count, target, threshold: target.threshold,
    correct: checked(input.correct), transferPP: transferred ? Number(input.transferPP) : 0 });
}

export function bindFireControl(root, control, remaining, targets, stagedHits = 0) {
  const summary = root.querySelector("[data-fire-preview]");
  const error = root.querySelector("[data-fire-error]");
  const form = root.querySelector("form") ?? root;
  const footer = form.querySelector(".form-footer");
  if (footer) form.insertBefore(summary.closest(".ns-shot-summary"), footer);
  const update = () => {
    const input = readFields(root);
    const transferred = input.targetTokenId !== control.target.tokenId;
    root.querySelector("[data-transfer-fields]").hidden = !transferred;
    try {
      const preview = previewFirePortion(control, remaining, targets, input);
      const count = preview?.bullets.length ?? 0;
      summary.textContent = preview
        ? `Ten odcinek: ${preview.hits.length} trafień, ${preview.correctionBullets} pocisków korekty, ${preview.misses} pozostałych chybień. Odrobione PP: ${preview.correctedPoints}. Po odcinku: ${balance(preview.state)}. Cały plan: ${stagedHits + preview.hits.length} trafień.${preview.transferred ? ` Przeniesienie: ${preview.transferPP} PP od MG + ${preview.difficultyPP} PP za trudniejsze warunki.` : ""}`
        : `Plan gotowy: ${stagedHits} trafień. Zatwierdź wystrzelenie segmentu.`;
      error.textContent = count < remaining ? `Pozostanie ${remaining - count} pocisków. Dodaj odcinek i wybierz dalszy cel.` : "";
      root.querySelector('[data-action="fire"]').disabled = count < remaining;
      root.querySelector('[data-action="add"]').disabled = !remaining;
    } catch (failure) {
      summary.textContent = "Uzupełnij odcinek, aby zobaczyć trafienia i zużycie amunicji.";
      error.textContent = failure.message;
      root.querySelector('[data-action="fire"]').disabled = true;
      root.querySelector('[data-action="add"]').disabled = true;
    }
  };
  root.addEventListener("input", update);
  root.addEventListener("change", update);
  update();
}

// Plan powstaje na kopiach. Amunicję oraz rany zapisuje dopiero resolver serii.
export async function selectFireControlPlan(actor, combatant, action, state, count, assertCurrent) {
  const portions = [];
  const targets = new Map([[state.fireControl.target.tokenId, structuredClone(state.fireControl.target)]]);
  let draft = null;
  while (true) {
    assertCurrent();
    const control = portions.at(-1)?.state ?? state.fireControl;
    const allocated = portions.reduce((sum, portion) => sum + portion.bullets.length, 0);
    const remaining = count - allocated;
    const tokens = (canvas.tokens?.placeables ?? []).filter(token => token.actor?.type === "character"
      && token.id !== (combatant.tokenId ?? combatant.token?.id) && token.actor?.uuid !== actor.uuid);
    const values = draft ?? { targetTokenId: control.target.tokenId, count: remaining, correct: true, transferPP: "" };
    const stagedHits = portions.reduce((sum, portion) => sum + portion.hits.length, 0);
    const answer = await foundry.applications.api.DialogV2.wait({
      classes: ["neuroshima-shot-dialog", "neuroshima-fire-control"],
      window: { title: `Kierowanie ogniem: ${actor.name}`, resizable: true, minimizable: true }, position: { width: 680 },
      modal: false, rejectClose: false,
      content: `<p><strong>${escape(state.weapon.name)} · ${count} pocisków w tym segmencie</strong><br>
        Dotychczasowy cel: ${escape(control.target.name)} — ${balance(control)}.<br>
        Korekta: ${control.correctedPoints} / ${control.limit} PP; rozpoczęta korekta: ${control.correctionProgress} / 3 pociski.</p>
        <p class="ns-shot-hint">Limit korekty dla całej serii = Budowa + Broń maszynowa − wymagana Budowa broni (minimum 0). Podgląd pokazuje trafienia przed rozpatrzeniem pancerza.</p>
        <p>Wybierz cel i liczbę pocisków. Aby rozdzielić ogień, dodaj odcinek i wybierz następny cel.
        Amunicja i obrażenia zostaną zapisane po kliknięciu „Wystrzel segment”.</p>
        ${portions.length ? `<ol class="ns-fire-portions">${portions.map(portion => `<li>${escape(portion.state.target.name)}: ${portion.bullets.length} pocisków → ${portion.hits.length} trafień; korekta ${portion.correctedPoints} PP</li>`).join("")}</ol>` : ""}
        <fieldset ${remaining ? "" : "disabled"}><legend>Do przydzielenia: ${remaining} pocisków</legend>
          <div class="ns-shot-grid">
            <label class="ns-shot-field">Cel<select name="targetTokenId">${tokens.map(token => `<option value="${escape(token.id)}" ${token.id === values.targetTokenId ? "selected" : ""}>${escape(token.name)}</option>`).join("")}</select></label>
            <label class="ns-shot-field">Pociski w odcinku<input name="count" type="number" min="1" max="${remaining}" step="1" value="${escape(values.count)}"></label>
          </div>
          <div class="form-group"><label><input name="correct" type="checkbox" ${checked(values.correct) ? "checked" : ""}> Koryguj chybiony ogień — 3 pociski za 1 PP</label></div>
          <div data-transfer-fields>
            <label class="ns-shot-field">PP za przeniesienie — ustala MG<input name="transferPP" type="number" min="0" step="1" value="${escape(values.transferPP)}" placeholder="Wpisz koszt, także 0"></label>
            <p class="ns-shot-hint">Orientacyjnie 1 PP na 5° obrotu lufy. Nowy cel zaczyna od tych PP; trudniejsze warunki zwiększają koszt. Ustal je przyciskiem „Warunki celu”. Bez ponownego rzutu.</p>
          </div>
        </fieldset>
        <section class="ns-shot-summary" aria-live="polite"><strong data-fire-preview></strong><p data-fire-error role="alert"></p></section>`,
      render: (event, dialog) => bindFireControl(dialog.element, control, remaining, targets, stagedHits),
      buttons: [
        { action: "conditions", label: "Warunki celu", disabled: !remaining },
        { action: "add", label: "Dodaj odcinek", disabled: !remaining },
        { action: "undo", label: "Cofnij odcinek", disabled: !portions.length },
        { action: "fire", label: "Wystrzel segment" }
      ].map(button => ({ ...button, callback: (event, element) => ({ action: button.action, ...readFields(element.form) }) }))
    });
    if (!answer) return null;
    assertCurrent();
    if (answer.action === "undo") { portions.pop(); draft = null; continue; }
    const token = canvas.tokens?.get(String(answer.targetTokenId));
    if (remaining && (!token?.actor || token.actor.type !== "character" || token.actor.uuid === actor.uuid)) {
      ui.notifications.warn("Wybrany cel nie jest już dostępny na scenie."); continue;
    }
    if (answer.action === "conditions") {
      const known = targets.get(token.id);
      // Nowy cel wymaga własnego pomiaru i własnych osłon/lokacji.
      const initialValues = known?.inputs ?? { ...control.target.inputs,
        distanceMeters: measureTokenDistanceMeters(combatant.token?.object, token) ?? "",
        targetMovement: "still", targetPosture: "standing", targetCover: "none", calledLocation: "random" };
      const config = await selectShotConfiguration(actor, token, action.aimingConfiguration, combatant.token?.object,
        { burst: true, initialValues, confirmationLabel: "Zapisz warunki celu", windowTitle: `Warunki celu: ${token.name} — bez nowego rzutu` });
      assertCurrent();
      if (config) {
        const result = calculateRangedShotResult({ dexterity: state.fireControlDexterity,
          skillLevel: state.fireControlSkill, naturalResults: [state.fireControl.originalNatural],
          difficultyPercentage: config.totalDifficultyPercentage,
          spentSkillPointsByDie: [state.result.evaluatedDice[0].spentSkillPoints], reliabilityThreshold: 20 });
        targets.set(token.id, { tokenId: token.id, uuid: token.actor.uuid, name: token.name,
          calledLocation: config.conditions.calledLocation, threshold: result.successThreshold,
          inputs: config.inputs, totalDifficulty: config.totalDifficultyPercentage, breakdown: config.breakdown });
      }
      draft = answer; continue;
    }
    try {
      const preview = previewFirePortion(control, remaining, targets, answer);
      if (answer.action === "fire" && preview && preview.bullets.length !== remaining) throw new Error("Przydziel wszystkie pociski segmentu albo dodaj odcinek.");
      const planned = preview ? [...portions, preview] : portions;
      if (answer.action === "fire") {
        if (planned.reduce((sum, portion) => sum + portion.bullets.length, 0) !== count) throw new Error("Niekompletny plan segmentu.");
        for (const portion of planned) {
          const live = canvas.tokens?.get(portion.state.target.tokenId);
          if (live?.actor?.uuid !== portion.state.target.uuid) throw new Error("Cel zmienił się podczas planowania. Otwórz plan ponownie.");
        }
        return { hits: planned.flatMap(portion => portion.hits), fireControlAfter: planned.at(-1).state,
          portions: planned.map(portion => ({ targetName: portion.state.target.name, count: portion.bullets.length,
            hits: portion.hits.length, correctedPoints: portion.correctedPoints, correctionBullets: portion.correctionBullets,
            transferred: portion.transferred, transferPP: portion.transferPP, difficultyPP: portion.difficultyPP,
            totalDifficulty: portion.state.target.totalDifficulty })) };
      }
      if (preview) portions.push(preview);
      draft = null;
    } catch (failure) { ui.notifications.warn(failure.message); draft = answer; }
  }
}
