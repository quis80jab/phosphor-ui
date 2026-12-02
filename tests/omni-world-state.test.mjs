import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldStore,seedWorldState,WORLD_STORAGE_KEY} from '../dist/omni/saas/modules/world-state.js';
function memoryStorage(initial){const data=new Map(initial===undefined?[]:[[WORLD_STORAGE_KEY,initial]]);return {data,writes:0,getItem(key){return data.get(key)??null;},setItem(key,value){this.writes++;data.set(key,value);}};}

test('seeds six explicitly labeled demo locations and isolates the storage key',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage),state=store.getState();assert.equal(state.locations.length,6);assert.deepEqual(state.center,[-25,25]);assert.equal(state.selectedId,'new-york');assert.ok(state.locations.every(location=>location.note.startsWith('Demo location')));assert.deepEqual([...storage.data.keys()],[WORLD_STORAGE_KEY]);assert.equal(store.getPersistence(),'saved');
});
test('empty and malformed storage recover to a valid fresh state',()=>{
 for(const raw of ['', '{broken', JSON.stringify({version:99}),JSON.stringify({...seedWorldState(),locations:'oops'})]){const storage=memoryStorage(raw),store=createWorldStore(storage);assert.deepEqual(store.getState(),seedWorldState());assert.equal(JSON.parse(storage.getItem(WORLD_STORAGE_KEY)).version,1);}
 const unavailable=createWorldStore(null);assert.equal(unavailable.getPersistence(),'unavailable');assert.equal(unavailable.getState().locations.length,6);
});
test('settings merge layers, persist durably, and reject invalid updates atomically',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage);store.update({style:'night',projection:'map',layers:{routes:false},markerSize:10,zoom:2.5});assert.deepEqual(store.getState().layers,{locations:true,routes:false,graticule:true,labels:true});assert.deepEqual(createWorldStore(storage).getState(),store.getState());const before=store.getState();
 for(const patch of [{zoom:2.6},{zoom:0.64},{markerSize:2},{markerSize:11},{projection:'plane'},{style:'satellite'},{autoRotate:'yes'},{layers:{routes:1}},{layers:null},{center:[NaN,0]},{selectedId:'missing'}])assert.throws(()=>store.update(patch));assert.deepEqual(store.getState(),before);
});
test('camera wraps and clamps; transient updates save only at final commit',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage);const saved=storage.getItem(WORLD_STORAGE_KEY),writes=storage.writes;store.update({center:[541,92],zoom:0.65},{persist:false});assert.deepEqual(store.getState().center,[-179,85]);assert.equal(storage.writes,writes);assert.equal(storage.getItem(WORLD_STORAGE_KEY),saved);store.update({center:store.getState().center},{persist:true});assert.equal(storage.writes,writes+1);assert.deepEqual(JSON.parse(storage.getItem(WORLD_STORAGE_KEY)).center,[-179,85]);store.resetView();assert.deepEqual(store.getState().center,[-25,25]);assert.equal(store.getState().zoom,1);
});
test('location CRUD validates bounds and preserves an explicitly empty note',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage),fields={name:'  Porto office  ',lat:41.1579,lng:-8.6291,kind:'site',note:'Team notes'};const location=store.addLocation(fields);assert.equal(location.name,'Porto office');assert.equal(store.getState().selectedId,location.id);assert.ok(Math.abs(store.getState().center[0]+8.6291)<1e-9);assert.equal(store.getState().center[1],41.1579);fields.note='external mutation';assert.equal(store.getState().locations.at(-1).note,'Team notes');
 store.updateLocation(location.id,{note:'',name:'Porto'});assert.equal(store.getState().locations.at(-1).note,'');assert.equal(createWorldStore(storage).getState().locations.at(-1).note,'');
 const count=store.getState().locations.length;for(const patch of [{lat:91},{lat:-91},{lng:181},{lng:-181},{lat:Infinity},{lng:'1'},{name:' '},{kind:'unknown'},{id:'changed-id'}])assert.throws(()=>store.updateLocation(location.id,patch));assert.equal(store.getState().locations.length,count);
 store.removeLocation(location.id);assert.equal(store.getState().locations.length,6);assert.equal(store.getState().selectedId,'new-york');assert.throws(()=>store.removeLocation(location.id));
});
test('selection can preserve camera, and removing every location leaves a durable empty list',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage),before=store.getState().center;store.selectLocation('tokyo',{focus:false});assert.deepEqual(store.getState().center,before);assert.equal(store.getState().selectedId,'tokyo');store.selectLocation('tokyo');assert.ok(Math.abs(store.getState().center[0]-139.6917)<1e-9);for(const location of store.getState().locations)store.removeLocation(location.id);assert.deepEqual(store.getState().locations,[]);assert.equal(store.getState().selectedId,'');assert.deepEqual(createWorldStore(storage).getState().locations,[]);
});
test('input, returned snapshots, and listener arguments cannot mutate canonical state',()=>{
 const store=createWorldStore(null),patch={center:[10,20],layers:{labels:false}},events=[];const unsubscribe=store.subscribe((state,previous)=>{events.push([state,previous]);state.center[0]=999;previous.locations.length=0;});store.update(patch);patch.center[0]=888;patch.layers.labels=true;const snapshot=store.getState();snapshot.locations[0].name='changed';assert.deepEqual(store.getState().center,[10,20]);assert.equal(store.getState().layers.labels,false);assert.equal(store.getState().locations[0].name,'New York');assert.equal(events.length,1);unsubscribe();store.update({style:'night'});assert.equal(events.length,1);
});
test('same-state final persistence failure notifies subscribers and is visible',()=>{
 const storage=memoryStorage(),store=createWorldStore(storage);store.update({center:[5,6]},{persist:false});let calls=0;store.subscribe(()=>calls++);storage.setItem=()=>{throw new Error('Quota exceeded');};store.update({center:[5,6]},{persist:true});assert.equal(store.getPersistence(),'unavailable');assert.equal(calls,1);assert.deepEqual(store.getState().center,[5,6]);
});
