import { icon, escape, avatar, formatDate, statusLabel } from './ui.js';

export const widgetCatalog = [
  { type:'text', name:'Text block', description:'Notes, plans, or a little context.', icon:'edit', w:4, h:4, category:'Content' },
  { type:'metric', name:'Key metric', description:'One number worth keeping in sight.', icon:'target', w:3, h:3, category:'Data' },
  { type:'chart', name:'Workload chart', description:'Upcoming task deadlines over time.', icon:'gantt', w:6, h:4, category:'Data' },
  { type:'tasks', name:'Task list', description:'Your real workspace tasks, at a glance.', icon:'list', w:4, h:5, category:'Workspace' },
  { type:'calendar', name:'Calendar', description:'A month of dates and task deadlines.', icon:'calendar', w:4, h:5, category:'Workspace' },
  { type:'activity', name:'Task activity', description:'Recently created tasks or upcoming work.', icon:'clock', w:4, h:4, category:'Workspace' },
  { type:'progress', name:'Progress ring', description:'Track completed tasks or your own goal.', icon:'checkCircle', w:3, h:4, category:'Data' },
  { type:'agent', name:'Ask your assistant', description:'Send a prompt to the workspace assistant.', icon:'sparkles', w:4, h:4, category:'Workspace' },
  { type:'clock', name:'World clock', description:'Keep a time zone close to your work.', icon:'clock', w:3, h:3, category:'Content' },
];
let idCounter = 0;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const integer = (value, fallback) => Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback;
const safe = value => escape(String(value ?? ''));
const button = (html, action, label='', extra='') => `<button type="button" class="widget-button" data-widget-action="${action}"${label ? ` aria-label="${safe(label)}"` : ''} ${extra}>${html}</button>`;
const defaults = {
  text:{text:'A little space to think.\n\nAdd a note, write a plan, or clear this text and make it your own.'},
  metric:{metricMode:'tasks',value:'',subtitle:'Open tasks'},
  chart:{period:7},
  tasks:{taskFilter:'open'},
  calendar:{month:''},
  activity:{activityMode:'created'},
  progress:{progressMode:'tasks',value:0,caption:'Workspace completion'},
  agent:{prompt:'Summarize this project',hint:'Use your workspace assistant to turn a thought into a next step.'},
  clock:{timezone:'America/New_York',hour12:false},
};
export function createWidget(type, position={}) {
  const definition = widgetCatalog.find(item => item.type === type);
  if (!definition) throw new Error(`Unknown widget type: ${String(type)}`);
  const w=clamp(integer(position.w,definition.w),2,12),h=Math.max(2,integer(position.h,definition.h));
  return { id:`widget-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${++idCounter}`}`, type, title:definition.name, text:'', x:clamp(integer(position.x,0),0,12-w), y:Math.max(0,integer(position.y,0)), w,h,showTitle:true,...defaults[type] };
}
const isoDate = date => date.toISOString().slice(0,10);
function dateFromISO(value, fallback='2026-12-02') {
  const date = new Date(`${value || fallback}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? new Date(`${fallback}T12:00:00Z`) : date;
}
function relativeDate(value, today) {
  const date=dateFromISO(value,today),reference=dateFromISO(today);
  const days=Math.round((date-reference)/86400000);
  return days===0?'Today':days===1?'Tomorrow':days===-1?'Yesterday':formatDate(isoDate(date));
}
function taskRow(task, ctx, compact=false) {
  const person=ctx.members?.find(member=>member.id===task.assignee);
  return `<button type="button" class="widget-task-row" data-widget-task="${safe(task.id)}"><span class="widget-task-status widget-task-status-${safe(task.status)}" aria-label="${safe(statusLabel(task.status))}">${task.status==='done'?icon('check',9):''}</span><span class="widget-task-copy"><strong>${safe(task.title)}</strong>${compact?'':`<small>${safe(task.due?relativeDate(task.due,ctx.today):'No due date')}</small>`}</span>${person?avatar(person,ctx.members,'sm'):''}</button>`;
}

