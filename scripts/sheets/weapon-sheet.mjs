import { weightUnitOptions } from "../utils/weight.mjs";
import { captureFieldState, restoreFieldState } from "./sheet-view-state.mjs";
import { ammunitionStock, magazineError, weaponAmmunitionUpdateError } from "../combat/ammunition-stock.mjs";
import { requestWeaponHandling } from "../combat/weapon-handling.mjs";
import { openItemAddition } from "./item-addition.mjs";
import { ammunitionCompatibilityOptions } from "../catalogs/ammunition-compatibility.mjs";
import { archeryAmmunition, projectileArmorPenetration } from "../combat/archery-ammunition.mjs";
import { calculateRangeModifier } from "../combat/range.mjs";
import { shotPercent } from "../combat/shot-conditions.mjs";
import { supportsOpticalSight, availableOpticalSights, mountedOpticalSight } from "../combat/optical-sight.mjs";

const pendingMounts = new Set();
import {
  damageOptions,
  describeAttackTypes
} from "../catalogs/combat-reference.mjs";
import {
  openRelatedWeaponOrAmmunition,
  prepareRelationsForWeapon
} from "../compendia/weapon-ammunition-relations.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

export class NeuroshimaWeaponSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  // Karta zapisuje zmienione dane automatycznie, tak samo jak karta ekwipunku.
  static DEFAULT_OPTIONS = {
    classes: ["neuroshima", "weapon-sheet"],
    actions: {
      openRelatedItem: this.#onOpenRelatedItem,
      addAmmunitionStock: this.#onAddAmmunitionStock,
      reloadWeapon: this.#onReloadWeapon,
      mountOpticalSight: this.#onMountOpticalSight,
      unmountOpticalSight: this.#onUnmountOpticalSight
    },
    position: {
      width: 540,
      height: 650
    },
    form: {
      closeOnSubmit: false,
      submitOnChange: true
    }
  };

  static PARTS = {
    main: {
      template: "systems/neuroshima/templates/item/weapon-sheet.hbs",
      scrollable: [""]
    }
  };

  _preSyncPartState(partId, newElement, priorElement, state) {
    super._preSyncPartState(partId, newElement, priorElement, state);
    state.neuroshimaField = captureFieldState(priorElement);
    if (state.neuroshimaField) state.focus = undefined;
  }

  _syncPartState(partId, newElement, priorElement, state) {
    super._syncPartState(partId, newElement, priorElement, state);
    restoreFieldState(newElement, state.neuroshimaField, state.scrollPositions);
  }

  static async #onOpenRelatedItem(event, target) {
    await openRelatedWeaponOrAmmunition(this, target);
  }

  static async #onAddAmmunitionStock() {
    const actor = this.item.parent;
    if (actor?.documentName !== "Actor" || !actor.isOwner || !actor.items.has(this.item.id)) return;
    await openItemAddition(actor, "ammunition", { ammunitionWeapon: this.item });
  }

  static async #onReloadWeapon() {
    const actor = this.item.parent;
    if (actor?.documentName !== "Actor" || !actor.isOwner || !actor.items.has(this.item.id)) return;
    await requestWeaponHandling(actor, "changeMagazine", this.item.id);
  }

  static async #onMountOpticalSight() {
    const weapon = this.item;
    const actor = weapon.parent;
    if (!actor?.isOwner || !actor.items.has(weapon.id) || weapon.system.opticalSightId || pendingMounts.has(actor.uuid)) return;
    const choices = availableOpticalSights(weapon);
    if (!choices.length) return ui.notifications.warn("Dodaj osobny celownik optyczny do ekwipunku.");
    pendingMounts.add(actor.uuid);
    try {
      const answer = await foundry.applications.api.DialogV2.input({
        window: { title: "Montaż celownika optycznego" },
        content: `<label>Celownik<select name="sightId">${choices.map(sight =>
          `<option value="${sight.id}">${foundry.utils.escapeHTML(sight.name)}</option>`).join("")}</select></label>`,
        ok: { label: "Zamontuj" }, rejectClose: false, modal: true
      });
      if (!answer || !actor.isOwner || !actor.items.has(weapon.id) || weapon.system.opticalSightId) return;
      if (!availableOpticalSights(weapon).some(sight => sight.id === answer.sightId)) {
        return ui.notifications.warn("Celownik nie jest już dostępny do montażu.");
      }
      await weapon.update({ "system.opticalSightId": answer.sightId, "system.hasOpticalSight": false });
    } finally { pendingMounts.delete(actor.uuid); }
  }

  static async #onUnmountOpticalSight() {
    const weapon = this.item;
    if (!weapon.parent?.isOwner || !weapon.parent.items.has(weapon.id) || !weapon.system.opticalSightId) return;
    await weapon.update({ "system.opticalSightId": "", "system.hasOpticalSight": false });
  }

  async _processSubmitData(event, form, data, options = {}) {
    const error = weaponAmmunitionUpdateError(this.item, data);
    if (error) { ui.notifications.warn(`Nie zapisano zmiany. ${error}`); return {}; }
    return super._processSubmitData(event, form, data, options);
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    context.item = this.item;
    context.system = this.item.system;
    context.weightUnitOptions = weightUnitOptions;
    context.ammunitionCompatibilityOptions = ammunitionCompatibilityOptions;
    context.ammunitionCompatibilityListId = `weapon-ammunition-${this.item.id}`;
    context.attackTypeDescription = describeAttackTypes(this.item.system.attackTypes);
    context.ammunitionRelations = await prepareRelationsForWeapon(this.item);
    const ammunition = archeryAmmunition(this.item);
    const { currentAmmunition, loadedAmmunitionSourceCode, accuracyModifier, range } = this.item.system;
    const loadedVariant = loadedAmmunitionSourceCode && [
      ...context.ammunitionRelations.actorItems, ...context.ammunitionRelations.catalogItems
    ].find(entry => entry.sourceCode === loadedAmmunitionSourceCode);
    const effectiveRange = calculateRangeModifier(this.item, 0);
    context.loadedAmmunition = {
      name: currentAmmunition > 0
        ? loadedVariant?.name || ammunition.name || "Wariant nieokreślony"
        : "Brak załadowanej amunicji",
      range: effectiveRange.maximumDistance || range || null,
      extraRange: ammunition.rangeBonus,
      accuracy: shotPercent((Number(accuracyModifier) || 0) + ammunition.accuracyPenalty),
      extraAccuracy: ammunition.accuracyPenalty ? shotPercent(ammunition.accuracyPenalty) : "",
      penetration: projectileArmorPenetration(this.item),
      extraPenetration: ammunition.penetrationBonus
    };
    const actor = this.item.parent?.documentName === "Actor" ? this.item.parent : null;
    context.hasAmmunitionOwner = Boolean(actor && actor.items.has(this.item.id));
    context.supportsOpticalSight = supportsOpticalSight(this.item);
    context.mountedOpticalSightName = mountedOpticalSight(this.item)?.name;
    context.canManageOpticalSight = context.hasAmmunitionOwner && actor.isOwner;
    context.ammunitionReserve = ammunitionStock(actor, this.item);
    context.ammunitionError = magazineError(this.item.system);
    context.jamStateOptions = {
      ready: "Sprawna",
      minor: "Lekkie zacięcie",
      serious: "Poważne zacięcie",
      critical: "Krytyczne zacięcie"
    };

    // Klucze pochodzą z zakładki WEAPON, a polskie nazwy są przeznaczone
    // dla użytkownika karty. Sam klucz pozostaje zapisany w danych Itemu.
    context.weaponClassOptions = {
      ARIFLE: "Karabin automatyczny",
      MACHINEGUN: "Karabin maszynowy",
      RIFLE: "Karabin półautomatyczny",
      MPISTOL: "Pistolet maszynowy",
      PISTOL: "Pistolet",
      REVOLVER: "Rewolwer",
      REPEATER: "Karabin powtarzalny",
      LAUNCHER: "Granatnik",
      BLACKPOWDER: "Broń czarnoprochowa",
      PROJECTILE: "Broń miotana",
      SNIPER: "Karabin snajperski",
      SHOTGUN: "Śrutówka"
    };

    // Lista zawiera wszystkie symbole z zakładki DAMAGE, w tym obrażenia
    // tępe oznaczone symbolami rozpoczynającymi się od „S_”.
    context.damageOptions = damageOptions;

    return context;
  }
}
