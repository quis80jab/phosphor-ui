# OMNI SaaS foundation

The first stage is a working frontend boilerplate built from the OMNI component atlas. It includes reusable UI, one task data model, persistent local state, and explicit integration boundaries. Authentication, billing, a server database, and a remote AI model are not connected.

## Run

Requires Node.js 22 or newer (this repository). There are no npm dependencies to install.

```sh
npm start
```

Open http://127.0.0.1:5190/omni/saas/. The original OMNI 166-element atlas is not included in this repository.

```sh
npm test
```

## Included components and behavior

| Component | Working behavior |
|---|---|
| Bento dashboard | 12-column snapping grid, draggable headers, bottom-right resizing, collision handling, keyboard movement and resize |
| Widget library | Hideable right rail, searchable library, drag-to-place and click-to-add, nine reusable widget types |
| Editable content | Edit, hide or clear widget titles; remove body text without deleting the block; delete widgets with undo |
| World | Interactive globe/map, Atlas/Night styles, local place search and editing, camera controls, layers, and a hideable settings rail |
| Live search | Filters the active project's tasks as you type, across every view |
| Command menu | Cmd/Ctrl K, task search, view navigation, new-task shortcut, keyboard navigation |
| Task modal | Create/edit, required title, description, dates, owner, project, priority, labels, checklist |
| Buttons and inputs | Native keyboard and focus behavior, validation errors, disabled states, local feedback |
| Selection | Individual/all selection, bulk status/assignee updates, bulk remove, selected-task agent context |
| Kanban | Four status columns, drag/drop, status-menu keyboard alternative, card details |
| List | Sortable columns and inline status, priority, assignee, and due-date editing |
| Calendar | Month/week views, previous/next/today, create on a day, task date ranges, drag rescheduling |
| Gantt | Week/month scale, task bars, today line, move/resize, keyboard date changes, horizontal scrolling |
| Agent chat | Persistent transcript, Enter/Shift+Enter, canonical task queries, proposals, Apply/Cancel |
| Agents tab | Configurable local agents, pause/enable, click-to-run, run history and checkpoints |
| Component library | 14 reusable patterns plus a link to the Phosphor element catalog |
| Workspace utilities | Project scopes, activity log, light/dark theme, undo, validated JSON import/export |

The starter's task view modules never own independent copies of tasks. Every mutation goes through `store.js`, then all views consume the updated records. Chat proposals read canonical data at request time and are checked again before applying.

## Arrange your dashboard

Open Dashboard and use **Widgets** to show or hide the right rail. Drag a widget preview onto the canvas, or click its plus button. Move blocks with the header grip; drag the bottom-right corner to resize. Other blocks move down to avoid overlap. Focus a grip and use arrow keys to move, Shift+arrows to resize, or focus the corner and use arrow keys.

Widget menus provide Edit title, Hide title, Clear title and Delete widget. Text blocks offer Edit text and Remove text. Empty text stays empty after reload. Changes share the workspace undo history and JSON export/import. The canvas starts with six blocks; the library includes text, metric, workload chart, task list, calendar, activity, progress, assistant and world clock.

## Explore World

Open **World** in the sidebar, or load `/saas/#world`. Drag to rotate the globe or pan the map, use the wheel or zoom buttons, and select a saved location to focus it. The scene also supports arrow keys, plus/minus, and Home for reset. Search finds saved places; it does not call a geocoding service.

The World settings rail controls Globe/Map projection, Atlas/Night appearance, location markers, connections, the coordinate grid, place names, marker size, and globe rotation. **Add location** opens a form for a name, coordinates, type, and optional note. Existing places can be edited or removed. Six initial places and their connections are explicitly illustrative demo data, not live telemetry.

World uses its own repository and the `omni-saas-world-v1` storage key. Camera, view preferences, selection, and saved places persist independently of tasks, dashboard layout, and chat. Workspace JSON import/export, workspace reset, and task undo do not include World data. Drag and rotation updates stay in memory until the interaction ends, rotation stops, the page is hidden, or the view is unmounted.

