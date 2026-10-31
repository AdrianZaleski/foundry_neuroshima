import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { grenadeProfile, grenadeRangePenalty, grenadeScatter, grenadeFragmentDamage, grenadeCandidates,
  grenadePixelsPerMeter, validateGrenadeAction, grenadeKind, grenadeVictimDefaults, GRENADE_ACTIONS } from "../scripts/combat/grenades.mjs";
import { prepareGrenades, requestGrenadeAction, resolveGrenadeAction, resolveGrenadeExplosion, grenadeExplosions, detonateHeldGrenade } from "../scripts/combat/grenade-interface.mjs";
import { declareSegmentAction, advanceSegmentTurn, finishSegmentAction, prepareActorCombatStatus } from "../scripts/combat/segments.mjs";
import { collectTestModifierSources } from "../scripts/effects/modifiers.mjs";
import { fireFixture } from "./fire-control-test-fixture.mjs";

test("granaty: kumulacja stref i granice podstawki", () => {
  for (const [d,wounds,stunned] of [[1,["K","C","L"],true],[2,["C","L"],true],[3,["L"],true],[4,[],true],[4.01,[],false]]) {
    assert.deepEqual(grenadeProfile("offensive",d),{wounds,stunned,fragments:0});
  }
  for (let band=1;band<=6;band++) assert.equal(grenadeProfile("defensive",band*5).fragments,7-band);
  assert.equal(grenadeProfile("defensive",0).fragments,6);
  assert.equal(grenadeProfile("defensive",30.01).fragments,0);
  assert.deepEqual(grenadeProfile("defensive",5).wounds,["K","C","L"]);
  assert.deepEqual(grenadeProfile("defensive",10.001).wounds,["L"]);
  assert.throws(()=>grenadeProfile("custom",5)); assert.throws(()=>grenadeProfile("defensive",-1));
});
test("granaty: odległość ×3, Budowa, PP i niejednoznaczny wynik odłamka 5",()=>{
  for(const [build,bonus] of [[11,0],[12,-10],[14,-10],[15,-20],[16,-20],[17,-30]]) {
    assert.equal(grenadeRangePenalty(10,build),bonus); assert.equal(grenadeRangePenalty(20,build),60+bonus);
  }
  for(const [d,s] of [[0,3],[10,3],[10.1,6],[20,6],[20.1,9],[40,12]]) assert.equal(grenadeScatter(d,3),s);
  assert.equal(grenadeFragmentDamage(5),"GM");
  assert.deepEqual([1,4,6,10,11,15,16,20].map(grenadeFragmentDamage),["C","C","L","L","D","D",null,null]);
});
test("granaty: geometria obejmuje rzucającego, sojuszników i ukrytych, duplikaty raz",()=>{
  const t=(id,x,uuid=id)=>({id,name:id,center:{x,y:0},document:{hidden:true},actor:{type:"character",uuid}});
  const rows=grenadeCandidates("offensive",{x:0,y:0},10,[t("source",0),t("ally",20),t("clone",30,"ally"),t("hidden",40),t("out",41)]);
  assert.deepEqual(rows.map(r=>r.tokenId),["source","ally","hidden"]); assert.equal(rows[1].distance,2);
  assert.equal(grenadePixelsPerMeter({size:100,distance:5,units:"m"}),20);
});

