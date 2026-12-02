import { icon, escape, avatar, statusLabel } from './ui.js';

const DAY = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS_COLORS = { backlog: '#9aa4af', progress: '#378567', review: '#af925f', done: '#91b7a1' };
let calendarState = { anchor: null, mode: 'month', scrollTop: 0 };
let ganttState = { scale: 'week', scrollLeft: null, scrollTop: 0, rangeStart: null, rangeEnd: null, pendingFocus: null };

// All planning dates are calendar days in UTC. No local-midnight or DST arithmetic.
function parseDay(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.floor(date.getTime() / DAY);
}
function isoDay(day) { return new Date(day * DAY).toISOString().slice(0, 10); }
function monday(day) { return day - ((new Date(day * DAY).getUTCDay() + 6) % 7); }
function monthStart(day) {
  const date = new Date(day * DAY);
  return parseDay(`${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`);
}
function shiftMonth(day, amount) {
  const date = new Date(day * DAY);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  return Math.floor(date.getTime() / DAY);
}
function displayDay(day, options = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(new Date(day * DAY));
}
function spanOf(task, fallback) {
  const start = parseDay(task.start), due = parseDay(task.due);
  const first = start ?? due ?? fallback;
  return { start: first, due: Math.max(first, due ?? start ?? fallback), unscheduled: start === null && due === null };
}
function shiftedDates(task, delta, today) {
  const span = spanOf(task, today);
  return { start: isoDay(span.start + delta), due: isoDay(span.due + delta) };
}
export const plannerDateMath = { parseDay, isoDay, monday, monthStart, shiftMonth, spanOf, shiftedDates };

function toolbarButton(action, label, iconName, cls = '') {
  return `<button type="button" class="plan-toolbar-button ${cls}" data-plan-action="${action}"${iconName ? ` aria-label="${escape(label)}" title="${escape(label)}"` : ''}>${iconName ? icon(iconName, 16) : escape(label)}</button>`;
}
function memberFor(task, ctx) { return (ctx.members || []).find(member => member.id === task.assignee); }
function taskColor(task, ctx) { return (ctx.projects || []).find(project => project.id === task.project)?.color || STATUS_COLORS[task.status] || '#378567'; }
function taskLabel(task) { return task.title || 'Untitled task'; }
function installEvents(root) {
  const controller = new AbortController();
  return {
    on(target, event, listener, options = {}) { target.addEventListener(event, listener, { ...options, signal: controller.signal }); },
    cleanup() { controller.abort(); },
  };
}

