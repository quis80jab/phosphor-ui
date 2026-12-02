# Module contract

This is a buildless ES module app. No external dependencies. Root owns app shell, `store.js`, `ui.js`, task dialogs, and shared CSS. Every view consumes the same task objects and action functions. Do not duplicate or independently persist tasks.

## Data

Task: `{id, title, description, status, priority, assignee, start, due, project, tags, checklist, createdAt}`.
`status`: `backlog`, `progress`, `review`, `done`.
`priority`: `low`, `medium`, `high`, `urgent`.
`assignee`: `ben`, `maya`, `alex`, `sarah`, or empty string.
`start`, `due`: YYYY-MM-DD. Today for initial data is 2026-12-02 (America/New_York).
`project`: `launch`, `design`, `growth`.
`checklist`: array of `{id,text,done}`. `tags`: array of strings.

## View exports

Task module: `renderKanban(host, ctx)`, `renderList(host, ctx)`.
Planning module: `renderCalendar(host, ctx)`, `renderGantt(host, ctx)`.
Every render function returns optional cleanup. Root calls cleanup before replacing a view. Root re-renders view after canonical task/filter/selection changes; keep transient view state (calendar month, sort) at module level or on host; never persist another task copy.

ctx = {
 tasks: filtered Task[], allTasks: Task[], selected: Set<string>,
 members: [{id,name,initials,color}], projects: [{id,name,color}],
 today:'2026-12-02',
 openTask(id), newTask(defaults={}), updateTask(id,patch),
 toggleSelect(id,force?), selectAll(ids), clearSelection(),
 notify(message),
}

`updateTask` writes through the root store. Task deletion is available through the task dialog and root bulk actions. View interactions must use semantic buttons/checkboxes and support keyboard alternatives to drag and drop.

## Agent exports

`mountChat(host, ctx)` and `renderAgents(host, ctx)` from `agent-ui.js`.
ctx = {
 getState:()=>({tasks, selected: Set, members, projects, today}),
 createTask(fields), updateTask(id,patch), batchUpdate(ids,patch),
 openTask(id), setSearch(query), notify(message)
}

Agent module owns chat transcript/local rule parser and proposal UI, persistence for transcript only under `omni-saas-chat-v1`. No external AI calls. Clearly label “Local rules” and implement extensible `agent-adapter.js` with `respond(message, context)` that returns answer and optional reviewable actions. Applying proposed actions uses root callbacks. Never pretend local parsing is remote model reasoning. `mountChat` stays mounted across task changes and calls getState when responding; `renderAgents` may remount. `window` custom event `omni:agent-message` with detail text may be listened to for root quick actions; clean up listeners.

## Shared imports / style

`ui.js` exports `icon(name, size=18)`, `escape(value)`, `avatar(memberOrId, members=[], size='sm')`, `formatDate(iso)`, `statusLabel(status)`. Icons: grid, list, calendar, gantt, search, plus, chevron, chevronDown, close, check, more, filter, arrowUp, arrowDown, bell, settings, chat, sparkles, send, paperclip, clock, flag, users, folder, layers, sun, moon, arrowLeft, arrowRight, external, trash, edit, link, checkCircle, inbox, command, logout, play, pause, refresh, target, bolt, shield.

CSS vars: --ink:#252a2e; --muted:#92969d; --line:#eaeced; --surface:#fff; --soft:#f6f7f8; --accent:#378567; --accent-soft:#eef6f1; --danger:#bc5962; --mono:'IBM Plex Mono',monospace.
Use existing design neutral Efferd/OMNI influence, white canvas, thin dividers, soft gray buttons and restrained green accents, readable 13–14px labels. All component classes must be prefixed by your module (`task-`, `plan-`, `agent-`). Root supplies generic `.btn`, `.btn-primary`, `.btn-icon`, `.badge`, `.avatar`, `.empty-view` styles. View host fills available width/height and owns its internal scrolling. Parent minimum viewport is 1280×720, sidebar 210px, chat panel 300px; main view width 700px with chat open, 1000px closed.

No edits outside assigned module files. Do not run browser automation in subagents; root owns visual QA.
