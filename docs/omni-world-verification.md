# World verification

Verified in the browser on December 2, 2026. Tests used `localhost:4189` for isolated sample data; the user preview remained on `127.0.0.1:4189`.

| Area | Observed result |
|---|---|
| Initial view | Globe geography and six labeled demo places rendered; no console errors. |
| Settings rail | Hide/show resized the scene without changing camera; World settings switched away correctly on Projects, Dashboard and Activity navigation. |
| Projection and style | Globe/Map and Atlas/Night updated immediately and survived reload. |
| Camera | Pointer drags moved both projections; zoom changed to 120%; final camera coordinates and zoom survived reload; reset returned to the initial view. |
| Layers | Location markers disappeared, connection setting persisted, grid path became empty, place-name labels hid, and marker size changed from 6px to 7px. |
| Location search | Keyboard search selected Tokyo and focused its location with matching details. |
| Location editor | Latitude 95 was rejected. A temporary place was added, renamed, moved, changed from Hub to Site, and saved with an empty note. Empty note and edited coordinates survived reload. |
| Text and removal | Literal HTML in the note rendered as plain text. Removing the temporary selected place returned to a valid New York selection. |
| Keyboard | Search ArrowDown/Enter worked; marker slider arrows worked; selecting London with Enter retained focus on its list button; Add location focused the name field. Full accessibility audit not performed. |
| Rotation and lifecycle | Coordinates advanced during auto-rotation. Map disabled rotation. Navigating away and back mounted one scene, retained settings, and produced no console errors. Animation cleanup was also source-reviewed. |
| Existing workspace | A reversible bento resize survived a World round trip; task-store undo restored it. World edits left the six-widget canvas and task counts intact. |

Screenshots: `not included.

Automated checks: 33 passing Node tests across task state, agents, bento layout, World state and spherical rendering. Geography and library requests are local. Remote map services, live telemetry, and a multi-user backend are not connected.