export function renderWidget(widget, host, ctx) {
  const abort=new AbortController(),{signal}=abort;
  const root=document.createElement('div');root.className=`widget-body widget-type-${widget.type}`;
  host.replaceChildren(root);
  const tasks=Array.isArray(ctx.tasks)?ctx.tasks:[];
  const get=(key)=>widget[key]===undefined?defaults[widget.type]?.[key]:widget[key];
  let editing=false,selectedPoint=-1,selectedDay=ctx.today,interval=null,observer=null;
  let viewMonth=/^\d{4}-(0[1-9]|1[0-2])$/.test(String(get('month')??''))?get('month'):String(ctx.today).slice(0,7),hour12=Boolean(get('hour12'));
  const zoneOptions=[['America/New_York','New York'],['Europe/London','London'],['Asia/Tokyo','Tokyo'],['UTC','UTC']];
  let zone=zoneOptions.some(([value])=>value===get('timezone'))?get('timezone'):'America/New_York';
  const notify=message=>ctx.notify?.(message);
  const patch=update=>ctx.updateWidget(update);
  const total=tasks.length,done=tasks.filter(task=>task.status==='done').length;
  const metricValue=()=>get('metricMode')==='custom'?String(get('value')??''):String(total-done);
  const progressValue=()=>get('progressMode')==='custom'?clamp(Number(get('value'))||0,0,100):total?Math.round(done/total*100):0;
  const valueLabel=value=>value===1?'task':'tasks';
  function textView(){
    const text=String(widget.text??'');
    if(editing)return `<form class="widget-edit-form" data-widget-form="text"><label class="widget-sr-only" for="${safe(widget.id)}-text">Widget text</label><textarea id="${safe(widget.id)}-text" name="text" aria-label="Widget text" placeholder="Write something…">${safe(text)}</textarea><div class="widget-form-actions">${button('Cancel','cancel-edit')}<button type="submit" class="widget-button widget-button-primary">Save</button></div></form>`;
    return `<div class="widget-note${text===''?' widget-note-empty':''}">${text!==''?`<p>${safe(text)}</p>`:`<button type="button" class="widget-add-text" data-widget-action="edit">${icon('plus',15)}Add text</button>`}</div><div class="widget-note-controls">${button(icon('edit',13)+'Edit','edit','Edit text')}${text!==''?button(icon('close',12)+'Remove text','remove-text','Remove text without deleting widget'):''}</div>`;
  }
  function metricView(){
    const subtitle=String(get('subtitle')??'');
    if(editing)return `<form class="widget-edit-form widget-metric-form" data-widget-form="metric"><label>Value<input name="value" aria-label="Metric value" value="${safe(metricValue())}" maxlength="30"></label><label>Label<input name="subtitle" aria-label="Metric label" value="${safe(subtitle)}" maxlength="100"></label><div class="widget-form-actions">${button('Cancel','cancel-edit')}<button type="submit" class="widget-button widget-button-primary">Save</button></div></form>`;
    return `<div class="widget-metric-content"><div class="widget-metric-value" title="${safe(metricValue())}">${safe(metricValue())}</div>${subtitle!==''?`<div class="widget-metric-label">${safe(subtitle)}</div>`:''}</div><div class="widget-metric-controls">${button(icon('edit',12),'edit','Edit metric')}${subtitle!==''?button(icon('close',11),'remove-caption','Remove metric label'):''}</div>`;
  }
  function chartView(){
    const period=Number(get('period'))===14?14:7,start=dateFromISO(ctx.today);
    const points=Array.from({length:period},(_,i)=>{const date=new Date(start);date.setUTCDate(start.getUTCDate()+i);const day=isoDate(date);return {day,count:tasks.filter(task=>task.due===day&&task.status!=='done').length};});
    const max=Math.max(2,...points.map(point=>point.count)),planned=points.reduce((sum,point)=>sum+point.count,0);
    const selected=selectedPoint<0?null:points[Math.min(selectedPoint,points.length-1)];
    const coords=points.map((point,i)=>[10+i*(380/(period-1)),95-point.count/max*75]);
    const line=coords.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join(' ');
    return `<div class="widget-chart-top"><span>${selected?`<strong>${selected.count}</strong> ${valueLabel(selected.count)} · ${safe(formatDate(selected.day))}`:`<strong>${planned}</strong> upcoming ${valueLabel(planned)}`}</span><div class="widget-segments" role="group" aria-label="Chart period">${[7,14].map(p=>button(`${p}D`,`period-${p}`,`Show next ${p} days`,`aria-pressed="${p===period}"`)).join('')}</div></div><div class="widget-chart-plot"><svg viewBox="0 0 400 110" preserveAspectRatio="none" role="img" aria-label="Open tasks due in the next ${period} days"><defs><linearGradient id="${safe(widget.id)}-chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent,#378567)" stop-opacity=".16"/><stop offset="1" stop-color="var(--accent,#378567)" stop-opacity=".01"/></linearGradient></defs>${[20,57,95].map(y=>`<path d="M0 ${y}H400" stroke="var(--line,#eaeced)" stroke-dasharray="3 5"/>`).join('')}<path d="${line} L390 106H10Z" fill="url(#${safe(widget.id)}-chart-fill)"/><path d="${line}" fill="none" stroke="var(--accent,#378567)" stroke-width="2.2" stroke-linejoin="round"/>${coords.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===selectedPoint?4:2.5}" fill="var(--surface,#fff)" stroke="var(--accent,#378567)" stroke-width="1.6"/>`).join('')}</svg><div class="widget-chart-points">${points.map((point,i)=>`<button type="button" data-widget-point="${i}" aria-label="${safe(formatDate(point.day))}: ${point.count} open ${valueLabel(point.count)}" title="${safe(formatDate(point.day))}: ${point.count}"></button>`).join('')}</div></div><div class="widget-chart-axis"><span>${safe(formatDate(points[0].day))}</span><span>Task deadlines</span><span>${safe(formatDate(points.at(-1).day))}</span></div>`;
  }
  function tasksView(){
    const filter=['all','open','done','mine'].includes(get('taskFilter'))?get('taskFilter'):'open';
    const filtered=tasks.filter(task=>filter==='all'||filter==='open'&&task.status!=='done'||filter==='done'&&task.status==='done'||filter==='mine'&&task.assignee==='ben');
    return `<div class="widget-list-toolbar"><label class="widget-select"><select data-widget-field="task-filter" aria-label="Tasks to show">${[['open','Open tasks'],['all','All tasks'],['mine','Assigned to me'],['done','Completed']].map(([value,label])=>`<option value="${value}"${value===filter?' selected':''}>${label}</option>`).join('')}</select>${icon('chevronDown',11)}</label>${button(icon('plus',13),'new-task','Create a task')}</div><div class="widget-task-list">${filtered.length?filtered.map(task=>taskRow(task,ctx)).join(''):`<div class="widget-empty">${icon('checkCircle',22)}<span>${filter==='done'?'No completed tasks yet':'You’re all caught up'}</span>${button('Add a task','new-task')}</div>`}</div><div class="widget-list-count">${filtered.length} ${valueLabel(filtered.length)}</div>`;
  }
  function calendarView(){
    const first=dateFromISO(`${viewMonth}-01`,ctx.today),year=first.getUTCFullYear(),month=first.getUTCMonth();
    if(!String(selectedDay).startsWith(viewMonth))selectedDay=`${viewMonth}-01`;
    const start=new Date(first);start.setUTCDate(1-first.getUTCDay());
    const selectedTasks=tasks.filter(task=>task.due===selectedDay);
    return `<div class="widget-calendar-top"><strong>${first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><div>${button(icon('arrowLeft',12),'month-prev','Previous month')}${button(icon('arrowRight',12),'month-next','Next month')}</div></div><div class="widget-calendar-grid" role="grid" aria-label="Task calendar">${['S','M','T','W','T','F','S'].map(day=>`<span class="widget-calendar-weekday" role="columnheader">${day}</span>`).join('')}${Array.from({length:42},(_,i)=>{const date=new Date(start);date.setUTCDate(start.getUTCDate()+i);const iso=isoDate(date),count=tasks.filter(task=>task.due===iso).length;return `<button type="button" role="gridcell" data-widget-day="${iso}" class="widget-calendar-day${date.getUTCMonth()!==month?' widget-outside-month':''}${iso===ctx.today?' widget-today':''}${iso===selectedDay?' widget-date-selected':''}" tabindex="${iso===selectedDay?'0':'-1'}" aria-selected="${iso===selectedDay}" aria-label="${safe(date.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}))}${count?`, ${count} tasks due`:''}"><span>${date.getUTCDate()}</span>${count?'<i></i>':''}</button>`;}).join('')}</div><div class="widget-calendar-agenda"><small>${safe(formatDate(selectedDay))} · ${selectedTasks.length?`${selectedTasks.length} due`:'No tasks due'}</small>${selectedTasks.map(task=>taskRow(task,ctx,true)).join('')}</div>`;
  }
  function activityView(){
    const mode=get('activityMode')==='due'?'due':'created';
    const list=[...tasks].filter(task=>mode==='created'?Boolean(task.createdAt):task.due&&task.due>=ctx.today&&task.status!=='done').sort((a,b)=>mode==='created'?String(b.createdAt).localeCompare(String(a.createdAt)):String(a.due).localeCompare(String(b.due)));
    return `<div class="widget-list-toolbar"><label class="widget-select"><select aria-label="Activity type" data-widget-field="activity-mode"><option value="created"${mode==='created'?' selected':''}>Recently created</option><option value="due"${mode==='due'?' selected':''}>Upcoming deadlines</option></select>${icon('chevronDown',11)}</label><span class="widget-small-count">${list.length}</span></div><div class="widget-activity-list">${list.length?list.map(task=>{const person=ctx.members?.find(member=>member.id===task.assignee),date=mode==='created'?String(task.createdAt).slice(0,10):task.due;return `<button type="button" class="widget-activity-row" data-widget-task="${safe(task.id)}"><span class="widget-activity-dot">${icon(mode==='created'?'plus':'calendar',11)}</span><span><strong>${safe(task.title)}</strong><small>${mode==='created'?'Created':'Due'} ${safe(formatDate(date))}${person?` · ${safe(person.name.split(' ')[0])}`:''}</small></span>${icon('chevron',11)}</button>`;}).join(''):`<div class="widget-empty">${icon('clock',22)}<span>No task activity yet</span>${button('Create a task','new-task')}</div>`}</div>`;
  }
  function progressView(){
    const value=progressValue(),caption=String(get('caption')??'');
    return `<div class="widget-progress-layout"><div class="widget-gauge"><svg viewBox="0 0 160 160" role="img" aria-label="${value}% complete"><circle cx="80" cy="80" r="62" fill="none" stroke="var(--soft,#f6f7f8)" stroke-width="10"/><circle class="widget-gauge-ring" cx="80" cy="80" r="62" fill="none" stroke="var(--accent,#378567)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${value*3.8956} 389.56" transform="rotate(-90 80 80)"/></svg><div class="widget-gauge-value"><strong>${value}<span>%</span></strong>${get('progressMode')!=='custom'?`<small>${done} of ${total} tasks</small>`:''}</div></div>${caption!==''?`<div class="widget-progress-caption">${safe(caption)}${button(icon('close',10),'remove-caption','Remove progress caption')}</div>`:''}</div><div class="widget-progress-controls"><label><span>${get('progressMode')==='custom'?'Custom goal':'Adjust goal'}</span><input type="range" min="0" max="100" value="${value}" aria-label="Goal completion percentage" data-widget-field="progress-value"></label>${get('progressMode')==='custom'?button(icon('refresh',11),'progress-reset','Use task completion'):''}</div>`;
  }
  function agentView(){
    const prompt=String(get('prompt')??''),hint=String(get('hint')??'');
    return `<form class="widget-agent-form" data-widget-form="agent"><span class="widget-agent-emblem">${icon('sparkles',22)}</span>${hint!==''?`<div class="widget-agent-hint"><p>${safe(hint)}</p>${button(icon('close',11),'remove-caption','Remove assistant helper text')}</div>`:''}<textarea name="prompt" aria-label="Message to workspace assistant" placeholder="Ask about your workspace…" required maxlength="2000">${safe(prompt)}</textarea><div class="widget-agent-suggestions">${button('What’s overdue?','suggest-overdue')}${button('Plan my week','suggest-week')}</div><div class="widget-agent-bottom"><span>Local rules</span><button type="submit" class="widget-button widget-button-primary">Send${icon('send',13)}</button></div></form>`;
  }
  function clockView(){
    return `<div class="widget-clock-content"><time class="widget-clock-time"></time><span class="widget-clock-date"></span></div><div class="widget-clock-controls"><label class="widget-select"><select data-widget-field="timezone" aria-label="Clock time zone">${zoneOptions.map(([value,label])=>`<option value="${value}"${zone===value?' selected':''}>${label}</option>`).join('')}</select>${icon('chevronDown',10)}</label>${button(hour12?'12h':'24h','clock-format','Toggle 12 or 24 hour format',`aria-pressed="${hour12}"`)}</div>`;
  }
  const views={text:textView,metric:metricView,chart:chartView,tasks:tasksView,calendar:calendarView,activity:activityView,progress:progressView,agent:agentView,clock:clockView};
  function tick(){
    const time=root.querySelector('.widget-clock-time'),date=root.querySelector('.widget-clock-date');if(!time)return;
    const now=new Date();time.textContent=now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12,timeZone:zone});time.dateTime=now.toISOString();date.textContent=now.toLocaleDateString('en-US',{weekday:'short',month:'long',day:'numeric',timeZone:zone});
  }
  function render(){root.innerHTML=views[widget.type]?views[widget.type]():'<div class="widget-empty">This widget type is unavailable.</div>';if(widget.type==='clock')tick();}
  render();
  root.addEventListener('click',event=>{
    const task=event.target.closest('[data-widget-task]');if(task){ctx.openTask(task.dataset.widgetTask);return;}
    const day=event.target.closest('[data-widget-day]');if(day){selectedDay=day.dataset.widgetDay;viewMonth=selectedDay.slice(0,7);render();root.querySelector(`[data-widget-day="${selectedDay}"]`)?.focus();return;}
    const point=event.target.closest('[data-widget-point]');if(point){selectedPoint=Number(point.dataset.widgetPoint);render();root.querySelector(`[data-widget-point="${selectedPoint}"]`)?.focus();return;}
    const control=event.target.closest('[data-widget-action]');if(!control)return;
    const action=control.dataset.widgetAction;
    if(action==='edit'){editing=true;render();root.querySelector('textarea,input')?.focus();}
    else if(action==='cancel-edit'){editing=false;render();}
    else if(action==='remove-text')patch({text:''});
    else if(action==='remove-caption')patch(widget.type==='metric'?{subtitle:''}:widget.type==='progress'?{caption:''}:{hint:''});
    else if(action==='new-task')ctx.newTask({});
    else if(action.startsWith('period-'))patch({period:Number(action.slice(7))});
    else if(action==='progress-reset')patch({progressMode:'tasks'});
    else if(action==='month-prev'||action==='month-next'){const date=dateFromISO(`${viewMonth}-01`,ctx.today);date.setUTCMonth(date.getUTCMonth()+(action==='month-next'?1:-1));viewMonth=isoDate(date).slice(0,7);patch({month:viewMonth});}
    else if(action==='clock-format'){hour12=!hour12;patch({hour12});}
    else if(action.startsWith('suggest-')){const input=root.querySelector('[name="prompt"]');input.value=action==='suggest-overdue'?'Show me overdue tasks':'Help me plan my week';input.focus();}
  },{signal});
  root.addEventListener('submit',event=>{
    const form=event.target.closest('[data-widget-form]');if(!form)return;event.preventDefault();
    const type=form.dataset.widgetForm;
    if(type==='text')patch({text:form.elements.text.value});
    else if(type==='metric')patch({metricMode:'custom',value:form.elements.value.value,subtitle:form.elements.subtitle.value});
    else if(type==='agent'){const field=form.elements.prompt,text=field.value.trim();if(!text){field.setCustomValidity('Write a message first.');field.reportValidity();return;}patch({prompt:field.value});ctx.sendAgent(text);}
  },{signal});
  root.addEventListener('change',event=>{
    const target=event.target,field=target.dataset.widgetField;
    if(field==='task-filter')patch({taskFilter:target.value});
    if(field==='activity-mode')patch({activityMode:target.value});
    if(field==='progress-value')patch({progressMode:'custom',value:clamp(Number(target.value)||0,0,100)});
    if(field==='timezone'){zone=target.value;patch({timezone:zone});}
  },{signal});
  root.addEventListener('input',event=>{
    if(event.target.matches('[name="prompt"]'))event.target.setCustomValidity('');
    if(event.target.dataset.widgetField==='progress-value'){
      const value=clamp(Number(event.target.value)||0,0,100);root.querySelector('.widget-gauge-value strong').innerHTML=`${value}<span>%</span>`;root.querySelector('.widget-gauge-ring').setAttribute('stroke-dasharray',`${value*3.8956} 389.56`);root.querySelector('.widget-gauge svg').setAttribute('aria-label',`${value}% complete`);
    }
  },{signal});
  root.addEventListener('pointerover',event=>{
    const point=event.target.closest('[data-widget-point]');if(point&&selectedPoint!==Number(point.dataset.widgetPoint)){selectedPoint=Number(point.dataset.widgetPoint);render();}
  },{signal});
  root.addEventListener('keydown',event=>{
    const day=event.target.closest('[data-widget-day]');if(!day||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    event.preventDefault();const date=dateFromISO(day.dataset.widgetDay,ctx.today);const amount={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-date.getUTCDay(),End:6-date.getUTCDay()}[event.key];date.setUTCDate(date.getUTCDate()+amount);selectedDay=isoDate(date);viewMonth=selectedDay.slice(0,7);render();root.querySelector(`[data-widget-day="${selectedDay}"]`)?.focus();
  },{signal});
  if(widget.type==='clock')interval=setInterval(tick,1000);
  function adapt(){const w=host.clientWidth,h=host.clientHeight;root.classList.toggle('widget-narrow',w<190);root.classList.toggle('widget-short',h<125);root.classList.toggle('widget-tiny',h<75);}
  if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(adapt);observer.observe(host);}adapt();
  return()=>{abort.abort();observer?.disconnect();clearInterval(interval);};
}

function preview(type){
  const previews={
    text:'<span class="widget-preview-lines"><i></i><i></i><i></i></span>',
    metric:'<span class="widget-preview-metric">128<small>Open tasks</small></span>',
    chart:'<svg viewBox="0 0 100 36"><path d="M2 30 18 22 31 25 45 11 60 15 77 5 98 8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 30 18 22 31 25 45 11 60 15 77 5 98 8V36H2Z" fill="currentColor" opacity=".08"/></svg>',
    tasks:'<span class="widget-preview-tasklines"><i></i><i></i><i></i></span>',
    calendar:`<span class="widget-preview-calendar">${Array.from({length:14},(_,i)=>`<i${i===9?' class="widget-preview-mark"':''}></i>`).join('')}</span>`,
    activity:'<span class="widget-preview-activity"><i></i><i></i><i></i></span>',
    progress:'<svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="19" stroke="var(--line)" stroke-width="4" fill="none"/><circle cx="25" cy="25" r="19" stroke="currentColor" stroke-width="4" fill="none" stroke-dasharray="85 120" transform="rotate(-90 25 25)"/><text x="25" y="29" text-anchor="middle" fill="currentColor" stroke="none" font-size="10">72%</text></svg>',
    agent:`<span class="widget-preview-agent">${icon('sparkles',20)}<i></i></span>`,
    clock:'<span class="widget-preview-clock">09:41<small>New York</small></span>',
  };
  return previews[type]??'';
}
export function mountWidgetLibrary(host,{addWidget,notify}) {
  const abort=new AbortController(),{signal}=abort;let query='',category='All',suppressDrag=false,pointerDrag=null,suppressClickUntil=0;
  const root=document.createElement('div');root.className='widget-library';
  root.innerHTML=`<div class="widget-library-intro"><p>Your workspace, arranged your way.</p><span>Drag a widget onto the canvas or click +.</span></div><label class="widget-library-search">${icon('search',15)}<input type="search" placeholder="Find a widget…" aria-label="Search widget library"></label><div class="widget-library-categories" role="group" aria-label="Widget category">${['All','Data','Workspace','Content'].map(value=>`<button type="button" data-widget-category="${value}" aria-pressed="${value===category}">${value}</button>`).join('')}</div><div class="widget-library-cards"></div><div class="widget-library-footer"><span>12-column canvas</span><span>Resize to fit</span></div>`;
  host.replaceChildren(root);
  const cards=root.querySelector('.widget-library-cards');
  function draw(){
    const filtered=widgetCatalog.filter(item=>(category==='All'||item.category===category)&&`${item.name} ${item.description} ${item.type}`.toLowerCase().includes(query.toLowerCase()));
    cards.innerHTML=filtered.length?filtered.map(item=>`<article class="widget-library-card" draggable="true" data-widget-type="${item.type}" aria-label="${item.name}; drag onto dashboard"><div class="widget-library-preview widget-preview-${item.type}">${preview(item.type)}</div><div class="widget-library-card-bottom"><span><strong>${item.name}</strong><small>${item.w} × ${item.h} · ${item.category}</small></span><button type="button" class="widget-library-add" data-add-widget="${item.type}" aria-label="Add ${item.name}">${icon('plus',14)}</button></div><p>${item.description}</p></article>`).join(''):'<div class="widget-library-empty">No widgets match your search.</div>';
    root.querySelectorAll('[data-widget-category]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.widgetCategory===category)));
  }
  draw();
  root.addEventListener('input',event=>{if(event.target.matches('input[type="search"]')){query=event.target.value;draw();}},{signal});
  root.addEventListener('click',event=>{
    const categoryButton=event.target.closest('[data-widget-category]');if(categoryButton){category=categoryButton.dataset.widgetCategory;draw();return;}
    const add=event.target.closest('[data-add-widget]');if(add)addWidget(add.dataset.addWidget);
  },{signal});
  function emitPointerDrag(phase,drag,clientX=drag.clientX,clientY=drag.clientY){
    window.dispatchEvent(new CustomEvent('omni:widget-drag',{detail:{phase,type:drag.type,clientX,clientY}}));
  }
  function positionGhost(drag){
    if(!drag.ghost)return;
    const x=Math.max(8,Math.min(drag.clientX+16,window.innerWidth-158));
    const y=Math.max(8,Math.min(drag.clientY+16,window.innerHeight-110));
    drag.ghost.style.transform=`translate3d(${x}px,${y}px,0)`;
  }
  function finishPointerDrag(phase,event){
    if(!pointerDrag)return;
    const drag=pointerDrag;pointerDrag=null;
    const x=Number.isFinite(event?.clientX)?event.clientX:drag.clientX;
    const y=Number.isFinite(event?.clientY)?event.clientY:drag.clientY;
    drag.card.classList.remove('widget-library-dragging');drag.ghost?.remove();
    document.body.classList.remove('widget-pointer-dragging');
    try{if(root.hasPointerCapture(drag.pointerId))root.releasePointerCapture(drag.pointerId);}catch{}
    if(drag.active){suppressClickUntil=performance.now()+400;emitPointerDrag(phase,drag,x,y);}
  }
  root.addEventListener('pointerdown',event=>{
    suppressDrag=Boolean(event.target.closest('button,input,select,textarea,a'));
    const card=event.target.closest('[data-widget-type]');
    if(!card||suppressDrag||pointerDrag||event.button!==0||event.isPrimary===false)return;
    pointerDrag={pointerId:event.pointerId,type:card.dataset.widgetType,card,startX:event.clientX,startY:event.clientY,clientX:event.clientX,clientY:event.clientY,threshold:event.pointerType==='touch'?8:5,active:false,ghost:null};
    try{root.setPointerCapture(event.pointerId);}catch{}
  },{signal});
  window.addEventListener('pointermove',event=>{
    const drag=pointerDrag;if(!drag||event.pointerId!==drag.pointerId)return;
    drag.clientX=event.clientX;drag.clientY=event.clientY;
    if(!drag.active){
      if(Math.hypot(drag.clientX-drag.startX,drag.clientY-drag.startY)<drag.threshold)return;
      drag.active=true;drag.card.classList.add('widget-library-dragging');document.body.classList.add('widget-pointer-dragging');
      const entry=widgetCatalog.find(item=>item.type===drag.type),ghost=document.createElement('div');
      ghost.className='widget-drag-ghost';ghost.setAttribute('aria-hidden','true');
      ghost.innerHTML=`<div class="widget-library-preview widget-preview-${drag.type}">${preview(drag.type)}</div><strong>${safe(entry?.name??drag.type)}</strong><small>Drop onto the canvas</small>`;
      document.body.appendChild(ghost);drag.ghost=ghost;positionGhost(drag);emitPointerDrag('start',drag);
    }
    event.preventDefault();positionGhost(drag);emitPointerDrag('move',drag);
  },{signal,capture:true,passive:false});
  window.addEventListener('pointerup',event=>{if(pointerDrag&&event.pointerId===pointerDrag.pointerId)finishPointerDrag('end',event);},{signal,capture:true});
  window.addEventListener('pointercancel',event=>{if(pointerDrag&&event.pointerId===pointerDrag.pointerId)finishPointerDrag('cancel',event);},{signal,capture:true});
  root.addEventListener('lostpointercapture',event=>{if(pointerDrag&&event.pointerId===pointerDrag.pointerId)finishPointerDrag('cancel',event);},{signal});
  window.addEventListener('blur',()=>finishPointerDrag('cancel'),{signal});
  window.addEventListener('keydown',event=>{if(event.key==='Escape'&&pointerDrag){event.preventDefault();event.stopPropagation();finishPointerDrag('cancel');}},{signal,capture:true});
  root.addEventListener('click',event=>{if(performance.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}},{signal,capture:true});
  root.addEventListener('dragstart',event=>{
    const card=event.target.closest('[data-widget-type]');
    // Pointer-managed gestures own this drag, including touch and pen. Retain the
    // native payload only for hosts that initiate drag without Pointer Events.
    if(pointerDrag||!card||suppressDrag||!event.dataTransfer){event.preventDefault();return;}
    event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('application/x-omni-widget',card.dataset.widgetType);event.dataTransfer.setData('text/plain',`omni-widget:${card.dataset.widgetType}`);card.classList.add('widget-library-dragging');
  },{signal});
  root.addEventListener('dragend',()=>root.querySelectorAll('.widget-library-dragging').forEach(card=>card.classList.remove('widget-library-dragging')),{signal});
  return()=>{finishPointerDrag('cancel');abort.abort();};
}