async function setup({natural=8,dice=[]}={}) {
  const f=await fireFixture(); delete f.combatant.flags.neuroshima.segmentAction;
  const grenade={...f.gun,id:"grenade",name:"Granat",type:"grenade",system:{quantity:2,grenadeKind:"offensive"},flags:{}};
  f.actor.items.push(grenade); f.actor.type="character"; f.actor.system.hands={left:"",right:""};
  f.actor.system.skills.rzucanie={base:3}; f.actor.system.attributes.budowa.base=10;
  const source={id:"source",actor:f.actor,center:{x:0,y:0},document:{}};
  f.combatant.token={object:source}; f.a.center={x:20,y:0}; f.b.center={x:30,y:0};
  canvas.tokens.placeables=[source,f.a,f.b]; canvas.scene={id:"scene",grid:{size:100,distance:10,units:"m"}};
  canvas.grid={size:100}; canvas.ready=true; globalThis.Hooks={on:()=>1,off:()=>{}};
  foundry.documents.ChatMessage.getWhisperRecipients=()=>[{id:"gm"}];
  const apply=(object,changes)=>{for(const [key,value] of Object.entries(changes)) {
    const path=key.split("."),last=path.pop(); const destination=path.reduce((o,k)=>o[k]??={},object); destination[last]=structuredClone(value);
  }};
  for(const target of [f.a.actor,f.b.actor]) {
    target.flags={}; target.getFlag=(s,k)=>target.flags[s]?.[k]; target.update=async data=>apply(target,data);
  }
  let rolls=0;
  foundry.dice.Roll=class {
    constructor(formula){this.formula=formula;}
    async evaluate(){rolls++;this.total=dice[rolls-1]??(rolls===1?natural:8);this.dice=[{results:Array.from({length:this.formula==="3d20"?3:1},()=>({result:this.total}))}];return this;}
    toJSON(){return {formula:this.formula,total:this.total,dice:this.dice};}
    static fromData(data){return Object.assign(new this(data.formula),data);}
    async toMessage(data){f.messages.push(data);}
  };
  const throwConfig={id:"throw1",code:"throwGrenade",itemId:grenade.id,name:grenade.name,kind:"offensive",sceneId:"scene",tokenId:"source",point:{x:20,y:0},additional:0};
  const declareThrow=async()=>{
    f.actor.system.hands.right=grenade.id; grenade.flags.neuroshima={grenadeArmed:true};
    await declareSegmentAction(f.actor,"Rzuć",2,{...GRENADE_ACTIONS.throwGrenade,actionCode:"throwGrenade",grenadeConfiguration:throwConfig});
    f.combat.flags.combatSegment=2;
  };
  return {...f,grenade,source,declareThrow,rolls:()=>rolls};
}
test("granaty: dobycie 2, zawleczka 1, anulowanie i zakaz skracania",async()=>{
  const f=await setup();f.reply(null);
  assert.equal(await requestGrenadeAction(f.actor,"drawGrenade","grenade"),false);assert.equal(f.action(),undefined);
  f.reply({hand:"right"});assert.equal(await requestGrenadeAction(f.actor,"drawGrenade","grenade"),true);
  assert.equal(f.actor.system.hands.right,"");assert.equal(await finishSegmentAction(f.actor),false);
  assert.equal(await resolveGrenadeAction(f.actor),false);
  f.combat.flags.combatSegment=2;assert.equal(await resolveGrenadeAction(f.actor),true);
  assert.equal(f.actor.system.hands.right,"grenade");f.combat.flags.combatSegment=3;f.reply({});
  assert.equal(await requestGrenadeAction(f.actor,"armGrenade","grenade"),true);
  assert.equal(f.grenade.getFlag("neuroshima","grenadeArmed"),true);assert.equal(f.grenade.system.quantity,2);
});
test("granaty: istniejące kompendium amunicji rozpoznaje tylko zaczepny i obronny", async()=>{
  const catalog=JSON.parse(await readFile(new URL("../packs/catalogs/ammunition.json",import.meta.url),"utf8"));
  assert.deepEqual(catalog.filter(item=>grenadeKind(item)).map(item=>[item.system.sourceCode,grenadeKind(item)]),
    [["AMMO_GR_ZACZEPNY","offensive"],["AMMO_GR_OBRONNY","defensive"]]);
  assert.equal(grenadeKind({type:"ammunition",name:"Inna nazwa",system:{sourceCode:"AMMO_GR_OBRONNY"}}),"defensive");
  assert.equal(grenadeKind({type:"equipment",name:" Granat   zaczepny ",system:{}}),"offensive");
  for(const name of ["Granat", "Granat dymny", "Granatnik M79", "Granat 40mm VOG", "constructor"]) {
    assert.equal(grenadeKind({type:"equipment",name,system:{}}),null);
  }
  assert.equal(grenadeKind({type:"ammunition",name:"Granat obronny",system:{sourceCode:"OTHER"}}),null);
});
test("granaty: panel reaguje na dodanie i usunięcie pozycji, zachowuje zerowy zapas bez akcji",async()=>{
  const f=await setup();
  f.actor.items.splice(f.actor.items.indexOf(f.grenade),1);
  assert.deepEqual(prepareGrenades(f.actor).items,[]);
  f.grenade.type="ammunition"; f.grenade.system={quantity:3,sourceCode:"AMMO_GR_OBRONNY"};
  f.actor.items.push(f.grenade);
  let rows=prepareGrenades(f.actor).items;
  assert.equal(rows.length,1); assert.equal(rows[0].kind,"Granat obronny"); assert.equal(rows[0].quantity,3);
  assert.equal(rows[0].disabled,false);
  f.grenade.system.quantity=0;
  assert.equal(prepareGrenades(f.actor).items[0].disabled,true);
  f.actor.items.splice(f.actor.items.indexOf(f.grenade),1);
  assert.deepEqual(prepareGrenades(f.actor).items,[]);
});
test("granaty: granat z amunicji daje się dobyć, odbezpieczyć i rzucić z jednorazowym zużyciem",async()=>{
  const f=await setup(); f.grenade.type="ammunition";
  f.grenade.system={quantity:2,sourceCode:"AMMO_GR_ZACZEPNY"};
  f.reply({hand:"right"}); assert.equal(await requestGrenadeAction(f.actor,"drawGrenade","grenade"),true);
  f.combat.flags.combatSegment=2; assert.equal(await resolveGrenadeAction(f.actor),true);
  f.combat.flags.combatSegment=3; f.reply({});
  assert.equal(await requestGrenadeAction(f.actor,"armGrenade","grenade"),true);
  assert.equal(f.grenade.getFlag("neuroshima","grenadeArmed"),true);
  delete f.combatant.flags.neuroshima.segmentAction; f.combat.flags.combatSegment=1;
  await f.declareThrow(); f.reply({die0Points:0});
  assert.equal(await resolveGrenadeAction(f.actor),true);
  assert.equal(f.grenade.system.quantity,1); assert.equal(f.grenade.type,"ammunition");
  assert.equal(grenadeExplosions(f.actor)[0].kind,"offensive");
  assert.equal(await resolveGrenadeAction(f.actor),false); assert.equal(f.grenade.system.quantity,1);
});
test("granaty: wspólna pula Rzucania, jedna sztuka i zwolnienie dłoni",async()=>{
  const f=await setup();await f.declareThrow();f.reply({die0Points:2});
  assert.equal(prepareActorCombatStatus(f.actor).action.canResolveGrenade,true);assert.equal(await resolveGrenadeAction(f.actor),true);
  assert.equal(f.grenade.system.quantity,1);assert.equal(f.actor.system.hands.right,"");
  assert.equal(f.combatant.getFlag("neuroshima","combatSkillUsage").spentBySkill.rzucanie,2);
  assert.equal(grenadeExplosions(f.actor).length,1);assert.equal(await resolveGrenadeAction(f.actor),false);assert.equal(f.rolls(),1);
});
test("granaty: naturalna 20 daje chybienie, nadal zużywa granat",async()=>{
  const f=await setup({natural:20});await f.declareThrow();assert.equal(await resolveGrenadeAction(f.actor),true);
  const e=grenadeExplosions(f.actor)[0];assert.equal(e.failed,true);assert.equal(e.automaticFailure,true);assert.ok(e.failurePoints>0);
  assert.equal(f.grenade.system.quantity,1);
});
test("granaty: blokada pominięcia wyniku i blokada nieprzytomnego",async()=>{
  const f=await setup();await f.declareThrow();await advanceSegmentTurn(f.combat);assert.equal(f.combat.flags.combatSegment,2);
  assert.throws(()=>validateGrenadeAction(f.actor,f.grenade,"drawGrenade","right"));
  f.actor.statuses=new Set(["unconscious"]);assert.equal(await resolveGrenadeAction(f.actor),false);assert.equal(f.rolls(),0);
});
test("granaty: wznowienie po awarii zapisu nie powtarza kości ani zużycia",async()=>{
  const f=await setup();await f.declareThrow();f.reply({die0Points:0});const update=f.actor.update.bind(f.actor);let fail=true;
  f.actor.update=async data=>{if(fail&&Object.hasOwn(data,"flags.neuroshima.grenadeExplosions.throw1.ready")){fail=false;throw new Error("test awarii");}return update(data);};
  assert.equal(await resolveGrenadeAction(f.actor),false);assert.equal(f.grenade.system.quantity,1);
  assert.equal(await resolveGrenadeAction(f.actor),true);assert.equal(f.grenade.system.quantity,1);assert.equal(f.rolls(),1);
});
test("granaty: wiele postaci i wznowienie bólu bez powielania ran",async()=>{
  const f=await setup();
  const state={id:"explosion",name:"Granat",kind:"offensive",ready:true,confirmedPoint:true,sceneId:"scene",point:{x:0,y:0},pixelsPerMeter:10,
    targets:[f.a,f.b].map((t,i)=>({actorUuid:t.actor.uuid,name:t.name,distance:i+1,wounds:i?["L"]:["C","L"],fragments:0,stunned:false,armor:"none",penetration:0,hits:[]}))};
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":state});f.reply({},null);
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),false);assert.equal(f.a.actor.items.filter(i=>i.type==="injury").length,1);
  const before=f.rolls();f.reply({},{});assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);
  assert.equal(f.a.actor.items.filter(i=>i.type==="injury").length,2);assert.equal(f.b.actor.items.filter(i=>i.type==="injury").length,1);
  assert.equal(f.rolls()-before,3);assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),false);
});
test("granaty: tylko MG rozlicza wybuch, oszołomienie daje jeden modyfikator +30%",async()=>{
  const f=await setup();game.user.isGM=false;assert.equal(await resolveGrenadeExplosion(f.actor,"missing"),false);
  await f.actor.update({"flags.neuroshima.grenadeStun":true});assert.equal(collectTestModifierSources(f.actor,{attributeKey:"budowa"}).reduce((n,m)=>n+m.value,0),30);
  await f.actor.update({"flags.neuroshima.grenadeStun":false});assert.equal(collectTestModifierSources(f.actor,{attributeKey:"budowa"}).length,0);
});
test("granaty: wynik odłamka 5 czeka na MG, wznowienie nie ponawia rzutu; 20 nie rani",async()=>{
  const f=await setup({dice:[5,8,8,20]});
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Obronny",kind:"defensive",ready:true,confirmedPoint:true,sceneId:"scene",
    targets:[{actorUuid:f.a.actor.uuid,name:f.a.name,distance:25,wounds:[],fragments:2,stunned:false,armor:"none",penetration:0,hits:[]}]}});
  f.reply(null);assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),false);assert.equal(f.rolls(),1);
  f.reply({severity:"L"},{});assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);assert.equal(f.rolls(),4);
  assert.equal(f.a.actor.items.filter(i=>i.type==="injury").length,1);
  assert.equal(f.a.actor.items.find(i=>i.type==="injury").system.injuryType,"light");
});
test("granaty: anulowanie listy nic nie rani, MG wyklucza postać i strefy niezależnie",async()=>{
  const f=await setup();
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Zaczepny",kind:"offensive",ready:true,confirmedPoint:true,sceneId:"scene",point:{x:0,y:0},pixelsPerMeter:10}});
  f.reply(null);assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),false);assert.equal(f.rolls(),0);
  f.reply({include1:true,blast1:false,fragments1:0,penetration1:0,armor1:"none"});
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);assert.equal(f.rolls(),0);
  assert.equal(f.actor.getFlag("neuroshima","grenadeExplosions").explosion.targets.length,1);
  assert.equal(f.a.actor.items.length,0);assert.equal(f.b.actor.items.length,0);
});
test("granaty: osłona pancerza zatrzymuje rany osobno, oszołomienie zostaje",async()=>{
  const f=await setup();
  f.a.actor.items.push({...f.gun,id:"armor",type:"armor",flags:{},system:{equipped:true,torso:{protected:true,currentDurability:8,reduction:4,coverageChance:100}}});
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Zaczepny",kind:"offensive",ready:true,confirmedPoint:true,sceneId:"scene",
    targets:[{actorUuid:f.a.actor.uuid,name:f.a.name,distance:1,wounds:["K","C","L"],fragments:0,stunned:true,armor:"generic",penetration:0,hits:[]}]}});
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);assert.equal(f.rolls(),3);
  assert.equal(f.a.actor.items.filter(i=>i.type==="injury").length,0);
  assert.equal(f.a.actor.items.get("armor").system.torso.currentDurability,4);
  assert.equal(f.a.actor.getFlag("neuroshima","grenadeStun"),true);
});
test("granaty: nierzucony granat u nieprzytomnego, odzyskanie zapisu zużycia",async()=>{
  const f=await setup();f.actor.statuses=new Set(["unconscious"]);f.grenade.flags.neuroshima={grenadeArmed:true};
  f.reply({});const update=f.actor.update.bind(f.actor);let fail=true;
  f.actor.update=async data=>{if(fail&&Object.keys(data).some(k=>k.endsWith(".ready"))){fail=false;throw new Error("test awarii");}return update(data);};
  assert.equal(await detonateHeldGrenade(f.actor,"grenade"),false);assert.equal(f.grenade.system.quantity,1);
  const e=grenadeExplosions(f.actor)[0];assert.equal(e.ready,false);
  f.reply(null);assert.equal(await resolveGrenadeExplosion(f.actor,e.id),false);assert.equal(f.grenade.system.quantity,1);
  assert.equal(grenadeExplosions(f.actor)[0].ready,true);
});

