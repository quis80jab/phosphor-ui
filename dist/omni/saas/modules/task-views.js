import { icon, escape, avatar, formatDate, statusLabel } from './ui.js';

const STATUSES = ['backlog', 'progress', 'review', 'done'];
const PRIORITIES = ['urgent', 'high', 'medium', 'low'];
const PRIORITY_LABEL = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' };
// Only view preferences live here. Task and selection state always belongs to ctx.
let listSort = { key: '', direction: 1 };

const safe = value => escape(String(value ?? ''));
const memberFor = (task, ctx) => ctx.members.find(member => member.id === task.assignee);
const projectFor = (task, ctx) => ctx.projects.find(project => project.id === task.project);
const isOverdue = (task, ctx) => Boolean(task.due && task.due < ctx.today && task.status !== 'done');
const taskTitle = task => task.title || 'Untitled task';
const priority = task => PRIORITY_LABEL[task.priority] ? task.priority : 'medium';
const checklist = task => Array.isArray(task.checklist) ? task.checklist : [];
const initials = (member, ctx) => member ? avatar(member, ctx.members, 'sm') : `<span class="task-unassigned-avatar" aria-label="Unassigned">${icon('users', 13)}</span>`;
const options = (values, current, label) => values.map(value => `<option value="${safe(value)}"${value === current ? ' selected' : ''}>${safe(label(value))}</option>`).join('');

function priorityBadge(task) {
  const key = priority(task);
  return `<span class="task-priority task-priority-${key}">${icon('flag', 11)}${PRIORITY_LABEL[key]}</span>`;
}
function dueLabel(task, ctx) {
  const overdue = isOverdue(task, ctx);
  return `<span class="task-due${overdue ? ' task-overdue' : ''}" title="${overdue ? 'Overdue · ' : ''}${task.due ? 'Due ' + safe(formatDate(task.due)) : 'No due date'}">${icon('calendar', 12)}${task.due ? safe(formatDate(task.due)) : 'No date'}</span>`;
}
function selectionBox(task, ctx, className = '') {
  return `<label class="task-select-label ${className}"><input type="checkbox" data-select-task="${safe(task.id)}" aria-label="Select ${safe(taskTitle(task))}"${ctx.selected.has(task.id) ? ' checked' : ''}><span class="task-check-box" aria-hidden="true">${icon('check', 10)}</span></label>`;
}
function card(task, ctx) {
  const member = memberFor(task, ctx), project = projectFor(task, ctx);
  const checks = checklist(task), checked = checks.filter(check => check.done).length;
  const tags = Array.isArray(task.tags) ? task.tags : [];
  return `<article class="task-card${ctx.selected.has(task.id) ? ' task-card-selected' : ''}${task.status === 'done' ? ' task-card-done' : ''}" data-task-id="${safe(task.id)}" draggable="true" aria-label="${safe(taskTitle(task))}">
    <div class="task-card-top">
      ${selectionBox(task, ctx, 'task-card-selection')}
      <span class="task-project-label">${safe(project?.name || 'Workspace')}</span>
      ${priorityBadge(task)}
      <span class="task-pointer-grip" aria-hidden="true" title="Drag task to another column">${icon('more', 12)}</span>
    </div>
    <button type="button" class="task-card-title" data-open-task="${safe(task.id)}">${safe(taskTitle(task))}</button>
    ${tags.length ? `<div class="task-tags">${tags.slice(0, 2).map(tag => `<span class="task-tag">${safe(tag)}</span>`).join('')}${tags.length > 2 ? `<span class="task-tag task-tag-overflow" title="${safe(tags.slice(2).join(', '))}">+${tags.length - 2}</span>` : ''}</div>` : ''}
    ${checks.length ? `<div class="task-card-progress"><span>${icon('checkCircle', 12)}${checked}/${checks.length}</span><span class="task-progress-track" role="progressbar" aria-label="Checklist completion" aria-valuenow="${checked}" aria-valuemin="0" aria-valuemax="${checks.length}"><i style="width:${Math.round(checked / checks.length * 100)}%"></i></span></div>` : ''}
    <div class="task-card-footer">${dueLabel(task, ctx)}<span class="task-card-avatar" title="${safe(member?.name || 'Unassigned')}">${initials(member, ctx)}</span><label class="task-move-control" title="Move task to another status">${icon('chevronDown', 13)}<select data-task-field="status" data-task-id="${safe(task.id)}" aria-label="Move ${safe(taskTitle(task))} to status">${options(STATUSES, task.status, statusLabel)}</select></label></div>
  </article>`;
}
function emptyColumn(status) {
  return `<div class="task-column-empty"><span>${icon(status === 'done' ? 'checkCircle' : 'inbox', 21)}</span><strong>${status === 'done' ? 'Ready for a win' : 'A little room to work'}</strong><small>Drop a task here or create one.</small></div>`;
}
function delegatedEvents(root, ctx, signal) {
  root.addEventListener('click', event => {
    const target = event.target.closest('[data-open-task], [data-new-status]');
    if (!target || !root.contains(target)) return;
    if (target.hasAttribute('data-open-task')) ctx.openTask(target.dataset.openTask);
    if (target.hasAttribute('data-new-status')) ctx.newTask({ status: target.dataset.newStatus });
  }, { signal });
  root.addEventListener('change', event => {
    const target = event.target;
    if (target.matches('[data-select-task]')) {
      ctx.toggleSelect(target.dataset.selectTask, target.checked);
      return;
    }
    if (target.matches('[data-task-field]')) {
      const id = target.dataset.taskId, field = target.dataset.taskField;
      const task = ctx.allTasks.find(item => item.id === id);
      if (!task) return;
      const value = target.value;
      if (field === 'status' && !STATUSES.includes(value)) return;
      if (field === 'priority' && !PRIORITIES.includes(value)) return;
      if (field === 'assignee' && value && !ctx.members.some(member => member.id === value)) return;
      if (field === 'due') {
        target.setCustomValidity('');
        if (value && task.start && value < task.start) {
          target.setCustomValidity('The due date must be on or after the start date.');
          target.reportValidity();
          target.value = task.due || '';
          return;
        }
        if (!target.reportValidity()) return;
      }
      if (value === (task[field] || '')) return;
      ctx.updateTask(id, { [field]: value });
    }
  }, { signal });
  root.addEventListener('input', event => {
    if (event.target.matches('[data-task-field="due"]')) event.target.setCustomValidity('');
  }, { signal });
}

