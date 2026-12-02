import { icon, escape } from './ui.js';

export const GRID_COLUMNS = 12;
export const GRID_ROW_HEIGHT = 42;
export const GRID_GAP = 12;
export const GRID_MAX_HEIGHT = 24;
export const GRID_MAX_Y = 500;
export const GRID_MAX_WIDGETS = 80;
const SPACE_ERROR = 'There is not enough grid space here. Move a widget higher or choose another position.';
const ROW_STEP = GRID_ROW_HEIGHT + GRID_GAP;
let retainedScroll = 0;
let retainedScrollLeft = 0;
let pendingFocus = null;
let pendingReveal = null;
const finiteInt = (value, fallback) => Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback;
const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

/** Return new, bounded records. Empty title/text values are preserved deliberately. */
export function normalizeLayout(layout = []) {
  if (Array.isArray(layout) && layout.length > GRID_MAX_WIDGETS) throw new RangeError('A canvas can contain at most 80 widgets.');
  const ids = new Set();
  return (Array.isArray(layout) ? layout : []).filter(value => value && typeof value === 'object').map((source, index) => {
    const w = clamp(finiteInt(source.w, 4), 2, GRID_COLUMNS);
    const h = clamp(finiteInt(source.h, 4), 2, GRID_MAX_HEIGHT);
    let id = String(source.id ?? `widget-${index + 1}`), suffix = 1;
    const originalId = id;
    while (ids.has(id)) id = `${originalId}-${++suffix}`;
    ids.add(id);
    return {
      ...source, id,
      type: String(source.type ?? 'text'),
      title: String(source.title ?? ''),
      text: String(source.text ?? ''),
      showTitle: source.showTitle !== false,
      x: clamp(finiteInt(source.x, 0), 0, GRID_COLUMNS - w),
      y: clamp(finiteInt(source.y, 0), 0, GRID_MAX_Y), w, h,
    };
  });
}
export function widgetsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
/** Pin activeId; collisions push every other affected widget downward only. */
export function resolveLayout(layout = [], activeId = null) {
  const normalized = normalizeLayout(layout);
  const ordered = [...normalized].sort((a, b) => {
    if (a.id === b.id) return 0;
    if (a.id === activeId) return -1;
    if (b.id === activeId) return 1;
    return a.y - b.y || a.x - b.x || normalized.indexOf(a) - normalized.indexOf(b);
  });
  const placed = [];
  for (const widget of ordered) {
    const next = { ...widget };
    let collisions = placed.filter(other => widgetsOverlap(next, other));
    while (collisions.length) {
      next.y = Math.max(...collisions.map(other => other.y + other.h));
      if (next.y > GRID_MAX_Y) throw new RangeError(SPACE_ERROR);
      collisions = placed.filter(other => widgetsOverlap(next, other));
    }
    placed.push(next);
  }
  const positions = new Map(placed.map(widget => [widget.id, widget]));
  return normalized.map(widget => positions.get(widget.id));
}
export function findAvailablePosition(layout, widget) {
  const normalized = resolveLayout(layout);
  const candidate = normalizeLayout([{ ...widget, x: 0, y: 0 }])[0];
  const bottom = Math.max(0, ...normalized.map(other => other.y + other.h));
  for (let y = 0; y <= Math.min(bottom, GRID_MAX_Y); y++) {
    for (let x = 0; x <= GRID_COLUMNS - candidate.w; x++) {
      if (!normalized.some(other => widgetsOverlap({ ...candidate, x, y }, other))) return { x, y };
    }
  }
  throw new RangeError(SPACE_ERROR);
}
function widgetName(widget) { return widget.title.trim() || `${widget.type} widget`; }
function payloadType(transfer) {
  if (!transfer) return '';
  const custom = transfer.getData('application/x-omni-widget').trim();
  if (custom) return custom;
  const fallback = transfer.getData('text/plain');
  return fallback.startsWith('omni-widget:') ? fallback.slice('omni-widget:'.length).trim() : '';
}
function externalDrag(transfer) {
  return transfer && [...transfer.types].some(type => type === 'application/x-omni-widget' || type === 'text/plain');
}

