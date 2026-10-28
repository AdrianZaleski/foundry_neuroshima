import { weightUnitOptions } from "../utils/weight.mjs";
import { captureFieldState, restoreFieldState } from "./sheet-view-state.mjs";
import { ammunitionStock, magazineError, weaponAmmunitionUpdateError } from "../combat/ammunition-stock.mjs";
import { requestWeaponHandling } from "../combat/weapon-handling.mjs";
import { openItemAddition } from "./item-addition.mjs";
import { ammunitionCompatibilityOptions } from "../catalogs/ammunition-compatibility.mjs";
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
      reloadWeapon: this.#onReloadWeapon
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
    const actor = this.item.parent?.documentName === "Actor" ? this.item.parent : null;
    context.hasAmmunitionOwner = Boolean(actor && actor.items.has(this.item.id));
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
