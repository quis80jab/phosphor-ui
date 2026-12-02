import { icon, escape } from './ui.js';
import { openSiteView } from './world-site.js';

let geographyCache = null;
let viewSequence = 0;
const SVG_NS = 'http://www.w3.org/2000/svg';
const DEMO_LOCATION_IDS = new Set(['new-york', 'london', 'lisbon', 'singapore', 'tokyo', 'san-francisco']);
const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
export function worldCoordinate(value, latitude = false) {
  return `${Math.abs(value).toFixed(2)}° ${latitude ? (value < 0 ? 'S' : 'N') : (value < 0 ? 'W' : 'E')}`;
}
export function isVisibleOnGlobe(center, point) {
  const rad = Math.PI / 180, lat1 = center[1] * rad, lat2 = point[1] * rad, delta = (point[0] - center[0]) * rad;
  return Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * Math.cos(delta) > 0.015;
}
async function loadGeography(signal) {
  if (geographyCache) return geographyCache;
  const response = await fetch(new URL('../assets/world-110m.json', import.meta.url), { signal });
  if (!response.ok) throw new Error('The local geography file could not be loaded.');
  const data = await response.json();
  if (!data.land || !data.borders || !data.countries?.features?.length) throw new Error('The local geography file is incomplete.');
  geographyCache = data;
  return data;
}

