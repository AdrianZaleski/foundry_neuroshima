import assert from "node:assert/strict";
import { test } from "node:test";
import { BUCKSHOT_BANDS, createBuckshotArea, directionBetween, locateInBuckshotArea,
  buckshotAreaCandidates, buckshotBandPoints, buckshotRegionData } from "../scripts/combat/buckshot-area.mjs";

const area = extra => createBuckshotArea({ origin: { x: 100, y: 200 }, direction: 0,
  grid: { size: 100, distance: 5, units: "m" }, ...extra });
const point = (distance, degrees = 0) => ({ x: 100 + Math.cos(degrees*Math.PI/180)*distance*20,
  y: 200 + Math.sin(degrees*Math.PI/180)*distance*20 });

test("obszar śrutu: 60 stopni, granice 2/5/10/20 m, bez wydłużenia na przekątnych", () => {
  const cone = area(); assert.equal(cone.angle, 60);
  for (const [distance, band] of [[0,2],[2,2],[2.01,5],[5,5],[5.01,10],[10,10],[10.01,20],[20,20]]) {
    assert.equal(locateInBuckshotArea(cone, point(distance,30)).band.max, band);
  }
  assert.equal(locateInBuckshotArea(cone,point(20.01)),null);
  assert.equal(locateInBuckshotArea(cone,point(10,30.01)),null);
  assert.equal(locateInBuckshotArea(cone,point(10,180)),null);
});

test("obszar śrutu: obrót przez 0°, kierunki mapy i regulowany kąt", () => {
  for (const angle of [0,90,180,270]) assert.equal(directionBetween({x:100,y:200},point(1,angle)),angle);
  const cone = area({ direction: 355 });
  assert.ok(locateInBuckshotArea(cone,point(10,10)));
  assert.ok(locateInBuckshotArea(cone,point(10,325)));
  assert.equal(locateInBuckshotArea(cone,point(10,26)),null);
  assert.ok(locateInBuckshotArea(area({ angle: 90 }),point(10,45)));
  assert.equal(locateInBuckshotArea(area({ angle: 45 }),point(10,30)),null);
  assert.throws(()=>directionBetween({x:0,y:0},{x:0,y:0}));
});

test("obszar śrutu: jednostki sceny i skala przeliczają się na rzeczywiste metry", () => {
  for (const [units,distance] of [["m",5],["ft",5/0.3048],["yd",5/0.9144],["km",0.005]]) {
    assert.ok(Math.abs(area({grid:{size:100,distance,units}}).pixelsPerMeter-20)<1e-8);
  }
  for (const change of [{angle:0},{angle:181},{angle:""},{direction:NaN},{grid:{size:0,distance:5}}]) assert.throws(()=>area(change));
});

test("obszar śrutu: lista nie ujawnia ukrytych ani niewidocznych postaci graczowi", () => {
  const token = (id,distance,extra={}) => ({ id,name:id,actor:{type:"character"},center:point(distance),isVisible:true,...extra });
  const tokens=[token("strzelec",0),token("daleko",15),token("blisko",3),token("ukryty",5,{document:{hidden:true}}),
    token("za mgłą",6,{isVisible:false}),token("poza",21),token("z tyłu",5,{center:point(5,180)})];
  assert.deepEqual(buckshotAreaCandidates(area(),tokens,"strzelec").map(t=>t.name),["blisko","daleko"]);
  assert.deepEqual(buckshotAreaCandidates(area(),tokens,"strzelec",true).map(t=>t.name),["blisko","ukryty","za mgłą","daleko"]);
});

test("obszar śrutu: cztery Regiony z wyciętym wnętrzem, bez zachowań i blokowania ruchu", () => {
  const cone = area({direction:45});
  const records = buckshotRegionData(cone,{actorId:"actor",sourceId:"token",userId:"user",groupId:"group",visibility:3});
  assert.equal(records.length,4);
  for (const [index,record] of records.entries()) {
    assert.deepEqual(record.behaviors,[]); assert.equal(record.restriction.enabled,false);
    assert.equal(record.visibility,3); assert.equal(record.ownership.user,3);
    assert.equal(record.shapes[0].radius,BUCKSHOT_BANDS[index].max*20);
    assert.equal(record.shapes[0].rotation,45); assert.equal(record.shapes[0].curvature,"round");
    assert.equal(record.shapes[0].gridBased,false); assert.equal(record.shapes.length,index?2:1);
    if(index) { assert.equal(record.shapes[1].hole,true); assert.equal(record.shapes[1].radius,BUCKSHOT_BANDS[index].min*20); }
    assert.equal(record.flags.neuroshima.buckshotArea.sourceId,"token");
  }
});

test("obszar śrutu: geometria podglądu pasuje do łuków zapisanych na mapie", () => {
  const cone=area();
  for(const band of BUCKSHOT_BANDS) {
    const points=buckshotBandPoints(cone,band);
    for(let i=0;i<points.length;i+=2) {
      const radius=Math.hypot(points[i],points[i+1]);
      assert.ok(Math.abs(radius-band.max*20)<1e-7 || Math.abs(radius-band.min*20)<1e-7);
    }
  }
});
