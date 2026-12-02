/**
 * Agent adapter boundary. A future provider can implement this same response
 * shape without owning tasks or applying mutations. Provider credentials belong
 * on a server, never in this browser module.
 *
 * respond(message, context) -> Promise<{
 *   text: string, taskIds?: string[], reviewed?: number,
 *   proposal?: {title:string, operations:Array<{
 *     kind:'create'|'update', id?:string, title:string,
 *     fields?:object, patch?:object, expected?:object
 *   }>}
 * }>
 * The UI validates proposals against current canonical state before applying.
 */

export const adapterInfo = Object.freeze({id:'local-rules', name:'Local rules', version:1, remote:false});

const statusNames={backlog:'Backlog',progress:'In progress',review:'In review',done:'Done'};
const priorityRank={urgent:0,high:1,medium:2,low:3};
const cap=(n,min,max)=>Math.max(min,Math.min(max,n));
const dateValue=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')?value:'';
export function addDays(iso, amount){
  const date=new Date(`${iso}T12:00:00Z`);
  if(Number.isNaN(date.getTime()))throw new Error('A valid workspace date is required.');
  date.setUTCDate(date.getUTCDate()+amount);
  return date.toISOString().slice(0,10);
}
function shortDate(iso){return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});}
function relevantProject(message,context){
  if(context.scopeProject==='all')return undefined;
  if(context.scopeProject)return context.scopeProject;
  const lower=message.toLowerCase();
  return (context.projects||[]).find(p=>new RegExp(`\\b${String(p.id).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(lower)||lower.includes(String(p.name).toLowerCase()))?.id||context.currentProject||undefined;
}
function taskLine(task){return `• ${task.title}${task.due?` — ${shortDate(task.due)}`:''}`;}
function updateOperation(task,patch){
  return {kind:'update',id:task.id,title:task.title,patch,expected:{title:task.title,project:task.project,...(task.createdAt?{createdAt:task.createdAt}:{}),...Object.fromEntries(Object.keys(patch).map(key=>[key,task[key]??'']))}};
}
function scopeTasks(message,context){
  const project=relevantProject(message,context);
  return {project,tasks:(context.tasks||[]).filter(t=>!project||t.project===project)};
}
function orderTasks(tasks){return [...tasks].sort((a,b)=>(priorityRank[a.priority]??2)-(priorityRank[b.priority]??2)||(a.due||'9999').localeCompare(b.due||'9999')||a.title.localeCompare(b.title));}
function selectedTasks(context){const selected=new Set(context.selected||[]);return (context.tasks||[]).filter(t=>selected.has(t.id));}

export async function respond(message,context={}){
  const text=String(message||'').trim(), lower=text.toLowerCase();
  const today=dateValue(context.today)||'2026-12-02';
  const limit=cap(Number(context.maxTasks)||5,1,12);
  const {tasks,project}=scopeTasks(text,context);
  const projectName=(context.projects||[]).find(p=>p.id===project)?.name;
  const scopeLabel=projectName||'the workspace';
  const active=tasks.filter(t=>t.status!=='done');
  const overdue=active.filter(t=>t.due&&t.due<today).sort((a,b)=>a.due.localeCompare(b.due));

  if(!text)return {text:'Add a task instruction or choose a suggestion below.',reviewed:0};

  if(/^create\s+(?:a\s+)?task\b/i.test(text)){
    const rest=text.replace(/^create\s+(?:a\s+)?task\s*[:\-]?\s*/i,'');
    const quoted=rest.match(/^["“']([^"”']+)["”']([\s\S]*)$/);
    let title=(quoted?quoted[1]:rest.replace(/\s+(?:due|on|tomorrow|today|in (?:launch|design|growth)|assigned to)\b[\s\S]*$/i,'')).trim();
    if(!title)return {text:'Give the task a title, for example: Create task “Review onboarding copy” due tomorrow.',reviewed:0};
    if(title.length>160)return {text:'Keep the task title to 160 characters or fewer, then try again.',reviewed:0};
    const tail=quoted?quoted[2]:rest;
    const dateMatch=tail.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    let due=/\btomorrow\b/i.test(tail)?addDays(today,1):/\btoday\b/i.test(tail)?today:dateMatch?.[1]||today;
    if(due&&(!dateValue(due)||Number.isNaN(new Date(`${due}T12:00:00Z`).getTime())||new Date(`${due}T12:00:00Z`).toISOString().slice(0,10)!==due))return {text:'That date is not valid. Use a date such as 2026-12-03 or say “tomorrow”.',reviewed:0};
    const member=(context.members||[]).find(m=>new RegExp(`(?:assigned to|for)\\s+${String(m.name).split(' ')[0]}\\b`,'i').test(tail));
    const priority=['urgent','high','medium','low'].find(p=>new RegExp(`\\b${p}\\s+priority\\b`,'i').test(tail))||'medium';
    const fields={title,description:'',status:'backlog',priority,project:project||context.projects?.[0]?.id||'launch',assignee:member?.id||'',start:due<today?due:today,due,tags:[],checklist:[]};
    return {text:`Ready to create “${title}”${due?` for ${shortDate(due)}`:''}. Review the details, then apply.`,reviewed:0,proposal:{title:'Create a task',operations:[{kind:'create',title,fields}]}};
  }

  if(/\b(move|mark|set)\b/.test(lower)&&/\bselected\b/.test(lower)){
    const status=/\b(done|complete|completed)\b/.test(lower)?'done':/\breview\b/.test(lower)?'review':/\b(progress|doing|start)\b/.test(lower)?'progress':/\bbacklog\b/.test(lower)?'backlog':null;
    if(!status)return {text:'Choose a destination: “Move selected to review” or “Move selected to done”.',reviewed:0};
    const selected=selectedTasks(context);
    if(!selected.length)return {text:'Select tasks in the board or list first, then ask me to move the selected tasks.',reviewed:0};
    const changed=selected.filter(t=>t.status!==status);
    if(!changed.length)return {text:`All ${selected.length} selected ${selected.length===1?'task is':'tasks are'} already ${statusNames[status].toLowerCase()}.`,taskIds:selected.map(t=>t.id),reviewed:selected.length};
    return {text:`Move ${changed.length} selected ${changed.length===1?'task':'tasks'} to ${statusNames[status].toLowerCase()}? Nothing changes until you apply.`,taskIds:changed.map(t=>t.id),reviewed:selected.length,proposal:{title:`Move to ${statusNames[status]}`,operations:changed.map(t=>updateOperation(t,{status}))}};
  }

  if(/\b(schedule|due|reschedule)\b/.test(lower)&&/\bselected\b/.test(lower)){
    const selected=selectedTasks(context);
    if(!selected.length)return {text:'Select tasks in the board or list first, then ask “Schedule selected tomorrow”.',reviewed:0};
    const due=/\btomorrow\b/.test(lower)?addDays(today,1):/\btoday\b/.test(lower)?today:lower.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    if(!due)return {text:'Include a date, for example “Schedule selected tomorrow” or “Schedule selected 2026-12-04”.',reviewed:selected.length};
    if(Number.isNaN(new Date(`${due}T12:00:00Z`).getTime())||new Date(`${due}T12:00:00Z`).toISOString().slice(0,10)!==due)return {text:'That date is not valid. Try “Schedule selected tomorrow”.',reviewed:selected.length};
    const changed=selected.filter(t=>t.due!==due);
    if(!changed.length)return {text:`The selected tasks are already due ${shortDate(due)}.`,reviewed:selected.length};
    return {text:`Set ${changed.length} selected ${changed.length===1?'task':'tasks'} due ${shortDate(due)}. Any start date after that deadline will move to the same date.`,reviewed:selected.length,proposal:{title:`Schedule for ${shortDate(due)}`,operations:changed.map(t=>updateOperation(t,{due,...(t.start&&t.start>due?{start:due}:{})}))}};
  }

  if(/\bplan\b/.test(lower)&&/\b(week|launch)\b/.test(lower)){
    const weekday=new Date(`${today}T12:00:00Z`).getUTCDay();
    const nextMonday=weekday===6?addDays(today,2):weekday===0?addDays(today,1):today;
    const last=addDays(nextMonday,5-new Date(`${nextMonday}T12:00:00Z`).getUTCDay());
    const days=[];for(let d=nextMonday;d<=last;d=addDays(d,1))days.push(d);
    const candidates=orderTasks(active.filter(t=>!t.due||t.due<=last)).slice(0,limit);
    if(!candidates.length)return {text:`There are no unfinished tasks needing a deadline this week in ${scopeLabel}.`,reviewed:active.length};
    const operations=candidates.map((t,index)=>{
      const due=days[Math.min(days.length-1,Math.floor(index*days.length/candidates.length))];
      return updateOperation(t,{due,...(t.start&&t.start>due?{start:due}:{})});
    }).filter(op=>Object.keys(op.patch).some(k=>op.expected[k]!==op.patch[k]));
    if(!operations.length)return {text:`The top ${candidates.length} tasks already fit this week's proposed schedule.`,taskIds:candidates.map(t=>t.id),reviewed:active.length};
    return {text:`A plan for ${scopeLabel}: ${operations.length} tasks across ${shortDate(days[0])}–${shortDate(last)}, ordered by priority and existing due date. This is a local scheduling rule; review the proposed dates.`,taskIds:candidates.map(t=>t.id),reviewed:active.length,proposal:{title:'Plan this week',operations}};
  }

  if(/\btriage\b/.test(lower)){
    const risks=orderTasks(active.filter(t=>t.priority==='urgent'||(context.includeOverdue!==false&&t.due&&t.due<today))).slice(0,limit);
    if(!risks.length)return {text:`No ${context.includeOverdue===false?'urgent':'overdue or urgent'} unfinished tasks in ${scopeLabel}.`,reviewed:active.length};
    const operations=risks.filter(t=>t.priority==='low'||t.priority==='medium').map(t=>updateOperation(t,{priority:'high'}));
    return {text:`${risks.length} ${risks.length===1?'task needs':'tasks need'} attention in ${scopeLabel}:\n${risks.map(taskLine).join('\n')}${operations.length?`\n\nProposal: raise ${operations.length} overdue ${operations.length===1?'task':'tasks'} to high priority.`:'\n\nThese tasks already have high or urgent priority.'}`,taskIds:risks.map(t=>t.id),reviewed:active.length,...(operations.length?{proposal:{title:'Prioritize overdue work',operations}}:{})};
  }

  if(/\b(overdue|late|past due)\b/.test(lower)){
    if(!overdue.length)return {text:`No overdue unfinished tasks in ${scopeLabel} as of ${shortDate(today)}.`,reviewed:active.length};
    return {text:`${overdue.length} overdue ${overdue.length===1?'task':'tasks'} in ${scopeLabel}:\n${overdue.slice(0,limit).map(taskLine).join('\n')}${overdue.length>limit?`\n…and ${overdue.length-limit} more.`:''}`,taskIds:overdue.slice(0,limit).map(t=>t.id),reviewed:active.length};
  }

  if(/\b(standup|stand-up|daily update)\b/.test(lower)){
    const progress=active.filter(t=>t.status==='progress'),review=active.filter(t=>t.status==='review'),done=tasks.filter(t=>t.status==='done');
    const lines=[`Standup draft · ${scopeLabel}`,`In progress: ${progress.length}${progress.length?` — ${progress.slice(0,limit).map(t=>t.title).join('; ')}`:'.'}`,`Ready for review: ${review.length}${review.length?` — ${review.slice(0,3).map(t=>t.title).join('; ')}`:'.'}`,`At risk: ${overdue.length} overdue unfinished ${overdue.length===1?'task':'tasks'}.`];
    if(context.includeCompleted!==false)lines.push(`Completed on the board: ${done.length}. Completion dates are not recorded, so this is not a “completed today” count.`);
    lines.push('Draft only; nothing has been sent.');
    return {text:lines.join('\n\n'),taskIds:[...progress,...review].slice(0,limit).map(t=>t.id),reviewed:tasks.length};
  }

  if(/\b(summari[sz]e|summary|overview|status)\b/.test(lower)){
    const selectedOnly=/\bselected\b/.test(lower);
    const summaryTasks=selectedOnly?selectedTasks(context):tasks;
    if(selectedOnly&&!summaryTasks.length)return {text:'Select tasks in the board or list first, then ask “Summarize selected tasks”.',reviewed:0};
    const summaryActive=summaryTasks.filter(t=>t.status!=='done');
    const summaryOverdue=summaryActive.filter(t=>t.due&&t.due<today);
    const counts=Object.fromEntries(Object.keys(statusNames).map(k=>[k,summaryTasks.filter(t=>t.status===k).length]));
    const completion=summaryTasks.length?Math.round(counts.done/summaryTasks.length*100):0;
    return {text:`${selectedOnly?'Selected tasks':projectName||'Workspace'} summary\n\n${summaryTasks.length} tasks · ${completion}% complete\n${counts.backlog} backlog · ${counts.progress} in progress · ${counts.review} in review · ${counts.done} done\n\n${summaryOverdue.length?`${summaryOverdue.length} unfinished ${summaryOverdue.length===1?'task is':'tasks are'} overdue.`:'No unfinished tasks are overdue.'}${summaryActive.filter(t=>t.priority==='urgent').length?` ${summaryActive.filter(t=>t.priority==='urgent').length} marked urgent.`:''}`,taskIds:orderTasks(summaryActive).slice(0,selectedOnly?limit:3).map(t=>t.id),reviewed:summaryTasks.length};
  }

  return {text:'I use local rules for task instructions. Try:\n• Summarize project\n• Show overdue tasks\n• Plan this week\n• Create task “Review onboarding copy”\n• Move selected to review\n• Schedule selected tomorrow\n\nI can also draft a standup. Task changes appear as proposals for you to apply.',reviewed:0};
}

export const localRulesAdapter=Object.freeze({...adapterInfo,respond});
