import { pendingDevelopment as pending } from "./state.mjs";
import { findDuplicateFeature } from "../effects/feature-duplicates.mjs";
import { escapeModifierText as escape } from "../effects/modifiers.mjs";
import { getFeatureRequirementValues } from "../sheets/feature-requirements.mjs";
import { checkFeatureRequirements } from "../effects/background-features.mjs";

// Podstawka 1.5, s. 128 i 231: PR według miejsc, limit obejmuje nagrody MG.
export function quoteSupplement(actor, kind, { place = "", amount = 1, mode = "buy" } = {}) {
  const development = actor.system.development;
  const session = development.session ?? 1;
  const history = development.history ?? [];
  const balance = development.experiencePoints;
  if (!Number.isSafeInteger(balance) || balance < 0) throw new Error("Nieprawidłowe saldo PD.");
  if (!["perk", "reputation"].includes(kind)) throw new Error("Nieznany rodzaj rozwoju.");
  if (kind === "reputation" && !["buy", "award", "set"].includes(mode)) throw new Error("Nieznany sposób zmiany PR.");
  if (kind === "reputation" && mode !== "buy" && !game.user.isGM) throw new Error("Tylko MG przyznaje i koryguje PR.");
  if (!Number.isSafeInteger(amount) || amount < (mode === "set" ? 0 : 1)) throw new Error("Podaj całkowitą liczbę punktów.");
  place = String(place).trim().replace(/\s+/g, " ");
  const places = development.reputation ?? [];
  const existing = places.find(entry => entry.place.toLocaleLowerCase("pl") === place.toLocaleLowerCase("pl"));
  if (kind === "reputation" && !place) throw new Error("Podaj miejsce Reputacji.");
  if (existing) place = existing.place;
  const from = kind === "perk" ? 0 : existing?.points ?? 0;
  const to = kind === "perk" ? 1 : mode === "set" ? amount : from + amount;
  if (!Number.isSafeInteger(to) || to < 0) throw new Error("Nieprawidłowa liczba PR.");
  if (kind === "perk" && history.some(entry => entry.session === session && entry.kind === "perk")) throw new Error("Po tej sesji kupiono już sztuczkę.");
  const gained = history.filter(entry => entry.session === session && entry.kind === "reputation")
    .reduce((sum, entry) => sum + Math.max(0, entry.to - entry.from), 0);
  if (kind === "reputation" && mode !== "set" && gained + amount > 5) throw new Error(`Po tej sesji pozostało ${Math.max(0, 5 - gained)} PR do kupienia lub przyznania łącznie.`);
  const cost = kind === "perk" ? 200 : mode === "buy" ? amount * 25 : 0;
  if (!Number.isSafeInteger(cost)) throw new Error("Nieprawidłowy koszt PD.");
  if (balance < cost) throw new Error("Za mało Punktów Doświadczenia.");
  return { kind, place, amount, mode, from, to, cost, balance, session, gained,
    snapshot: JSON.stringify(places) };
}

export function supplementUpdate(actor, quote, { key = quote.place, label, id, timestamp, userId }) {
  const current = quoteSupplement(actor, quote.kind, quote);
  if (JSON.stringify(current) !== JSON.stringify(quote)) throw new Error("Dane postaci zmieniły się. Otwórz zakup ponownie.");
  const update = {
    "system.development.experiencePoints": quote.balance - quote.cost,
    "system.development.history": [...(actor.system.development.history ?? []), {
      id, timestamp, userId, label, key, session: quote.session,
      kind: quote.mode === "set" && quote.kind === "reputation" ? "reputationCorrection" : quote.kind,
      from: quote.from, to: quote.to, cost: quote.cost, specialized: false,
      balanceBefore: quote.balance, balanceAfter: quote.balance - quote.cost
    }]
  };
  if (quote.kind === "reputation") {
    const places = (actor.system.development.reputation ?? []).map(entry => ({ place: entry.place, points: entry.points }));
    const existing = places.find(entry => entry.place === quote.place);
    if (existing) existing.points = quote.to;
    else places.push({ place: quote.place, points: quote.to });
    update["system.development.reputation"] = places;
  }
  return update;
}

function metadata(label) {
  return { label, id: foundry.utils.randomID(), timestamp: new Date().toISOString(), userId: game.user.id };
}