// Submit the values actually displayed in the victim form, not a hand-written
// answer which could hide missing defaults or unchecked victim checkboxes.
function victimFormDefaults(content) {
  const answer = {};
  for (const [tag] of content.matchAll(/<input\b[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(tag)?.[1];
    if (!name || /\bdisabled\b/.test(tag)) continue;
    answer[name] = /type="checkbox"/.test(tag) ? /\bchecked\b/.test(tag) : /value="([^"]*)"/.exec(tag)?.[1] ?? "";
  }
  for (const [, name, options] of content.matchAll(/<select name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    answer[name] = /value="([^"]*)"/.exec(options)?.[1] ?? "";
  }
  return answer;
}

test("granaty: zatwierdzenie domyślnego formularza wybuchu nakłada rany wszystkim w strefach", async()=>{
  const f=await setup(); f.source.center={x:1000,y:0};
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Zaczepny",kind:"offensive",ready:true,
    sceneId:"scene",point:{x:0,y:0},pixelsPerMeter:10}});
  let victimForm;
  foundry.applications.api.DialogV2.input=async options=>{
    f.dialogs.push(options);
    if(options.window.title==="Wybuch — zatwierdź poszkodowanych (MG)") {
      victimForm=victimFormDefaults(options.content); return victimForm;
    }
    return {};
  };
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);
  assert.equal(victimForm.woundsC0,"1"); assert.equal(victimForm.woundsL0,"1"); assert.equal(victimForm.woundsK0,"0");
  assert.equal(victimForm.woundsL1,"1"); assert.equal(victimForm.fragments0,"0"); assert.equal(victimForm.include0,true);
  assert.deepEqual(f.a.actor.items.filter(i=>i.type==="injury").map(i=>i.system.injuryType),["serious","light"]);
  assert.deepEqual(f.b.actor.items.filter(i=>i.type==="injury").map(i=>i.system.injuryType),["light"]);
  assert.equal(f.a.actor.getFlag("neuroshima","grenadeStun"),true);
  assert.ok(f.messages.some(m=>typeof m==="string" && m.includes("nałożone rany 3")));
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),false);
  assert.equal(f.a.actor.items.length,2);
});

