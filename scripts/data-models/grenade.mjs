import { NeuroshimaEquipmentDataModel } from "./equipment.mjs";
export class NeuroshimaGrenadeDataModel extends NeuroshimaEquipmentDataModel {
  static defineSchema() {
    return { ...super.defineSchema(), grenadeKind: new foundry.data.fields.StringField({ required: true,
      nullable: false, initial: "offensive", choices: ["offensive", "defensive"] }) };
  }
}
