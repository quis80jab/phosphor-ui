// Site view: building footprints around a saved location, outlined the way
// footprint-extraction models (e.g. ORBITaL-Net) present their output.
// Footprints come from OpenStreetMap through the public Overpass API; the
// second endpoint is the North America mirror Phosphor's hologram map uses.
import { escape, icon } from './ui.js';

export const SITE_ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://ovp.dresel.systems/api-na/interpreter'];
export const SITE_RADIUS_METERS = 250;
const METERS_PER_DEGREE = 111320;

export function siteBounds(lat, lng, radius = SITE_RADIUS_METERS) {
  const dLat = radius / METERS_PER_DEGREE, dLng = radius / (METERS_PER_DEGREE * Math.cos(lat * Math.PI / 180));
  return { south: lat - dLat, west: lng - dLng, north: lat + dLat, east: lng + dLng };
}

export function siteQuery(lat, lng, radius = SITE_RADIUS_METERS) {
  const b = siteBounds(lat, lng, radius), bbox = [b.south, b.west, b.north, b.east].map(v => v.toFixed(6)).join(',');
  return `[out:json][timeout:25];way["building"](${bbox});out geom;`;
}

/** Closed building ways from an Overpass `out geom` response, as [lng, lat] rings. */
export function parseFootprints(data) {
  if (!data || !Array.isArray(data.elements)) throw new Error('The map response had no elements array.');
  return data.elements
    .filter(element => element.type === 'way' && Array.isArray(element.geometry) && element.geometry.length >= 4)
    .map(element => ({ id: element.id, ring: element.geometry.map(point => [Number(point.lon), Number(point.lat)]) }))
    .filter(footprint => footprint.ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
}

/** Local equirectangular projection: meters east/south of the site center, scaled to `size` px across 2*radius. */
export function footprintPath(ring, lat, lng, radius = SITE_RADIUS_METERS, size = 600) {
  const scale = size / (2 * radius), cos = Math.cos(lat * Math.PI / 180);
  return ring.map(([x, y], index) => {
    const px = size / 2 + (x - lng) * METERS_PER_DEGREE * cos * scale, py = size / 2 - (y - lat) * METERS_PER_DEGREE * scale;
    return `${index ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
  }).join('') + 'Z';
}

async function fetchFootprints(lat, lng, signal, fetchImpl) {
  let lastError;
  for (const endpoint of SITE_ENDPOINTS) {
    const attempt = new AbortController(), abort = () => attempt.abort(), timer = setTimeout(abort, 20000);
    signal.addEventListener('abort', abort, { once: true });
    try {
      const response = await fetchImpl(endpoint + '?data=' + encodeURIComponent(siteQuery(lat, lng)), { signal: attempt.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Map endpoint returned ${response.status}`);
      return { footprints: parseFootprints(await response.json()), fallback: endpoint !== SITE_ENDPOINTS[0] };
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
    } finally {
      clearTimeout(timer); signal.removeEventListener('abort', abort);
    }
  }
  throw lastError;
}

/** Opens the site overlay inside `host`. Returns a close function. */
export function openSiteView(host, location, { fetchImpl = globalThis.fetch, onClose = () => {} } = {}) {
  const size = 600, controller = new AbortController(), barMeters = 50, barPx = barMeters * size / (2 * SITE_RADIUS_METERS);
  const panel = document.createElement('div');
  panel.className = 'world-site';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', `Building footprints near ${location.name}`);
  panel.innerHTML = `<div class="world-site-head"><div><span class="world-overline">SITE VIEW · BUILDING FOOTPRINTS</span><h3>${escape(location.name)}</h3></div><button type="button" class="world-site-close" aria-label="Close site view">${icon('close', 15)}</button></div><div class="world-site-canvas"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><g class="world-site-grid"></g><g class="world-site-footprints"></g><circle class="world-site-center" cx="${size / 2}" cy="${size / 2}" r="4"/><g class="world-site-scale"><path d="M${size - 20 - barPx} ${size - 30}v6h${barPx}v-6"/><text x="${size - 20}" y="${size - 12}" text-anchor="end">${barMeters} m</text></g></svg><div class="world-site-status" role="status">Loading footprints…</div></div><footer class="world-site-foot"><span class="world-site-count"></span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></footer>`;
  const grid = panel.querySelector('.world-site-grid'), layer = panel.querySelector('.world-site-footprints');
  const status = panel.querySelector('.world-site-status'), count = panel.querySelector('.world-site-count');
  grid.innerHTML = Array.from({ length: 9 }, (_, i) => { const v = (i + 1) * size / 10; return `<path d="M${v} 0V${size}M0 ${v}H${size}"/>`; }).join('');
  host.append(panel);
  const close = () => { controller.abort(); panel.remove(); document.removeEventListener('keydown', onKey); onClose(); };
  const onKey = event => { if (event.key === 'Escape') close(); };
  panel.querySelector('.world-site-close').addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  panel.querySelector('.world-site-close').focus();
  fetchFootprints(location.lat, location.lng, controller.signal, fetchImpl).then(({ footprints, fallback }) => {
    layer.innerHTML = footprints.map(f => `<path d="${footprintPath(f.ring, location.lat, location.lng, SITE_RADIUS_METERS, size)}"/>`).join('');
    count.textContent = `${footprints.length} ${footprints.length === 1 ? 'building' : 'buildings'} within ${SITE_RADIUS_METERS} m`;
    status.hidden = footprints.length > 0;
    if (!footprints.length) status.textContent = fallback ? 'No buildings returned. The main map server is busy and the backup only covers North America; try again shortly.' : 'No mapped buildings within this area.';
  }).catch(error => {
    if (controller.signal.aborted) return;
    status.textContent = `Footprints could not load. ${error.message || ''}`.trim();
  });
  return close;
}
