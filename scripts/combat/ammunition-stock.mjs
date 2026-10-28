export function magazineError(system) {
  const loaded = Number(system.currentAmmunition ?? 0), capacity = Number(system.magazineCapacity ?? 0);
  if (!Number.isSafeInteger(loaded) || loaded < 0 || !Number.isSafeInteger(capacity) || capacity < 0) {
    return "Pojemność broni i liczba załadowanych nabojów muszą być nieujemnymi liczbami całkowitymi.";
  }
  return loaded > capacity
    ? `W broni wpisano ${loaded} nabojów, ale mieści ona najwyżej ${capacity}. Popraw liczbę w broni; zapas wpisz jako Amunicję w ekwipunku.` : "";
}

export function ammunitionStock(actor, weapon) {
  const symbol = String(weapon.system.ammunitionCode ?? "").trim();
  const supplies = symbol ? [...(actor?.items ?? [])].filter(item => item.type === "ammunition"
    && String(item.system.ammunitionSymbol ?? "").trim() === symbol) : [];
  return supplies.reduce((sum, item) => sum + Math.max(0, Number(item.system.quantity) || 0), 0);
}

export function weaponAmmunitionUpdateError(item, changes) {
  if (item.type !== "weapon") return "";
  const system = { ...item.system };
  let changed = false;
  for (const key of ["currentAmmunition", "magazineCapacity"]) {
    if (Object.hasOwn(changes, `system.${key}`)) { system[key] = changes[`system.${key}`]; changed = true; }
    else if (Object.hasOwn(changes.system ?? {}, key)) { system[key] = changes.system[key]; changed = true; }
  }
  // Starszą błędną broń można nadal otworzyć i edytować, aby ją poprawić.
  return changed ? magazineError(system) : "";
}

export function initializeWeaponAmmunitionGuard() {
  Hooks.on("preCreateItem", item => {
    const error = item.type === "weapon" ? magazineError(item.system) : "";
    if (error) { ui.notifications.warn(`Nie dodano broni. ${error}`); return false; }
  });
  Hooks.on("preUpdateItem", (item, changes) => {
    const error = weaponAmmunitionUpdateError(item, changes);
    if (error) { ui.notifications.warn(`Nie zapisano zmiany. ${error}`); return false; }
  });
  // Edycja zapasu odświeża również już otwartą kartę powiązanej broni.
  for (const event of ["createItem", "updateItem", "deleteItem"]) Hooks.on(event, item => {
    if (item.type !== "ammunition") return;
    for (const weapon of item.parent?.items ?? []) {
      if (weapon.type !== "weapon") continue;
      for (const app of Object.values(weapon.apps ?? {})) if (app.rendered) app.render({ force: false });
    }
  });
}
