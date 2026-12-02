# World tab integration

The root app owns navigation and the existing hideable right rail. World modules are isolated from tasks and bento layout, and preserve their own browser-local state.

## State

`createWorldStore(storage?)` from `world-state.js` provides `getState()`, `subscribe(fn)` (returns unsubscribe), `update(patch, {persist=true}={})`, `selectLocation(id, {focus=true}={})`, `addLocation(fields)`, `updateLocation(id, fields)`, `removeLocation(id)`, `resetView()`, `getPersistence()`.

State: `{version:1, projection:'globe'|'map', style:'atlas'|'night', center:[longitude,latitude], zoom:1, autoRotate:false, markerSize:6, layers:{locations:true,routes:true,graticule:true,labels:true}, selectedId:'new-york', locations:[{id,name,lng,lat,kind:'hub'|'site',note}]}`. Initial center `[-25,25]`. Zoom bounds `.65…2.5`; marker size `3…10`. `update` merges `layers` rather than replacing it. `subscribe` receives `(state,previous)`. Settings and locations persist under `omni-saas-world-v1`. Camera drag updates may use `{persist:false}` until release. All user strings must be escaped at DOM boundaries. Sample locations are explicitly labeled demo data.

## Rendering and integration

`mountWorldView(host, {store,openSettings,notify})` from `world-view.js` returns cleanup. It owns the globe/map, canvas controls, searchable saved locations, selection card, and in-scene camera controls. It reads geography bundled locally. No runtime external map service/API key. Clicking a saved location uses `store.selectLocation`. `openSettings()` shows the existing root right rail in World settings mode. All observers, animations and events clean up on navigation.

`mountWorldSettings(host, {store,notify})` from `world-settings.js` returns cleanup. It owns style/projection controls, layers, marker scale, rotation, camera reset and location CRUD. The root provides its header and close button. Settings must update live without losing input focus. Root mounts once and keeps this rail host across tab navigation.

Root creates one store, mounts the settings host once, and mounts/unmounts the view on World navigation. Root's World primary action opens settings/locations via custom event `omni:world-add-location` (settings listens, opens and focuses its add form). Renderer may request the same event after openSettings. No edits to root shell/app/store by module owners.
