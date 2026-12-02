export const WORLD_STORAGE_KEY='omni-saas-world-v1';
const layerKeys=['locations','routes','graticule','labels'];
const updateKeys=['projection','style','center','zoom','autoRotate','markerSize','layers','selectedId','locations'];
const clone=value=>structuredClone(value);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const finite=(value,label)=>{if(typeof value!=='number'||!Number.isFinite(value))throw new Error(`${label} must be a finite number.`);return value;};
const text=(value,label,max,{empty=false}={})=>{if(typeof value!=='string')throw new Error(`${label} must be text.`);const normalized=value.trim();if(!empty&&!normalized)throw new Error(`${label} is required.`);if(value.length>max)throw new Error(`${label} must be ${max} characters or fewer.`);return empty?value:normalized;};
const choice=(value,values,label)=>{if(!values.includes(value))throw new Error(`Choose a valid ${label}.`);return value;};
function camera(value){
  if(!Array.isArray(value)||value.length!==2)throw new Error('Camera center must contain longitude and latitude.');
  const lng=finite(value[0],'Camera longitude'),lat=finite(value[1],'Camera latitude');
  return [lng>=-180&&lng<180?lng:((lng+180)%360+360)%360-180,clamp(lat,-85,85)];
}
function validateLocation(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('A location must be an object.');
  const id=text(input.id,'Location ID',100);if(!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id))throw new Error('Location ID contains unsupported characters.');
  const name=text(input.name,'Location name',80),lng=finite(input.lng,'Longitude'),lat=finite(input.lat,'Latitude');
  if(lng < -180 || lng > 180)throw new Error('Longitude must be between −180 and 180.');
  if(lat < -90 || lat > 90)throw new Error('Latitude must be between −90 and 90.');
  return {id,name,lng,lat,kind:choice(input.kind??'site',['hub','site'],'location type'),note:text(input.note??'','Note',2000,{empty:true})};
}
export function seedWorldState(){
  return {version:1,projection:'globe',style:'atlas',center:[-25,25],zoom:1,autoRotate:false,markerSize:6,layers:{locations:true,routes:true,graticule:true,labels:true},selectedId:'new-york',locations:[
    {id:'new-york',name:'New York',lng:-74.006,lat:40.7128,kind:'hub',note:'Demo location · North American workspace hub.'},
    {id:'london',name:'London',lng:-0.1276,lat:51.5072,kind:'hub',note:'Demo location · European workspace hub.'},
    {id:'lisbon',name:'Lisbon',lng:-9.1393,lat:38.7223,kind:'site',note:'Demo location · Atlantic field site.'},
    {id:'singapore',name:'Singapore',lng:103.8198,lat:1.3521,kind:'hub',note:'Demo location · Asia-Pacific workspace hub.'},
    {id:'tokyo',name:'Tokyo',lng:139.6917,lat:35.6895,kind:'site',note:'Demo location · East Asian field site.'},
    {id:'san-francisco',name:'San Francisco',lng:-122.4194,lat:37.7749,kind:'site',note:'Demo location · West Coast field site.'},
  ]};
}
function validateState(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||input.version!==1)throw new Error('World settings must use version 1.');
  const initial=seedWorldState(),state={...initial,...input};
  const locations=state.locations;if(!Array.isArray(locations)||locations.length>200)throw new Error('Save up to 200 locations.');
  const normalized=locations.map(validateLocation),ids=new Set(normalized.map(location=>location.id));if(ids.size!==normalized.length)throw new Error('Every location needs a unique ID.');
  const layers={...initial.layers,...state.layers};if(state.layers===null||typeof state.layers!=='object'||Array.isArray(state.layers))throw new Error('Layers must be an object.');
  for(const key of Object.keys(layers)){if(!layerKeys.includes(key))throw new Error(`Unknown layer: ${key}`);if(typeof layers[key]!=='boolean')throw new Error('Layer switches must be on or off.');}
  const zoom=finite(state.zoom,'Zoom');if(zoom<0.65||zoom>2.5)throw new Error('Zoom must be between 0.65 and 2.5.');
  const markerSize=finite(state.markerSize,'Marker size');if(markerSize<3||markerSize>10)throw new Error('Marker size must be between 3 and 10.');
  if(typeof state.autoRotate!=='boolean')throw new Error('Auto-rotate must be on or off.');
  if(typeof state.selectedId!=='string'||state.selectedId&&!ids.has(state.selectedId))throw new Error('Select a saved location.');
  return {version:1,projection:choice(state.projection,['globe','map'],'projection'),style:choice(state.style,['atlas','night'],'map style'),center:camera(state.center),zoom,autoRotate:state.autoRotate,markerSize,layers,selectedId:state.selectedId,locations:normalized};
}
let nextLocation=0;
export function createWorldStore(storage){
  let state=seedWorldState(),persistence='saved';const listeners=new Set();
  try{if(storage===undefined)storage=globalThis.localStorage;if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')persistence='unavailable';else{const raw=storage.getItem(WORLD_STORAGE_KEY);if(raw){try{state=validateState(JSON.parse(raw));}catch{state=seedWorldState();}}}}catch{persistence='unavailable';storage=null;}
  const persist=()=>{try{if(!storage||typeof storage.setItem!=='function'){persistence='unavailable';return;}storage.setItem(WORLD_STORAGE_KEY,JSON.stringify(state));persistence='saved';}catch{persistence='unavailable';}};
  if(persistence==='saved')persist();
  const getState=()=>clone(state);
  function commit(next,{persist:shouldPersist=true}={}){
    const validated=validateState(next),previous=state,previousPersistence=persistence,changed=JSON.stringify(validated)!==JSON.stringify(previous);state=validated;
    if(shouldPersist)persist();
    if(changed||persistence!==previousPersistence)for(const listener of listeners)listener(clone(state),clone(previous));
    return getState();
  }
  const store={
    getState,getPersistence:()=>persistence,
    subscribe(fn){if(typeof fn!=='function')throw new TypeError('Subscribe requires a listener.');listeners.add(fn);return()=>listeners.delete(fn);},
    update(patch,{persist:shouldPersist=true}={}){
      if(!patch||typeof patch!=='object'||Array.isArray(patch))throw new Error('World update must be an object.');
      for(const key of Object.keys(patch))if(!updateKeys.includes(key))throw new Error(`Unknown world setting: ${key}`);
      if(Object.hasOwn(patch,'layers')&&(!patch.layers||typeof patch.layers!=='object'||Array.isArray(patch.layers)))throw new Error('Layers must be an object.');
      return commit({...state,...clone(patch),layers:patch.layers?{...state.layers,...patch.layers}:state.layers},{persist:shouldPersist});
    },
    selectLocation(id,{focus=true}={}){
      const location=state.locations.find(item=>item.id===id);if(!location)throw new Error('This location no longer exists.');
      return commit({...state,selectedId:id,...(focus?{center:camera([location.lng,location.lat])}:{})});
    },
    addLocation(fields){
      if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new Error('Enter the location details.');
      if(state.locations.length>=200)throw new Error('Save up to 200 locations.');
      const id=`location-${globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${++nextLocation}`}`;
      const location=validateLocation({...clone(fields),id});
      commit({...state,locations:[...state.locations,location],selectedId:id,center:camera([location.lng,location.lat])});return clone(location);
    },
    updateLocation(id,fields){
      const previous=state.locations.find(item=>item.id===id);if(!previous)throw new Error('This location no longer exists.');
      if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new Error('Enter the location details.');
      if(Object.hasOwn(fields,'id')&&fields.id!==id)throw new Error('Location IDs cannot be changed.');
      const location=validateLocation({...previous,...clone(fields),id});
      commit({...state,locations:state.locations.map(item=>item.id===id?location:item)});return clone(location);
    },
    removeLocation(id){
      if(!state.locations.some(item=>item.id===id))throw new Error('This location no longer exists.');
      const locations=state.locations.filter(item=>item.id!==id),selectedId=state.selectedId===id?(locations[0]?.id??''):state.selectedId;
      return commit({...state,locations,selectedId});
    },
    resetView(){return commit({...state,center:[-25,25],zoom:1,autoRotate:false});},
  };
  return store;
}
