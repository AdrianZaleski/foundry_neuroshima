import { BUCKSHOT_ANGLE, BUCKSHOT_BANDS, createBuckshotArea, directionBetween, buckshotAreaCandidates,
  buckshotBandPoints, buckshotRegionData, locateInBuckshotArea } from "./buckshot-area.mjs";

export function buckshotAreaHtml() {
  return `<details data-buckshot-area open><summary>Obszar śrutu na mapie</summary>
    <label class="ns-area-toggle"><input type="checkbox" name="showBuckshotArea" checked> Pokaż mój podgląd obszaru</label>
    <div class="ns-shot-grid">
      <label class="ns-shot-field">Kąt stożka (°)<input name="buckshotAngle" type="number" min="1" max="180" step="1" value="${BUCKSHOT_ANGLE}"></label>
      <label class="ns-shot-field">Kierunek (°)<input name="buckshotDirection" type="number" min="0" max="360" step="1" value="0"></label>
    </div>
    <p class="ns-shot-hint">60° to przyjęty umowny kąt. 0° = w prawo, 90° = w dół mapy. Początek obszaru: środek tokenu strzelca.</p>
    <div class="ns-area-buttons"><button type="button" data-buckshot-map="target">Kieruj na cel</button><button type="button" data-buckshot-map="pick">Wskaż kierunek na mapie</button>
      <button type="button" data-buckshot-map="save">Zapisz obszar dla wszystkich</button><button type="button" data-buckshot-map="remove">Usuń zapisany obszar</button></div>
    <p data-buckshot-map-status role="status"></p>
    <p class="ns-shot-hint">Strefy: 0–2 m Krytyczna, 2–5 m Ciężka, 5–10 m Lekka, 10–20 m same draśnięcia. Podgląd znika po zamknięciu okna; zapisany obszar pozostaje na mapie.</p>
    <strong>Postacie w obszarze</strong><ul data-buckshot-candidates></ul>
    <p class="ns-shot-hint">Udany strzał rozlicza wszystkie postacie w stożku, także sojuszników i nieprzytomnych. Jeden test i wspólne PS; odległość, pancerz i rany osobno dla każdej postaci. Wybrana lokacja dotyczy tylko głównego celu.</p>
    <p class="ns-shot-hint">Liczy się środek tokenu, w rzucie z góry. Ściany, osłony i wysokość ocenia MG: może odznaczyć cel wyłączony z ostrzału, np. za pełną osłoną. Lista i odległości zostają zapisane przy zatwierdzeniu strzału.</p>
  </details>`;
}