export async function buyPerk(actor, data) {
  if (!actor.isOwner || pending.has(actor.uuid)) return null;
  pending.add(actor.uuid);
  try {
    if (data.type !== "perk") throw new Error("Zakup dotyczy wyłącznie sztuczki.");
    const quote = quoteSupplement(actor, "perk");
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Zakup sztuczki za PD" },
      content: `<p>${escape(data.name)} — <strong>200 PD</strong>. Pozostanie ${quote.balance - quote.cost} PD.</p><p>Po sesji można kupić jedną sztuczkę. Anulowanie zachowa PD i ekwipunek.</p>`,
      yes: { label: "Kup za 200 PD" }, no: { label: "Anuluj" }, rejectClose: false, modal: true
    });
    if (confirmed !== true || !actor.isOwner) return null;
    const requirements = checkFeatureRequirements(actor, data.system?.requirements, getFeatureRequirementValues(actor), data);
    if (!game.user.isGM && requirements.checks.some(check => check.met !== true)) throw new Error("Wymagania sztuczki nie są spełnione. Poproś MG o sprawdzenie.");
    if (findDuplicateFeature(actor, data)) throw new Error("Postać już posiada tę sztuczkę.");
    supplementUpdate(actor, quote, metadata(data.name));
    const [created] = await actor.createEmbeddedDocuments("Item", [data]);
    if (!created) throw new Error("Nie zapisano sztuczki; PD nie zostały pobrane.");
    try {
      // Ponownie sprawdzamy stan po asynchronicznym utworzeniu Itemu.
      await actor.update(supplementUpdate(actor, quote, { ...metadata(data.name), key: created.id }));
    } catch (error) {
      // Utworzenie Itemu i aktualizacja Actora to osobne operacje Foundry.
      try { await actor.deleteEmbeddedDocuments("Item", [created.id]); }
      catch { throw new Error("Nie zapisano rozliczenia PD i nie udało się cofnąć sztuczki. MG musi sprawdzić kartę przed ponowną próbą."); }
      throw error;
    }
    ui.notifications.info(`Kupiono ${data.name} za 200 PD.`);
    return created;
  } finally { pending.delete(actor.uuid); }
}

export async function changeReputation(actor) {
  if (!actor.isOwner || pending.has(actor.uuid)) return;
  pending.add(actor.uuid);
  try {
    const places = actor.system.development.reputation ?? [];
    const answer = await foundry.applications.api.DialogV2.input({
      window: { title: "Reputacja według miejsc" }, position: { width: 580 },
      content: `<p>1 PR kosztuje 25 PD. Limit po sesji: łącznie 5 PR kupionych i przyznanych przez MG.</p>
        <label>Miejsce / kraina<input name="place" list="ns-reputation-places" required></label>
        <datalist id="ns-reputation-places">${places.map(entry => `<option value="${escape(entry.place)}"></option>`).join("")}</datalist>
        <label>Liczba PR<input name="amount" type="number" min="0" step="1" value="1" required></label>
        <label>Sposób<select name="mode"><option value="buy">Kup za PD</option>${game.user.isGM ? '<option value="award">Przyznaj bez PD (MG)</option><option value="set">Ustaw stan PR — korekta / tworzenie postaci (MG)</option>' : ""}</select></label>
        <p>Korekta MG ustawia całkowity stan PR w miejscu; nie rozlicza nagrody po sesji. Początkowe 1 PR w miejscu pochodzenia wprowadza MG po uzgodnieniu miejsca.</p>`,
      ok: { label: "Dalej — podgląd kosztu" }, rejectClose: false, modal: true
    });
    if (!answer) return;
    const quote = quoteSupplement(actor, "reputation", { place: answer.place, amount: Number(answer.amount), mode: answer.mode });
    const label = `Reputacja: ${quote.place}${quote.mode === "award" ? " (nagroda MG)" : quote.mode === "set" ? " (korekta MG)" : ""}`;
    const confirmed = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Potwierdzenie Reputacji" },
      content: `<p>${escape(label)}: ${quote.from} → ${quote.to} PR.</p><p>Koszt ${quote.cost} PD. Pozostanie ${quote.balance - quote.cost} PD.</p>`,
      yes: { label: "Zatwierdź" }, no: { label: "Anuluj" }, rejectClose: false, modal: true
    });
    if (confirmed !== true || !actor.isOwner) return;
    await actor.update(supplementUpdate(actor, quote, metadata(label)));
    ui.notifications.info(`${label}: ${quote.to} PR.`);
  } catch (error) { ui.notifications.warn(error.message); }
  finally { pending.delete(actor.uuid); }
}
