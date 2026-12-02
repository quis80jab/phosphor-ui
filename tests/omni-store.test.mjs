import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStore,validateImport,TODAY} from '../dist/omni/saas/modules/store.js';
function setup(){const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};return {storage,store:createStore(storage)}}
test('task mutations survive reload and supplied IDs cannot collide',()=>{const{store,storage}=setup();const task=store.createTask({id:'OM-101',title:'  A new workflow  '});assert.notEqual(task.id,'OM-101');assert.equal(task.title,'A new workflow');store.updateTask(task.id,{status:'review'});assert.equal(createStore(storage).getState().tasks.find(t=>t.id===task.id).status,'review')});
test('invalid dates and invalid bulk changes leave the full state untouched',()=>{const{store}=setup();const original=JSON.stringify(store.getState());assert.throws(()=>store.updateTask('OM-101',{due:'2026-02-30'}),/valid/);assert.throws(()=>store.batchUpdate(['OM-101','OM-102'],{due:'2026-01-01'}),/Due date/);assert.equal(JSON.stringify(store.getState()),original)});
test('delete and undo restore the complete task including checklist',()=>{const{store}=setup();const original=structuredClone(store.getState().tasks.find(t=>t.id==='OM-101'));store.deleteTasks([original.id]);assert(!store.getState().tasks.some(t=>t.id===original.id));assert(store.undo());assert.deepEqual(store.getState().tasks.find(t=>t.id===original.id),original)});
test('import rejects duplicate IDs and unsupported schema without touching current data',()=>{const{store}=setup();const copy=structuredClone(store.getState());copy.tasks.push(copy.tasks[0]);assert.throws(()=>validateImport(copy),/unique/);assert.throws(()=>store.importState({version:9,tasks:[]}),/version 1/);assert.equal(store.getState().tasks.length,18)});
test('storage denial falls back to a functioning session',()=>{const store=createStore({getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}});const task=store.createTask({title:'Session-only',start:TODAY,due:TODAY});assert(store.getState().tasks.some(t=>t.id===task.id));assert.equal(store.getPersistence(),'unavailable')});
test('canvas layout and empty text persist, while undo restores deleted widgets',()=>{const{store,storage}=setup();const widgets=structuredClone(store.getState().layout);widgets[0].title='';widgets[0].text='';widgets[0].w=6;store.setLayout(widgets,'Resized a block');const reloaded=createStore(storage);assert.equal(reloaded.getState().layout[0].title,'');assert.equal(reloaded.getState().layout[0].text,'');assert.equal(reloaded.getState().layout[0].w,6);store.setLayout(widgets.slice(1),'Deleted a block');assert.equal(store.getState().layout.length,widgets.length-1);store.undo();assert.equal(store.getState().layout.length,widgets.length)});
test('malformed imported IDs and out-of-bounds widgets are rejected',()=>{const{store}=setup();const bad=structuredClone(store.getState());bad.tasks[0].id='invalid"markup';assert.throws(()=>validateImport(bad),/unique ID/);const layout=structuredClone(store.getState().layout);layout[0].w=13;assert.throws(()=>store.setLayout(layout),/dimensions/)});

test('overlapping imported layouts are rejected before persistence, including the last grid row',()=>{
 const{store,storage}=setup();const original=JSON.stringify(store.getState());
 const overlap=[{id:'edge-a',type:'text',title:'A',text:'',x:0,y:500,w:12,h:24},{id:'edge-b',type:'text',title:'B',text:'',x:0,y:500,w:12,h:24}];
 assert.throws(()=>store.setLayout(overlap),/overlap/);
 assert.throws(()=>store.importState({...store.getState(),layout:overlap}),/overlap/);
 assert.equal(JSON.stringify(store.getState()),original);
 assert.equal(JSON.stringify(createStore(storage).getState()),original);
 const adjacent=[{...overlap[0],w:6},{...overlap[1],x:6,w:6}];
 store.setLayout(adjacent);assert.deepEqual(createStore(storage).getState().layout,adjacent.map(w=>({...w,showTitle:true})));
});
