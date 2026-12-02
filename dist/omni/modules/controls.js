export const families = [
  ['workspace','Workspace switcher'],['navigation','Navigation'],['tabs','Segmented tabs'],['search','Search field'],['date','Date controls'],['period','Period selector'],['profile','Profile menu'],['actions','Action buttons'],['notifications','Notifications'],['toggle','Icon toggles'],['devices','Device list'],['streak','Goal streak'],['countdown','Clock & countdown'],['schedule','Routine schedule']
].map(([id,name])=>({id,name}));

const paths={
  grid:'M3 3h6v6H3z M15 3h6v6h-6z M3 15h6v6H3z M15 15h6v6h-6z',
  chart:'M4 20V10m8 10V4m8 16v-7',
  clock:'M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  chevron:'m9 5 7 7-7 7',chevrons:'m9 8 3-3 3 3m-6 8 3 3 3-3',
  plus:'M12 5v14M5 12h14',check:'m5 12 4 4L19 6',search:'M10.5 17a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13M16 16l5 5',
  bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  eye:'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12 M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  mute:'m3 3 18 18M9 5l4-3v12M5 9H2v6h5l6 7v-3M17 7a8 8 0 0 1 3 7',
  sound:'M8 8 13 3v18l-5-5H3V8z M17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14',
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10',
  device:'M8 3h8v18H8zM10 18h4',refresh:'M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 14 6M4 12a8 8 0 0 0 14 6',
  note:'M5 3h14v18H5z M8 8h8M8 12h8M8 16h5',user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a8 8 0 0 1 16 0v2',
  tune:'M5 3v6m0 4v8M12 3v11m0 4v3M19 3v2m0 4v12 M2 9h6M9 14h6M16 5h6',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  wind:'M3 8h13a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h6',
  music:'M9 18V4l11-2v14M9 7l11-2 M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0M20 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0',
  pause:'M8 5v14M16 5v14',play:'m8 4 13 8-13 8z',stop:'M6 6h12v12H6z',calendar:'M4 5h16v16H4z M8 2v6M16 2v6M4 10h16'
};
const icon=(name,cls='')=>`<svg class="ctrl-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.grid}"/></svg>`;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(text,extra='',kind='')=>`<button type="button" class="ctrl-button ${kind}" ${extra}>${text}</button>`;
const formatDay=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});