export function renderKanban(host, ctx) {
  const abort = new AbortController(), { signal } = abort;
  const root = document.createElement('section');
  root.className = 'task-board-scroll';
  root.setAttribute('aria-label', 'Task board');
  root.innerHTML = `<div class="task-board">${STATUSES.map(status => {
    const tasks = ctx.tasks.filter(task => task.status === status);
    return `<section class="task-column" data-drop-status="${status}" aria-label="${safe(statusLabel(status))} column">
      <header class="task-column-header"><span class="task-status-icon task-status-${status}" aria-hidden="true">${status === 'done' ? icon('check', 9) : ''}</span><h2>${safe(statusLabel(status))}</h2><span class="task-column-count">${tasks.length}</span><button type="button" class="task-column-add" data-new-status="${status}" aria-label="Add task to ${safe(statusLabel(status))}">${icon('plus', 15)}</button></header>
      <div class="task-column-body">${tasks.length ? tasks.map(task => card(task, ctx)).join('') : emptyColumn(status)}<button type="button" class="task-add-card" data-new-status="${status}">${icon('plus', 14)}Add task</button></div>
    </section>`;
  }).join('')}</div><div class="task-sr-only" aria-live="polite" data-board-live></div>`;
  host.replaceChildren(root);
  delegatedEvents(root, ctx, signal);

  let draggedId = null, suppressDrag = false, pointerDrag = null, suppressClickUntil = 0, scrollFrame = 0;
  function clearDropTargets() { root.querySelectorAll('.task-column-dragover').forEach(column => column.classList.remove('task-column-dragover')); }
  function stopDrag() {
    root.querySelectorAll('.task-card-dragging').forEach(item => item.classList.remove('task-card-dragging'));
    clearDropTargets(); draggedId = null;
  }
  function clearPointerDrag() {
    const operation = pointerDrag;
    pointerDrag = null;
    cancelAnimationFrame(scrollFrame); scrollFrame = 0;
    operation?.ghost?.remove();
    operation?.card?.classList.remove('task-card-dragging');
    if (operation?.card) operation.card.draggable = operation.wasDraggable;
    root.classList.remove('task-pointer-dragging');
    clearDropTargets();
    try { if (root.hasPointerCapture?.(operation?.pointerId)) root.releasePointerCapture(operation.pointerId); } catch { /* A canonical update may remove the root. */ }
  }
  function updatePointerTarget() {
    if (!pointerDrag?.active) return;
    const operation = pointerDrag;
    const column = document.elementFromPoint(operation.clientX, operation.clientY)?.closest('[data-drop-status]');
    const status = column && root.contains(column) ? column.dataset.dropStatus : null;
    clearDropTargets();
    if (status) column.classList.add('task-column-dragover');
    if (status !== operation.status) root.querySelector('[data-board-live]').textContent = status ? `Drop ${taskTitle(operation.task)} in ${statusLabel(status)}.` : 'Move over a status column, or press Escape to cancel.';
    operation.status = status;
    if (operation.ghost) {
      operation.ghost.style.left = `${operation.clientX + 14}px`;
      operation.ghost.style.top = `${operation.clientY + 14}px`;
      operation.ghost.querySelector('small').textContent = status ? `Move to ${statusLabel(status)}` : 'Drop into a column';
      operation.ghost.classList.toggle('task-pointer-valid', Boolean(status));
    }
  }
  function autoScrollPointer() {
    if (!pointerDrag?.active) return;
    const bounds = root.getBoundingClientRect();
    const { clientX, clientY } = pointerDrag;
    if (clientY >= bounds.top && clientY <= bounds.bottom) {
      if (clientX > bounds.right - 36) root.scrollLeft += 12;
      else if (clientX < bounds.left + 36) root.scrollLeft -= 12;
    }
    const column = document.elementFromPoint(clientX, clientY)?.closest('[data-drop-status]');
    const body = column && root.contains(column) ? column.querySelector('.task-column-body') : null;
    if (body) {
      const box = body.getBoundingClientRect();
      if (clientY > box.bottom - 35) body.scrollTop += 10;
      else if (clientY < box.top + 35) body.scrollTop -= 10;
    }
    updatePointerTarget();
    scrollFrame = requestAnimationFrame(autoScrollPointer);
  }
  root.addEventListener('click', event => {
    if (performance.now() < suppressClickUntil) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, { signal, capture: true });
  root.addEventListener('pointerdown', event => {
    suppressDrag = Boolean(event.target.closest('button, input, select, textarea, label, a, [contenteditable="true"]'));
    const card = event.target.closest('.task-card');
    if (!card || suppressDrag || pointerDrag || event.button !== 0 || event.isPrimary === false) return;
    const task = ctx.allTasks.find(item => item.id === card.dataset.taskId);
    if (!task) return;
    pointerDrag = { card, task, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, active: false, status: null, ghost: null, wasDraggable: card.draggable };
    // Disable native dragging for this pointer sequence before its drag threshold
    // can cancel Pointer Events. The native fallback is restored on completion.
    card.draggable = false;
    try { root.setPointerCapture(event.pointerId); } catch { /* Window listeners also track the pointer. */ }
  }, { signal });
  window.addEventListener('pointermove', event => {
    const operation = pointerDrag;
    if (!operation || event.pointerId !== operation.pointerId) return;
    operation.clientX = event.clientX; operation.clientY = event.clientY;
    if (!operation.active && Math.hypot(event.clientX - operation.startX, event.clientY - operation.startY) < 5) return;
    event.preventDefault();
    if (!operation.active) {
      operation.active = true;
      operation.card.classList.add('task-card-dragging'); root.classList.add('task-pointer-dragging');
      const ghost = document.createElement('div'); ghost.className = 'task-pointer-ghost'; ghost.setAttribute('aria-hidden', 'true');
      const title = document.createElement('strong'), hint = document.createElement('small');
      title.textContent = taskTitle(operation.task); hint.textContent = 'Drop into a column';
      ghost.append(title, hint); document.body.appendChild(ghost); operation.ghost = ghost;
      scrollFrame = requestAnimationFrame(autoScrollPointer);
    }
    updatePointerTarget();
  }, { signal, capture: true, passive: false });
  window.addEventListener('pointerup', event => {
    const operation = pointerDrag;
    if (!operation || event.pointerId !== operation.pointerId) return;
    if (operation.active) { operation.clientX = event.clientX; operation.clientY = event.clientY; updatePointerTarget(); suppressClickUntil = performance.now() + 400; }
    const status = operation.status;
    clearPointerDrag();
    if (!operation.active || !STATUSES.includes(status) || status === operation.task.status) return;
    try {
      const result = ctx.updateTask(operation.task.id, { status });
      if (result !== null) ctx.notify(`Moved “${taskTitle(operation.task)}” to ${statusLabel(status)}`);
    } catch (error) { ctx.notify(error?.message || 'The task could not be moved.'); }
  }, { signal, capture: true });
  window.addEventListener('pointercancel', event => { if (pointerDrag?.pointerId === event.pointerId) clearPointerDrag(); }, { signal, capture: true });
  root.addEventListener('lostpointercapture', event => { if (pointerDrag?.pointerId === event.pointerId) clearPointerDrag(); }, { signal });
  window.addEventListener('blur', clearPointerDrag, { signal });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && pointerDrag) { event.preventDefault(); event.stopPropagation(); clearPointerDrag(); root.querySelector('[data-board-live]').textContent = 'Task move cancelled.'; }
  }, { signal, capture: true });
  root.addEventListener('dragstart', event => {
    const element = event.target.closest('.task-card');
    if (pointerDrag || !element || suppressDrag || !event.dataTransfer) { event.preventDefault(); return; }
    draggedId = element.dataset.taskId;
    event.dataTransfer.setData('application/x-omni-task', draggedId);
    event.dataTransfer.setData('text/plain', draggedId);
    event.dataTransfer.effectAllowed = 'move';
    element.classList.add('task-card-dragging');
    root.querySelector('[data-board-live]').textContent = 'Task picked up. Drop it in a status column. The status menu also moves tasks using the keyboard.';
  }, { signal });
  root.addEventListener('dragover', event => {
    const column = event.target.closest('[data-drop-status]');
    if (!column || !draggedId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    clearDropTargets(); column.classList.add('task-column-dragover');
  }, { signal });
  root.addEventListener('dragleave', event => {
    const column = event.target.closest('[data-drop-status]');
    if (column && !column.contains(event.relatedTarget)) column.classList.remove('task-column-dragover');
  }, { signal });
  root.addEventListener('drop', event => {
    const column = event.target.closest('[data-drop-status]');
    if (!column || !draggedId) return;
    event.preventDefault();
    const id = draggedId, status = column.dataset.dropStatus;
    const task = ctx.allTasks.find(item => item.id === id);
    stopDrag();
    if (task && task.status !== status && STATUSES.includes(status)) {
      ctx.updateTask(id, { status });
      ctx.notify(`Moved “${taskTitle(task)}” to ${statusLabel(status)}`);
    }
  }, { signal });
  root.addEventListener('dragend', () => { if (!pointerDrag) stopDrag(); }, { signal });
  return () => { clearPointerDrag(); stopDrag(); abort.abort(); };
}

