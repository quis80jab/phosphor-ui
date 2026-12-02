# Bento dashboard contract

User added a snapping, resizable bento grid with bottom-right dimension handles, a hideable right widget rail, and removable/editable text. This extends the current SaaS app; preserve task views and agent chat.

## Widget data

`{id, type, title, text, x, y, w, h, showTitle:true, ...type-specific fields}`.
All positions and spans are integer grid units. 12 columns; x>=0, y>=0, w>=2, h>=2, x+w<=12. Default row height 42px, gap12px. Use stable widget IDs. Root store owns/persists `layout` array and integrates changes with the existing undo stack/export.

## Grid engine (grid agent)

Files `bento-grid.js`, `bento-grid.css`.
Export `mountBento(host,ctx)` returning cleanup. ctx:

```
{
 layout: Widget[],
 renderWidget(widget, bodyHost, widgetCtx),
 widgetContext: { tasks, members, projects, today, openTask, newTask, sendAgent, notify },
 updateLayout(nextLayout, reason),
 createWidget(type, position), // returns a new widget, no mutation
 notify(message)
}
```

Grid owns title editing (input/textarea, empty title permitted), hide-title and delete-widget actions, native pointer move from header, resize from bottom-right, dimension indicators, snap previews, and collision handling. Widget renderer gets `updateWidget(patch)` and `deleteWidget()` callbacks (wrapping layout updates) plus widgetContext. Changes call updateLayout once on commit, not every pointer move. Root rerenders after update. Keep drag/resize state inside mount and clean listeners. Add keyboard movement/resizing alternatives. Use CSS grid explicit placement. Resolve collisions by moving other widgets down, no overlap. Export pure `normalizeLayout` and/or `resolveLayout` helper if useful for tests.

Accept drag payload `application/x-omni-widget` containing widget type (and text/plain fallback starting `omni-widget:`). Native dragover/drop creates a widget at nearest snapped cell. Also listen for root event `omni:add-widget` with detail `{type}` to append at an available position; root only dispatches while Dashboard is active.

## Widget library/renderers (widget agent)

Files `bento-widgets.js`, `bento-widgets.css`.
Export `widgetCatalog` as array of `{type,name,description,icon,w,h}`; `createWidget(type,position={})`; `renderWidget(widget,host,ctx)` returning cleanup; `mountWidgetLibrary(host,{addWidget(type),notify})` returning cleanup.

Provide 8–10 useful widget types: text, metric, chart, tasks, calendar, activity, progress/gauge, agent prompt; optional list/clock. Reuse native DOM/SVG and existing atlas module mounts when appropriate. Widgets need adaptive render based available spans, no hardcoded fixed width. Actual task data comes from ctx. Text widgets use a real textarea/edit toggle with save; saving empty text must clear text permanently. Include a Remove text action without deleting the whole widget, and clear optional helper/subtitle text where applicable. No content reappearing from `value || default` after user clears it.

Grid renders widget title; widget body renderer must not add a duplicate title. Library cards are draggable with payload above and also provide click-to-add. Search library updates cards; all drag controls have click alternatives. Use meaningful icons, tiny live previews, curated categories. Root shows library in its existing right rail (swappable with agent chat), with a hide/close control.

Widget ctx: `{tasks,members,projects,today,openTask,newTask,sendAgent,notify,updateWidget(patch),deleteWidget()}`.

## Shared UI

Use `./ui.js` exports and existing `--ink,--muted,--line,--surface,--soft,--accent,--accent-soft`. Prefix CSS with `bento-` for engine; `widget-` for widgets/library. No root edits. Root integrates module imports, canonical storage, sidebar Dashboard route, rail switcher, and screenshots.
