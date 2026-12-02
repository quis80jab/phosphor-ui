export const STORAGE_KEY='omni-saas-workspace-v1';
export const TODAY=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const members=[{id:'ben',name:'Ben',initials:'B',color:'#dbe7dd'},{id:'maya',name:'Maya Chen',initials:'MC',color:'#eaded2'},{id:'alex',name:'Alex Rivera',initials:'AR',color:'#dce3f0'},{id:'sarah',name:'Sarah Park',initials:'SP',color:'#e8deed'}];
export const projects=[{id:'launch',name:'Platform launch',color:'#779a86'},{id:'design',name:'Design system',color:'#b09d83'},{id:'growth',name:'Growth experiments',color:'#949fbc'}];
const statuses=['backlog','progress','review','done'], priorities=['low','medium','high','urgent'];
export function defaultLayout(){return [
 {id:'widget-chart',type:'chart',title:'The bigger picture',text:'Progress across the week',x:0,y:0,w:8,h:5,showTitle:true},
 {id:'widget-metric',type:'metric',title:'Tasks in motion',text:'A snapshot of your project',x:8,y:0,w:4,h:2,showTitle:true},
 {id:'widget-progress',type:'progress',title:'A little closer',text:'Every completed task counts',x:8,y:2,w:4,h:3,showTitle:true},
 {id:'widget-tasks',type:'tasks',title:'Next up',text:'The work worth focusing on',x:0,y:5,w:5,h:5,showTitle:true},
 {id:'widget-note',type:'text',title:'A space to think',text:'Build a workspace that fits the way you work.\n\nDrag a block from the library. Resize it from the bottom-right corner. Make the words your own — or remove them entirely.',x:5,y:5,w:4,h:5,showTitle:true},
 {id:'widget-agent',type:'agent',title:'A helpful starting point',text:'Turn an idea into a next step.',x:9,y:5,w:3,h:5,showTitle:true},
]}
export function validateLayout(layout){
 if(!Array.isArray(layout)||layout.length>80)throw Error('A canvas must contain at most 80 widgets.');
 const ids=new Set(),types=['text','metric','chart','tasks','calendar','activity','progress','agent','clock'];
 const validated=layout.map(w=>{
  if(!w||typeof w.id!=='string'||!w.id||ids.has(w.id)||!types.includes(w.type))throw Error('Every widget needs a unique ID and supported type.');
  ids.add(w.id);
  if(!['x','y','w','h'].every(k=>Number.isInteger(w[k]))||w.x<0||w.y<0||w.w<2||w.h<2||w.w>12||w.h>24||w.x+w.w>12||w.y>500)throw Error('Widget dimensions must fit the 12-column grid.');
  return {...w,title:String(w.title??''),text:String(w.text??''),showTitle:w.showTitle!==false};
 });
 for(let i=0;i<validated.length;i++)for(let j=i+1;j<validated.length;j++){
  const a=validated[i],b=validated[j];
  if(a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y)throw Error('Widgets cannot overlap. Move or resize them before saving.');
 }
 return validated;
}
const seeds=[
 ['Design the onboarding experience','progress','high','maya','2026-11-30','2026-12-04','launch',['Design','Experience'],'Create a welcoming first-run experience. Map the welcome screen, workspace setup, and first successful action.'],
 ['Build the command palette','progress','medium','alex','2026-12-01','2026-12-05','launch',['Engineering'],'Make every important action accessible from one keyboard-first search bar.'],
 ['Review component documentation','review','medium','ben','2026-11-26','2026-12-02','launch',['Documentation'],'Check the component API, interaction states, accessibility notes, and usage examples.'],
 ['Set up workspace permissions','backlog','high','sarah','2026-12-03','2026-12-08','launch',['Engineering'],'Define owner, editor, and viewer roles. Record expected access for each workspace action.'],
 ['Connect billing events','backlog','medium','alex','2026-12-05','2026-12-11','launch',['Integration'],'Plan the events and subscription lifecycle for the billing adapter.'],
 ['Responsive navigation','done','medium','maya','2026-11-25','2026-11-30','launch',['Design'],'Adapt the shell and project navigation for desktop and mobile.'],
 ['Write the welcome sequence','review','low','sarah','2026-11-28','2026-12-03','launch',['Content'],'Draft three concise messages that help new members reach their first useful result.'],
 ['Accessibility walkthrough','progress','high','ben','2026-11-30','2026-12-06','launch',['Quality'],'Test keyboard navigation, focus management, labels, and color contrast.'],
 ['Polish empty states','backlog','low','maya','2026-12-04','2026-12-07','launch',['Design'],'Help people take the next useful action when lists, boards, and searches are empty.'],
 ['Prototype the activity feed','progress','medium','alex','2026-11-30','2026-12-03','launch',['Engineering'],'Show changes with a clear action, person, and timestamp.'],
 ['Define the launch checklist','done','medium','ben','2026-11-24','2026-12-01','launch',['Planning'],'Agree on the minimum set of launch criteria and owners.'],
 ['Invite the first team','review','medium','sarah','2026-12-01','2026-12-04','launch',['Operations'],'Prepare the demo team workspace and confirm each member can complete their workflow.'],
 ['Review launch dependencies','backlog','urgent','sarah','2026-11-28','2026-12-01','launch',['Planning'],'Resolve the remaining dependencies before the next launch checkpoint.'],
 ['Publish typography tokens','done','medium','ben','2026-11-25','2026-12-01','design',['Foundations'],'Document type sizes, weights, and rhythm across the UI.'],
 ['Refine form validation states','progress','high','maya','2026-12-01','2026-12-05','design',['Components'],'Cover errors, empty values, helper copy, and successful submission.'],
 ['Unify status colors','review','low','alex','2026-12-02','2026-12-06','design',['Foundations'],'Review the use of neutral, success, attention, and critical colors.'],
 ['Plan activation experiment','backlog','medium','sarah','2026-12-03','2026-12-09','growth',['Research'],'Define the hypothesis, audience, event, and success metric for the first experiment.'],
 ['Explore first-week retention','progress','high','ben','2026-12-01','2026-12-07','growth',['Analytics'],'Compare cohorts and list actionable opportunities for the onboarding experience.'],
];
export function seedState(){return {version:1,workspaceName:'Omni workspace',theme:'light',layout:defaultLayout(),tasks:seeds.map((r,i)=>({id:`OM-${101+i}`,title:r[0],status:r[1],priority:r[2],assignee:r[3],start:r[4],due:r[5],project:r[6],tags:r[7],description:r[8],checklist:i===0?[{id:'c1',text:'Map the first-run journey',done:true},{id:'c2',text:'Design welcome screen',done:true},{id:'c3',text:'Review with the team',done:false}]:i===1?[{id:'c1',text:'Search and keyboard navigation',done:true},{id:'c2',text:'Command actions',done:false}]:[],createdAt:'2026-11-25T15:00:00.000Z'})),activity:[{id:'a-seed',text:'Workspace is ready. Your first release starts here.',time:'2026-12-02T09:00:00.000Z',kind:'workspace'}]}}
function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v}
export function validateTask(t){if(!t||typeof t!=='object')throw Error('A task must be an object.');if(typeof t.title!=='string'||!t.title.trim())throw Error('Give the task a title.');if(t.title.trim().length>160)throw Error('Keep the title under 160 characters.');if(!statuses.includes(t.status))throw Error('Choose a valid status.');if(!priorities.includes(t.priority))throw Error('Choose a valid priority.');if(!projects.some(p=>p.id===t.project))throw Error('Choose a project.');if(t.assignee&&!members.some(m=>m.id===t.assignee))throw Error('Choose a valid assignee.');if(!validDate(t.start)||!validDate(t.due))throw Error('Choose valid start and due dates.');if(t.start>t.due)throw Error('Due date must be on or after the start date.');return {...t,title:t.title.trim(),description:String(t.description||'').slice(0,6000),tags:Array.isArray(t.tags)?t.tags.filter(x=>typeof x==='string').slice(0,8):[],checklist:Array.isArray(t.checklist)?t.checklist.filter(x=>x&&typeof x.text==='string').map((x,i)=>({id:String(x.id||i),text:x.text.slice(0,200),done:!!x.done})).slice(0,30):[]}}
export function validateImport(value){if(!value||value.version!==1||!Array.isArray(value.tasks))throw Error('Choose a version 1 OMNI workspace export.');if(value.tasks.length>5000)throw Error('This starter supports up to 5,000 tasks.');const ids=new Set();const tasks=value.tasks.map(t=>{if(typeof t.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(t.id)||ids.has(t.id))throw Error('Every task needs a unique ID using letters, digits, dashes, or underscores.');ids.add(t.id);return validateTask(t)});return {version:1,layout:value.layout===undefined?defaultLayout():validateLayout(value.layout),workspaceName:String(value.workspaceName||'Omni workspace').slice(0,60),theme:value.theme==='dark'?'dark':'light',tasks,activity:Array.isArray(value.activity)?value.activity.filter(x=>x&&typeof x.text==='string').slice(0,100):[]}}
export function createStore(storage){let state=seedState(),listeners=new Set(),undoStack=[],persistence='saved';try{if(storage===undefined)storage=globalThis.localStorage;const raw=storage?.getItem(STORAGE_KEY);if(raw)state=validateImport(JSON.parse(raw));if(!storage)persistence='unavailable'}catch{persistence='unavailable'}
 const emit=()=>listeners.forEach(fn=>fn(state));
 const persist=()=>{try{storage?.setItem(STORAGE_KEY,JSON.stringify(state));persistence=storage?'saved':'unavailable'}catch{persistence='unavailable'}};
 const commit=(next,text,kind='task')=>{undoStack.push(structuredClone(state));if(undoStack.length>25)undoStack.shift();state={...next,activity:[{id:globalThis.crypto?.randomUUID?.()||String(Date.now()),text,time:new Date().toISOString(),kind},...state.activity].slice(0,100)};persist();emit();return state};
 const nextId=()=>`OM-${Math.max(100,...state.tasks.map(t=>Number(t.id.replace(/^OM-/,''))||100))+1}`;
 const store={getState:()=>state,getPersistence:()=>persistence,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)},createTask(fields){const task=validateTask({title:'',description:'',status:'backlog',priority:'medium',assignee:'ben',start:TODAY,due:TODAY,project:'launch',tags:[],checklist:[],...fields,id:nextId(),createdAt:new Date().toISOString()});commit({...state,tasks:[...state.tasks,task]},`Created “${task.title}”`);return task},updateTask(id,patch){const old=state.tasks.find(t=>t.id===id);if(!old)throw Error('This task no longer exists.');const task=validateTask({...old,...patch,id:old.id});commit({...state,tasks:state.tasks.map(t=>t.id===id?task:t)},`Updated “${task.title}”`);return task},batchUpdate(ids,patch){const set=new Set(ids);if(!set.size)return;const tasks=state.tasks.map(t=>set.has(t.id)?validateTask({...t,...patch,id:t.id}):t);commit({...state,tasks},`Updated ${tasks.filter(t=>set.has(t.id)).length} selected tasks`)},deleteTasks(ids){const set=new Set(ids),count=state.tasks.filter(t=>set.has(t.id)).length;if(!count)return;commit({...state,tasks:state.tasks.filter(t=>!set.has(t.id))},`Removed ${count} task${count===1?'':'s'}`)},setPreferences(patch){state={...state,...patch,tasks:state.tasks};persist();emit()},importState(value){const next=validateImport(value);commit(next,`Imported ${next.tasks.length} tasks`,'workspace')},setLayout(layout,reason='Updated the dashboard canvas'){commit({...state,layout:validateLayout(layout)},reason,'canvas')},reset(){commit(seedState(),'Restored example workspace','workspace')},undo(){if(!undoStack.length)return false;state=undoStack.pop();persist();emit();return true},canUndo:()=>undoStack.length>0};return store}
