import {test} from 'node:test';
import assert from 'node:assert/strict';
import {siteBounds,siteQuery,parseFootprints,footprintPath} from '../dist/omni/saas/modules/world-site.js';

test('site bounds span the radius in both directions',()=>{
  const b=siteBounds(40.7128,-74.006,250);
  assert.ok(Math.abs((b.north-b.south)*111320-500)<0.01);
  assert.ok(Math.abs((b.east-b.west)*111320*Math.cos(40.7128*Math.PI/180)-500)<0.01);
  assert.match(siteQuery(40.7128,-74.006),/^\[out:json\]\[timeout:25\];way\["building"\]\(40\.\d+,-74\.\d+,40\.\d+,-74\.\d+\);out geom;$/);
});

test('parser keeps closed building ways and rejects malformed responses',()=>{
  const ring=[[0,0],[0,1],[1,1],[0,0]].map(([lat,lon])=>({lat,lon}));
  const out=parseFootprints({elements:[{type:'way',id:1,geometry:ring},{type:'way',id:2,geometry:ring.slice(0,2)},{type:'node',id:3},{type:'way',id:4,geometry:[...ring.slice(0,3),{lat:'x',lon:0}]}]});
  assert.deepEqual(out.map(f=>f.id),[1]);
  assert.throws(()=>parseFootprints({}),/elements/);
});

test('footprint path is centered and scaled to the canvas',()=>{
  const d=footprintPath([[-74,40],[-74,40],[-74,40]],40,-74,250,600);
  assert.equal(d,'M300.0 300.0L300.0 300.0L300.0 300.0Z');
  const north=footprintPath([[-74,40+250/111320]],40,-74,250,600);
  assert.equal(north,'M300.0 0.0Z');
});
