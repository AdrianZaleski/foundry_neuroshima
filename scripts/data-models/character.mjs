import {
  collectModifiersForScope,
  sumModifierSources
} from "../effects/modifiers.mjs";
import { collectBackgroundFeatureModifiers } from "../effects/background-features.mjs";

export class NeuroshimaCharacterDataModel extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const {
      ArrayField,
      BooleanField,
      NumberField,
      SchemaField,
      StringField
    } = foundry.data.fields;

    // Każdy z pięciu współczynników ma identyczną strukturę danych.
    // Funkcja pomocnicza chroni nas przed pięciokrotnym powtarzaniem definicji.
    const createAttributeSchema = () => new SchemaField({
      // "base" jest wartością wpisywaną przez użytkownika i zapisywaną w bazie świata.
      base: new NumberField({ required: true, nullable: false, integer: true, min: 1, max: 40, initial: 1 }),

      // Pole odpowiada ręcznemu modyfikatorowi Współczynnika ze starej karty.
      manualModifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),

      // "modifier" i "value" są wyliczane przy każdym przygotowaniu danych.
      // persisted: false oznacza, że Foundry nie zapisuje ich w bazie świata.
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false }),
      value: new NumberField({ required: true, nullable: false, integer: true, initial: 1, persisted: false })
    });

    // Umiejętności korzystają z podobnej struktury jak współczynniki,
    // ale ich dozwolony poziom mieści się w zakresie od 0 do 20.
    const createSkillSchema = () => new SchemaField({
      base: new NumberField({ required: true, nullable: false, integer: true, min: 0, max: 20, initial: 0 }),
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false }),
      value: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false })
    });

    // Wiedza ogólna działa jak zwykła umiejętność, ale użytkownik sam wpisuje jej nazwę.
    // Wszystkie takie pola pozostają na stałe przypisane do Sprytu.
    const createGeneralKnowledgeSchema = () => new SchemaField({
      name: new StringField({ required: true, nullable: false, initial: "" }),
      base: new NumberField({ required: true, nullable: false, integer: true, min: 0, max: 20, initial: 0 }),
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false }),
      value: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false })
    });

    // Własna umiejętność różni się od Wiedzy ogólnej możliwością
    // wybrania jednego z pięciu współczynników używanego podczas testu.
    const createCustomSkillSchema = () => new SchemaField({
      name: new StringField({ required: true, nullable: false, initial: "" }),
      attributeKey: new StringField({ required: true, nullable: false, initial: "zrecznosc" }),
      base: new NumberField({ required: true, nullable: false, integer: true, min: 0, max: 20, initial: 0 }),
      modifier: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false }),
      value: new NumberField({ required: true, nullable: false, integer: true, initial: 0, persisted: false })
    });

    return {
      // Ksywa postaci pozostaje standardową nazwą dokumentu Actor. Pozostałe
      // informacje osobowe zapisujemy w modelu systemu, aby można je było
      // niezależnie wyświetlać i wykorzystywać w przyszłych automatyzacjach.
      identity: new SchemaField({
        gender: new StringField({ initial: "", blank: true, choices: ["", "female", "male", "other"] }),
        firstName: new StringField({ required: true, nullable: false, initial: "" }),
        lastName: new StringField({ required: true, nullable: false, initial: "" })
      }),

      // Nazwy tekstowe zachowują własne warianty użytkownika. Osobne kody
      // wskazują wpisy katalogowe i pozwolą później automatycznie stosować
      // bonusy oraz proponować cechy wynikające z dokonanego wyboru.
      background: new SchemaField({
        origin: new StringField({ required: true, nullable: false, initial: "" }),
        originSourceCode: new StringField({ required: true, nullable: false, initial: "" }),
        // W Foundry pole z choices domyślnie zabrania pustego tekstu.
        // Starsi Actorzy nie mają wyboru premii, więc pusty stan musi być poprawny.
        originBonusAttribute: new StringField({ required: true, nullable: false, blank: true, initial: "", choices: ["", "budowa", "zrecznosc", "charakter", "spryt", "percepcja"] }),
        profession: new StringField({ required: true, nullable: false, initial: "" }),
        professionSourceCode: new StringField({ required: true, nullable: false, initial: "" }),
        specialization: new StringField({ required: true, nullable: false, initial: "" }),
        specializationSourceCode: new StringField({ required: true, nullable: false, initial: "" })
      }),

      hands: new SchemaField({
        left: new StringField({ required: true, nullable: false, blank: true, initial: "" }),
        right: new StringField({ required: true, nullable: false, blank: true, initial: "" })
      }),

      development: new SchemaField({
        reputation: new ArrayField(new SchemaField({
          place: new StringField({ required: true, blank: false }),
          points: new NumberField({ initial: 0, min: 0, integer: true })
        }), { initial: [] }),
        ignoreSessionLimit: new BooleanField({ initial: false }),
        session: new NumberField({ initial: 1, min: 1, integer: true }),
        history: new ArrayField(new SchemaField({
          id: new StringField({ initial: "" }),
          timestamp: new StringField({ initial: "" }),
          label: new StringField({ initial: "" }),
          userId: new StringField({ initial: "" }),
          kind: new StringField({ initial: "" }),
          key: new StringField({ initial: "" }),
          session: new NumberField({ initial: 1, integer: true }),
          from: new NumberField({ initial: 0 }),
          to: new NumberField({ initial: 0 }),
          cost: new NumberField({ initial: 0 }),
          specialized: new BooleanField({ initial: false }),
          balanceBefore: new NumberField({ initial: 0 }),
          balanceAfter: new NumberField({ initial: 0 })
        }), { initial: [] }),
        experiencePoints: new NumberField({
          required: true,
          nullable: false,
          integer: true,
          min: 0,
          initial: 0
        })
      }),

      notes: new SchemaField({
        character: new StringField({ required: true, nullable: false, initial: "" }),
        reputation: new StringField({ required: true, nullable: false, initial: "" }),
        contacts: new StringField({ required: true, nullable: false, initial: "" })
      }),

      attributes: new SchemaField({
        zrecznosc: createAttributeSchema(),
        percepcja: createAttributeSchema(),
        charakter: createAttributeSchema(),
        spryt: createAttributeSchema(),
        budowa: createAttributeSchema()
      }),

      // Kara pancerza jest na razie wpisywana ręcznie. Gdy powstanie typ Item
      // dla pancerza, pole zastąpimy sumą wyliczaną z założonych elementów.
      testPenalties: new SchemaField({
        armorPercent: new NumberField({
          required: true,
          nullable: false,
          integer: true,
          min: 0,
          initial: 0
        })
      }),

      // Wpis opisuje jeden mechaniczny efekt. Zakres określa, czy zmienia on
      // Współczynnik, poziom Umiejętności, czy procentową trudność testów.
      activeModifiers: new ArrayField(new SchemaField({
        id: new StringField({ required: true, nullable: false, initial: "" }),
        source: new StringField({ required: true, nullable: false, initial: "" }),
        scope: new StringField({ required: true, nullable: false, initial: "test.all" }),
        value: new NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
        enabled: new BooleanField({ required: true, nullable: false, initial: true }),
        expiresAt: new StringField({ required: true, nullable: false, initial: "" })
      }), { required: true, nullable: false, initial: [] }),

      // Zaczynamy od jednej niewielkiej grupy umiejętności przypisanych do Zręczności.
      // Kolejne grupy dodamy po sprawdzeniu tego modelu w działającym świecie.
      skills: new SchemaField({
        bijatyka: createSkillSchema(),
        bronReczna: createSkillSchema(),
        rzucanie: createSkillSchema(),
        pistolety: createSkillSchema(),
        karabiny: createSkillSchema(),
        bronMaszynowa: createSkillSchema(),
        luk: createSkillSchema(),
        kusza: createSkillSchema(),
        proca: createSkillSchema(),
        samochod: createSkillSchema(),
        ciezarowka: createSkillSchema(),
        motocykl: createSkillSchema(),
        kradziezKieszonkowa: createSkillSchema(),
        zwinneDlonie: createSkillSchema(),
        otwieranieZamkow: createSkillSchema(),
        wyczucieKierunku: createSkillSchema(),
        tropienie: createSkillSchema(),
        przygotowaniePulapki: createSkillSchema(),
        nasluchiwanie: createSkillSchema(),
        wypatrywanie: createSkillSchema(),
        czujnosc: createSkillSchema(),
        skradanieSie: createSkillSchema(),
        ukrywanieSie: createSkillSchema(),
        maskowanie: createSkillSchema(),
        lowiectwo: createSkillSchema(),
        zdobywanieWody: createSkillSchema(),
        znajomoscTerenu: createSkillSchema(),
        perswazja: createSkillSchema(),
        zastraszanie: createSkillSchema(),
        zdolnosciPrzywodcze: createSkillSchema(),
        postrzeganieEmocji: createSkillSchema(),
        blef: createSkillSchema(),
        opiekaNadZwierzetami: createSkillSchema(),
        odpornoscNaBol: createSkillSchema(),
        niezlomnosc: createSkillSchema(),
        morale: createSkillSchema(),
        leczenieRan: createSkillSchema(),
        leczenieChorob: createSkillSchema(),
        pierwszaPomoc: createSkillSchema(),
        mechanika: createSkillSchema(),
        elektronika: createSkillSchema(),
        komputery: createSkillSchema(),
        maszynyCiezkie: createSkillSchema(),
        wozyBojowe: createSkillSchema(),
        kutry: createSkillSchema(),
        rusznikarstwo: createSkillSchema(),
        wyrzutnie: createSkillSchema(),
        materialyWybuchowe: createSkillSchema(),
        wiedzaOgolna1: createGeneralKnowledgeSchema(),
        wiedzaOgolna2: createGeneralKnowledgeSchema(),
        wiedzaOgolna3: createGeneralKnowledgeSchema(),
        wiedzaOgolna4: createGeneralKnowledgeSchema(),
        wiedzaOgolna5: createGeneralKnowledgeSchema(),
        wiedzaOgolna6: createGeneralKnowledgeSchema(),
        plywanie: createSkillSchema(),
        wspinaczka: createSkillSchema(),
        kondycja: createSkillSchema(),
        jazdaKonna: createSkillSchema(),
        powozenie: createSkillSchema(),
        ujezdzanie: createSkillSchema(),
        wlasnaUmiejetnosc1: createCustomSkillSchema(),
        wlasnaUmiejetnosc2: createCustomSkillSchema(),
        wlasnaUmiejetnosc3: createCustomSkillSchema()
      })
    };
  }

  prepareDerivedData() {
    super.prepareDerivedData();
    const backgroundModifiers = collectBackgroundFeatureModifiers({
      system: this,
      items: this.parent?.items ?? []
    });

    // Wartość końcowa każdego współczynnika jest sumą wartości bazowej
    // oraz modyfikatora pochodzącego na przykład z efektów aktywnych.
    for (const [attributeKey, attribute] of Object.entries(this.attributes)) {
      const activeModifier = sumModifierSources(collectModifiersForScope(
        this.activeModifiers,
        `attribute.${attributeKey}`
      ));
      attribute.modifier = attribute.manualModifier + activeModifier
        + sumModifierSources(backgroundModifiers.filter(modifier => modifier.scope === `attribute.${attributeKey}`));
      attribute.value = attribute.base + attribute.modifier;
    }

    // Wartość końcową umiejętności przygotowujemy tak samo jak współczynnik.
    // Dzięki temu przyszłe efekty będą mogły czasowo podnosić albo obniżać poziom.
    for (const [skillKey, skill] of Object.entries(this.skills)) {
      skill.modifier = sumModifierSources(collectModifiersForScope(
        this.activeModifiers,
        `skill.${skillKey}`
      ));
      skill.modifier += sumModifierSources(backgroundModifiers.filter(modifier => modifier.scope === `skill.${skillKey}`));
      skill.value = skill.base + skill.modifier;
    }
  }
}