export function mountBento(host, ctx) {
  const layout = resolveLayout(ctx.layout);
  const root = document.createElement('section');
  root.className = 'bento-view'; root.setAttribute('aria-label', 'Resizable dashboard widgets');
  host.replaceChildren(root);
  const controller = new AbortController(), rendererCleanups = new Map();
  const records = new Map(layout.map(widget => [widget.id, widget]));
  const cards = new Map();
  let alive = true, gesture = null, menuId = null, editingId = null, externalPreview = null;
  let suppressClickUntil = 0, autoScrollFrame = 0, externalScrollFrame = 0, pointerLibraryDrag = null;
  const on = (target, event, handler, options = {}) => target.addEventListener(event, handler, { ...options, signal: controller.signal });
  const empty = !layout.length;
  root.innerHTML = `<div class="bento-scroller"><div class="bento-grid-surface" role="group" aria-label="12 column dashboard grid">${layout.map(widget => `<article class="bento-card ${widget.showTitle ? '' : 'bento-title-hidden'}" data-bento-id="${escape(widget.id)}" aria-label="${escape(widgetName(widget))}"><header class="bento-card-header" data-bento-move="${escape(widget.id)}"><button type="button" class="bento-drag-handle" data-bento-handle="move" data-bento-widget="${escape(widget.id)}" aria-label="Move ${escape(widgetName(widget))}. Arrow keys move; Shift plus arrows resize." title="Drag to move · arrow keys move">${icon('more', 15)}<span></span></button><div class="bento-title-slot"></div><button type="button" class="bento-menu-toggle" data-bento-action="menu" data-bento-widget="${escape(widget.id)}" aria-label="Options for ${escape(widgetName(widget))}" aria-expanded="false" title="Widget options">${icon('more', 16)}</button></header><div class="bento-card-body"></div><div class="bento-widget-menu" hidden></div><span class="bento-dimensions" aria-hidden="true">${widget.w} × ${widget.h}</span><button type="button" class="bento-resize-handle" data-bento-handle="resize" data-bento-widget="${escape(widget.id)}" aria-label="Resize ${escape(widgetName(widget))}, ${widget.w} columns by ${widget.h} rows. Use arrow keys to resize." title="Drag to resize · arrow keys resize"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="m7 14 7-7m-2 7 2-2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></button></article>`).join('')}<div class="bento-snap-ghost" aria-hidden="true" hidden><span></span></div></div>${empty ? `<div class="bento-empty"><span>${icon('grid', 30)}</span><h3>Make this space yours</h3><p>Add a widget from the library, or drag one onto the grid.</p></div>` : ''}</div><div class="bento-layout-status"><span><i></i>12-column grid</span><span>Drag headers to move · resize from the corner</span></div><div class="bento-sr-only" aria-live="polite" data-bento-live></div>`;
  const scroller = root.querySelector('.bento-scroller');
  const surface = root.querySelector('.bento-grid-surface');
  const ghost = root.querySelector('.bento-snap-ghost');
  scroller.scrollTop = retainedScroll; scroller.scrollLeft = retainedScrollLeft;

  function titleMarkup(widget) {
    if (!widget.showTitle) return '';
    return `<button type="button" class="bento-widget-title ${widget.title === '' ? 'bento-title-empty' : ''}" data-bento-action="edit-title" data-bento-widget="${escape(widget.id)}" title="Edit widget title" aria-label="${widget.title ? `Edit title: ${escape(widget.title)}` : 'Add a widget title'}"><span>${escape(widget.title)}</span>${icon('edit', 12)}</button>`;
  }
  function applyPosition(element, widget) {
    element.style.gridColumn = `${widget.x + 1} / span ${widget.w}`;
    element.style.gridRow = `${widget.y + 1} / span ${widget.h}`;
  }
  function applyLayout(next) {
    const minimumRows = Math.max(8, Math.ceil((scroller.clientHeight - 40) / ROW_STEP));
    const rows = Math.max(minimumRows, ...next.map(widget => widget.y + widget.h + 2));
    surface.style.gridTemplateRows = `repeat(${rows}, ${GRID_ROW_HEIGHT}px)`;
    for (const widget of next) {
      const card = cards.get(widget.id);
      if (!card) continue;
      applyPosition(card, widget);
      card.querySelector('.bento-dimensions').textContent = `${widget.w} × ${widget.h}`;
      card.style.setProperty('--bento-width', widget.w);
      card.style.setProperty('--bento-height', widget.h);
    }
  }
  function recover(error) {
    pendingFocus = null; pendingReveal = null;
    if (alive) {
      clearGesture(false); closeMenu(); cancelTitle(); applyLayout(layout);
      for (const widget of layout) renderBody(widget);
    }
    ctx.notify?.(error?.message || 'This change could not be saved. The previous layout was restored.');
    return false;
  }
  function commit(next, reason) {
    if (!alive) return false;
    retainedScroll = scroller.scrollTop; retainedScrollLeft = scroller.scrollLeft;
    try {
      const result = ctx.updateLayout(next, reason);
      if (result === null || result === false) throw new Error('This change could not be saved. The previous layout was restored.');
      return true;
    } catch (error) { return recover(error); }
  }
  function resolveAndCommit(next, activeId, reason) {
    try { return commit(resolveLayout(next, activeId), reason); }
    catch (error) { return recover(error); }
  }
  function patchWidget(id, patch, reason = 'Edit widget') {
    if (!alive || !records.has(id)) return;
    const safePatch = patch && typeof patch === 'object' ? { ...patch } : {};
    delete safePatch.id;
    return resolveAndCommit(layout.map(widget => widget.id === id ? { ...widget, ...safePatch } : widget), id, reason);
  }
  function deleteWidget(id) {
    const widget = records.get(id);
    if (!widget) return;
    closeMenu();
    commit(layout.filter(item => item.id !== id), `Delete ${widgetName(widget)}`);
  }
  function renderBody(widget) {
    const oldCleanup = rendererCleanups.get(widget.id);
    if (oldCleanup) { try { oldCleanup(); } catch { /* Continue recovering other widgets. */ } }
    rendererCleanups.delete(widget.id);
    const card = cards.get(widget.id);
    if (!card) return;
    const body = card.querySelector('.bento-card-body'); body.replaceChildren();
    const cleanup = ctx.renderWidget(widget, body, {
      ...(ctx.widgetContext || {}),
      updateWidget: patch => patchWidget(widget.id, patch, `Edit ${widgetName(widget)}`),
      deleteWidget: () => deleteWidget(widget.id),
    });
    if (typeof cleanup === 'function') rendererCleanups.set(widget.id, cleanup);
  }
  for (const card of root.querySelectorAll('.bento-card')) {
    const widget = records.get(card.dataset.bentoId);
    cards.set(widget.id, card);
    card.querySelector('.bento-title-slot').innerHTML = titleMarkup(widget);
    renderBody(widget);
  }
  applyLayout(layout);
  scroller.scrollTop = retainedScroll; scroller.scrollLeft = retainedScrollLeft;

  function closeMenu() {
    for (const card of cards.values()) {
      card.querySelector('.bento-widget-menu').hidden = true;
      card.querySelector('.bento-menu-toggle').setAttribute('aria-expanded', 'false');
      card.classList.remove('bento-menu-open');
    }
    menuId = null;
  }
  function showMenu(id) {
    if (menuId === id) { closeMenu(); return; }
    closeMenu();
    const widget = records.get(id), card = cards.get(id), menu = card.querySelector('.bento-widget-menu');
    menu.innerHTML = `<button type="button" data-bento-action="edit-title" data-bento-widget="${escape(id)}">${icon('edit', 14)} Edit title</button><button type="button" data-bento-action="clear-title" data-bento-widget="${escape(id)}"${widget.title === '' ? ' disabled' : ''}>${icon('close', 14)} Remove title text</button><button type="button" data-bento-action="toggle-title" data-bento-widget="${escape(id)}">${icon(widget.showTitle ? 'layers' : 'plus', 14)} ${widget.showTitle ? 'Hide' : 'Show'} title</button><span></span><button type="button" class="bento-delete-action" data-bento-action="delete" data-bento-widget="${escape(id)}">${icon('trash', 14)} Delete widget</button>`;
    menu.hidden = false; menu.setAttribute('role', 'group'); menu.setAttribute('aria-label', 'Widget actions');
    card.querySelector('.bento-menu-toggle').setAttribute('aria-expanded', 'true');
    card.classList.add('bento-menu-open'); menuId = id;
    menu.querySelector('button')?.focus();
  }
  function cancelTitle() {
    if (!editingId) return;
    const card = cards.get(editingId), widget = records.get(editingId);
    if (card && widget) {
      card.querySelector('.bento-title-slot').innerHTML = titleMarkup(widget);
      card.classList.remove('bento-editing-title');
      card.classList.toggle('bento-title-hidden', !widget.showTitle);
    }
    editingId = null;
  }
  function editTitle(id) {
    closeMenu(); cancelTitle();
    const widget = records.get(id), card = cards.get(id);
    if (!widget || !card) return;
    editingId = id; card.classList.add('bento-editing-title'); card.classList.remove('bento-title-hidden');
    card.querySelector('.bento-title-slot').innerHTML = `<form class="bento-title-form" data-bento-title-form="${escape(id)}"><input type="text" name="title" value="${escape(widget.title)}" placeholder="Title" aria-label="Widget title" autocomplete="off"><button type="submit" class="bento-title-save" aria-label="Save title" title="Save title">${icon('check', 13)}</button><button type="button" data-bento-action="cancel-title" aria-label="Cancel title edit" title="Cancel">${icon('close', 13)}</button></form>`;
    const input = card.querySelector('.bento-title-form input'); input.focus(); input.select();
  }
  function point(clientX, clientY) {
    const bounds = surface.getBoundingClientRect();
    return { x: (clientX - bounds.left) / ((bounds.width + GRID_GAP) / GRID_COLUMNS), y: (clientY - bounds.top) / ROW_STEP };
  }
  function showGhost(widget, label) {
    ghost.hidden = false; applyPosition(ghost, widget); ghost.querySelector('span').textContent = label;
  }
  function releaseCapture(operation) {
    try { if (operation?.target?.hasPointerCapture?.(operation.pointer)) operation.target.releasePointerCapture(operation.pointer); } catch { /* The original control can be removed by a canonical rerender. */ }
  }
  function clearGesture(restore = true) {
    cancelAnimationFrame(autoScrollFrame); autoScrollFrame = 0;
    releaseCapture(gesture);
    for (const card of cards.values()) card.classList.remove('bento-moving', 'bento-resizing');
    root.classList.remove('bento-is-dragging');
    ghost.hidden = true; ghost.classList.remove('bento-ghost-invalid');
    gesture = null;
    if (restore && alive) applyLayout(layout);
  }
  function calculateGesture() {
    if (!gesture || !gesture.active) return;
    const current = point(gesture.clientX, gesture.clientY);
    const dx = Math.round(current.x - gesture.origin.x), dy = Math.round(current.y - gesture.origin.y);
    const base = gesture.widget;
    const changed = gesture.mode === 'resize'
      ? { ...base, w: clamp(base.w + dx, 2, GRID_COLUMNS - base.x), h: clamp(base.h + dy, 2, GRID_MAX_HEIGHT) }
      : { ...base, x: clamp(base.x + dx, 0, GRID_COLUMNS - base.w), y: clamp(base.y + dy, 0, GRID_MAX_Y) };
    try {
      const next = resolveLayout(layout.map(widget => widget.id === base.id ? changed : widget), base.id);
      gesture.invalid = false; gesture.preview = next;
      ghost.classList.remove('bento-ghost-invalid'); applyLayout(next);
      showGhost(changed, `${changed.w} × ${changed.h} · column ${changed.x + 1}, row ${changed.y + 1}`);
    } catch (error) {
      gesture.invalid = error; gesture.preview = layout;
      applyLayout(layout); ghost.classList.add('bento-ghost-invalid');
      showGhost(changed, 'No room here · choose another position');
    }
  }
  function autoScroll() {
    if (!alive || !gesture?.active) return;
    const bounds = scroller.getBoundingClientRect();
    let amount = 0;
    if (gesture.clientY < bounds.top + 44) amount = -Math.min(18, Math.max(3, (bounds.top + 44 - gesture.clientY) / 3));
    else if (gesture.clientY > bounds.bottom - 44) amount = Math.min(18, Math.max(3, (gesture.clientY - bounds.bottom + 44) / 3));
    let sideways = 0;
    if (gesture.clientX < bounds.left + 32) sideways = -12;
    else if (gesture.clientX > bounds.right - 32) sideways = 12;
    if (amount || sideways) { scroller.scrollTop += amount; scroller.scrollLeft += sideways; calculateGesture(); }
    autoScrollFrame = requestAnimationFrame(autoScroll);
  }
  function appendWidget(type, position = null) {
    if (!alive || typeof type !== 'string' || !type.trim()) return;
    try {
      if (layout.length >= GRID_MAX_WIDGETS) throw new RangeError('A canvas can contain at most 80 widgets. Remove one before adding another.');
      const created = ctx.createWidget(type.trim(), position || {});
      if (!created || typeof created !== 'object') throw new Error('Unknown widget type');
      const widget = normalizeLayout([created])[0];
      if (!position) Object.assign(widget, findAvailablePosition(layout, widget));
      const next = resolveLayout([...layout, widget], widget.id);
      pendingFocus = { id: widget.id, mode: 'move' }; pendingReveal = widget.id;
      commit(next, `Add ${widgetName(widget)}`);
    } catch (error) {
      ctx.notify?.(error?.message || 'This widget could not be added.');
    }
  }

  on(root, 'click', event => {
    if (performance.now() < suppressClickUntil) { event.preventDefault(); return; }
    const control = event.target.closest('[data-bento-action]');
    if (!control) { if (!event.target.closest('.bento-widget-menu')) closeMenu(); return; }
    const id = control.dataset.bentoWidget, widget = records.get(id);
    switch (control.dataset.bentoAction) {
      case 'menu': showMenu(id); break;
      case 'edit-title': editTitle(id); break;
      case 'cancel-title': cancelTitle(); break;
      case 'clear-title': closeMenu(); patchWidget(id, { title: '' }, 'Remove widget title text'); break;
      case 'toggle-title': closeMenu(); patchWidget(id, { showTitle: !widget.showTitle }, `${widget.showTitle ? 'Hide' : 'Show'} widget title`); break;
      case 'delete': deleteWidget(id); break;
    }
  });
  on(root, 'submit', event => {
    const form = event.target.closest('[data-bento-title-form]');
    if (!form) return;
    event.preventDefault();
    const id = form.dataset.bentoTitleForm, input = form.querySelector('input');
    pendingFocus = { id, mode: 'move' };
    patchWidget(id, { title: input.value, showTitle: true }, 'Edit widget title');
  });
  on(root, 'keydown', event => {
    if (event.key === 'Escape') {
      if (editingId) { event.preventDefault(); const id = editingId; cancelTitle(); cards.get(id)?.querySelector('.bento-drag-handle')?.focus(); }
      if (menuId) { const id = menuId; closeMenu(); cards.get(id)?.querySelector('.bento-menu-toggle')?.focus(); }
      if (gesture) { event.preventDefault(); clearGesture(); }
      return;
    }
    const control = event.target.closest('[data-bento-handle]');
    if (!control || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const widget = records.get(control.dataset.bentoWidget);
    if (!widget) return;
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    const resize = control.dataset.bentoHandle === 'resize' || event.shiftKey;
    const changed = resize ? { ...widget, w: clamp(widget.w + dx, 2, GRID_COLUMNS - widget.x), h: clamp(widget.h + dy, 2, GRID_MAX_HEIGHT) } : { ...widget, x: clamp(widget.x + dx, 0, GRID_COLUMNS - widget.w), y: clamp(widget.y + dy, 0, GRID_MAX_Y) };
    if (changed.x === widget.x && changed.y === widget.y && changed.w === widget.w && changed.h === widget.h) return;
    pendingFocus = { id: widget.id, mode: control.dataset.bentoHandle };
    resolveAndCommit(layout.map(item => item.id === widget.id ? changed : item), widget.id, `${resize ? 'Resize' : 'Move'} ${widgetName(widget)}`);
  });
  on(root, 'pointerdown', event => {
    if (event.button !== 0 || editingId) return;
    const handle = event.target.closest('[data-bento-handle]');
    const header = event.target.closest('[data-bento-move]');
    if (!handle && (!header || event.target.closest('button,input,textarea,form,a'))) return;
    const id = handle?.dataset.bentoWidget || header.dataset.bentoMove, widget = records.get(id);
    if (!widget) return;
    closeMenu();
    const target = handle || header;
    const mode = handle?.dataset.bentoHandle || 'move';
    gesture = { widget, mode, pointer: event.pointerId, target, origin: point(event.clientX, event.clientY), startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, active: false, preview: layout };
    if (handle) handle.focus({ preventScroll: true });
    event.preventDefault();
    try { target.setPointerCapture(event.pointerId); } catch { /* Window listeners also track the gesture. */ }
  });
  on(window, 'pointermove', event => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    gesture.clientX = event.clientX; gesture.clientY = event.clientY;
    if (!gesture.active && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 4) return;
    event.preventDefault();
    if (!gesture.active) {
      gesture.active = true;
      cards.get(gesture.widget.id).classList.add(gesture.mode === 'resize' ? 'bento-resizing' : 'bento-moving');
      root.classList.add('bento-is-dragging');
      autoScrollFrame = requestAnimationFrame(autoScroll);
    }
    calculateGesture();
  }, { passive: false });
  on(window, 'pointerup', event => {
    if (!gesture || event.pointerId !== gesture.pointer) return;
    const operation = gesture;
    if (operation.active) suppressClickUntil = performance.now() + 400;
    clearGesture(false);
    const original = operation.widget, changed = operation.preview.find(item => item.id === original.id);
    const hasChanged = changed && ['x', 'y', 'w', 'h'].some(key => changed[key] !== original[key]);
    if (operation.invalid) { applyLayout(layout); ctx.notify?.(operation.invalid.message); }
    else if (operation.active && hasChanged) commit(operation.preview, `${operation.mode === 'resize' ? 'Resize' : 'Move'} ${widgetName(original)}`);
    else applyLayout(layout);
  });
  on(window, 'pointercancel', () => clearGesture());
  on(window, 'blur', () => clearGesture());
  on(window, 'resize', () => { if (gesture?.active) calculateGesture(); else applyLayout(layout); });
  function clearExternalPreview() {
    ghost.hidden = true; ghost.classList.remove('bento-ghost-invalid');
    root.classList.remove('bento-external-drag');
    if (alive && !gesture) applyLayout(layout);
  }
  function insideCanvas(clientX, clientY) {
    const bounds = scroller.getBoundingClientRect();
    return clientX >= bounds.left && clientX <= bounds.right && clientY >= bounds.top && clientY <= bounds.bottom;
  }
  function previewExternal(type, clientX, clientY) {
    if (!insideCanvas(clientX, clientY)) { clearExternalPreview(); return null; }
    const location = point(clientX, clientY);
    let dimensions = { id: '__omni_drop_preview__', type: 'text', title: '', text: '', w: 4, h: 4 };
    if (type) {
      if (externalPreview?.type !== type) {
        try { externalPreview = { type, widget: normalizeLayout([ctx.createWidget(type, {})])[0] }; }
        catch (error) { clearExternalPreview(); return null; }
      }
      if (externalPreview?.widget) dimensions = externalPreview.widget;
    }
    const candidate = { ...dimensions, x: clamp(Math.round(location.x), 0, GRID_COLUMNS - dimensions.w), y: clamp(Math.round(location.y), 0, GRID_MAX_Y) };
    root.classList.add('bento-external-drag');
    try {
      if (layout.length >= GRID_MAX_WIDGETS) throw new RangeError('This canvas has 80 widgets.');
      const next = resolveLayout([...layout, candidate], candidate.id);
      ghost.classList.remove('bento-ghost-invalid'); applyLayout(next);
      showGhost(candidate, type ? `${candidate.w} × ${candidate.h} · drop to add` : 'Drop widget here');
      return { position: { x: candidate.x, y: candidate.y }, valid: true };
    } catch (error) {
      applyLayout(layout); ghost.classList.add('bento-ghost-invalid');
      showGhost(candidate, layout.length >= GRID_MAX_WIDGETS ? '80-widget limit reached' : 'No room here · choose another position');
      return { position: { x: candidate.x, y: candidate.y }, valid: false, error };
    }
  }
  function externalAutoScroll() {
    if (!alive || !pointerLibraryDrag) return;
    const { clientX, clientY, type } = pointerLibraryDrag;
    if (insideCanvas(clientX, clientY)) {
      const bounds = scroller.getBoundingClientRect();
      const vertical = clientY < bounds.top + 36 ? -12 : clientY > bounds.bottom - 36 ? 12 : 0;
      const horizontal = clientX < bounds.left + 32 ? -12 : clientX > bounds.right - 32 ? 12 : 0;
      if (vertical || horizontal) {
        scroller.scrollTop += vertical; scroller.scrollLeft += horizontal;
        previewExternal(type, clientX, clientY);
      }
    }
    externalScrollFrame = requestAnimationFrame(externalAutoScroll);
  }
  function finishLibraryDrag() {
    cancelAnimationFrame(externalScrollFrame); externalScrollFrame = 0;
    pointerLibraryDrag = null; externalPreview = null;
    clearExternalPreview();
  }
  on(root, 'dragover', event => {
    if (!externalDrag(event.dataTransfer) || gesture || pointerLibraryDrag) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
    previewExternal(payloadType(event.dataTransfer), event.clientX, event.clientY);
  });
  on(root, 'dragleave', event => {
    if (event.relatedTarget && root.contains(event.relatedTarget)) return;
    if (!pointerLibraryDrag) clearExternalPreview();
  });
  on(root, 'drop', event => {
    const type = payloadType(event.dataTransfer);
    if (externalDrag(event.dataTransfer)) event.preventDefault();
    const preview = type ? previewExternal(type, event.clientX, event.clientY) : null;
    clearExternalPreview(); externalPreview = null;
    if (preview?.valid) appendWidget(type, preview.position);
    else if (preview?.error) ctx.notify?.(preview.error.message);
  });
  on(window, 'dragend', () => { if (!pointerLibraryDrag) { clearExternalPreview(); externalPreview = null; } });
  on(window, 'omni:widget-drag', event => {
    const detail = event.detail;
    if (!detail || typeof detail.type !== 'string' || gesture) return;
    if (detail.phase === 'cancel') { finishLibraryDrag(); return; }
    if (!Number.isFinite(detail.clientX) || !Number.isFinite(detail.clientY)) return;
    if (detail.phase === 'start' || detail.phase === 'move') {
      pointerLibraryDrag = { type: detail.type, clientX: detail.clientX, clientY: detail.clientY };
      previewExternal(detail.type, detail.clientX, detail.clientY);
      if (!externalScrollFrame) externalScrollFrame = requestAnimationFrame(externalAutoScroll);
    } else if (detail.phase === 'end') {
      const preview = previewExternal(detail.type, detail.clientX, detail.clientY);
      finishLibraryDrag();
      if (preview?.valid) appendWidget(detail.type, preview.position);
      else if (preview?.error) ctx.notify?.(preview.error.message);
    }
  });
  on(window, 'blur', finishLibraryDrag);
  on(window, 'omni:add-widget', event => appendWidget(event.detail?.type));
  on(document, 'pointerdown', event => { if (menuId && !root.contains(event.target)) closeMenu(); });

  if (pendingReveal && cards.has(pendingReveal)) {
    const widget = records.get(pendingReveal), top = widget.y * ROW_STEP, bottom = (widget.y + widget.h) * ROW_STEP;
    if (top < scroller.scrollTop) scroller.scrollTop = top;
    else if (bottom > scroller.scrollTop + scroller.clientHeight - 30) scroller.scrollTop = Math.max(0, bottom - scroller.clientHeight + 30);
    pendingReveal = null;
  }
  if (pendingFocus && cards.has(pendingFocus.id)) {
    cards.get(pendingFocus.id).querySelector(`[data-bento-handle="${pendingFocus.mode}"]`)?.focus({ preventScroll: true });
    pendingFocus = null;
  }
  return () => {
    retainedScroll = scroller.scrollTop; retainedScrollLeft = scroller.scrollLeft;
    alive = false; clearGesture(false); finishLibraryDrag(); controller.abort();
    for (const cleanup of rendererCleanups.values()) { try { cleanup(); } catch { /* Other widget cleanups must still run. */ } }
  };
}