export function mount(id,host,ctx={}){
  let alive=true; const timers=[]; let interval;
  const root=document.createElement('div');root.className=`ctrl-demo ctrl-${id}`;host.replaceChildren(root);
  const src=ctx.item||{};const name=src.name||'';const compact=!!ctx.compact;
  const notify=message=>ctx.notify?.(message);
  const later=(fn,ms)=>{const t=setTimeout(()=>{if(alive)fn();},ms);timers.push(t);};
  const on=(selector,event,fn)=>root.querySelectorAll(selector).forEach(el=>el.addEventListener(event,fn));
  const status=t=>`<span class="ctrl-caption" aria-live="polite">${escape(t)}</span>`;

  if(id==='workspace'){
    let chosen=name.includes('Nocturne')||src.source==='sleep'?'Nocturne':'Omni Studio';let opened=false;
    const options=['Omni Studio','Nocturne','Field Operations'];
    const draw=()=>{
      root.innerHTML=btn(`<span class="ctrl-workspace-mark">${icon('grid')}</span><span class="ctrl-text"><strong>${chosen}</strong><small>${chosen==='Nocturne'?'Sleep & recovery':'Personal workspace'}</small></span>${icon('chevrons')}`,'aria-label="Choose workspace" aria-expanded="'+opened+'"','ctrl-workspace-button')+
        (opened?`<div class="ctrl-workspace-options" role="group" aria-label="Workspaces">${options.map(o=>btn(`${o}${chosen===o?icon('check'):''}`,`data-option="${o}"`)).join('')}</div>`:status('Switch between your workspaces'));
      on('.ctrl-workspace-button','click',()=>{opened=!opened;draw();});on('[data-option]','click',e=>{chosen=e.currentTarget.dataset.option;opened=false;draw();notify(`Switched to ${chosen}`);});
    };draw();
  }
  if(id==='navigation'){
    const financial=src.source==='finance';const items=financial?[['grid','Portfolio'],['chart','Markets'],['tune','Flow'],['user','Account']]:[['grid','Overview'],['chart','Analytics'],['calendar','Schedule'],['tune','Settings']];let selected=0;
    const draw=()=>{root.innerHTML=`<nav class="ctrl-nav" aria-label="Demo sections">${items.map(([i,n],j)=>btn(`${icon(i)}<span>${n}</span>`,`data-index="${j}" aria-current="${selected===j?'page':'false'}"`,selected===j?'ctrl-selected':'')).join('')}</nav><div class="ctrl-route">${icon(items[selected][0])}<span>${items[selected][1]}</span><span class="ctrl-soft-tag">${selected===0?'Home':'Selected'}</span></div>`;
    on('[data-index]','click',e=>{selected=+e.currentTarget.dataset.index;draw();});};draw();
  }
  if(id==='tabs'){
    let labels=['Overview','Activity','Insights'];
    if(/Tonight/.test(name))labels=['Tonight','Trends'];else if(/category/i.test(name))labels=['All','Watchlist','Crypto'];else if(/Order.flow/.test(name))labels=['Heatmap','Footprint','Tape'];else if(/notification channel/i.test(name))labels=['Phone','Email'];else if(/autonomy/i.test(name))labels=['Alert','Ask','Auto'];else if(/period/i.test(name))labels=['7D','30D','90D'];
    let selected=0;
    const draw=()=>{root.innerHTML=`<div class="ctrl-segment" role="tablist" aria-label="Demo views">${labels.map((x,i)=>btn(x,`role="tab" data-index="${i}" aria-selected="${i===selected}" tabindex="${i===selected?0:-1}"`,i===selected?'ctrl-selected':'')).join('')}</div><div class="ctrl-tab-panel" role="tabpanel"><span class="ctrl-mini-bars">${[40,65,42,74,56,90,64,80].map((x,i)=>`<i style="height:${(x+selected*18+i*selected)%70+25}%"></i>`).join('')}</span><span><strong>${labels[selected]}</strong><small>${['Your current snapshot','Recent changes','A closer look'][selected%3]}</small></span></div>`;
      on('[role=tab]','click',e=>{selected=+e.currentTarget.dataset.index;draw();});on('[role=tab]','keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();selected=e.key==='Home'?0:e.key==='End'?labels.length-1:(selected+(e.key==='ArrowRight'?1:-1)+labels.length)%labels.length;draw();root.querySelector('[aria-selected=true]').focus();}});};draw();
  }
  if(id==='search'){
    const data=src.source==='finance'?['Monero · XMR','Bitcoin · BTC','Nvidia · NVDA','Solana · SOL']:src.source==='sleep'?['Last night','Sleep notes','Recovery trends','Wind-down routine']:['Overview dashboard','Revenue report','Field operations','Sleep analytics'];
    root.innerHTML=`<label class="ctrl-search-box">${icon('search')}<input aria-label="Search components" placeholder="${src.source==='finance'?'Search assets…':'Search anything…'}" autocomplete="off"><kbd>↵</kbd></label><div class="ctrl-search-results" aria-live="polite"></div>`;
    const input=root.querySelector('input'),results=root.querySelector('.ctrl-search-results');
    const draw=()=>{const q=input.value.trim();const found=data.filter(x=>x.toLowerCase().includes(q.toLowerCase()));results.innerHTML=q?(found.length?found.slice(0,compact?1:3).map(x=>btn(`${icon('search')}<span>${x}</span>`,`data-result="${x}"`)).join(''):status('No matching results')):status('Try “'+(src.source==='finance'?'Bitcoin':src.source==='sleep'?'Sleep':'Revenue')+'”');on('[data-result]','click',e=>{input.value=e.currentTarget.dataset.result;results.innerHTML=`<span class="ctrl-search-picked">${icon('check')} Opened ${escape(input.value)}</span>`;});};
    input.addEventListener('input',draw);input.addEventListener('keydown',e=>{if(e.key==='Enter'){const result=results.querySelector('button');if(result)result.click();}if(e.key==='Escape'){input.value='';draw();}});draw();
  }
  if(id==='date'){
    let day=new Date('2026-11-20T12:00:00Z');let picker=false;
    const draw=()=>{root.innerHTML=`<div class="ctrl-date-pager">${btn(icon('chevron','ctrl-flip'),'data-step="-1" aria-label="Previous day"','ctrl-square')}<button type="button" class="ctrl-date-label" aria-label="Choose date" aria-expanded="${picker}"><strong>${day.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})}</strong><small>${src.source==='sleep'?'NIGHT '+(142+Math.round((day-new Date('2026-11-20T12:00:00Z'))/86400000)):'Daily overview'}</small></button>${btn(icon('chevron'),'data-step="1" aria-label="Next day"','ctrl-square')}</div>${picker?`<input class="ctrl-date-input" type="date" aria-label="Select date" value="${day.toISOString().slice(0,10)}">`:`<div class="ctrl-week">${Array.from({length:7},(_,i)=>{const d=new Date(day);d.setUTCDate(day.getUTCDate()+i-3);return btn(String(d.getUTCDate()),`data-offset="${i-3}" aria-label="Select ${formatDay(d)}"`,i===3?'ctrl-selected':'');}).join('')}</div>`}`;
      on('[data-step]','click',e=>{day.setUTCDate(day.getUTCDate()+Number(e.currentTarget.dataset.step));draw();});on('[data-offset]','click',e=>{day.setUTCDate(day.getUTCDate()+Number(e.currentTarget.dataset.offset));draw();});on('.ctrl-date-label','click',()=>{picker=!picker;draw();});on('input','change',e=>{if(e.target.value){day=new Date(e.target.value+'T12:00:00Z');picker=false;draw();}});};draw();
  }
  if(id==='period'){
    let selected='7';const draw=()=>{root.innerHTML=`<div class="ctrl-period-row"><span class="ctrl-caption">Health trend</span><label class="ctrl-select-wrap"><select aria-label="Chart period">${['7','30','90'].map(x=>`<option value="${x}" ${selected===x?'selected':''}>${x} days</option>`).join('')}</select>${icon('chevron')}</label></div><div class="ctrl-period-chart" aria-label="${selected}-day sample trend">${Array.from({length:14},(_,i)=>`<i style="height:${25+(i*23+Number(selected)*3)%70}%"></i>`).join('')}</div>`;on('select','change',e=>{selected=e.target.value;draw();});};draw();
  }
  if(id==='profile'){
    let open=false,available=true;
    const draw=()=>{root.innerHTML=btn(`<span class="ctrl-avatar">LK</span><span class="ctrl-text"><strong>Leon Kennedy</strong><small>${available?'Available':'Away'} <span>· Pro account</span></small></span>${icon('chevrons')}`,'aria-label="Open profile menu" aria-expanded="'+open+'"','ctrl-profile-button')+(open?`<div class="ctrl-profile-menu"><label><span>${icon('user')} Availability</span><input type="checkbox" role="switch" aria-label="Available status" ${available?'checked':''}></label></div>`:`<div class="ctrl-profile-summary"><span>Member since 2024</span><span class="ctrl-soft-tag">PRO</span></div>`);
    on('.ctrl-profile-button','click',()=>{open=!open;draw();});on('input','change',e=>{available=e.target.checked;draw();});};draw();
  }
  if(id==='actions'){
    let mode='idle',saved='',reminder=false,routine=false,preference=true;
    let amount=250,quantity=4;const selectedAssets=new Set(['XMR','NVDA']);
    const primary=name?name.replace(/ button$/i,'').replace(/ action$/i,''):'Add note';
    const kind=/^(Buy|Sell|Transfer)$/i.test(primary)?'transaction':/approve/i.test(primary)?'approval':/edit order/i.test(primary)?'order':/deploy/i.test(primary)?'agent':/asset|watchlist/i.test(primary)?'watchlist':/settings|connectivity/i.test(primary)?'settings':/wind.down/i.test(primary)?'routine':/remind/i.test(primary)?'reminder':/insights/i.test(primary)?'insight':/detail|expand/i.test(primary)?'details':'note';
    const label=kind==='reminder'?(reminder?'Reminder set':'Remind me at 14:30'):kind==='routine'?(routine?'Stop wind-down':'Start wind-down'):primary;
    const reset=()=>{mode='idle';draw();};
    const finish=message=>{saved=message;mode='receipt';draw();notify(message+' · local demo');};
    const detailValues=/tractor/i.test(primary)?[['Fuel','64%'],['Area','12.4 ha'],['Speed','8 km/h']]:/sprayer/i.test(primary)?[['Tank','41%'],['Area','6.8 ha'],['Speed','6 km/h']]:/irrigation/i.test(primary)?[['Offset','±2.5m'],['North','−2m'],['East','+1m']]:/harvest/i.test(primary)?[['Yield','142,580'],['Unit','kg'],['Period','Today']]:src.source==='sleep'?[['Readiness','86'],['HRV','58ms'],['Resting','52bpm']]:[['Health','92%'],['Area','248 ha'],['Change','+2%']];
    const draw=()=>{
      if(mode==='form'){
        const trade=kind==='transaction',order=kind==='order',agent=kind==='agent';
        root.innerHTML=`<form class="ctrl-action-form"><label>${trade?`${escape(primary)} amount · USD`:order?'Order quantity · MU':agent?'Agent condition':escape(primary)}<input aria-label="${trade?'Transaction amount in USD':order?'Order quantity':agent?'Agent condition':'Demo note'}" ${trade?'type="number" min="0.01" max="1000000" step="0.01" value="'+amount+'"':order?'type="number" min="1" max="100" step="1" value="'+quantity+'"':agent?'value="Alert when XMR reaches $640" maxlength="120"':'placeholder="Add a short note…" maxlength="90"'} required></label><div>${btn('Cancel','data-cancel')}<button class="ctrl-button ctrl-primary" type="submit">${trade?'Preview':order?'Save':'Save demo'}</button></div></form>`;
        on('form','submit',e=>{e.preventDefault();const input=root.querySelector('input');if(!input.reportValidity())return;if(!trade&&!order&&!input.value.trim()){input.setCustomValidity('Enter a value to continue.');input.reportValidity();input.addEventListener('input',()=>input.setCustomValidity(''),{once:true});return;}if(trade){amount=Number(input.value);mode='confirm';draw();}else if(order){quantity=Number(input.value);finish(`Order updated: ${quantity} MU`);}else if(agent)finish(`Agent watching: ${input.value.trim()}`);else finish(`Note saved: ${input.value.trim()}`);});on('[data-cancel]','click',reset);root.querySelector('input').focus();
      }else if(mode==='confirm'){
        const approval=kind==='approval';const title=approval?'Approve simulated order':`${primary} preview`;
        root.innerHTML=`<div class="ctrl-action-panel"><div class="ctrl-action-panel-head"><strong>${escape(title)}</strong><span class="ctrl-soft-tag">DEMO</span></div><p>${approval?`Sell ${quantity} MU · market`:`${escape(primary)} $${amount.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}${primary==='Transfer'?' to demo wallet':' · XMR'}`}</p><div class="ctrl-action-panel-buttons">${btn('Cancel','data-cancel')}${btn('Confirm demo','data-confirm','ctrl-primary')}</div></div>`;
        on('[data-cancel]','click',reset);on('[data-confirm]','click',()=>finish(approval?`Simulated approval: ${quantity} MU`:`Demo ${primary.toLowerCase()} recorded: $${amount.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`));
      }else if(mode==='insight'){
        root.innerHTML=`<div class="ctrl-action-panel"><div class="ctrl-action-panel-head"><strong>North Field insight</strong>${btn('Back','data-cancel')}</div><p>Health is up 2%. Maintain irrigation for the next 24 hours.</p><span class="ctrl-caption">Based on sample field readings</span></div>`;on('[data-cancel]','click',reset);
      }else if(mode==='details'){
        root.innerHTML=`<div class="ctrl-action-panel"><div class="ctrl-action-panel-head"><strong>${escape(primary.replace(/expand|details/gi,'').trim()||'Metric details')}</strong>${btn('Back','data-cancel')}</div><div class="ctrl-detail-values">${detailValues.map(([l,v])=>`<span><small>${l}</small><strong>${v}</strong></span>`).join('')}</div></div>`;on('[data-cancel]','click',reset);
      }else if(mode==='watchlist'){
        root.innerHTML=`<div class="ctrl-action-panel"><div class="ctrl-action-panel-head"><strong>Edit watchlist</strong>${btn('Done','data-cancel')}</div><div class="ctrl-watchlist-picks">${['XMR','BTC','NVDA','SOL'].map(x=>btn(`${selectedAssets.has(x)?icon('check'):icon('plus')}${x}`,`data-asset="${x}" aria-pressed="${selectedAssets.has(x)}"`,selectedAssets.has(x)?'ctrl-selected':'')).join('')}</div></div>`;
        on('[data-cancel]','click',()=>{saved=`${selectedAssets.size} assets in watchlist`;mode='idle';draw();});on('[data-asset]','click',e=>{const asset=e.currentTarget.dataset.asset;selectedAssets.has(asset)?selectedAssets.delete(asset):selectedAssets.add(asset);draw();});
      }else if(mode==='settings'){
        root.innerHTML=`<div class="ctrl-action-panel"><div class="ctrl-action-panel-head"><strong>${/connectivity/i.test(primary)?'Connectivity':'View settings'}</strong>${btn('Done','data-cancel')}</div><label class="ctrl-switch-label"><input type="checkbox" role="switch" aria-label="${/connectivity/i.test(primary)?'Connect GPS':'Show chart grid'}" ${preference?'checked':''}><span class="ctrl-switch"></span>${/connectivity/i.test(primary)?'GPS connection':'Chart grid'} ${preference?'on':'off'}</label></div>`;on('[data-cancel]','click',reset);on('input','change',e=>{preference=e.target.checked;draw();});
      }else if(mode==='receipt'){
        root.innerHTML=`<div class="ctrl-action-confirm">${icon('check')}<span><strong>Saved in demo</strong><small title="${escape(saved)}">${escape(saved)}</small></span>${btn('Done','data-cancel')}</div>`;on('[data-cancel]','click',reset);
      }else{
        const currentLabel=kind==='reminder'?(reminder?'Reminder set':'Remind at 14:30'):kind==='routine'?(routine?'Stop wind-down':'Start wind-down'):label;
        root.innerHTML=`<div class="ctrl-action-row">${btn(icon(kind==='reminder'?'clock':kind==='routine'?'moon':kind==='details'?'chart':kind==='insight'?'sun':kind==='transaction'?'plus':'plus')+'<span>'+escape(currentLabel)+'</span>','data-primary','ctrl-primary')}${btn(icon('eye'),'data-preview aria-label="Preview details"','ctrl-square')}${btn(icon('tune'),'data-settings aria-label="Adjust view"','ctrl-square')}</div><div class="ctrl-action-foot">${saved?icon('check')+`<span title="${escape(saved)}">${escape(saved)}</span>`:status(kind==='transaction'||kind==='approval'?'Local demo · no transaction submitted':kind==='reminder'?'Click to set or remove a demo reminder':kind==='routine'?'A calm start to your evening':'Primary, secondary & icon actions')}</div>`;
        on('[data-primary]','click',()=>{if(kind==='reminder'){reminder=!reminder;saved=reminder?'Local reminder set for 14:30':'Local reminder removed';draw();}else if(kind==='routine'){routine=!routine;saved=routine?'Step 1 of 3 · Dim lights & screens':'Wind-down stopped';draw();}else{mode=kind==='transaction'||kind==='order'||kind==='agent'||kind==='note'?'form':kind==='approval'?'confirm':kind;draw();}});
        on('[data-preview]','click',()=>{mode='details';draw();});on('[data-settings]','click',()=>{mode='settings';draw();});
      }
    };draw();
  }
  if(id==='notifications'){
    let open=false,unread=3;
    const draw=()=>{root.innerHTML=`<div class="ctrl-notification-row">${btn(icon('bell')+(unread?`<span class="ctrl-notification-count">${unread}</span>`:''),'data-open aria-label="Open notifications" aria-expanded="'+open+'"','ctrl-square ctrl-bell-button')}<span><strong>${unread?'New notifications':'All caught up'}</strong><small>${unread?`${unread} new notifications`:'No unread notifications'}</small></span></div>${open?`<div class="ctrl-notice-panel"><span>${unread?'Your weekly report is ready.':'Everything is read.'}</span>${btn(unread?'Mark read':'Reset','data-read')}</div>`:status('Click the bell to review updates')}`;on('[data-open]','click',()=>{open=!open;draw();});on('[data-read]','click',()=>{unread=unread?0:3;draw();});};draw();
  }
  if(id==='toggle'){
    let visible=true,muted=false;
    const draw=()=>{root.innerHTML=`<div class="ctrl-toggle-row">${btn(icon('eye'),`data-visible aria-label="${visible?'Hide':'Show'} balance" aria-pressed="${!visible}"`,'ctrl-square') }<strong class="ctrl-balance">${visible?'$49,553.76':'••••••••'}</strong></div><div class="ctrl-toggle-bottom"><label class="ctrl-switch-label"><input type="checkbox" role="switch" aria-label="Mute sounds" ${muted?'checked':''}><span class="ctrl-switch"></span>${muted?'Muted':'Sounds on'}</label>${icon(muted?'mute':'sound')}</div>`;on('[data-visible]','click',()=>{visible=!visible;draw();});on('input','change',e=>{muted=e.target.checked;draw();});};draw();
  }
  if(id==='devices'){
    let syncing=-1;const synced=new Set();const vehicle=/Tractor|Sprayer|asset/i.test(name);
    const devices=vehicle?[[name.replace(/ heading/i,'')||'Tractor T-04','Online','64%'],['GPS · LTE','Connected','98%']]:[['Nocturne Ring','Synced 2m ago','78%'],['Watch','Synced 1h ago','41%'],['Bedroom sensor','Offline','—']];
    const draw=()=>{root.innerHTML=`<div class="ctrl-device-list">${devices.slice(0,compact?2:3).map(([n,s,b],i)=>`<div class="ctrl-device-row"><span class="ctrl-device-icon">${icon(i===2?'sun':'device')}</span><span class="ctrl-text"><strong>${escape(n)}</strong><small class="${i===2?'':'ctrl-online'}">${syncing===i?'Syncing…':synced.has(i)?'Synced just now':s}</small></span><span class="ctrl-battery">${b}</span>${btn(icon('refresh'),`data-sync="${i}" aria-label="Sync ${escape(n)}" ${syncing===i?'disabled':''}`,'ctrl-device-sync')}</div>`).join('')}</div>`;on('[data-sync]','click',e=>{const selected=+e.currentTarget.dataset.sync;syncing=selected;draw();later(()=>{syncing=-1;synced.add(selected);draw();},900);});};draw();
  }
  if(id==='streak'){
    const days=['M','T','W','T','F','S','S'];let done=[true,true,true,true,true,false,false];
    const draw=()=>{const n=done.filter(Boolean).length;root.innerHTML=`<div class="ctrl-streak-head"><strong>Sleep goal</strong><span>7h 45m</span></div><div class="ctrl-streak-days">${days.map((d,i)=>`<button type="button" data-day="${i}" aria-label="${['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][i]} goal achieved" aria-pressed="${done[i]}"><i></i><span>${d}</span></button>`).join('')}</div>${status(`${n} of 7 nights · tap a day to update`)}`;on('[data-day]','click',e=>{const i=+e.currentTarget.dataset.day;done[i]=!done[i];draw();});};draw();
  }
  if(id==='countdown'){
    let remaining=2*3600+14*60,paused=true;let clockMode=src.type==='clock',hour12=false;const display=()=>clockMode?new Date().toLocaleTimeString('en-US',{hour12,timeZone:'America/New_York'}):`${String(Math.floor(remaining/3600)).padStart(2,'0')}:${String(Math.floor(remaining%3600/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
    const draw=()=>{root.innerHTML=`<div class="ctrl-countdown-main"><span class="ctrl-countdown-icon">${icon(clockMode?'clock':'moon')}</span><span><small>${clockMode?'New York · local time':'Bedtime in'}</small><strong class="ctrl-timer-value" aria-live="off">${display()}</strong></span></div><div class="ctrl-countdown-bottom">${clockMode?`${status('America / New York')}${btn(hour12?'12h':'24h','data-hour-format aria-label="Toggle 12 or 24 hour clock" aria-pressed="'+hour12+'"')}`:`${btn(icon(paused?'play':'pause')+(paused?'Start':'Pause'),'data-pause aria-label="'+(paused?'Start':'Pause')+' countdown"')}${btn('Reset','data-reset')}`}</div>`;on('[data-hour-format]','click',()=>{hour12=!hour12;draw();});on('[data-pause]','click',()=>{paused=!paused;draw();});on('[data-reset]','click',()=>{remaining=8040;paused=true;draw();});};draw();interval=setInterval(()=>{if(clockMode||(!paused&&remaining>0)){if(!clockMode)remaining--;const value=root.querySelector('.ctrl-timer-value');if(value)value.textContent=display();}},1000);
  }
  if(id==='schedule'){
    const rows=[['22:30','sun','Dim lights & screens','Auto'],['22:45','wind','Box breathing','4 min'],['23:00','music','Rain sounds','45 min']];const done=new Set();
    const draw=()=>{root.innerHTML=`<div class="ctrl-schedule-list">${rows.map(([t,i,n,d],idx)=>`<button type="button" data-row="${idx}" class="ctrl-schedule-row ${done.has(idx)?'ctrl-done':''}" aria-pressed="${done.has(idx)}" aria-label="Mark ${n} ${done.has(idx)?'incomplete':'complete'}"><span class="ctrl-schedule-time">${t}</span>${icon(done.has(idx)?'check':i)}<span class="ctrl-schedule-name">${n}</span><span class="ctrl-schedule-duration">${done.has(idx)?'Done':d}</span></button>`).join('')}</div>`;on('[data-row]','click',e=>{const idx=+e.currentTarget.dataset.row;done.has(idx)?done.delete(idx):done.add(idx);draw();});};draw();
  }
  return ()=>{alive=false;clearInterval(interval);timers.forEach(clearTimeout);root.remove();};
}