function sortTasks(tasks, ctx) {
  if (!listSort.key) return tasks;
  const memberNames = new Map(ctx.members.map(member => [member.id, member.name]));
  const getters = {
    title: task => taskTitle(task).toLocaleLowerCase(),
    status: task => STATUSES.indexOf(task.status),
    priority: task => PRIORITIES.indexOf(priority(task)),
    assignee: task => (memberNames.get(task.assignee) || '').toLocaleLowerCase(),
    due: task => task.due || '',
  };
  const getValue = getters[listSort.key];
  if (!getValue) return tasks;
  return tasks.map((task, index) => ({ task, index })).sort((a, b) => {
    const first = getValue(a.task), second = getValue(b.task);
    // Empty dates and unassigned people stay at the bottom in either direction.
    if (first === '' && second !== '') return 1;
    if (second === '' && first !== '') return -1;
    const compared = typeof first === 'number' ? first - second : first.localeCompare(second);
    return compared ? compared * listSort.direction : a.index - b.index;
  }).map(entry => entry.task);
}
function sortHeading(key, label) {
  const active = listSort.key === key;
  return `<th scope="col" aria-sort="${active ? listSort.direction === 1 ? 'ascending' : 'descending' : 'none'}"><button type="button" class="task-sort-button${active ? ' task-sort-active' : ''}" data-sort-key="${key}" aria-label="Sort by ${label}${active ? listSort.direction === 1 ? ', currently ascending' : ', currently descending' : ''}">${label}${icon(active && listSort.direction === -1 ? 'arrowDown' : 'arrowUp', 12)}</button></th>`;
}
function tableRow(task, ctx) {
  const member = memberFor(task, ctx), project = projectFor(task, ctx), checks = checklist(task);
  const completed = checks.filter(check => check.done).length;
  return `<tr class="task-table-row${ctx.selected.has(task.id) ? ' task-row-selected' : ''}${task.status === 'done' ? ' task-row-done' : ''}" data-task-row="${safe(task.id)}">
    <td class="task-selection-cell">${selectionBox(task, ctx)}</td>
    <td class="task-title-cell"><button type="button" class="task-list-title" data-open-task="${safe(task.id)}">${safe(taskTitle(task))}</button><div class="task-list-meta"><span>${safe(project?.name || 'Workspace')}</span>${checks.length ? `<span>${icon('checkCircle', 11)}${completed}/${checks.length}</span>` : ''}</div></td>
    <td><label class="task-inline-select task-status-select"><span class="task-status-icon task-status-${safe(task.status)}" aria-hidden="true">${task.status === 'done' ? icon('check', 8) : ''}</span><select data-task-field="status" data-task-id="${safe(task.id)}" aria-label="Status for ${safe(taskTitle(task))}">${options(STATUSES, task.status, statusLabel)}</select>${icon('chevronDown', 11)}</label></td>
    <td><label class="task-inline-select task-priority-select task-priority-${priority(task)}">${icon('flag', 11)}<select data-task-field="priority" data-task-id="${safe(task.id)}" aria-label="Priority for ${safe(taskTitle(task))}">${options(PRIORITIES, priority(task), value => PRIORITY_LABEL[value])}</select>${icon('chevronDown', 11)}</label></td>
    <td><label class="task-inline-select task-assignee-select"><span title="${safe(member?.name || 'Unassigned')}">${initials(member, ctx)}</span><select data-task-field="assignee" data-task-id="${safe(task.id)}" aria-label="Assignee for ${safe(taskTitle(task))}"><option value=""${!task.assignee ? ' selected' : ''}>Unassigned</option>${options(ctx.members.map(person => person.id), task.assignee, id => ctx.members.find(person => person.id === id)?.name || id)}</select>${icon('chevronDown', 11)}</label></td>
    <td><label class="task-date-cell${isOverdue(task, ctx) ? ' task-overdue' : ''}" title="${isOverdue(task, ctx) ? 'Overdue' : 'Edit due date'}">${icon('calendar', 12)}<input type="date" data-task-field="due" data-task-id="${safe(task.id)}" aria-label="Due date for ${safe(taskTitle(task))}" value="${safe(task.due || '')}"${task.start ? ` min="${safe(task.start)}"` : ''}></label></td>
  </tr>`;
}

