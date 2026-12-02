import {icon,escape} from './ui.js';
const safe=value=>escape(String(value??''));
const preview=night=>`<svg viewBox="0 0 130 65" aria-hidden="true"><rect width="130" height="65" fill="${night?'#142a29':'#f3f7f4'}"/><path d="M0 20H130M0 43H130M34 0V65M69 0V65M102 0V65" stroke="${night?'#2b4440':'#e2eae4'}" stroke-width=".5"/><circle cx="65" cy="33" r="26" fill="${night?'#294b44':'#dae8df'}" stroke="${night?'#3f665b':'#c3d7c9'}"/><path d="m51 11 9 2 2 7-7 7-5-3-8 3-2-8 7-2zm16 20 5-6 9 2 7 8-4 8-9 3-2 10-7-4-1-9-6-7zm10-18 8 6 4 7-8-2-9-4z" fill="${night?'#83b49b':'#8eaf9b'}"/><circle cx="58" cy="22" r="2" fill="${night?'#c8e8d2':'#397c58'}"/><circle cx="81" cy="34" r="2" fill="${night?'#c8e8d2':'#397c58'}"/><path d="M58 22Q73 15 81 34" fill="none" stroke="${night?'#c8e8d2':'#54866a'}" stroke-width=".8" stroke-dasharray="2 2"/></svg>`;
const coordinate=(value,axis)=>`${Math.abs(value).toFixed(1)}°${axis==='lng'?(value<0?'W':'E'):(value<0?'S':'N')}`;