test("granaty: domyślne odłamki leżącego są wypełnione, MG może skorygować rany i odłamki", async()=>{
  assert.equal(grenadeVictimDefaults({wounds:[],fragments:5,prone:true,stunned:true}).fragments,3);
  const f=await setup(); f.source.center={x:1000,y:0}; f.b.center={x:1000,y:0};
  f.a.center={x:60,y:0}; f.a.actor.statuses=new Set(["prone"]);
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Obronny",kind:"defensive",ready:true,
    confirmedPoint:true,sceneId:"scene",point:{x:0,y:0},pixelsPerMeter:10}});
  foundry.applications.api.DialogV2.input=async options=>{
    if(options.window.title!=="Wybuch — zatwierdź poszkodowanych (MG)") return {};
    const values=victimFormDefaults(options.content);
    assert.equal(values.fragments0,"3"); assert.equal(values.stun0,false);
    assert.equal(values.woundsC0,"1"); assert.equal(values.woundsL0,"1");
    return {...values,woundsC0:"0",fragments0:"1"};
  };
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);
  assert.deepEqual(f.a.actor.items.filter(i=>i.type==="injury").map(i=>i.system.injuryType),["light","light"]);
  assert.equal(f.a.actor.getFlag("neuroshima","grenadeStun"),undefined);
  assert.equal(f.b.actor.items.length,0);
});

test("granaty: odtworzenie zgłoszenia — zaczepny przy 3,19 i 3,48 m oszałamia bez ran", async()=>{
  const f=await setup(); f.source.center={x:1000,y:0};
  f.a.center={x:31.8641645087669,y:0}; f.b.center={x:34.84614510940745,y:0};
  await f.actor.update({"flags.neuroshima.grenadeExplosions.explosion":{id:"explosion",name:"Zaczepny",kind:"offensive",ready:true,
    confirmedPoint:true,sceneId:"scene",point:{x:0,y:0},pixelsPerMeter:10}});
  foundry.applications.api.DialogV2.input=async options=>{
    assert.match(options.content,/Ta odległość nie powoduje ran/);
    return victimFormDefaults(options.content);
  };
  assert.equal(await resolveGrenadeExplosion(f.actor,"explosion"),true);
  for(const actor of [f.a.actor,f.b.actor]) {
    assert.equal(actor.items.length,0);
    assert.equal(actor.getFlag("neuroshima","grenadeStun"),true);
  }
  assert.equal(f.rolls(),0);
  assert.equal(f.messages.filter(m=>m.content?.includes("Brak ran i odłamków")).length,2);
});
