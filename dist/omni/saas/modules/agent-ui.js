import {icon,escape as escapeText} from './ui.js';
import {respond,adapterInfo} from './agent-adapter.js';
import {validateTask} from './store.js';

const STORAGE_KEY='omni-saas-chat-v1';
const uid=()=>`msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
const esc=value=>escapeText(String(value??''));
const statusLabel=value=>({backlog:'Backlog',progress:'In progress',review:'In review',done:'Done'}[value]||value);
const timeLabel=value=>new Date(value).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'});
const dateLabel=value=>{const date=new Date(`${value}T12:00:00Z`);return value&&!Number.isNaN(date.getTime())?date.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'No date';};
let activeChat=null;
const runtime={
  agents:[
    {id:'triage',name:'Triage assistant',description:'Find urgent and overdue work. Review suggested priority changes.',icon:'inbox',enabled:true,prompt:'Triage overdue and urgent tasks',config:{project:'all',maxTasks:5,includeOverdue:true,includeCompleted:true}},
    {id:'launch',name:'Launch planner',description:'Turn this week’s highest-priority work into a reviewable schedule.',icon:'target',enabled:true,prompt:'Plan this week',config:{project:'launch',maxTasks:5,includeOverdue:true,includeCompleted:true}},
    {id:'standup',name:'Standup writer',description:'Draft a project update using task status and deadline risks.',icon:'list',enabled:false,prompt:'Write a standup',config:{project:'all',maxTasks:5,includeOverdue:true,includeCompleted:true}},
  ],runs:[],listeners:new Set(),filter:'all',
};
function emit(){for(const fn of [...runtime.listeners])fn();}
function newMessage(role,text,extra={}){return {id:uid(),role,text,at:new Date().toISOString(),...extra};}
function initialMessages(){return [newMessage('assistant','I can help organize the work in your board. Ask for a summary, a weekly plan, or a task change. You review every proposed change before applying it.')];}
function loadMessages(){
  try{
    const stored=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    const messages=Array.isArray(stored)?stored:stored?.messages;
    if(Array.isArray(messages)&&messages.length){
      return messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.text==='string').slice(-80).map(m=>({...m,id:typeof m.id==='string'?m.id:uid(),at:m.at&&!Number.isNaN(new Date(m.at).getTime())?m.at:new Date().toISOString(),proposalState:m.proposalState==='applying'?'stale':m.proposalState,...(m.proposalState==='applying'?{proposalNote:'This action was interrupted. Check your tasks and request a fresh proposal before applying again.'}:{})}));
    }
  }catch{}
  return initialMessages();
}
function saveMessages(messages){try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:1,messages:messages.slice(-80)}));return true;}catch{return false;}}

function operationSummary(op,state){
  const patch=op.kind==='create'?op.fields:op.patch;
  if(!patch||typeof patch!=='object')return 'Review this change';
  const parts=[];
  if(op.kind==='create')parts.push('New task');
  if(patch.status)parts.push(statusLabel(patch.status));
  if(patch.priority)parts.push(`${patch.priority[0].toUpperCase()+patch.priority.slice(1)} priority`);
  if(Object.hasOwn(patch,'due'))parts.push(`Due ${dateLabel(patch.due)}`);
  if(patch.project)parts.push(state.projects?.find(p=>p.id===patch.project)?.name||patch.project);
  if(patch.assignee)parts.push(state.members?.find(m=>m.id===patch.assignee)?.name||patch.assignee);
  return parts.join(' · ')||Object.keys(patch).join(', ');
}
function validOperations(proposal){
  if(!proposal||!Array.isArray(proposal.operations)||!proposal.operations.length||proposal.operations.length>100)return false;
  const allowed=new Set(['title','description','status','priority','assignee','start','due','project','tags','checklist']);
  return proposal.operations.every(op=>{
    if(!op||!['create','update'].includes(op.kind))return false;
    const patch=op.kind==='create'?op.fields:op.patch;
    if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!allowed.has(k)))return false;
    if(op.kind==='update'&&typeof op.id!=='string')return false;
    if(op.kind==='create'&&(typeof patch.title!=='string'||!patch.title.trim()))return false;
    if(patch.status&&!['backlog','progress','review','done'].includes(patch.status))return false;
    if(patch.priority&&!['low','medium','high','urgent'].includes(patch.priority))return false;
    return true;
  });
}
function proposalMarkup(message,state){
  const proposal=message.proposal;
  if(!validOperations(proposal))return '';
  const status=message.proposalState||'pending';
  const statusText={pending:'Needs review',applying:'Applying…',applied:'Applied',cancelled:'Cancelled',stale:'Out of date',error:'Needs attention'}[status]||'Needs review';
  return `<section class="agent-proposal" aria-label="${esc(proposal.title)} proposal"><header><span class="agent-proposal-symbol">${icon('layers',14)}</span><strong>${esc(proposal.title)}</strong><span class="agent-mini-label">${proposal.operations.length}</span></header><ol>${proposal.operations.map(op=>`<li><span class="agent-proposal-dot">${icon(op.kind==='create'?'plus':'check',11)}</span><div>${op.id?`<button type="button" class="agent-text-button agent-operation-title" data-task="${esc(op.id)}">${esc(op.title)}</button>`:`<strong class="agent-operation-title">${esc(op.title)}</strong>`}<small>${esc(operationSummary(op,state))}</small></div></li>`).join('')}</ol><footer>${status==='pending'?`<button type="button" class="agent-small-button agent-apply" data-apply="${esc(message.id)}">${icon('check',13)} Apply changes</button><button type="button" class="agent-small-button agent-cancel" data-cancel="${esc(message.id)}">Cancel</button>`:`<span class="agent-proposal-state agent-state-${esc(status)}">${icon(status==='applied'?'checkCircle':status==='applying'?'refresh':'clock',13)} ${statusText}</span>`}</footer>${message.proposalNote?`<p class="agent-proposal-note">${esc(message.proposalNote)}</p>`:''}</section>`;
}
function taskLinks(message,state){
  if(!Array.isArray(message.taskIds)||message.proposal)return '';
  const linked=message.taskIds.map(id=>state.tasks.find(t=>t.id===id)).filter(Boolean).slice(0,5);
  return linked.length?`<div class="agent-task-links">${linked.map(task=>`<button type="button" data-task="${esc(task.id)}" title="Open ${esc(task.title)}">${icon('checkCircle',11)}<span>${esc(task.title)}</span></button>`).join('')}</div>`:'';
}
function messageMarkup(message,state){
  return `<article class="agent-message agent-message-${message.role}" data-message-id="${esc(message.id)}"><div class="agent-message-heading"><span>${message.role==='assistant'?`${icon('sparkles',12)} Assistant`:'You'}</span><time datetime="${esc(message.at)}">${timeLabel(message.at)}</time></div><div class="agent-message-text">${esc(message.text)}</div>${taskLinks(message,state)}${proposalMarkup(message,state)}</article>`;
}

async function applyProposal(message,ctx,onStart=()=>{}){
  if(message.proposalState&&message.proposalState!=='pending')return {text:'This proposal is no longer pending.',changed:false};
  if(!validOperations(message.proposal))return {text:'This proposal cannot be applied. Ask for a new one.',changed:false};
  const before=ctx.getState(),operations=message.proposal.operations;
  const beforeIds=new Set(before.tasks.map(t=>t.id));
  const stale=operations.filter(op=>op.kind==='update').some(op=>{
    const task=before.tasks.find(t=>t.id===op.id);
    return !task||Object.entries(op.expected||{}).some(([key,value])=>JSON.stringify(task[key]??'')!==JSON.stringify(value));
  });
  if(stale){message.proposalState='stale';message.proposalNote='A task changed after this proposal was prepared. Run the instruction again to review a fresh proposal.';return {text:message.proposalNote,changed:false};}
  try{
    for(const op of operations)validateTask(op.kind==='create'?op.fields:{...before.tasks.find(t=>t.id===op.id),...op.patch});
  }catch(error){message.proposalState='error';message.proposalNote=`No changes applied. ${error?.message||'Review the task values and try again.'}`;return {text:message.proposalNote,changed:false};}
  message.proposalState='applying';
  onStart();
  let failure='';
  try{
    const creates=operations.filter(op=>op.kind==='create'),updates=operations.filter(op=>op.kind==='update');
    for(const op of creates)await ctx.createTask(op.fields);
    if(updates.length){
      const same=updates.every(op=>JSON.stringify(op.patch)===JSON.stringify(updates[0].patch));
      if(same&&updates.length>1&&typeof ctx.batchUpdate==='function')await ctx.batchUpdate(updates.map(op=>op.id),updates[0].patch);
      else for(const op of updates)await ctx.updateTask(op.id,op.patch);
    }
  }catch(error){failure=error?.message||'The workspace could not apply every change.';}
  const after=ctx.getState();
  const verified=operations.map(op=>op.kind==='update'?after.tasks.find(t=>t.id===op.id&&Object.entries(op.patch).every(([k,v])=>JSON.stringify(t[k]??'')===JSON.stringify(v))):after.tasks.find(t=>!beforeIds.has(t.id)&&t.title===op.fields.title));
  const count=verified.filter(Boolean).length;
  if(count===operations.length){
    message.proposalState='applied';message.proposalNote=`${count} ${count===1?'change':'changes'} saved to the workspace.`;
    return {text:`Applied ${count} ${count===1?'change':'changes'} to your tasks. The board, list, calendar, and timeline use the updated data.`,taskIds:verified.filter(Boolean).map(t=>t.id),changed:true};
  }
  message.proposalState='error';message.proposalNote=`${count} of ${operations.length} changes verified.${failure?` ${failure}`:' Run a fresh instruction to review the current state.'}`;
  return {text:message.proposalNote,taskIds:verified.filter(Boolean).map(t=>t.id),changed:count>0};
}

export function mountChat(host,ctx){
  let messages=loadMessages(),busy=false,disposed=false,infoOpen=false,applying=false;
  const listenerController=new AbortController(),signal=listenerController.signal;
  host.classList.add('agent-chat-host');
  host.innerHTML=`<section class="agent-chat" aria-label="Task assistant"><header class="agent-chat-header"><span class="agent-chat-mark">${icon('sparkles',18)}</span><div><strong>Task assistant</strong><button class="agent-provider" type="button" data-chat-action="info" aria-expanded="false">${adapterInfo.name} ${icon('chevronDown',10)}</button></div><span class="agent-chat-ready" title="Available locally"></span></header><div class="agent-provider-info" hidden><strong>A local task assistant</strong><p>These commands use deterministic rules and your current tasks. No AI provider is connected. Every task change needs your Apply action.</p></div><div class="agent-chat-messages" role="log" aria-label="Conversation" aria-live="polite"></div><div class="agent-chat-bottom"><div class="agent-suggestions" aria-label="Suggested instructions"><button type="button" data-prompt="Summarize project">${icon('layers',12)} Summary</button><button type="button" data-prompt="Show overdue tasks">${icon('clock',12)} Overdue</button><button type="button" data-prompt="Plan this week">${icon('calendar',12)} Plan week</button></div><form class="agent-composer" aria-label="Send an instruction"><textarea rows="2" maxlength="2000" aria-label="Message task assistant" placeholder="Ask about your tasks…"></textarea><div class="agent-composer-footer"><span class="agent-composer-hint">↵ send <span>·</span> ⇧↵ new line</span><button type="submit" class="agent-send" aria-label="Send message" disabled>${icon('arrowUp',16)}</button></div></form><div class="agent-chat-footnote">${icon('shield',10)} Changes are reviewed before applying.</div></div></section>`;
  const transcript=host.querySelector('.agent-chat-messages'),form=host.querySelector('form'),textarea=host.querySelector('textarea'),sendButton=host.querySelector('.agent-send');
  const persist=()=>saveMessages(messages);
  function renderMessages(scroll=true){
    if(disposed)return;
    const state=ctx.getState();
    transcript.innerHTML=messages.map(m=>messageMarkup(m,state)).join('')+(busy?'<div class="agent-busy" role="status"><span></span><span></span><span></span><small>Checking your tasks…</small></div>':'');
    if(scroll)transcript.scrollTop=transcript.scrollHeight;
    sendButton.disabled=busy||!textarea.value.trim();
    sendButton.setAttribute('aria-label',busy?'Assistant is responding':'Send message');
    host.querySelector('.agent-chat-ready').classList.toggle('is-busy',busy);
    for(const button of host.querySelectorAll('[data-prompt]'))button.disabled=busy;
    persist();
  }
  async function send(text,options={}){
    if(disposed||busy||!String(text).trim())return null;
    const value=String(text).trim().slice(0,2000);
    messages.push(newMessage('user',value));busy=true;renderMessages();
    if(!options.keepDraft){textarea.value='';textarea.style.height='';}
    let response;
    try{
      response=await respond(options.instruction||value,{...ctx.getState(),...options.contextOptions});
      if(disposed)return response;
      if(!response||typeof response.text!=='string')throw new Error('The adapter returned an invalid response.');
      const proposal=validOperations(response.proposal)?response.proposal:undefined;
      messages.push(newMessage('assistant',response.text,{taskIds:response.taskIds||[],...(proposal?{proposal,proposalState:'pending'}:{}),...(options.runId?{runId:options.runId}:{})}));
    }catch(error){
      response={text:`I couldn’t complete that instruction. ${error?.message||'Try again.'}`,reviewed:0,error:true};
      if(!disposed)messages.push(newMessage('assistant',response.text));
    }finally{busy=false;if(!disposed)renderMessages();}
    return response;
  }
  const chatAPI={send,isBusy:()=>busy};activeChat=chatAPI;
  form.addEventListener('submit',event=>{event.preventDefault();send(textarea.value);},{signal});
  textarea.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(textarea.value.trim()&&!busy)send(textarea.value);}},{signal});
  textarea.addEventListener('input',()=>{textarea.style.height='auto';textarea.style.height=`${Math.min(textarea.scrollHeight,126)}px`;sendButton.disabled=busy||!textarea.value.trim();},{signal});
  host.addEventListener('click',async event=>{
    const prompt=event.target.closest('[data-prompt]');if(prompt){await send(prompt.dataset.prompt);return;}
    const task=event.target.closest('[data-task]');if(task){const found=ctx.getState().tasks.some(t=>t.id===task.dataset.task);if(found)ctx.openTask(task.dataset.task);else ctx.notify('This task is no longer in the workspace.');return;}
    const info=event.target.closest('[data-chat-action="info"]');if(info){infoOpen=!infoOpen;info.setAttribute('aria-expanded',String(infoOpen));host.querySelector('.agent-provider-info').hidden=!infoOpen;return;}
    const cancel=event.target.closest('[data-cancel]');if(cancel){const message=messages.find(m=>m.id===cancel.dataset.cancel);if(message&&(!message.proposalState||message.proposalState==='pending')){message.proposalState='cancelled';message.proposalNote='No task changes applied.';if(message.runId){const run=runtime.runs.find(r=>r.id===message.runId);if(run)run.outcome='Cancelled';emit();}renderMessages(false);}return;}
    const apply=event.target.closest('[data-apply]');if(apply&&!applying){
      const message=messages.find(m=>m.id===apply.dataset.apply);if(!message)return;
      applying=true;apply.disabled=true;
      try{
        const result=await applyProposal(message,ctx,()=>renderMessages(false));
        messages.push(newMessage('assistant',result.text,{taskIds:result.taskIds||[]}));
        if(message.runId){const run=runtime.runs.find(r=>r.id===message.runId);if(run)run.outcome=message.proposalState==='applied'?'Applied':message.proposalState==='stale'?'Out of date':'Needs attention';emit();}
        if(result.changed)ctx.notify('Agent changes saved.');
      }catch(error){message.proposalState='error';message.proposalNote=error?.message||'Could not apply this proposal.';}
      finally{applying=false;renderMessages();}
    }
  },{signal});
  const eventHandler=event=>{
    const text=typeof event.detail==='string'?event.detail:event.detail?.text;
    if(!text)return;
    if(busy){ctx.notify('The assistant is finishing the current instruction.');return;}
    send(text,{keepDraft:true});
  };
  window.addEventListener('omni:agent-message',eventHandler,{signal});
  renderMessages();
  return ()=>{disposed=true;listenerController.abort();if(activeChat===chatAPI)activeChat=null;persist();host.classList.remove('agent-chat-host');};
}

async function runAgent(agent,ctx){
  if(!agent.enabled||agent.busy)return;
  if(activeChat?.isBusy()){ctx.notify('The assistant is finishing the current instruction.');return;}
  const run={id:uid(),agentId:agent.id,agentName:agent.name,at:new Date().toISOString(),outcome:'Running',reviewed:0,proposalCount:0};
  runtime.runs.unshift(run);runtime.runs=runtime.runs.slice(0,30);agent.busy=true;emit();
  const contextOptions={scopeProject:agent.config.project,maxTasks:agent.config.maxTasks,includeOverdue:agent.config.includeOverdue,includeCompleted:agent.config.includeCompleted};
  try{
    window.dispatchEvent(new CustomEvent('omni:open-chat'));
    const response=activeChat?await activeChat.send(`Run ${agent.name}`,{instruction:agent.prompt,contextOptions,runId:run.id,keepDraft:true}):await respond(agent.prompt,{...ctx.getState(),...contextOptions});
    if(!response)throw new Error('The assistant is busy.');
    run.response=response;run.reviewed=response.reviewed||0;run.proposalCount=response.proposal?.operations?.length||0;
    run.outcome=response.error?'Failed':response.proposal?'Needs review':'Completed';
    if(!activeChat)run.fallbackMessage=newMessage('assistant',response.text,{...(response.proposal?{proposal:response.proposal,proposalState:'pending'}:{}),taskIds:response.taskIds||[],runId:run.id});
    ctx.notify(`${agent.name}: ${run.outcome.toLowerCase()}.`);
  }catch(error){run.outcome='Failed';run.error=error?.message||'Could not run this agent.';ctx.notify(run.error);}
  finally{agent.busy=false;emit();}
}

export function renderAgents(host,ctx){
  let disposed=false,configId=null,selectedRun=null;
  const controller=new AbortController(),signal=controller.signal;
  host.classList.add('agent-view-host');
  function render(){
    if(disposed)return;
    const state=ctx.getState(),enabled=runtime.agents.filter(a=>a.enabled).length;
    const agents=runtime.agents.filter(a=>runtime.filter==='all'||(runtime.filter==='enabled'?a.enabled:!a.enabled));
    host.innerHTML=`<section class="agent-view"><div class="agent-page-heading"><div><span class="agent-eyebrow">WORKSPACE ASSISTANTS</span><h2>A little help, on demand.</h2><p>Run a routine. Review its work. Keep the final say.</p></div><span class="agent-engine-badge">${icon('bolt',13)} ${adapterInfo.name}</span></div><div class="agent-view-toolbar"><div class="agent-view-tabs" aria-label="Filter agents">${[['all','All agents',runtime.agents.length],['enabled','Enabled',enabled],['paused','Paused',runtime.agents.length-enabled]].map(([id,label,count])=>`<button type="button" data-filter="${id}" class="${runtime.filter===id?'is-active':''}" aria-pressed="${runtime.filter===id}">${label}<span>${count}</span></button>`).join('')}</div><span class="agent-run-mode">${icon('play',12)} Run manually</span></div><div class="agent-cards">${agents.map(agent=>{
      const last=runtime.runs.find(r=>r.agentId===agent.id),project=state.projects.find(p=>p.id===agent.config.project);
      return `<article class="agent-card ${agent.enabled?'':'is-paused'}"><div class="agent-card-top"><span class="agent-card-icon">${icon(agent.icon,21)}</span><button type="button" class="agent-enable ${agent.enabled?'is-enabled':''}" role="switch" aria-checked="${agent.enabled}" aria-label="Enable ${agent.name}" data-toggle-agent="${agent.id}"><i></i></button></div><h3>${agent.name}</h3><p>${agent.description}</p><div class="agent-card-tags"><span>${icon('folder',11)} ${esc(project?.name||'All projects')}</span><span>${agent.enabled?'Enabled':'Paused'}</span></div><div class="agent-card-checkpoint">${icon('clock',12)} ${last?`Last run ${timeLabel(last.at)}`:'No runs yet'}</div><div class="agent-card-actions"><button type="button" class="agent-configure" data-configure="${agent.id}">${icon('settings',13)} Configure</button><button type="button" class="agent-run-button" data-run-agent="${agent.id}" ${!agent.enabled||agent.busy?'disabled':''} title="${agent.enabled?'Run this local routine':'Enable this agent to run it'}">${icon(agent.busy?'refresh':'play',13)} ${agent.busy?'Running…':'Run agent'}</button></div></article>`;
    }).join('')}</div><div class="agent-history-heading"><h3>Run history <span>${runtime.runs.length}</span></h3><span>Session checkpoints</span></div>${runtime.runs.length?`<div class="agent-history-wrap"><table class="agent-history"><thead><tr><th>Agent</th><th>Reviewed</th><th>Outcome</th><th>Time</th><th><span class="agent-sr-only">View result</span></th></tr></thead><tbody>${runtime.runs.map(run=>`<tr><td><span class="agent-history-icon">${icon(run.agentId==='triage'?'inbox':run.agentId==='launch'?'target':'list',14)}</span>${esc(run.agentName)}</td><td>${run.reviewed} tasks</td><td><span class="agent-run-outcome ${run.outcome==='Needs review'?'needs-review':run.outcome==='Applied'||run.outcome==='Completed'?'is-complete':''}">${esc(run.outcome)}</span></td><td>${timeLabel(run.at)}</td><td><button type="button" class="agent-history-open" data-open-run="${run.id}" aria-label="View ${esc(run.agentName)} run at ${timeLabel(run.at)}">${icon('external',13)}</button></td></tr>`).join('')}</tbody></table></div>`:`<div class="agent-history-empty"><span>${icon('clock',22)}</span><strong>Your first checkpoint starts here</strong><p>Run an enabled agent to see what it reviewed and what changed.</p></div>`}<div class="agent-view-note">${icon('shield',13)} Local routines use your current tasks. They never send messages or apply changes without your review.</div></section>`;
    if(configId)renderConfig(state);
    if(selectedRun)renderRun(state);
  }
  function renderConfig(state){
    const agent=runtime.agents.find(a=>a.id===configId);if(!agent)return;
    const dialog=document.createElement('dialog');dialog.className='agent-config-dialog';
    dialog.setAttribute('aria-labelledby','agent-config-title');
    dialog.innerHTML=`<form data-agent-config="${agent.id}"><header><div><span class="agent-eyebrow">CONFIGURE AGENT</span><h3 id="agent-config-title">${agent.name}</h3></div><button type="button" class="agent-dialog-close" data-close-config aria-label="Close configuration">${icon('close',18)}</button></header><label>Project scope<select name="project"><option value="all">All projects</option>${state.projects.map(p=>`<option value="${esc(p.id)}" ${agent.config.project===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label>Maximum tasks per proposal<input type="number" name="maxTasks" min="1" max="12" required value="${agent.config.maxTasks}"><small>Applies to plans, suggestions, and task references.</small></label>${agent.id==='triage'?`<label class="agent-checkbox-label"><input type="checkbox" name="includeOverdue" ${agent.config.includeOverdue?'checked':''}><span>Include overdue tasks alongside urgent tasks</span></label>`:agent.id==='standup'?`<label class="agent-checkbox-label"><input type="checkbox" name="includeCompleted" ${agent.config.includeCompleted?'checked':''}><span>Include the board’s total completed count</span></label>`:'<p class="agent-config-info">Tasks are ordered by priority, then existing due date. Proposed deadlines fall on the remaining weekdays.</p>'}<footer><span>Saved for this session</span><button type="submit" class="agent-small-button agent-apply">Save settings</button></footer></form>`;
    host.appendChild(dialog);dialog.showModal();
    dialog.addEventListener('cancel',event=>{event.preventDefault();configId=null;render();},{once:true});
  }
  function renderRun(state){
    const run=runtime.runs.find(r=>r.id===selectedRun);if(!run)return;
    const dialog=document.createElement('dialog');dialog.className='agent-run-dialog';dialog.setAttribute('aria-labelledby','agent-run-title');
    const message=run.fallbackMessage||newMessage('assistant',run.response?.text||run.error||'This run is still in progress.',{taskIds:run.response?.taskIds||[]});
    dialog.innerHTML=`<header><div><span class="agent-eyebrow">RUN CHECKPOINT · ${timeLabel(run.at)}</span><h3 id="agent-run-title">${esc(run.agentName)}</h3></div><button type="button" class="agent-dialog-close" data-close-run aria-label="Close run detail">${icon('close',18)}</button></header><div class="agent-run-detail-body">${messageMarkup(message,state)}${run.proposalCount&&!run.fallbackMessage?`<p class="agent-run-review-note">${run.proposalCount} proposed ${run.proposalCount===1?'change':'changes'} · ${esc(run.outcome)}. Review the proposal in the assistant conversation.</p><button type="button" class="agent-small-button agent-apply" data-show-chat>Open conversation</button>`:''}</div>`;
    host.appendChild(dialog);dialog.showModal();
    dialog.addEventListener('cancel',event=>{event.preventDefault();selectedRun=null;render();},{once:true});
  }
  host.addEventListener('click',async event=>{
    const filter=event.target.closest('[data-filter]');if(filter){runtime.filter=filter.dataset.filter;render();return;}
    const toggle=event.target.closest('[data-toggle-agent]');if(toggle){const agent=runtime.agents.find(a=>a.id===toggle.dataset.toggleAgent);agent.enabled=!agent.enabled;emit();host.querySelector(`[data-toggle-agent="${agent.id}"]`)?.focus();return;}
    const run=event.target.closest('[data-run-agent]');if(run){const agent=runtime.agents.find(a=>a.id===run.dataset.runAgent);await runAgent(agent,ctx);return;}
    const config=event.target.closest('[data-configure]');if(config){configId=config.dataset.configure;render();return;}
    if(event.target.closest('[data-close-config]')){configId=null;render();return;}
    const checkpoint=event.target.closest('[data-open-run]');if(checkpoint){selectedRun=checkpoint.dataset.openRun;render();return;}
    if(event.target.closest('[data-close-run]')){selectedRun=null;render();return;}
    if(event.target.closest('[data-show-chat]')){selectedRun=null;render();window.dispatchEvent(new CustomEvent('omni:open-chat'));return;}
    const task=event.target.closest('[data-task]');if(task){ctx.openTask(task.dataset.task);return;}
    const apply=event.target.closest('[data-apply]');if(apply){const run=runtime.runs.find(r=>r.fallbackMessage?.id===apply.dataset.apply);if(run){apply.disabled=true;const result=await applyProposal(run.fallbackMessage,ctx);run.outcome=run.fallbackMessage.proposalState==='applied'?'Applied':'Needs attention';ctx.notify(result.text);emit();}return;}
    const cancel=event.target.closest('[data-cancel]');if(cancel){const run=runtime.runs.find(r=>r.fallbackMessage?.id===cancel.dataset.cancel);if(run){run.fallbackMessage.proposalState='cancelled';run.outcome='Cancelled';emit();}}
  },{signal});
  host.addEventListener('submit',event=>{
    const form=event.target.closest('[data-agent-config]');if(!form)return;
    event.preventDefault();if(!form.reportValidity())return;
    const agent=runtime.agents.find(a=>a.id===form.dataset.agentConfig),data=new FormData(form);
    agent.config={...agent.config,project:String(data.get('project')||'all'),maxTasks:Math.max(1,Math.min(12,Number(data.get('maxTasks'))||5)),...(agent.id==='triage'?{includeOverdue:data.has('includeOverdue')}:{ }),...(agent.id==='standup'?{includeCompleted:data.has('includeCompleted')}:{ })};
    configId=null;emit();ctx.notify(`${agent.name} settings saved.`);
  },{signal});
  runtime.listeners.add(render);render();
  return ()=>{disposed=true;controller.abort();runtime.listeners.delete(render);for(const dialog of host.querySelectorAll('dialog'))dialog.close();host.classList.remove('agent-view-host');};
}