export function mountWorldView(host, { store, openSettings, notify }) {
  const d3 = globalThis.d3;
  const root = document.createElement('section'); root.className = 'world-view'; root.setAttribute('aria-label', 'World explorer');
  host.replaceChildren(root);
  const controller = new AbortController(), uid = `world-${++viewSequence}`;
  const on = (target, event, handler, options = {}) => target.addEventListener(event, handler, { ...options, signal: controller.signal });
  let alive = true, geography = null, projection = null, dimensions = { width: 700, height: 520, radius: 200, cx: 350, cy: 250 };
  let drawFrame = 0, rotationFrame = 0, rotationRunning = false, lastRotationTime = 0, saveTimer = 0, dirtyCamera = false;
  let drag = null, ignoreClickUntil = 0, query = '', searchOpen = false, highlightedResult = 0, searchKey = '', selectionKey = '', closeSite = null;
  const markerElements = new Map();
  root.innerHTML = `<div class="world-toolbar"><div class="world-search"><span>${icon('search', 16)}</span><input type="search" class="world-search-input" placeholder="Find a saved location…" aria-label="Search saved locations" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${uid}-results" autocomplete="off"><kbd>/</kbd><div class="world-search-results" id="${uid}-results" role="listbox" hidden></div></div><div class="world-toolbar-actions"><div class="world-projection-tabs" aria-label="World projection"><button type="button" data-world-action="globe">Globe</button><button type="button" data-world-action="map">Map</button></div><button type="button" class="world-toolbar-settings" data-world-action="settings" title="World settings" aria-label="Open World settings">${icon('settings', 17)}</button></div></div><div class="world-scene" tabindex="0" role="region" aria-label="Interactive world. Drag to rotate or pan. Scroll to zoom. Arrow keys move, plus and minus zoom, Home resets."><div class="world-scene-heading"><span class="world-overline">A WIDER PERSPECTIVE</span><h2>Your world, connected.</h2><p>Good work happens everywhere.</p></div><svg class="world-map-svg" aria-hidden="true" focusable="false"><defs><radialGradient id="${uid}-ocean" cx="35%" cy="25%" r="85%"><stop offset="0" class="world-ocean-light"/><stop offset=".7" class="world-ocean-mid"/><stop offset="1" class="world-ocean-edge"/></radialGradient><radialGradient id="${uid}-shine" cx="32%" cy="20%" r="82%"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".65" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#294b38" stop-opacity=".10"/></radialGradient><filter id="${uid}-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#264b34" flood-opacity=".10"/></filter><filter id="${uid}-blur"><feGaussianBlur stdDeviation="10"/></filter><clipPath id="${uid}-sphere-clip"><path class="world-sphere-clip"/></clipPath></defs><ellipse class="world-ground-shadow" filter="url(#${uid}-blur)"/><circle class="world-atmosphere" fill="none"/><path class="world-ocean" fill="url(#${uid}-ocean)" filter="url(#${uid}-shadow)"/><g clip-path="url(#${uid}-sphere-clip)"><path class="world-graticule"/><path class="world-land"/><path class="world-borders"/><g class="world-route-paths"></g><path class="world-surface-shine" fill="url(#${uid}-shine)"/></g><path class="world-sphere-outline" fill="none"/></svg><div class="world-markers"></div><div class="world-scene-loading"><span class="world-loading-orbit"></span><span>Opening your world…</span></div><div class="world-navigation"><button type="button" class="world-compass" data-world-action="north" title="Return to north-up view" aria-label="Return to north-up view"><span>N</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4 4 13-4-2-4 2z" fill="currentColor"/></svg></button><div class="world-zoom-controls"><button type="button" data-world-action="zoom-in" title="Zoom in" aria-label="Zoom in">${icon('plus', 17)}</button><span class="world-zoom-value">100%</span><button type="button" data-world-action="zoom-out" title="Zoom out" aria-label="Zoom out"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg></button></div><button type="button" class="world-rotate-toggle" data-world-action="rotate" title="Rotate automatically" aria-label="Toggle automatic rotation">${icon('play', 15)}</button><button type="button" class="world-reset-control" data-world-action="reset" title="Reset camera" aria-label="Reset camera">${icon('refresh', 15)}</button></div><div class="world-location-detail"></div><div class="world-route-note">Illustrative connections<span></span><b></b></div><div class="world-scene-help">Drag to explore<span>·</span>Scroll to zoom</div></div><footer class="world-footer"><div class="world-coordinates"><span data-world-longitude></span><i></i><span data-world-latitude></span></div><div class="world-data-label"><span class="world-saved-count"></span><i>·</i><span>Local workspace data</span><i>·</i><a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a></div></footer>`;
  const scene = root.querySelector('.world-scene'), svg = root.querySelector('.world-map-svg');
  const searchInput = root.querySelector('.world-search-input'), results = root.querySelector('.world-search-results');
  const detail = root.querySelector('.world-location-detail'), markers = root.querySelector('.world-markers');
  const loading = root.querySelector('.world-scene-loading');
  const paths = Object.fromEntries(['sphere-clip','ocean','graticule','land','borders','sphere-outline','surface-shine'].map(name => [name, root.querySelector(`.world-${name}`)]));

  function persistCamera() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!dirtyCamera) return;
    dirtyCamera = false;
    const state = store.getState();
    store.update({ center: state.center, zoom: state.zoom }, { persist: true });
  }
  function camera(patch, persist = false) {
    if (!persist) dirtyCamera = true;
    store.update(patch, { persist });
  }
  function stopRotation() {
    if (store.getState().autoRotate) store.update({ autoRotate: false });
  }
  function focusLocation(id) {
    stopRotation(); persistCamera(); store.selectLocation(id);
    closeSearch();
  }
  function currentResults() {
    const term = query.trim().toLocaleLowerCase();
    return store.getState().locations.filter(location => !term || `${location.name} ${location.note || ''}`.toLocaleLowerCase().includes(term));
  }
  function closeSearch() {
    searchOpen = false; results.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false'); searchInput.removeAttribute('aria-activedescendant');
  }
  function paintSearch() {
    const locations = currentResults();
    highlightedResult = clamp(highlightedResult, 0, Math.max(0, locations.length - 1));
    results.innerHTML = `<div class="world-search-caption">SAVED LOCATIONS <span>${locations.length}</span></div>${locations.length ? locations.map((location, index) => `<button type="button" role="option" id="${uid}-result-${index}" aria-selected="${index === highlightedResult}" data-world-location="${escape(location.id)}"><span class="world-result-pin">${icon(location.kind === 'hub' ? 'layers' : 'target', 15)}</span><span><strong>${escape(location.name)}</strong><small>${worldCoordinate(location.lat, true)} · ${worldCoordinate(location.lng)}</small></span>${location.kind === 'hub' ? '<b>Hub</b>' : ''}</button>`).join('') : '<p class="world-no-results">No saved location matches this search.</p>'}<button type="button" class="world-add-location" data-world-action="add-location">${icon('plus', 14)} Add a location</button>`;
    results.hidden = !searchOpen;
    searchInput.setAttribute('aria-expanded', String(searchOpen));
    if (searchOpen && locations.length) searchInput.setAttribute('aria-activedescendant', `${uid}-result-${highlightedResult}`);
    else searchInput.removeAttribute('aria-activedescendant');
  }
  function updateChrome(state) {
    root.dataset.style = state.style; root.dataset.projection = state.projection;
    root.querySelector('[data-world-action="globe"]').setAttribute('aria-pressed', String(state.projection === 'globe'));
    root.querySelector('[data-world-action="map"]').setAttribute('aria-pressed', String(state.projection === 'map'));
    const rotate = root.querySelector('[data-world-action="rotate"]');
    const rotationActive = state.autoRotate && state.projection === 'globe';
    rotate.disabled = state.projection === 'map';
    rotate.title = state.projection === 'map' ? 'Automatic rotation is available in Globe view' : rotationActive ? 'Pause automatic rotation' : 'Rotate automatically';
    if (rotate.getAttribute('aria-pressed') !== String(rotationActive)) { rotate.setAttribute('aria-pressed', String(rotationActive)); rotate.innerHTML = icon(rotationActive ? 'pause' : 'play', 15); }
    root.querySelector('.world-zoom-value').textContent = `${Math.round(state.zoom * 100)}%`;
    root.querySelector('[data-world-action="zoom-in"]').disabled = state.zoom >= 2.5;
    root.querySelector('[data-world-action="zoom-out"]').disabled = state.zoom <= .65;
    root.querySelector('[data-world-longitude]').textContent = worldCoordinate(state.center[0]);
    root.querySelector('[data-world-latitude]').textContent = worldCoordinate(state.center[1], true);
    root.querySelector('.world-saved-count').textContent = `${state.locations.length} saved ${state.locations.length === 1 ? 'location' : 'locations'}`;
    const selected = state.locations.find(location => location.id === state.selectedId);
    const nextSelectionKey = JSON.stringify(selected || null);
    if (selectionKey !== nextSelectionKey) {
      selectionKey = nextSelectionKey;
      detail.innerHTML = selected ? `<div class="world-detail-type"><i></i>${selected.kind === 'hub' ? 'WORKSPACE HUB' : 'SAVED LOCATION'}<span>${DEMO_LOCATION_IDS.has(selected.id) ? 'DEMO' : 'SAVED'}</span></div><h3>${escape(selected.name)}</h3>${selected.note ? `<p>${escape(selected.note)}</p>` : ''}<div class="world-detail-coordinates"><div><small>LATITUDE</small><strong>${worldCoordinate(selected.lat, true)}</strong></div><div><small>LONGITUDE</small><strong>${worldCoordinate(selected.lng)}</strong></div></div><button type="button" data-world-location="${escape(selected.id)}">${icon('target', 14)} Focus location</button><button type="button" data-world-site="${escape(selected.id)}">${icon('layers', 14)} Site view · building footprints</button>` : `<div class="world-detail-type">YOUR NEXT DESTINATION</div><h3>A place for your work.</h3><p>Add a location to make this world your own.</p><button type="button" data-world-action="add-location">${icon('plus', 14)} Add a location</button>`;
    }
    const nextSearchKey = JSON.stringify(state.locations);
    if (searchKey !== nextSearchKey) { searchKey = nextSearchKey; paintSearch(); }
    const routeNote = root.querySelector('.world-route-note');
    routeNote.hidden = !state.layers.routes || state.locations.length < 2 || !selected;
    routeNote.querySelector('b').textContent = `${Math.max(0, state.locations.length - 1)} routes`;
  }
  function makeProjection(state) {
    const { width, height, radius, cx, cy } = dimensions;
    if (state.projection === 'globe') return d3.geoOrthographic().rotate([-state.center[0], -state.center[1]]).translate([cx, cy]).scale(radius * state.zoom).clipAngle(90).precision(.4);
    return d3.geoMercator().rotate([-state.center[0], 0]).center([0, state.center[1]]).translate([width / 2, height / 2]).scale((width - 66) / (2 * Math.PI) * state.zoom).clipExtent([[0, 0], [width, height]]).precision(.4);
  }
  function paintMarkers(state) {
    const ids = new Set(state.locations.map(location => location.id));
    for (const [id, element] of markerElements) if (!ids.has(id)) { element.remove(); markerElements.delete(id); }
    const globe = state.projection === 'globe';
    for (const location of state.locations) {
      let element = markerElements.get(location.id);
      if (!element) {
        element = document.createElement('button'); element.type = 'button'; element.className = 'world-location-marker';
        element.dataset.worldLocation = location.id;
        element.innerHTML = '<i class="world-marker-halo"></i><i class="world-marker-dot"></i><span></span>';
        markers.append(element); markerElements.set(location.id, element);
      }
      const p = projection([location.lng, location.lat]);
      const visible = state.layers.locations && p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] > 10 && p[0] < dimensions.width - 10 && p[1] > 8 && p[1] < dimensions.height - 8 && (!globe || isVisibleOnGlobe(state.center, [location.lng, location.lat]));
      element.hidden = !visible;
      if (!visible) continue;
      element.style.left = `${p[0]}px`; element.style.top = `${p[1]}px`;
      element.style.setProperty('--world-marker-size', `${state.markerSize}px`);
      element.classList.toggle('world-marker-selected', location.id === state.selectedId);
      element.classList.toggle('world-marker-label-hidden', !state.layers.labels);
      element.classList.toggle('world-marker-hub', location.kind === 'hub');
      element.querySelector('span').textContent = location.name;
      element.title = location.name;
      element.setAttribute('aria-label', `Focus ${location.name}, ${worldCoordinate(location.lat, true)}, ${worldCoordinate(location.lng)}`);
      element.setAttribute('aria-pressed', String(location.id === state.selectedId));
    }
  }
  function draw() {
    drawFrame = 0;
    if (!alive) return;
    const state = store.getState(); updateChrome(state);
    if (!geography || !d3?.geoPath) return;
    projection = makeProjection(state);
    const path = d3.geoPath(projection);
    if (typeof path.digits === 'function') path.digits(2);
    const sphere = path({ type: 'Sphere' }) || '';
    for (const name of ['sphere-clip', 'ocean', 'sphere-outline', 'surface-shine']) paths[name].setAttribute('d', sphere);
    paths.land.setAttribute('d', path(geography.land) || '');
    paths.borders.setAttribute('d', path(geography.borders) || '');
    paths.graticule.setAttribute('d', state.layers.graticule ? path(d3.geoGraticule().step([15, 15])()) || '' : '');
    const selected = state.locations.find(location => location.id === state.selectedId);
    const routes = root.querySelector('.world-route-paths'); routes.replaceChildren();
    if (state.layers.routes && selected) {
      for (const location of state.locations) {
        if (location.id === selected.id) continue;
        const line = document.createElementNS(SVG_NS, 'path');
        line.setAttribute('d', path({ type: 'LineString', coordinates: [[selected.lng, selected.lat], [location.lng, location.lat]] }) || '');
        line.setAttribute('class', 'world-route'); routes.append(line);
      }
    }
    const { cx, cy, radius } = dimensions, r = radius * state.zoom;
    const atmosphere = root.querySelector('.world-atmosphere');
    atmosphere.setAttribute('cx', cx); atmosphere.setAttribute('cy', cy); atmosphere.setAttribute('r', r + 7);
    const shadow = root.querySelector('.world-ground-shadow');
    shadow.setAttribute('cx', cx); shadow.setAttribute('cy', cy + r + 8); shadow.setAttribute('rx', r * .62); shadow.setAttribute('ry', 10);
    atmosphere.style.display = state.projection === 'globe' ? '' : 'none';
    shadow.style.display = state.projection === 'globe' ? '' : 'none';
    paths['surface-shine'].style.display = state.projection === 'globe' ? '' : 'none';
    paths.ocean.style.filter = state.projection === 'globe' ? `url(#${uid}-shadow)` : 'none';
    paintMarkers(state);
  }
  function queueDraw() { if (alive && !drawFrame) drawFrame = requestAnimationFrame(draw); }
  function measure() {
    const bounds = scene.getBoundingClientRect();
    const width = Math.max(280, bounds.width), height = Math.max(280, bounds.height);
    dimensions = { width, height, radius: Math.min(width * .385, height * .425), cx: width * .535, cy: height * .47 };
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`); queueDraw();
  }
  function rotate(time) {
    rotationFrame = 0;
    if (!alive || !store.getState().autoRotate || store.getState().projection !== 'globe') { rotationRunning = false; lastRotationTime = 0; return; }
    if (!lastRotationTime) lastRotationTime = time;
    const elapsed = Math.min(80, time - lastRotationTime);
    if (elapsed >= 32) {
      lastRotationTime = time;
      if (!drag && !document.hidden) {
        const state = store.getState(); camera({ center: [state.center[0] + elapsed * .003, state.center[1]] });
      }
    }
    if (alive && rotationRunning && store.getState().autoRotate && store.getState().projection === 'globe') rotationFrame = requestAnimationFrame(rotate);
    else { rotationRunning = false; lastRotationTime = 0; }
  }
  function syncRotation(state) {
    const shouldRotate = state.autoRotate && state.projection === 'globe';
    if (shouldRotate && !rotationRunning) { rotationRunning = true; rotationFrame = requestAnimationFrame(rotate); }
    else if (!shouldRotate && rotationRunning) { rotationRunning = false; cancelAnimationFrame(rotationFrame); rotationFrame = 0; lastRotationTime = 0; persistCamera(); }
  }
  function changeZoom(factor, transient = false) {
    stopRotation(); const state = store.getState();
    camera({ zoom: clamp(state.zoom * factor, .65, 2.5) }, !transient);
    if (transient) { clearTimeout(saveTimer); saveTimer = setTimeout(persistCamera, 180); }
  }
  function clearDrag(persist = true) {
    if (!drag) return;
    try { if (scene.hasPointerCapture(drag.pointer)) scene.releasePointerCapture(drag.pointer); } catch { /* Navigation may remove the scene. */ }
    drag = null; scene.classList.remove('world-is-dragging');
    if (persist) persistCamera();
  }

  on(root, 'click', event => {
    if (performance.now() < ignoreClickUntil) { event.preventDefault(); return; }
    const site = event.target.closest('[data-world-site]');
    if (site) {
      const place = store.getState().locations.find(item => item.id === site.dataset.worldSite);
      if (place) { closeSite?.(); stopRotation(); closeSite = openSiteView(root.querySelector('.world-scene'), place, { onClose: () => { closeSite = null; } }); }
      return;
    }
    const location = event.target.closest('[data-world-location]');
    if (location) { focusLocation(location.dataset.worldLocation); return; }
    const control = event.target.closest('[data-world-action]'); if (!control) return;
    switch (control.dataset.worldAction) {
      case 'settings': openSettings(); break;
      case 'add-location': closeSearch(); openSettings(); window.dispatchEvent(new CustomEvent('omni:world-add-location')); break;
      case 'globe': case 'map': persistCamera(); store.update({ projection: control.dataset.worldAction }); break;
      case 'zoom-in': changeZoom(1.2); break;
      case 'zoom-out': changeZoom(1 / 1.2); break;
      case 'rotate': if (store.getState().projection === 'globe') store.update({ autoRotate: !store.getState().autoRotate }); break;
      case 'north': stopRotation(); camera({ center: [store.getState().center[0], 25] }, true); break;
      case 'reset': stopRotation(); persistCamera(); store.resetView(); break;
    }
  });
  on(searchInput, 'input', () => { query = searchInput.value; highlightedResult = 0; searchOpen = true; paintSearch(); });
  on(searchInput, 'focus', () => { searchOpen = true; paintSearch(); });
  on(searchInput, 'keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeSearch(); searchInput.blur(); }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); searchOpen = true;
      highlightedResult += event.key === 'ArrowDown' ? 1 : -1; paintSearch();
    } else if (event.key === 'Enter') {
      event.preventDefault(); const match = currentResults()[highlightedResult]; if (match) focusLocation(match.id);
    }
  });
  on(document, 'pointerdown', event => { if (!event.target.closest('.world-search')) closeSearch(); });
  on(root, 'keydown', event => {
    if (event.key === '/' && !event.target.closest('input,textarea')) { event.preventDefault(); searchInput.focus(); }
  });
  on(scene, 'keydown', event => {
    if (event.target !== scene) return;
    const state = store.getState(), step = event.shiftKey ? 15 : 5;
    const changes = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (changes[event.key]) { event.preventDefault(); stopRotation(); camera({ center: [state.center[0] + changes[event.key][0], clamp(state.center[1] + changes[event.key][1], -85, 85)] }, true); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); changeZoom(1.2); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); changeZoom(1 / 1.2); }
    else if (event.key === 'Home') { event.preventDefault(); stopRotation(); persistCamera(); store.resetView(); }
    else if (event.key === 'Escape') clearDrag();
  });
  on(scene, 'pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button,a,input,.world-location-detail,.world-site') || !projection) return;
    closeSearch(); stopRotation(); scene.focus({ preventScroll: true });
    const state = store.getState();
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, center: [...state.center], projection: makeProjection(state), mode: state.projection, scale: projection.scale(), moved: false };
    try { scene.setPointerCapture(event.pointerId); } catch { /* Window listeners provide a fallback. */ }
    event.preventDefault();
  });
  on(window, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    event.preventDefault(); drag.moved = true; scene.classList.add('world-is-dragging');
    let center;
    if (drag.mode === 'map') center = drag.projection.invert([dimensions.width / 2 - dx, dimensions.height / 2 - dy]);
    else center = [drag.center[0] - dx * 90 / drag.scale, clamp(drag.center[1] + dy * 90 / drag.scale, -85, 85)];
    if (center?.every(Number.isFinite)) camera({ center: [center[0], clamp(center[1], -85, 85)] });
  }, { passive: false });
  on(window, 'pointerup', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (drag.moved) ignoreClickUntil = performance.now() + 300;
    clearDrag();
  });
  on(window, 'pointercancel', () => clearDrag());
  on(window, 'blur', () => clearDrag());
  on(scene, 'wheel', event => {
    if (event.target.closest('.world-location-detail,.world-site,button,input')) return;
    event.preventDefault(); changeZoom(Math.exp(-clamp(event.deltaY, -120, 120) * .002), true);
  }, { passive: false });
  on(document, 'visibilitychange', () => { lastRotationTime = 0; if (document.hidden) persistCamera(); });
  const unsubscribe = store.subscribe(state => { if (!alive) return; queueDraw(); syncRotation(state); });
  const observer = new ResizeObserver(measure); observer.observe(scene);
  updateChrome(store.getState()); measure(); syncRotation(store.getState());
  if (!d3?.geoPath || !d3?.geoOrthographic) {
    loading.innerHTML = `<span>${icon('layers', 24)}</span><strong>The world renderer is unavailable.</strong><small>Reload this page to load the local map tools.</small>`;
    loading.classList.add('world-load-error');
  } else {
    loadGeography(controller.signal).then(data => {
      if (!alive) return;
      geography = data; loading.hidden = true; queueDraw();
    }).catch(error => {
      if (!alive || error.name === 'AbortError') return;
      loading.innerHTML = `<strong>We couldn’t open this world.</strong><small>${escape(error.message)}</small>`;
      loading.classList.add('world-load-error'); notify?.(error.message);
    });
  }
  return () => {
    alive = false; closeSite?.(); rotationRunning = false; unsubscribe(); observer.disconnect();
    cancelAnimationFrame(drawFrame); cancelAnimationFrame(rotationFrame); clearTimeout(saveTimer);
    clearDrag(false); controller.abort(); persistCamera();
    markerElements.clear();
  };
}
