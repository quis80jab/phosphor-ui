import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {worldCoordinate,isVisibleOnGlobe} from '../dist/omni/saas/modules/world-view.js';
const context=vm.createContext({});
for(const name of ['d3-array-3.2.4.min.js','d3-geo-3.1.1.min.js'])vm.runInContext(fs.readFileSync(new URL('../dist/omni/saas/vendor/'+name,import.meta.url),'utf8'),context);
const d3=context.d3;
const geography=JSON.parse(fs.readFileSync(new URL('../dist/omni/saas/assets/world-110m.json',import.meta.url),'utf8'));
test('local geography contains real land and177 country features with correct polygon orientation',()=>{
 assert.equal(geography.countries.features.length,177);
 assert.equal(geography.borders.type,'MultiLineString');
 const area=d3.geoArea(geography.land);assert.ok(area>1&&area<6,`Unexpected land area ${area}`);
 assert.ok(geography.countries.features.some(feature=>feature.properties.name==='United States of America'));
});
test('globe markers exclude the far hemisphere and handle the antimeridian',()=>{
 assert.equal(isVisibleOnGlobe([0,0],[0,0]),true);
 assert.equal(isVisibleOnGlobe([0,0],[180,0]),false);
 assert.equal(isVisibleOnGlobe([-179,25],[179,25]),true);
 assert.equal(isVisibleOnGlobe([0,0],[90,0]),false);
});
test('d3 hemisphere clipping hides back-side points and renders finite paths across camera rotations',()=>{
 for(const center of [[0,0],[-25,25],[179,65],[-179,-65],[90,85]]){
  const projection=d3.geoOrthographic().rotate([-center[0],-center[1]]).translate([350,250]).scale(220).clipAngle(90);
  const path=d3.geoPath(projection);
  assert.ok(path({type:'Point',coordinates:center}));
  const opposite=[center[0]+180,-center[1]];
  assert.equal(path({type:'Point',coordinates:opposite}),null);
  for(const geometry of [geography.land,geography.borders,{type:'Sphere'}])assert.doesNotMatch(path(geometry)||'',/NaN|Infinity/);
 }
});
test('Mercator paths remain finite when panning across the antimeridian',()=>{
 for(const longitude of [-179,0,179]){
  const projection=d3.geoMercator().rotate([-longitude,0]).center([0,25]).translate([350,250]).scale(100).clipExtent([[0,0],[700,500]]);
  const path=d3.geoPath(projection);
  assert.doesNotMatch(path(geography.land),/NaN|Infinity/);
  assert.doesNotMatch(path({type:'LineString',coordinates:[[179,35],[-179,36]]})||'',/NaN|Infinity/);
 }
 assert.equal(worldCoordinate(-74.006),'74.01° W');
 assert.equal(worldCoordinate(40.7128,true),'40.71° N');
});