export function renderList(host, ctx) {
  const abort = new AbortController(), { signal } = abort;
  const root = document.createElement('section');
  root.className = 'task-list-view';
  root.setAttribute('aria-label', 'Task list');
  const allSelected = ctx.tasks.length > 0 && ctx.tasks.every(task => ctx.selected.has(task.id));
  const someSelected = ctx.tasks.some(task => ctx.selected.has(task.id));
  function draw() {
    const tasks = sortTasks(ctx.tasks, ctx);
    root.innerHTML = `<div class="task-table-scroll"><table class="task-table"><caption class="task-sr-only">Tasks. Sort columns, select rows, or update task fields inline.</caption><colgroup><col class="task-col-select"><col class="task-col-title"><col class="task-col-status"><col class="task-col-priority"><col class="task-col-assignee"><col class="task-col-due"></colgroup><thead><tr><th scope="col" class="task-selection-cell"><label class="task-select-label"><input type="checkbox" data-select-all aria-label="Select all visible tasks"${allSelected ? ' checked' : ''}${!tasks.length ? ' disabled' : ''}><span class="task-check-box" aria-hidden="true">${icon('check', 10)}</span></label></th>${sortHeading('title', 'Task')}${sortHeading('status', 'Status')}${sortHeading('priority', 'Priority')}${sortHeading('assignee', 'Assignee')}${sortHeading('due', 'Due date')}</tr></thead><tbody>${tasks.map(task => tableRow(task, ctx)).join('')}</tbody></table>${tasks.length ? `<button type="button" class="task-list-add" data-new-status="backlog">${icon('plus', 15)}Add task</button>` : `<div class="task-list-empty"><span>${icon('list', 27)}</span><h3>No tasks in this view</h3><p>${ctx.allTasks.length ? 'Try another filter or create a task.' : 'Start with one task. Build from there.'}</p><button type="button" class="btn btn-primary" data-new-status="backlog">${icon('plus', 14)}Create task</button></div>`}</div><footer class="task-list-footer"><span>${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}${someSelected ? ` · ${ctx.tasks.filter(task => ctx.selected.has(task.id)).length} selected` : ''}</span><span>Click a task to open its details</span></footer>`;
    const selectAll = root.querySelector('[data-select-all]');
    selectAll.indeterminate = someSelected && !allSelected;
  }
  draw(); host.replaceChildren(root);
  delegatedEvents(root, ctx, signal);
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-sort-key]');
    if (!button || !root.contains(button)) return;
    const key = button.dataset.sortKey;
    listSort = { key, direction: listSort.key === key ? -listSort.direction : 1 };
    draw();
    root.querySelector(`[data-sort-key="${key}"]`)?.focus();
  }, { signal });
  root.addEventListener('change', event => {
    if (!event.target.matches('[data-select-all]')) return;
    if (event.target.checked) ctx.selectAll(ctx.tasks.map(task => task.id));
    else ctx.clearSelection();
  }, { signal });
  return () => abort.abort();
}