export function renderCalendar(host, ctx) {
  const today = parseDay(ctx.today) ?? parseDay('2026-12-02');
  if (calendarState.anchor === null) calendarState.anchor = today;
  const root = document.createElement('section');
  root.className = 'plan-calendar-view';
  root.setAttribute('aria-label', 'Task calendar');
  host.replaceChildren(root);
  const events = installEvents(root);
  let drag = null, suppressClickUntil = 0, frame = 0, dayPanelOrigin = null;
  const taskById = new Map(ctx.tasks.map(task => [task.id, task]));
  const scheduled = ctx.tasks.filter(task => !spanOf(task, today).unscheduled);
  const unscheduled = ctx.tasks.length - scheduled.length;
  const tasksOn = day => scheduled.filter(task => { const span = spanOf(task, today); return day >= span.start && day <= span.due; });

  function calendarRange() {
    const first = calendarState.mode === 'week' ? monday(calendarState.anchor) : monday(monthStart(calendarState.anchor));
    const end = calendarState.mode === 'week' ? first + 7 : monday(shiftMonth(calendarState.anchor, 1) - 1) + 7;
    return { first, end, weeks: (end - first) / 7 };
  }
  function title() {
    if (calendarState.mode === 'month') return displayDay(calendarState.anchor, { month: 'long', year: 'numeric' });
    const first = monday(calendarState.anchor), last = first + 6;
    return `${displayDay(first)} – ${displayDay(last, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  }
  function chip(task, day, inPanel = false) {
    const span = spanOf(task, today), member = memberFor(task, ctx);
    return `<button type="button" class="plan-calendar-task ${span.start < day ? 'plan-task-continues' : ''} ${task.status === 'done' ? 'plan-task-done' : ''} ${inPanel ? 'plan-calendar-panel-task' : ''}" data-plan-task="${escape(task.id)}" data-plan-day="${day}" data-plan-action="open-task" style="--plan-task-color:${escape(taskColor(task, ctx))}" title="${escape(taskLabel(task))} · ${displayDay(span.start)} – ${displayDay(span.due)}" aria-label="${escape(taskLabel(task))}, ${escape(statusLabel(task.status))}, ${displayDay(span.start)} to ${displayDay(span.due)}. Open to edit dates."><i class="plan-task-dot"></i><span class="plan-task-title">${escape(taskLabel(task))}</span>${inPanel && member ? avatar(member, ctx.members, 'sm') : ''}</button>`;
  }
  function paint() {
    const oldScroll = root.querySelector('.plan-calendar-scroll');
    if (oldScroll) calendarState.scrollTop = oldScroll.scrollTop;
    const { first, end, weeks } = calendarRange();
    const currentMonth = new Date(calendarState.anchor * DAY).getUTCMonth();
    root.innerHTML = `<div class="plan-toolbar"><div class="plan-toolbar-left"><h2>${escape(title())}</h2><div class="plan-pager">${toolbarButton('previous', 'Previous ' + calendarState.mode, 'arrowLeft')}${toolbarButton('next', 'Next ' + calendarState.mode, 'arrowRight')}</div>${toolbarButton('today', 'Today')}</div><div class="plan-toolbar-right"><div class="plan-segments" aria-label="Calendar view"><button type="button" data-plan-action="mode-month" aria-pressed="${calendarState.mode === 'month'}">Month</button><button type="button" data-plan-action="mode-week" aria-pressed="${calendarState.mode === 'week'}">Week</button></div></div></div><div class="plan-calendar-weekdays">${WEEKDAYS.map(day => `<div>${day}</div>`).join('')}</div><div class="plan-calendar-scroll"><div class="plan-calendar-grid ${calendarState.mode === 'week' ? 'plan-calendar-week' : ''}" style="--plan-weeks:${weeks}">${Array.from({ length: end - first }, (_, index) => {
      const day = first + index, date = new Date(day * DAY), tasks = tasksOn(day), outside = date.getUTCMonth() !== currentMonth;
      const limit = calendarState.mode === 'week' ? 20 : 2;
      return `<div class="plan-calendar-day ${outside && calendarState.mode === 'month' ? 'plan-outside-month' : ''} ${day === today ? 'plan-is-today' : ''} ${index % 7 > 4 ? 'plan-weekend' : ''}" data-plan-date="${day}"><div class="plan-calendar-day-head"><button type="button" class="plan-day-number" data-plan-action="new-on-day" data-plan-day="${day}" aria-label="Create task on ${displayDay(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}"${day === today ? ' aria-current="date"' : ''}>${date.getUTCDate() === 1 ? displayDay(day) : date.getUTCDate()}</button><button type="button" class="plan-day-add" data-plan-action="new-on-day" data-plan-day="${day}" aria-label="Add task on ${displayDay(day)}">${icon('plus', 13)}</button></div><div class="plan-calendar-day-tasks">${tasks.slice(0, limit).map(task => chip(task, day)).join('')}${tasks.length > limit ? `<button type="button" class="plan-calendar-more" data-plan-action="day-details" data-plan-day="${day}">+${tasks.length - limit} more</button>` : ''}</div></div>`;
    }).join('')}</div></div><div class="plan-view-footer"><span>${ctx.tasks.length} ${ctx.tasks.length === 1 ? 'task' : 'tasks'}${unscheduled ? ` · ${unscheduled} without dates` : ''}</span><span>Drag to reschedule · open a task to edit dates</span></div><div class="plan-calendar-overlay-slot"></div><div class="plan-sr-only" aria-live="polite" data-plan-live></div>`;
    root.querySelector('.plan-calendar-scroll').scrollTop = calendarState.scrollTop;
  }
  function showDay(day) {
    dayPanelOrigin = day;
    const tasks = tasksOn(day), slot = root.querySelector('.plan-calendar-overlay-slot');
    slot.innerHTML = `<div class="plan-calendar-overlay" data-plan-action="close-day"><section class="plan-day-panel" role="dialog" aria-modal="true" aria-label="Tasks on ${displayDay(day)}"><div class="plan-day-panel-head"><div><span class="plan-overline">${displayDay(day, { weekday: 'long' })}</span><h3>${displayDay(day, { month: 'long', day: 'numeric', year: 'numeric' })}</h3></div>${toolbarButton('close-day', 'Close day details', 'close')}</div><div class="plan-day-panel-list">${tasks.length ? tasks.map(task => chip(task, day, true)).join('') : '<p class="plan-empty-day">Nothing scheduled for this day.</p>'}</div><button type="button" class="plan-panel-add" data-plan-action="new-on-day" data-plan-day="${day}">${icon('plus', 16)} Add task</button></section></div>`;
    slot.querySelector('button')?.focus();
  }
  function closeDay() {
    const slot = root.querySelector('.plan-calendar-overlay-slot');
    if (slot) slot.innerHTML = '';
    if (dayPanelOrigin !== null) root.querySelector(`[data-plan-action="day-details"][data-plan-day="${dayPanelOrigin}"]`)?.focus();
    dayPanelOrigin = null;
  }
  function clearDrag() {
    root.querySelectorAll('.plan-drop-target').forEach(cell => cell.classList.remove('plan-drop-target'));
    root.querySelector('.plan-drag-ghost')?.remove();
    root.querySelectorAll('.plan-calendar-dragging').forEach(chip => chip.classList.remove('plan-calendar-dragging'));
    drag = null;
  }
  events.on(root, 'click', event => {
    if (performance.now() < suppressClickUntil) { event.preventDefault(); return; }
    const control = event.target.closest('[data-plan-action]');
    if (!control) {
      const cell = event.target.closest('[data-plan-date]');
      if (cell && !event.target.closest('.plan-calendar-day-tasks')) ctx.newTask({ start: isoDay(+cell.dataset.planDate), due: isoDay(+cell.dataset.planDate) });
      return;
    }
    const action = control.dataset.planAction;
    if (action === 'open-task') return ctx.openTask(control.dataset.planTask);
    if (action === 'new-on-day') return ctx.newTask({ start: isoDay(+control.dataset.planDay), due: isoDay(+control.dataset.planDay) });
    if (action === 'day-details') return showDay(+control.dataset.planDay);
    if (action === 'close-day') { if (event.target.closest('.plan-day-panel') && control.classList.contains('plan-calendar-overlay')) return; closeDay(); return; }
    if (action === 'previous' || action === 'next') {
      const amount = action === 'next' ? 1 : -1;
      calendarState.anchor = calendarState.mode === 'week' ? calendarState.anchor + amount * 7 : shiftMonth(calendarState.anchor, amount);
    } else if (action === 'today') calendarState.anchor = today;
    else if (action === 'mode-month' || action === 'mode-week') calendarState.mode = action.slice(5);
    else return;
    paint();
  });
  events.on(root, 'keydown', event => {
    if (event.key === 'Escape') { closeDay(); clearDrag(); return; }
    const panel = root.querySelector('.plan-day-panel');
    if (panel && event.key === 'Tab') {
      const controls = Array.from(panel.querySelectorAll('button, [tabindex="0"]'));
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  events.on(root, 'pointerdown', event => {
    if (event.button !== 0) return;
    const chip = event.target.closest('.plan-calendar-task');
    if (!chip || chip.closest('.plan-day-panel')) return;
    const task = taskById.get(chip.dataset.planTask);
    if (!task) return;
    drag = { pointer: event.pointerId, task, chip, fromDay: +chip.dataset.planDay, targetDay: +chip.dataset.planDay, x: event.clientX, y: event.clientY, moved: false };
  });
  events.on(window, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    event.preventDefault();
    if (!drag.moved) {
      drag.moved = true;
      drag.chip.classList.add('plan-calendar-dragging');
      const ghost = document.createElement('div'); ghost.className = 'plan-drag-ghost'; root.append(ghost);
    }
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-plan-date]');
    root.querySelectorAll('.plan-drop-target').forEach(cell => cell.classList.remove('plan-drop-target'));
    drag.valid = !!target && root.contains(target);
    if (drag.valid) { drag.targetDay = +target.dataset.planDate; target.classList.add('plan-drop-target'); }
    const ghost = root.querySelector('.plan-drag-ghost');
    if (ghost) { ghost.textContent = `${taskLabel(drag.task)} · ${displayDay(drag.targetDay)}`; ghost.style.left = `${event.clientX + 12}px`; ghost.style.top = `${event.clientY + 12}px`; }
  }, { passive: false });
  events.on(window, 'pointerup', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const operation = drag;
    if (operation.moved) suppressClickUntil = performance.now() + 450;
    clearDrag();
    if (!operation.moved || !operation.valid || operation.targetDay === operation.fromDay) return;
    const patch = shiftedDates(operation.task, operation.targetDay - operation.fromDay, today);
    ctx.updateTask(operation.task.id, patch);
    ctx.notify(`${taskLabel(operation.task)} moved to ${displayDay(parseDay(patch.start))}.`);
  });
  events.on(window, 'pointercancel', clearDrag);
  paint();
  return () => {
    calendarState.scrollTop = root.querySelector('.plan-calendar-scroll')?.scrollTop || 0;
    cancelAnimationFrame(frame);
    clearDrag(); events.cleanup();
  };
}

export function renderGantt(host, ctx) {
  const today = parseDay(ctx.today) ?? parseDay('2026-12-02');
  const root = document.createElement('section');
  root.className = 'plan-gantt-view'; root.setAttribute('aria-label', 'Task timeline');
  host.replaceChildren(root);
  const events = installEvents(root);
  let drag = null, suppressClickUntil = 0, frame = 0, scrollElement;
  const tasks = [...ctx.tasks].sort((a, b) => spanOf(a, today).start - spanOf(b, today).start || taskLabel(a).localeCompare(taskLabel(b)));
  const byId = new Map(tasks.map(task => [task.id, task]));
  const labelWidth = 244;
  function dayWidth() { return ganttState.scale === 'week' ? 38 : 25; }
  function updateRange() {
    const starts = tasks.map(task => spanOf(task, today).start), dues = tasks.map(task => spanOf(task, today).due);
    const first = monday(Math.min(today, ...starts) - 3);
    const last = Math.max(today + 28, ...dues) + 8;
    if (ganttState.rangeStart === null) ganttState.rangeStart = first;
    else if (first < ganttState.rangeStart) {
      if (ganttState.scrollLeft !== null) ganttState.scrollLeft += (ganttState.rangeStart - first) * dayWidth();
      ganttState.rangeStart = first;
    }
    ganttState.rangeEnd = Math.max(ganttState.rangeEnd ?? last, last);
  }
  function retainScroll() {
    if (!scrollElement) return;
    ganttState.scrollLeft = scrollElement.scrollLeft;
    ganttState.scrollTop = scrollElement.scrollTop;
  }
  function centerToday() {
    if (!scrollElement) return;
    scrollElement.scrollLeft = Math.max(0, (today - ganttState.rangeStart + .5) * dayWidth() - (scrollElement.clientWidth - labelWidth) / 2);
    ganttState.scrollLeft = scrollElement.scrollLeft;
  }
  function paint(keep = true) {
    if (keep) retainScroll();
    updateRange();
    const width = dayWidth(), first = ganttState.rangeStart, last = ganttState.rangeEnd;
    const days = last - first + 1, timelineWidth = days * width;
    const months = [];
    let cursor = first;
    while (cursor <= last) {
      const end = Math.min(last + 1, shiftMonth(cursor, 1));
      months.push({ day: cursor, length: end - cursor }); cursor = end;
    }
    // Sparse day labels keep unusually long date ranges usable without thousands of DOM nodes.
    const tickStep = Math.max(1, Math.ceil(days / 370));
    root.innerHTML = `<div class="plan-toolbar"><div class="plan-toolbar-left"><h2>Project timeline</h2><span class="plan-toolbar-count">${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}</span>${toolbarButton('gantt-today', 'Today')}</div><div class="plan-toolbar-right"><div class="plan-segments" aria-label="Timeline zoom"><button type="button" data-plan-action="scale-week" aria-pressed="${ganttState.scale === 'week'}">Week</button><button type="button" data-plan-action="scale-month" aria-pressed="${ganttState.scale === 'month'}">Month</button></div></div></div><div class="plan-gantt-scroll" tabindex="0" aria-label="Scrollable timeline"><div class="plan-gantt-canvas" style="--plan-label-width:${labelWidth}px;--plan-day-width:${width}px;width:${labelWidth + timelineWidth}px"><div class="plan-gantt-header"><div class="plan-gantt-corner"><span>Task name</span><span>Assignee</span></div><div class="plan-gantt-dates" style="width:${timelineWidth}px"><div class="plan-gantt-months">${months.map(month => `<span style="width:${month.length * width}px">${displayDay(month.day, { month: 'long', year: 'numeric' })}</span>`).join('')}</div><div class="plan-gantt-day-labels">${Array.from({ length: Math.ceil(days / tickStep) }, (_, i) => { const day = first + i * tickStep, weekend = (new Date(day * DAY).getUTCDay() + 6) % 7 > 4; return `<span class="${day === today ? 'plan-today-label' : ''} ${weekend ? 'plan-weekend-label' : ''}" style="left:${i * tickStep * width}px;width:${tickStep * width}px" title="${displayDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}">${new Date(day * DAY).getUTCDate()}</span>`; }).join('')}</div></div></div><div class="plan-gantt-body">${tasks.map(task => {
      const span = spanOf(task, today), duration = span.due - span.start + 1, member = memberFor(task, ctx);
      return `<div class="plan-gantt-row ${ctx.selected.has(task.id) ? 'plan-gantt-row-selected' : ''}" data-plan-row="${escape(task.id)}"><div class="plan-gantt-label"><input type="checkbox" data-plan-select="${escape(task.id)}" aria-label="Select ${escape(taskLabel(task))}"${ctx.selected.has(task.id) ? ' checked' : ''}><i class="plan-gantt-status" style="background:${STATUS_COLORS[task.status] || '#9aa4af'}" title="${escape(statusLabel(task.status))}"></i><button type="button" data-plan-action="open-task" data-plan-task="${escape(task.id)}" title="${escape(taskLabel(task))}">${escape(taskLabel(task))}</button>${member ? avatar(member, ctx.members, 'sm') : '<span class="plan-unassigned" title="Unassigned">—</span>'}</div><div class="plan-gantt-track" style="width:${timelineWidth}px"><div class="plan-gantt-bar-wrap ${task.status === 'done' ? 'plan-gantt-done' : ''} ${span.unscheduled ? 'plan-gantt-unscheduled' : ''}" style="left:${(span.start - first) * width + 3}px;width:${Math.max(18, duration * width - 6)}px;--plan-task-color:${escape(taskColor(task, ctx))}" data-plan-bar="${escape(task.id)}"><button type="button" class="plan-gantt-bar" data-plan-action="open-task" data-plan-task="${escape(task.id)}" data-plan-drag="move" aria-label="${escape(taskLabel(task))}, ${displayDay(span.start)} to ${displayDay(span.due)}, ${duration} ${duration === 1 ? 'day' : 'days'}. Left or Right shifts dates. Shift plus Left or Right changes the end date." title="${escape(taskLabel(task))} · ${displayDay(span.start)} – ${displayDay(span.due)}"><span>${escape(taskLabel(task))}</span>${duration > 3 ? `<small>${duration}d</small>` : ''}</button><button type="button" class="plan-gantt-resize" data-plan-drag="resize" data-plan-task="${escape(task.id)}" aria-label="Resize end date for ${escape(taskLabel(task))}. Use Left or Right arrow." title="Drag to change end date"></button></div></div></div>`;
    }).join('')}${tasks.length ? '' : `<div class="plan-gantt-empty" style="width:calc(100vw - 510px);max-width:100%"><span>${icon('gantt', 30)}</span><h3>No tasks match this view</h3><p>Create a task or clear your filters to start planning.</p><button type="button" data-plan-action="new-task">${icon('plus', 15)} New task</button></div>`}</div><div class="plan-gantt-today-line" style="left:${labelWidth + (today - first + .5) * width}px"><span></span></div></div></div><div class="plan-view-footer"><span>${displayDay(first)} – ${displayDay(last, { month: 'short', day: 'numeric', year: 'numeric' })}</span><span>Drag to move · drag end to resize · ← / → to shift dates</span></div><div class="plan-gantt-feedback" aria-live="polite"></div>`;
    scrollElement = root.querySelector('.plan-gantt-scroll');
    scrollElement.scrollTop = ganttState.scrollTop;
    if (ganttState.scrollLeft !== null) scrollElement.scrollLeft = ganttState.scrollLeft;
    else { cancelAnimationFrame(frame); frame = requestAnimationFrame(centerToday); }
    if (ganttState.pendingFocus) {
      const pending = ganttState.pendingFocus;
      ganttState.pendingFocus = null;
      const target = Array.from(root.querySelectorAll('[data-plan-drag]')).find(control => control.dataset.planTask === pending.id && control.dataset.planDrag === pending.mode);
      target?.focus({ preventScroll: true });
    }
  }
  function clearDrag() {
    if (drag?.bar?.isConnected) { drag.bar.style.transform = ''; drag.bar.style.width = `${drag.initialWidth}px`; drag.bar.classList.remove('plan-gantt-bar-dragging'); }
    root.querySelector('.plan-gantt-feedback')?.classList.remove('plan-feedback-visible');
    drag = null;
  }
  function commit(task, delta, resize, keyboard = false, controlMode = 'move') {
    if (!delta) return;
    const span = spanOf(task, today);
    const patch = resize ? { due: isoDay(Math.max(span.start, span.due + delta)) } : shiftedDates(task, delta, today);
    if (resize && patch.due === task.due) return;
    if (keyboard) ganttState.pendingFocus = { id: task.id, mode: controlMode };
    ctx.updateTask(task.id, patch);
    ctx.notify(resize ? `${taskLabel(task)} now ends ${displayDay(parseDay(patch.due))}.` : `${taskLabel(task)} moved ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'day' : 'days'} ${delta > 0 ? 'later' : 'earlier'}.`);
  }
  events.on(root, 'click', event => {
    if (performance.now() < suppressClickUntil) { event.preventDefault(); return; }
    const control = event.target.closest('[data-plan-action]');
    if (!control) return;
    const action = control.dataset.planAction;
    if (action === 'open-task') ctx.openTask(control.dataset.planTask);
    else if (action === 'new-task') ctx.newTask();
    else if (action === 'gantt-today') centerToday();
    else if (action === 'scale-week' || action === 'scale-month') {
      const nextScale = action.slice(6);
      if (ganttState.scale === nextScale) return;
      retainScroll();
      const dayAtLeft = ganttState.scrollLeft / dayWidth();
      ganttState.scale = nextScale;
      ganttState.scrollLeft = dayAtLeft * dayWidth();
      paint(false);
    }
  });
  events.on(root, 'change', event => {
    if (event.target.matches('[data-plan-select]')) ctx.toggleSelect(event.target.dataset.planSelect, event.target.checked);
  });
  events.on(root, 'keydown', event => {
    if (event.key === 'Escape') { clearDrag(); return; }
    const control = event.target.closest('[data-plan-drag]');
    if (!control || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const task = byId.get(control.dataset.planTask);
    if (!task) return;
    const resize = control.dataset.planDrag === 'resize' || event.shiftKey;
    commit(task, event.key === 'ArrowRight' ? 1 : -1, resize, true, control.dataset.planDrag);
  });
  events.on(root, 'pointerdown', event => {
    if (event.button !== 0) return;
    const control = event.target.closest('[data-plan-drag]');
    if (!control) return;
    const task = byId.get(control.dataset.planTask), bar = control.closest('.plan-gantt-bar-wrap');
    if (!task || !bar) return;
    drag = { pointer: event.pointerId, task, bar, control, resize: control.dataset.planDrag === 'resize', x: event.clientX, scroll: scrollElement.scrollLeft, initialWidth: bar.getBoundingClientRect().width, delta: 0, moved: false };
  });
  events.on(window, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 5) return;
    event.preventDefault(); drag.moved = true;
    const bounds = scrollElement.getBoundingClientRect();
    if (event.clientX > bounds.right - 24) scrollElement.scrollLeft += 14;
    else if (event.clientX < bounds.left + labelWidth + 24 && scrollElement.scrollLeft > 0) scrollElement.scrollLeft -= 14;
    let delta = Math.round((event.clientX - drag.x + scrollElement.scrollLeft - drag.scroll) / dayWidth());
    const span = spanOf(drag.task, today);
    if (drag.resize) delta = Math.max(-(span.due - span.start), delta);
    drag.delta = delta; drag.bar.classList.add('plan-gantt-bar-dragging');
    if (drag.resize) drag.bar.style.width = `${Math.max(18, drag.initialWidth + delta * dayWidth())}px`;
    else drag.bar.style.transform = `translateX(${delta * dayWidth()}px)`;
    const feedback = root.querySelector('.plan-gantt-feedback');
    feedback.textContent = `${taskLabel(drag.task)} · ${displayDay(span.start + (drag.resize ? 0 : delta))} – ${displayDay(span.due + delta)}`;
    feedback.classList.add('plan-feedback-visible');
  }, { passive: false });
  events.on(window, 'pointerup', event => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const operation = drag;
    if (operation.moved) suppressClickUntil = performance.now() + 450;
    retainScroll(); clearDrag();
    if (operation.moved) commit(operation.task, operation.delta, operation.resize);
  });
  events.on(window, 'pointercancel', clearDrag);
  paint(false);
  return () => { retainScroll(); cancelAnimationFrame(frame); clearDrag(); events.cleanup(); };
}