// Podgląd jest lokalny i nie przechwytuje kliknięć. Dopiero wyraźny przycisk
// zapisuje cztery widoczne wszystkim Regiony v14, bez zachowań i efektów.
export function createBuckshotAreaController(actor, sourceToken, targetToken) {
  const scene = globalThis.canvas?.scene;
  let root, graphics, area, candidates = [], followTarget = true, active = false, disposed = false, busy = false;
  let picking = null;
  const hooks = [];
  const excluded = new Set();
  const field = name => root?.querySelector(`[name="${name}"]`);
  const status = message => { const node = root?.querySelector("[data-buckshot-map-status]"); if (node) node.textContent = message; };
  const removeGraphics = () => { if (graphics && !graphics.destroyed) { graphics.parent?.removeChild(graphics); graphics.destroy({ children: true }); } graphics = null; };
  const source = () => globalThis.canvas?.tokens?.get ? canvas.tokens.get(sourceToken?.id) : sourceToken;
  const target = () => globalThis.canvas?.tokens?.get ? canvas.tokens.get(targetToken?.id) : targetToken;
  const mapReady = () => scene && globalThis.canvas?.scene === scene && canvas.ready !== false && source()?.center;
  const canSave = () => Boolean((globalThis.CONFIG?.Region?.documentClass
    ?? globalThis.foundry?.documents?.RegionDocument)?.canUserCreate?.(game.user));
  const savedRegions = () => [...(scene?.regions ?? [])].filter(region => {
    const flag = region.getFlag("neuroshima", "buckshotArea");
    return flag?.actorId === actor.id && flag.sourceId === sourceToken?.id && flag.userId === game.user.id && region.isOwner;
  });
  const stopPicking = () => {
    if (!picking) return;
    picking.stage.off("pointerdown", picking.pointer);
    globalThis.document?.removeEventListener("keydown", picking.key, true);
    picking = null;
  };
  const draw = () => {
    removeGraphics();
    if (!field("showBuckshotArea")?.checked || !globalThis.PIXI || !canvas.interface?.addChild) return;
    graphics = new PIXI.Container(); graphics.eventMode = "none";
    graphics.position.set(area.origin.x, area.origin.y);
    for (const band of BUCKSHOT_BANDS) {
      const color = Number.parseInt(band.color.slice(1), 16);
      const shape = new PIXI.Graphics(); shape.lineStyle(2, color, 0.9).beginFill(color, 0.18)
        .drawPolygon(buckshotBandPoints(area, band)).endFill();
      graphics.addChild(shape);
      const radians = (area.direction + area.angle / 2) * Math.PI / 180;
      const label = new PIXI.Text(`${band.max} m`, { fontFamily: "Arial", fontSize: 16, fill: 0xffffff, stroke: 0x111111, strokeThickness: 4 });
      label.anchor.set(0.5, 0.5);
      label.position.set(Math.cos(radians) * band.max * area.pixelsPerMeter, Math.sin(radians) * band.max * area.pixelsPerMeter);
      graphics.addChild(label);
    }
    const radians = area.direction * Math.PI / 180, length = 20 * area.pixelsPerMeter;
    const axis = new PIXI.Graphics(); axis.lineStyle(2, 0xffffff, 0.8).moveTo(0, 0).lineTo(Math.cos(radians)*length, Math.sin(radians)*length);
    graphics.addChild(axis); canvas.interface.addChild(graphics);
  };
  const update = () => {
    if (!root || disposed) return;
    active = field("ammunitionKind")?.value === "buckshot";
    const section = root.querySelector("[data-buckshot-area]");
    const distanceField = field("distanceMeters");
    if (distanceField) distanceField.readOnly = false;
    section.hidden = !active;
    // Ukryte parametry obszaru nie mogą blokować walidacji strzału breneką.
    for (const input of section.querySelectorAll("input")) input.disabled = !active;
    if (!active) { stopPicking(); removeGraphics(); area = null; return; }
    try {
      if (!mapReady()) throw new Error("Podgląd wymaga tokenu strzelca na bieżącej mapie. Możesz nadal rozliczyć strzał bez mapy.");
      if (followTarget) field("buckshotDirection").value = String(Math.round(directionBetween(source().center, target()?.center)));
      area = createBuckshotArea({ origin: source().center, direction: field("buckshotDirection").value,
        angle: field("buckshotAngle").value, grid: { size: canvas.grid?.size ?? scene.grid.size,
          distance: scene.grid.distance, units: scene.grid.units } });
      candidates = buckshotAreaCandidates(area, canvas.tokens?.placeables ?? [], source()?.id, game.user.isGM);
      const list = root.querySelector("[data-buckshot-candidates]");
      const listSignature = JSON.stringify([game.user.isGM, candidates]);
      // Nie wymieniamy węzła aktywnego checkboxa podczas jego edycji.
      if (list.dataset.signature !== listSignature) {
        list.dataset.signature = listSignature;
        list.replaceChildren();
        for (const entry of candidates) {
          const row = document.createElement("li"), label = document.createElement("label");
          if (game.user.isGM) {
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox"; checkbox.dataset.buckshotInclude = entry.tokenId;
            checkbox.checked = !excluded.has(entry.tokenId);
            label.append(checkbox);
          }
          label.append(document.createTextNode(`${entry.name}: ${entry.distanceMeters.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} m — ${entry.band}`));
          row.append(label); list.append(row);
        }
        if (!candidates.length) { const row = document.createElement("li"); row.textContent = "Brak widocznych postaci w obszarze."; list.append(row); }
      }
      const targetInside = locateInBuckshotArea(area, target()?.center);
      const mapDistance = target()?.center ? Math.hypot(target().center.x-area.origin.x, target().center.y-area.origin.y) / area.pixelsPerMeter : null;
      if (distanceField && mapDistance !== null) {
        distanceField.readOnly = true;
        distanceField.step = "any";
        const value = String(mapDistance);
        if (distanceField.value !== value) {
          distanceField.value = value;
          distanceField.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
      status([followTarget ? "Kierunek podąża za celem." : "Kierunek ustawiony ręcznie.",
        !targetInside ? "Wybrany cel jest poza stożkiem i nie otrzyma obrażeń. Test nadal wykorzystuje jego warunki." : "",
        "Przy obszarze śrutu odległości do testu i obrażeń pochodzą z mapy.",
        !canSave() ? "Zapis obszaru dla wszystkich wymaga uprawnienia do tworzenia obszarów (MG może je nadać)." : ""].filter(Boolean).join(" "));
      draw();
    } catch (error) {
      area = null; candidates = []; removeGraphics(); status(error.message);
      const list = root.querySelector("[data-buckshot-candidates]"); list.replaceChildren(); delete list.dataset.signature;
    }
    root.querySelector('[data-buckshot-map="save"]').disabled = busy || !area || !canSave();
    root.querySelector('[data-buckshot-map="pick"]').disabled = !mapReady();
    root.querySelector('[data-buckshot-map="remove"]').disabled = busy || !savedRegions().length;
  };
  const pick = () => {
    stopPicking();
    if (!mapReady()) return;
    const stage = canvas.stage;
    const pointer = event => {
      if (event.button !== 0) { stopPicking(); update(); return; }
      try {
        const point = event.getLocalPosition(stage);
        field("buckshotDirection").value = String(Math.round(directionBetween(source().center, point)));
        followTarget = false;
      } catch (error) { status(error.message); }
      stopPicking(); update();
    };
    const key = event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); stopPicking(); update(); } };
    picking = { stage, pointer, key }; stage.on("pointerdown", pointer); document.addEventListener("keydown", key, true);
    status("Kliknij punkt na mapie, w którego stronę kierujesz lufę. Escape anuluje wskazywanie.");
  };
  const click = async event => {
    const button = event.target.closest("[data-buckshot-map]");
    if (!button || button.disabled || busy || disposed) return;
    event.preventDefault();
    const action = button.dataset.buckshotMap;
    if (action === "target") { stopPicking(); followTarget = true; update(); return; }
    if (action === "pick") { pick(); return; }
    update();
    if (!area || !mapReady()) return;
    busy = true; update();
    try {
      const existing = savedRegions();
      if (action === "remove") {
        if (existing.length) await scene.deleteEmbeddedDocuments("Region", existing.map(region => region.id));
      } else if (action === "save") {
        if (!canSave()) throw new Error("Nie masz uprawnienia do zapisu obszaru.");
        const data = buckshotRegionData(area, { actorId: actor.id, sourceId: source().id, userId: game.user.id,
          groupId: existing[0]?.getFlag("neuroshima", "buckshotArea")?.groupId ?? foundry.utils.randomID(),
          visibility: CONST.REGION_VISIBILITY.ALWAYS });
        const create = [], change = [];
        for (const entry of data) {
          const old = existing.find(region => region.getFlag("neuroshima", "buckshotArea").band === entry.flags.neuroshima.buckshotArea.band);
          if (old) change.push({ ...entry, _id: old.id }); else create.push(entry);
        }
        if (change.length) await scene.updateEmbeddedDocuments("Region", change);
        if (create.length) await scene.createEmbeddedDocuments("Region", create);
      }
      if (!disposed) status(action === "remove" ? "Usunięto zapisany obszar śrutu." : "Zapisano cztery strefy śrutu dla wszystkich. Pozostają w tej pozycji; ponowny zapis aktualizuje ich kierunek.");
    } catch (error) { if (!disposed) status(`Nie zmieniono całego obszaru: ${error.message} Możesz ponowić zapis.`); }
    finally {
      busy = false;
      if (!disposed) {
        root.querySelector('[data-buckshot-map="save"]').disabled = !area || !canSave();
        root.querySelector('[data-buckshot-map="remove"]').disabled = !savedRegions().length;
      }
    }
  };
  const input = event => {
    if (event.target.name === "buckshotDirection") followTarget = false;
    const tokenId = event.target.dataset?.buckshotInclude;
    if (tokenId && game.user.isGM) {
      if (event.target.checked) excluded.delete(tokenId); else excluded.add(tokenId);
    }
    update();
  };
  return {
    bind(element) {
      if (root === element || disposed || !element.querySelector("[data-buckshot-area]")) return;
      root = element;
      root.addEventListener("input", input); root.addEventListener("change", input); root.addEventListener("click", click);
      if (globalThis.Hooks) {
        for (const name of ["updateToken", "createToken", "deleteToken", "refreshToken", "updateScene", "canvasReady"]) hooks.push([name, Hooks.on(name, update)]);
        hooks.push(["canvasTearDown", Hooks.on("canvasTearDown", () => { stopPicking(); removeGraphics(); area = null; })]);
      }
      update();
    },
    snapshot() {
      // Lista MG może zawierać ukryte tokeny. Nie zapisujemy jej do flag akcji
      // dostępnych innym użytkownikom ani do publicznego czatu.
      return active && area ? { ...structuredClone(area), sceneId: scene.id, sourceId: source().id,
        followsTarget: followTarget, excludedTokenIds: game.user.isGM ? [...excluded] : [] } : null;
    },
    destroy() {
      disposed = true; stopPicking(); removeGraphics();
      root?.removeEventListener("input", input); root?.removeEventListener("change", input); root?.removeEventListener("click", click);
      for (const [name, id] of hooks) Hooks.off(name, id);
    }
  };
}
