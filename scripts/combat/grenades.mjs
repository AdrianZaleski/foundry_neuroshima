import { convertSceneDistanceToMeters } from "./range.mjs";

export const GRENADE_KINDS = { offensive: "Granat zaczepny", defensive: "Granat obronny" };
// Existing catalog grenades are ammunition, not the newer grenade Item type.
// Keep their identity and quantity: no migration or duplicate inventory entry.
export function grenadeKind(item) {
  if (item?.type === "grenade") return Object.hasOwn(GRENADE_KINDS, item.system?.grenadeKind) ? item.system.grenadeKind : null;
  if (!["ammunition", "equipment"].includes(item?.type)) return null;
  const sourceCode = String(item.system?.sourceCode ?? "").trim();
  if (sourceCode) return sourceCode === "AMMO_GR_ZACZEPNY" ? "offensive" : sourceCode === "AMMO_GR_OBRONNY" ? "defensive" : null;
  // Exact labels support manually entered copies without treating smoke grenades,
  // launcher rounds or other explosives as the two supported hand grenades.
  const name = String(item.name ?? "").trim().toLocaleLowerCase("pl").replace(/\s+/g, " ");
  return Object.entries(GRENADE_KINDS).find(([, label]) => label.toLocaleLowerCase("pl") === name)?.[0] ?? null;
}
export const GRENADE_ACTIONS = {
  drawGrenade: { name: "Dobądź granat", duration: 2, effectCode: "grenade" },
  armGrenade: { name: "Wyciągnij zawleczkę granatu", duration: 1, effectCode: "grenade" },
  throwGrenade: { name: "Rzuć granat", duration: 2, effectCode: "grenade", requiresTest: true }
};
const number = (value, label) => {
  if (String(value ?? "").trim() === "" || !Number.isFinite(Number(value))) throw new Error(`Uzupełnij: ${label}.`);
  return Number(value);
};
export function grenadeRangePenalty(distance, build) {
  distance = number(distance, "odległość");
  if (distance < 0) throw new Error("Odległość nie może być ujemna.");
  const strength = Number(build) || 0;
  return (distance <= 10 ? 0 : distance * 3) - (strength > 16 ? 30 : strength >= 15 ? 20 : strength >= 12 ? 10 : 0);
}
export function grenadeScatter(distance, failurePoints) {
  distance = number(distance, "odległość");
  failurePoints = number(failurePoints, "punkty porażki");
  if (distance < 0 || failurePoints < 0) throw new Error("Odległość i PP nie mogą być ujemne.");
  return Math.max(1, Math.ceil(distance / 10)) * failurePoints;
}
export function grenadeProfile(kind, distance) {
  if (!Object.hasOwn(GRENADE_KINDS, kind)) throw new Error("Wybierz rodzaj granatu.");
  distance = number(distance, "odległość od wybuchu");
  if (distance < 0) throw new Error("Odległość nie może być ujemna.");
  const step = kind === "defensive" ? 5 : 1;
  return {
    wounds: [[step, "K"], [step * 2, "C"], [step * 3, "L"]]
      .filter(([radius]) => distance <= radius + 1e-8).map(([, code]) => code),
    stunned: distance <= step * 4 + 1e-8,
    fragments: kind === "defensive" && distance <= 30 + 1e-8
      ? 7 - Math.max(1, Math.ceil((distance - 1e-8) / 5)) : 0
  };
}
export function grenadeVictimDefaults(candidate) {
  return {
    wounds: Object.fromEntries(["K", "C", "L"].map(code => [code, candidate.wounds.filter(wound => wound === code).length])),
    fragments: candidate.prone ? Math.ceil(candidate.fragments / 2) : candidate.fragments,
    stunned: candidate.stunned && !candidate.prone,
    armor: "generic", penetration: 0
  };
}
// Tabela podstawki ma nakładające się przedziały 1–5 / 5–10.
// Wynik 5 rozstrzyga MG; nie wprowadzamy ukrytej erraty.
export function grenadeFragmentDamage(die) {
  if (!Number.isInteger(die) || die < 1 || die > 20) throw new Error("Nieprawidłowy wynik odłamka.");
  if (die === 5) return "GM";
  return die < 5 ? "C" : die <= 10 ? "L" : die <= 15 ? "D" : null;
}
export function grenadePixelsPerMeter(grid) {
  const size = number(grid?.size, "rozmiar siatki"), distance = number(grid?.distance, "skala mapy");
  if (size <= 0 || distance <= 0) throw new Error("Ustaw dodatnią skalę mapy.");
  return size / (distance * convertSceneDistanceToMeters(1, grid.units));
}
export function grenadeCenter(token) {
  return token?.document?.getCenterPoint?.(token.document._source) ?? token?.center;
}
export function grenadeCandidates(kind, point, pixelsPerMeter, tokens) {
  if (![point?.x, point?.y, pixelsPerMeter].every(Number.isFinite) || pixelsPerMeter <= 0) throw new Error("Brak poprawnego punktu wybuchu.");
  const byActor = new Map();
  for (const token of tokens) {
    if (token.actor?.type !== "character" || !token.actor.uuid) continue;
    const center = grenadeCenter(token);
    if (![center?.x, center?.y].every(Number.isFinite)) continue;
    const distance = Math.hypot(center.x - point.x, center.y - point.y) / pixelsPerMeter;
    const profile = grenadeProfile(kind, distance);
    if (!profile.stunned && !profile.fragments) continue;
    const candidate = { tokenId: token.id, actorUuid: token.actor.uuid, name: token.name, distance, ...profile,
      privateRoll: Boolean(token.document?.hidden), linked: Boolean(token.document?.actorLink), prone: token.actor.statuses?.has("prone") === true };
    // Dwa reprezentanty tego samego połączonego Actora nie podwajają ran.
    const previous = byActor.get(candidate.actorUuid);
    if (!previous || distance < previous.distance) byActor.set(candidate.actorUuid, candidate);
  }
  return [...byActor.values()].sort((a, b) => a.distance - b.distance);
}
export function grenadeNextAction(actor, item) {
  const held = [actor.system.hands?.left, actor.system.hands?.right].includes(item.id);
  return !held ? "drawGrenade" : item.getFlag?.("neuroshima", "grenadeArmed") ? "throwGrenade" : "armGrenade";
}
export function validateGrenadeAction(actor, item, code, hand = "") {
  if (!grenadeKind(item) || !Number.isInteger(item.system.quantity) || item.system.quantity < 1) throw new Error("Brak granatu w ekwipunku.");
  if (!GRENADE_ACTIONS[code]) throw new Error("Nieznana czynność granatu.");
  const hands = actor.system.hands ?? {};
  if (code === "drawGrenade") {
    if (!['left', 'right'].includes(hand) || hands[hand]) throw new Error("Wybierz wolną dłoń; odłóż trzymany przedmiot.");
    if ([hands.left, hands.right].includes(item.id)) throw new Error("Ten granat jest już w dłoni.");
  } else if (![hands.left, hands.right].includes(item.id)) throw new Error("Najpierw dobądź granat.");
  const armed = Boolean(item.getFlag?.("neuroshima", "grenadeArmed"));
  if (code === "armGrenade" && armed) throw new Error("Granat jest już odbezpieczony.");
  if (code === "throwGrenade" && !armed) throw new Error("Najpierw wyciągnij zawleczkę.");
}
