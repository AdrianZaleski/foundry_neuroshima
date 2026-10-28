import { convertSceneDistanceToMeters } from "./range.mjs";

export const BUCKSHOT_ANGLE = 60;
export const BUCKSHOT_BANDS = [
  { min: 0, max: 2, color: "#d94438", label: "Krytyczna + draśnięcia" },
  { min: 2, max: 5, color: "#ef8b35", label: "Ciężka + draśnięcia" },
  { min: 5, max: 10, color: "#edcd57", label: "Lekka + draśnięcia" },
  { min: 10, max: 20, color: "#77b8bd", label: "Draśnięcia" }
];
export const normalizeDirection = degrees => ((degrees % 360) + 360) % 360;

export function directionBetween(origin, destination) {
  if (![origin?.x, origin?.y, destination?.x, destination?.y].every(Number.isFinite)) throw new Error("Brak pozycji strzelca lub celu na mapie.");
  if (origin.x === destination.x && origin.y === destination.y) throw new Error("Strzelec i cel mają ten sam środek — wskaż kierunek na mapie.");
  return normalizeDirection(Math.atan2(destination.y - origin.y, destination.x - origin.x) * 180 / Math.PI);
}

export function createBuckshotArea({ origin, direction, angle = BUCKSHOT_ANGLE, grid }) {
  const size = Number(grid?.size), distance = Number(grid?.distance);
  const metersPerUnit = convertSceneDistanceToMeters(1, grid?.units);
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(distance) || distance <= 0) throw new Error("Ustaw skalę mapy, aby wyświetlić obszar śrutu.");
  if (![origin?.x, origin?.y, Number(direction), Number(angle)].every(Number.isFinite)
    || String(angle).trim() === "" || Number(angle) < 1 || Number(angle) > 180) throw new Error("Kąt śrutu musi wynosić od 1° do 180°.");
  return { origin: { x: origin.x, y: origin.y }, direction: normalizeDirection(Number(direction)),
    angle: Number(angle), pixelsPerMeter: size / (distance * metersPerUnit), distanceMeters: 20 };
}

export function locateInBuckshotArea(area, point) {
  if (![point?.x, point?.y].every(Number.isFinite)) return null;
  const dx = point.x - area.origin.x, dy = point.y - area.origin.y;
  const distanceMeters = Math.hypot(dx, dy) / area.pixelsPerMeter;
  const offset = Math.abs(((Math.atan2(dy, dx) * 180 / Math.PI - area.direction + 540) % 360) - 180);
  if (distanceMeters > 20 + 1e-8 || (distanceMeters > 1e-8 && offset > area.angle / 2 + 1e-8)) return null;
  const band = BUCKSHOT_BANDS.find(entry => distanceMeters <= entry.max + 1e-8);
  return { distanceMeters, band };
}

// Identyczna geometria w podglądzie i zapisanych obszarach: łuk koła,
// niezależnie od zasad ruchu po przekątnych i ustawień szablonów Foundry.
export function buckshotBandPoints(area, band) {
  const steps = Math.max(2, Math.ceil(area.angle / 2));
  const points = [];
  const add = (radius, index) => {
    const radians = (area.direction - area.angle / 2 + area.angle * index / steps) * Math.PI / 180;
    points.push(Math.cos(radians) * radius * area.pixelsPerMeter, Math.sin(radians) * radius * area.pixelsPerMeter);
  };
  for (let index = 0; index <= steps; index++) add(band.max, index);
  if (band.min) for (let index = steps; index >= 0; index--) add(band.min, index);
  else points.push(0, 0);
  return points;
}

export function buckshotAreaCandidates(area, tokens, sourceId, isGM = false) {
  return tokens.filter(token => token.id !== sourceId && token.actor?.type === "character"
      && (isGM || (token.isVisible === true && !token.document?.hidden)))
    .flatMap(token => {
      const located = locateInBuckshotArea(area, token.center);
      return located ? [{ tokenId: token.id, name: token.name, distanceMeters: located.distanceMeters,
        band: located.band.label, bandMaximum: located.band.max }] : [];
    }).sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export function buckshotRegionData(area, { actorId, sourceId, userId, groupId, visibility }) {
  return BUCKSHOT_BANDS.map(band => {
    const cone = meters => ({ type: "cone", x: area.origin.x, y: area.origin.y,
      radius: meters * area.pixelsPerMeter, angle: area.angle, rotation: area.direction, curvature: "round", gridBased: false });
    return { name: `Śrut: ${band.min}–${band.max} m — ${band.label}`, color: band.color,
      shapes: [cone(band.max), ...(band.min ? [{ ...cone(band.min), hole: true }] : [])],
      visibility, highlightMode: "shapes", displayMeasurements: false, behaviors: [],
      restriction: { enabled: false }, ownership: { [userId]: 3 },
      flags: { neuroshima: { buckshotArea: { actorId, sourceId, userId, groupId, band: band.max, angle: area.angle, direction: area.direction } } } };
  });
}