Mapping runs from bundled D3 Geo 3.1.1 and D3 Array 3.2.4 with local 110m geography derived from World Atlas 2.0.2 / Natural Earth. The globe and map need no runtime map API, access key, or remote tiles; only the optional site view below goes online. Keep `dist/omni/saas/vendor/` and `dist/omni/saas/assets/` with the static app; their license files ship alongside the libraries. Browser acceptance checks are recorded separately in `WORLD-VERIFICATION.md`.

## Site view (building footprints)

Select a saved location and choose **Site view · building footprints**. A panel opens over the scene with every OpenStreetMap building within 250 m, outlined like footprint-extraction model output (see ORBITaL-Net), with a 50 m scale bar and a building count. Escape or the close button dismisses it.

This is the one World feature that needs the network. It queries the public Overpass API (`overpass-api.de`), then falls back to the North America mirror Phosphor's hologram map already uses. When the main server is busy, sites outside North America show a "try again" message. Keep the OpenStreetMap attribution when reusing this view. Logic lives in `modules/world-site.js`; tests in `tests/omni-world-site.test.mjs`.

## Structure

```text
dist/omni/saas/
  index.html                  app shell and accessible native dialogs
  styles.css                  design tokens, layout, forms and responsive styles
  app.js                      routing, search, filters, selection and composition
  modules/
    ui.js                     icons, avatars, escaping and date formatting
    store.js                  task repository, validation, persistence and undo
    task-views.js/.css         Kanban and list
    calendar-gantt.js/.css     calendar and timeline
    agent-adapter.js           local rules and provider response contract
    agent-ui.js/.css           chat, proposal review and Agents tab
    bento-grid.js/.css         snapping layout, pointer and keyboard controls
    bento-widgets.js/.css      widget renderers and right-rail library
    world-view.js/.css         globe/map rendering, camera, search and markers
    world-state.js            isolated place/settings repository and persistence
    world-settings.js/.css    map preferences and location forms
    world-site.js              site view: OSM building footprints around a location
    WORLD-CONTRACT.md          World view, state and settings interfaces
    BENTO-CONTRACT.md          widget and grid integration interfaces
    CONTRACT.md               shared view and state interfaces
  assets/world-110m.json       bundled geography
  vendor/                     local mapping libraries and licenses
tests/omni-*.test.mjs          repository, layout and agent boundary regressions
```

The component gallery imports scoped controls from `dist/omni/modules/` (the controls and charts modules from the original atlas).

## Integrate a backend

Replace the browser repository at `createStore()` with your own service adapter. Preserve task validation, stable IDs, subscription notifications, and the view contract. Add authentication and workspace authorization at the server boundary before exposing multi-user data. Local undo currently keeps 25 previous states in memory; a remote repository should use explicit mutation/version handling.

Local workspace data uses `omni-saas-workspace-v1`; chat uses `omni-saas-chat-v1`; World uses `omni-saas-world-v1`. Storage failures show a session-only state. JSON imports validate version, IDs, statuses, members, projects, and date ranges before replacing local tasks. Agent runtime settings and run history currently last for the page session; the chat transcript persists. A backend for World should replace `createWorldStore()` separately and preserve its view/settings contract.

## Integrate an AI provider

Implement the response shape documented in `agent-adapter.js`: text, referenced task IDs, and optional proposed create/update operations. Keep model credentials on a server. Continue to require a reviewed proposal and canonical validation before applying mutations. The shipped adapter is deterministic **Local rules**, not an LLM.

Supported examples:

- `Summarize this project`
- `Summarize selected tasks`
- `Show overdue tasks`
- `Plan this week`
- `Create task "Review onboarding" due tomorrow`
- `Move selected to review`
- `Schedule selected tomorrow`

The sample workspace uses December 2026 planning data. `TODAY` is calculated in America/New_York, while stored task dates and date arithmetic use date-only ISO strings and UTC calculations to avoid daylight-saving shifts.

## Deployment

This is static HTML/CSS/ES modules. Serve `dist/` as the web root and open `/omni/saas/`. No build process is required.