export function mountWorldSettings(host,{store,notify=()=>{}}){
  const abort=new AbortController(),{signal}=abort,frames=new Set();let editId=null,formMode=null,locationsSignature='';
  const root=document.createElement('div');root.className='world-settings';
  root.innerHTML=`<section class="world-settings-section"><div class="world-settings-heading"><h3>Map style</h3><span>Appearance</span></div><div class="world-settings-styles">${[['atlas','Atlas',false],['night','Night',true]].map(([value,label,dark])=>`<button type="button" class="world-settings-style" data-world-preference="style" data-value="${value}" aria-pressed="false">${preview(dark)}<span>${label}<i>${icon('check',10)}</i></span></button>`).join('')}</div><div class="world-settings-projections" role="group" aria-label="World projection">${[['globe','Globe','layers'],['map','Map','grid']].map(([value,label,i])=>`<button type="button" data-world-preference="projection" data-value="${value}" aria-pressed="false">${icon(i,14)}${label}</button>`).join('')}</div></section>
  <section class="world-settings-section"><div class="world-settings-heading"><h3>Layers</h3></div>${[['locations','Location markers','target'],['routes','Connections','link'],['graticule','Coordinate grid','grid'],['labels','Place names','list']].map(([key,label,i])=>`<label class="world-settings-switch-row"><span>${icon(i,14)}${label}</span><span class="world-settings-switch"><input type="checkbox" role="switch" data-world-layer="${key}" aria-label="${label}"><i></i></span></label>`).join('')}<div class="world-settings-marker-scale"><label for="world-marker-size">Marker size <output data-marker-size>6 px</output></label><input id="world-marker-size" type="range" min="3" max="10" step="1" data-world-input="markerSize" aria-label="Marker size"></div></section>
  <section class="world-settings-section"><div class="world-settings-heading"><h3>Camera</h3><span data-world-zoom></span></div><label class="world-settings-switch-row"><span>${icon('refresh',14)}Auto-rotate</span><span class="world-settings-switch"><input type="checkbox" role="switch" data-world-input="autoRotate" aria-label="Auto-rotate globe"><i></i></span></label><small class="world-settings-rotation-note" data-world-rotation-note hidden>Auto-rotate is available in Globe view.</small><div class="world-settings-camera-footer"><span data-world-center></span><button type="button" class="world-settings-text-button" data-world-action="reset-camera">${icon('refresh',11)}Reset view</button></div></section>
  <section class="world-settings-section world-settings-locations-section"><div class="world-settings-heading"><h3>Saved locations <span data-world-location-count></span></h3><button type="button" class="world-settings-add" data-world-action="add-location" aria-label="Add location">${icon('plus',14)}</button></div><p class="world-settings-demo-note">Starts with six demo locations.</p><div class="world-settings-location-list"></div><div class="world-settings-form-host" hidden></div></section>
  <div class="world-settings-storage"><span></span><small data-world-persistence></small></div>`;
  host.replaceChildren(root);
  const formHost=root.querySelector('.world-settings-form-host');
  function renderLocations(state){
    const signature=JSON.stringify([state.selectedId,state.locations]);if(signature===locationsSignature)return;locationsSignature=signature;
    const active=document.activeElement,focusedControl=root.querySelector('.world-settings-location-list').contains(active)?active.closest('[data-world-location-select],[data-world-location-edit]'):null;
    const focusKind=focusedControl?.hasAttribute('data-world-location-edit')?'edit':'select',focusId=focusedControl?.dataset[focusKind==='edit'?'worldLocationEdit':'worldLocationSelect'];
    root.querySelector('.world-settings-location-list').innerHTML=state.locations.length?state.locations.map(location=>`<div class="world-settings-location${state.selectedId===location.id?' world-settings-location-selected':''}"><button type="button" class="world-settings-location-select" data-world-location-select="${safe(location.id)}" aria-pressed="${state.selectedId===location.id}"><span class="world-settings-location-icon world-settings-location-${location.kind}">${icon(location.kind==='hub'?'layers':'target',13)}</span><span><strong>${safe(location.name)}</strong><small>${location.kind==='hub'?'Hub':'Site'} · ${coordinate(location.lng,'lng')} ${coordinate(location.lat,'lat')}</small></span></button><button type="button" class="world-settings-location-edit" data-world-location-edit="${safe(location.id)}" aria-label="Edit ${safe(location.name)}">${icon('edit',12)}</button></div>`).join(''):'<div class="world-settings-locations-empty">No locations yet.<button type="button" data-world-action="add-location">Add your first location</button></div>';
    root.querySelector('[data-world-location-count]').textContent=String(state.locations.length);
    if(focusId)root.querySelector(`[data-world-location-${focusKind}="${focusId}"]`)?.focus();
    if(formMode==='edit'&&!state.locations.some(location=>location.id===editId))closeForm(false);
  }
  function sync(state){
    root.querySelectorAll('[data-world-preference]').forEach(button=>button.setAttribute('aria-pressed',String(state[button.dataset.worldPreference]===button.dataset.value)));
    root.querySelectorAll('[data-world-layer]').forEach(input=>{input.checked=state.layers[input.dataset.worldLayer];});
    const slider=root.querySelector('[data-world-input="markerSize"]');if(document.activeElement!==slider)slider.value=String(state.markerSize);
    root.querySelector('[data-marker-size]').value=`${state.markerSize} px`;
    const rotation=root.querySelector('[data-world-input="autoRotate"]');rotation.checked=state.autoRotate;rotation.disabled=state.projection!=='globe';root.querySelector('[data-world-rotation-note]').hidden=state.projection==='globe';
    root.querySelector('[data-world-zoom]').textContent=`${state.zoom.toFixed(2)}×`;
    root.querySelector('[data-world-center]').textContent=`${coordinate(state.center[0],'lng')} · ${coordinate(state.center[1],'lat')}`;
    root.querySelector('[data-world-persistence]').textContent=store.getPersistence()==='saved'?'Saved on this device':'Session only · storage unavailable';
    renderLocations(state);
  }
  function queueFocus(selector){
    const frame=requestAnimationFrame(()=>{frames.delete(frame);const field=root.querySelector(selector);field?.focus();field?.scrollIntoView({block:'nearest',behavior:'auto'});});frames.add(frame);
  }
  function closeForm(restore=true){formMode=null;editId=null;formHost.hidden=true;formHost.replaceChildren();if(restore)root.querySelector('[data-world-action="add-location"]')?.focus();}
  function openForm(id=null){
    const state=store.getState(),location=id?state.locations.find(item=>item.id===id):null;
    if(id&&!location){notify('This location no longer exists.');return;}
    formMode=id?'edit':'add';editId=id;
    const value=location??{name:'',lat:Number(state.center[1].toFixed(4)),lng:Number(state.center[0].toFixed(4)),kind:'site',note:''};
    formHost.hidden=false;
    formHost.innerHTML=`<form class="world-settings-location-form"><div class="world-settings-form-heading"><strong>${id?'Edit location':'New location'}</strong><button type="button" data-world-action="cancel-form" aria-label="Close location form">${icon('close',13)}</button></div><label>Name<input name="name" aria-label="Location name" maxlength="80" required value="${safe(value.name)}" placeholder="e.g. Porto office" autocomplete="off"></label><div class="world-settings-coordinate-inputs"><label>Latitude<input name="lat" type="number" aria-label="Latitude" min="-90" max="90" step="any" required value="${value.lat}"></label><label>Longitude<input name="lng" type="number" aria-label="Longitude" min="-180" max="180" step="any" required value="${value.lng}"></label></div><label>Location type<select name="kind" aria-label="Location type"><option value="site"${value.kind==='site'?' selected':''}>Site</option><option value="hub"${value.kind==='hub'?' selected':''}>Hub</option></select></label><label>Note <span>Optional</span><textarea name="note" aria-label="Location note" maxlength="2000" rows="3" placeholder="Add context for this place…">${safe(value.note)}</textarea></label><p class="world-settings-form-error" role="alert" hidden></p><div class="world-settings-form-actions">${id?`<button type="button" class="world-settings-delete" data-world-action="delete-location">${icon('trash',12)}Delete</button>`:''}<button type="button" class="world-settings-cancel" data-world-action="cancel-form">Cancel</button><button type="submit" class="world-settings-save">${id?'Save':'Add location'}</button></div></form>`;
    queueFocus('.world-settings-location-form [name="name"]');
  }
  function run(action){try{action();}catch(error){notify(error.message||'Could not update World settings.');}}
  root.addEventListener('click',event=>{
    const preference=event.target.closest('[data-world-preference]');if(preference){run(()=>store.update({[preference.dataset.worldPreference]:preference.dataset.value}));return;}
    const select=event.target.closest('[data-world-location-select]');if(select){run(()=>store.selectLocation(select.dataset.worldLocationSelect));return;}
    const edit=event.target.closest('[data-world-location-edit]');if(edit){openForm(edit.dataset.worldLocationEdit);return;}
    const button=event.target.closest('[data-world-action]');if(!button)return;
    const action=button.dataset.worldAction;
    if(action==='reset-camera')run(()=>store.resetView());
    if(action==='add-location')openForm();
    if(action==='cancel-form')closeForm();
    if(action==='delete-location'&&editId){const name=store.getState().locations.find(location=>location.id===editId)?.name;run(()=>{store.removeLocation(editId);closeForm();notify(`${name??'Location'} removed`);});}
  },{signal});
  root.addEventListener('change',event=>{
    const input=event.target;
    if(input.hasAttribute('data-world-layer'))run(()=>store.update({layers:{[input.dataset.worldLayer]:input.checked}}));
    if(input.dataset.worldInput==='autoRotate')run(()=>store.update({autoRotate:input.checked}));
  },{signal});
  root.addEventListener('input',event=>{
    if(event.target.dataset.worldInput==='markerSize')run(()=>store.update({markerSize:Number(event.target.value)}));
    if(event.target.closest('.world-settings-location-form')){const error=formHost.querySelector('.world-settings-form-error');if(error)error.hidden=true;}
  },{signal});
  root.addEventListener('submit',event=>{
    if(!event.target.matches('.world-settings-location-form'))return;event.preventDefault();
    const form=event.target;if(!form.reportValidity())return;
    const fields={name:form.elements.name.value,lat:Number(form.elements.lat.value),lng:Number(form.elements.lng.value),kind:form.elements.kind.value,note:form.elements.note.value};
    try{const wasEdit=formMode==='edit';const location=wasEdit?store.updateLocation(editId,fields):store.addLocation(fields);closeForm();notify(`${location.name} ${wasEdit?'updated':'added'}`);}catch(error){const element=form.querySelector('.world-settings-form-error');element.textContent=error.message||'Check the location details.';element.hidden=false;}
  },{signal});
  window.addEventListener('omni:world-add-location',()=>openForm(),{signal});
  const unsubscribe=store.subscribe(sync);sync(store.getState());
  return()=>{abort.abort();unsubscribe();for(const frame of frames)cancelAnimationFrame(frame);frames.clear();};
}
