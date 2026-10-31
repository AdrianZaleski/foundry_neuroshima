import { NeuroshimaArmorSheet } from "./armor-sheet.mjs";
import { GRENADE_KINDS } from "../combat/grenades.mjs";
export class NeuroshimaGrenadeSheet extends NeuroshimaArmorSheet {
  static DEFAULT_OPTIONS = { classes: ["neuroshima", "grenade-sheet"], position: { width: 550, height: 620 },
    window: { resizable: true, minimizable: true } };
  static PARTS = { main: { template: "systems/neuroshima/templates/item/grenade-sheet.hbs", scrollable: [""] } };
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.grenadeKinds = GRENADE_KINDS;
    return context;
  }
}
