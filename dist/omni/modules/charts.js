export const families = ['statistic','metrics','gauge','line','bars','heatmap','progress','allocation','legend','slider','status','insight','table','incidents'];
let instance = 0;
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const colors = ['#2c866b','#74a990','#aecabb','#dce8e1'];
const tinyIcon = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 10 4-4 3 3 3-6M10 3h3v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const checkIcon = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8 3 3 6-6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const button = (label, action, active=false, cls='') => `<button class="chart-button ${active?'chart-active ':''}${cls}" type="button" data-action="${action}" aria-pressed="${active}">${label}</button>`;
const spark = (points='0,20 12,17 22,21 37,11 48,14 64,5 76,7 90,1', color='#2c866b') => `<svg class="chart-spark" viewBox="0 0 92 26" aria-hidden="true"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const metricConfig = (item={}) => {
  const name=(item.name||'').toLowerCase();
  if(name.includes('total area')) return ['248','ha','12.8%','Total cultivated area'];
  if(name.includes('humidity')) return ['62','%','4.2%','Average humidity'];
  if(name.includes('temperature')) return ['28','°C','2.1°','Field temperature'];
  if(name.includes('city pulse')) return ['148','calls','10%','Calls per five minutes'];
  if(name.includes('resting heart')) return ['52','bpm','−2 bpm','Resting heart rate'];
  if(name.includes('weekly sleep')) return ['7h 21m','','23:31','Average weekly sleep'];
  if(name.includes('volume')||name.includes('harvest')) return ['142,580','kg','8.4%','Harvested today'];
  if(name.includes('variance')) return ['2.5','min','−0.4m','Irrigation variance'];
  if(name.includes('response')) return ['6m 40s','','+1m 50s','Average response'];
  if(name.includes('backlog')) return ['2,416','','+312','Open call backlog'];
  if(name.includes('heart')||name.includes('hrv')) return ['58','ms','+6ms','Heart rate variability'];
  if(name.includes('sleep')) return ['7h 52m','','+18m','Last night'];
  if(item.source==='finance') return ['$49,553.76','','2.36%','Portfolio value'];
  return ['92.4','%','2.6%','Overall performance'];
};

export function mount(id,host,ctx={}) {
  if(!families.includes(id)) throw new Error(`Unknown chart family: ${id}`);
  const root=document.createElement('div'); root.className=`chart-demo chart-${id}`;
  host.replaceChildren(root);
  const abort=new AbortController(), item=ctx.item||{}, compact=ctx.compact!==false;
  const uid=`chart-${++instance}`;
  const state={selected:-1,period:0,value:64,sort:false,active:0,muted:new Set(),resolved:new Set(),reminder:false};
  const notify=msg=>ctx.notify?.(msg);
  const on=(event,fn)=>root.addEventListener(event,fn,{signal:abort.signal});
  const set=(html)=>{root.innerHTML=html;};
  let render, action, hover;

  if(id==='statistic') {
    const [v,unit,delta,label]=metricConfig(item);
    render=()=>set(`<div class="chart-eyebrow">${esc(label)}${button(state.period?'30D':'7D','period',false,'chart-micro')}</div><div class="chart-stat-value">${state.period?(v==='92.4'?'90.8':v):v}<span>${unit}</span></div><div class="chart-stat-bottom"><span class="chart-delta">${tinyIcon}${delta}</span><span class="chart-subtle">vs. previous ${state.period?'month':'week'}</span>${spark()}</div>`);
    action=a=>{if(a==='period'){state.period=1-state.period;render();}};
  }
  if(id==='metrics') {
    const isSystem=item.type==='system-card';
    const systemValues={
      'Infrastructure status':[['Infrastructure','3','faults'],['Critical','1',''],['On watch','2','']],
      'Subway status':[['Subway','2','lines'],['Status','Held','']],
      'Traffic status':[['Traffic','14','mph'],['Closed','4','roads']],
      'Signals status':[['Signals','22','dark'],['Status','Partial','']],
      'Cooling status':[['Cooling','14','open'],['Capacity','94','%']],
      'Air quality status':[['Air quality','96','AQI'],['Pollutant','Ozone','']]
    };
    const vals=isSystem?(systemValues[item.name]||systemValues['Infrastructure status']):item.source==='sleep'?[['Asleep','23:24',''],['Awake','07:02',''],['Efficiency','94','%'],['Latency','14','m']]:item.source==='finance'?[['Net delta','+12.4','M'],['Buy / sell','62 / 38',''],['Walls','3','zones']]:/sprayer/i.test(item.name||'')?[['Tank','41','%'],['Area','6.8','ha'],['Speed','6','km/h']]:/asset inventory/i.test(item.name||'')?[['Fields','14',''],['Sensors','170',''],['Systems','13',''],['Tractors','12','']]:[['Fuel','64','%'],['Area','12.4','ha'],['Speed','8','km/h']];
    render=()=>set(`<div class="chart-metric-row">${vals.map((v,i)=>`<button type="button" data-action="metric-${i}" class="chart-metric-cell ${state.selected===i?'chart-selected':''}" aria-pressed="${state.selected===i}"><span class="chart-subtle">${v[0]}</span><strong>${v[1]}<small>${v[2]}</small></strong><span class="chart-metric-trend">${i===0?'↓ 2.1%':i===1?'↑ 4.8%':'→ steady'}</span></button>`).join('')}</div><div class="chart-metric-caption">${state.selected<0?'A snapshot of your operation':`${vals[state.selected][0]} selected · updated just now`}</div>`);
    action=a=>{if(a.startsWith('metric-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='gauge') {
    const radial=item.type==='radial-gauge'; state.value=radial?86:92;
    render=()=>set(`<div class="chart-gauge-wrap"><svg viewBox="0 0 180 ${radial?170:108}" role="img" aria-label="${state.value} percent ${radial?'readiness':'health'}">${radial?`<circle cx="90" cy="83" r="64" fill="none" stroke="var(--soft,#f5f6f8)" stroke-width="13"/><circle cx="90" cy="83" r="64" fill="none" stroke="var(--accent,#2c866b)" stroke-width="13" stroke-linecap="round" stroke-dasharray="${402*state.value/100} 402" transform="rotate(-90 90 83)"/>`:`<path d="M20 90a70 70 0 0 1 140 0" pathLength="100" fill="none" stroke="#e9efeb" stroke-width="14"/><path d="M20 90a70 70 0 0 1 140 0" pathLength="100" fill="none" stroke="#2c866b" stroke-width="14" stroke-dasharray="${state.value} 100"/>`}<text x="90" y="${radial?85:80}" text-anchor="middle" class="chart-gauge-number">${state.value}<tspan class="chart-gauge-percent">${radial?'':'%'}</tspan></text><text x="90" y="${radial?107:101}" text-anchor="middle" class="chart-gauge-label">${radial?'READY':'CROP HEALTH'}</text></svg><div class="chart-gauge-side"><span class="chart-delta">+2.4%</span><span class="chart-subtle">vs. last week</span><label class="chart-gauge-input">Preview value<input aria-label="Adjust ${radial?'readiness':'health'} score" type="range" min="0" max="100" value="${state.value}" data-control="gauge"></label></div></div>`);
  }
  if(id==='line') {
    const stage=item.type==='stage-line-chart',step=item.type==='step-chart';
    const datasets=stage?[[6,2,1,2,4,2,1,1,3,4,2,1,4,4,2,4,4,2,6],[4,3,2,2,4,3,1,2,3,4,2,1,4,3,2,4,4,3,6]]:step?[[25,25,55,55,42,42,25,25,61,61,52,52,67],[35,35,65,65,42,42,20,20,51,51,42,42,57]]:[[23,30,26,42,37,50,44,57,53,69,62,83,79],[29,27,40,38,55,50,60,51,70,68,77,71,89]];
    render=()=>{
      const values=datasets[state.period], max=stage?7:100, h=92, coords=values.map((v,i)=>[i*300/(values.length-1),h-v/max*76]);
      const path=coords.map((p,i)=>i===0?`M${p[0]} ${p[1]}`:step?`H${p[0]}V${p[1]}`:`L${p[0]} ${p[1]}`).join(' ');
      const chosen=state.selected<0?values.length-1:Math.min(state.selected,values.length-1);
      set(`<div class="chart-eyebrow"><span>${stage?'Sleep stages':step?'Activity':'Performance'} <strong>${stage?['Deep','Light','REM','Awake'][Math.min(3,Math.floor(values[chosen]/2))]:values[chosen]+(step?'%':'k')}</strong></span>${button(state.period?'30D':'7D','period',false,'chart-micro')}</div><div class="chart-line-plot"><svg viewBox="0 0 300 104" preserveAspectRatio="none" role="img" aria-label="Interactive ${stage?'sleep stage':step?'step':'area'} chart"><defs><linearGradient id="${uid}-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2c866b" stop-opacity=".17"/><stop offset="1" stop-color="#2c866b" stop-opacity=".015"/></linearGradient></defs>${[24,50,76].map(y=>`<path d="M0 ${y}H300" stroke="#e9ecea" stroke-dasharray="3 4"/>`).join('')}<path d="${path} L300 104H0Z" fill="url(#${uid}-fill)"/><path d="${path}" fill="none" stroke="#2c866b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${state.selected>=0?`<path d="M${coords[chosen][0]} 6V104" stroke="#a5bcb0" stroke-dasharray="3 3"/><circle cx="${coords[chosen][0]}" cy="${coords[chosen][1]}" r="3.5" fill="#2c866b" stroke="white" stroke-width="2"/>`:''}</svg><div class="chart-line-points">${values.map((v,i)=>`<button type="button" data-action="point-${i}" data-hover="${i}" aria-label="${stage?'Sleep stage':'Value'} ${v}, point ${i+1}"></button>`).join('')}</div></div><div class="chart-axis"><span>${stage?'23:00':'Mon'}</span><span>${stage?'03:00':'Thu'}</span><span>${stage?'07:00':'Today'}</span></div>`);
    };
    action=a=>{if(a==='period'){state.period=1-state.period;state.selected=-1;render();}else if(a.startsWith('point-')){state.selected=+a.split('-')[1];render();}};
    hover=e=>{const p=e.target.closest('[data-hover]');if(p&&state.selected!==+p.dataset.hover){state.selected=+p.dataset.hover;render();}};
  }
  if(id==='bars') {
    const stacked=/stacked/.test(item.type||''), equity=item.source==='finance';
    const baseValues=stacked?[414,486,456,384,420,450,472]:equity?[41892,43518,42840,45730,46910,48250,49554]:[48,60,42,72,58,90,76];
    const periodValues=stacked?[427,474,440,408,435,462,481]:equity?[36920,39180,40510,43280,45120,47480,49554]:baseValues.map(v=>v+12);
    const dayLabels=stacked?['Fri','Sat','Sun','Mon','Tue','Wed','Today']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const format=v=>stacked?`${Math.floor(v/60)}h ${v%60}m`:equity?`$${Math.round(v).toLocaleString()}`:`${v}k`;
    render=()=>{
      const values=state.period?periodValues:baseValues;
      const summary=state.selected>=0?values[state.selected]:stacked?Math.round(values.reduce((a,b)=>a+b,0)/values.length):equity?values.at(-1):values.reduce((a,b)=>a+b,0);
      const max=stacked?540:equity?55000:110;
      const labels=state.period?['1','5','10','15','20','25','30']:dayLabels;
      set(`<div class="chart-eyebrow"><span>${stacked?'Sleep duration':equity?'Equity history':'Harvest volume'} <strong>${format(summary)}</strong></span>${button(state.period?'Month':'Week','period',false,'chart-micro')}</div><div class="chart-columns">${values.map((v,i)=>{const height=v/max*100;return `<button type="button" class="chart-column ${state.selected===i?'chart-column-selected':''}" data-action="bar-${i}" aria-label="${labels[i]}: ${format(v)}"><span class="chart-column-track">${stacked?`<i style="height:${height*(state.period?.23:.25)}%;background:#c7dbcf"></i><i style="height:${height*(state.period?.50:.53)}%;background:#74a990"></i><i style="height:${height*(state.period?.27:.22)}%;background:#2c866b"></i>`:`<i style="height:${height}%"></i>`}</span><small>${labels[i]}</small></button>`;}).join('')}</div>`);
    };
    action=a=>{if(a==='period'){state.period=1-state.period;render();}else if(a.startsWith('bar-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='heatmap') {
    const market=item.type==='heatmap-line-chart'; const rows=compact?4:6, cols=compact?15:20;
    const labels=market?['Low','Medium','High']:['Healthy','Moderate','Stressed'];
    render=()=>set(`<div class="chart-eyebrow"><span>${market?'Liquidity depth':'Field health'}${state.selected>=0?` · cell ${state.selected+1}`:''}</span><span class="chart-heatmap-value">${state.selected<0?'Good':labels[(state.selected*7+Math.floor(state.selected/cols))%3]}</span></div><div class="chart-heat-grid" style="--chart-cols:${cols}">${Array.from({length:rows*cols},(_,i)=>{const n=(i*7+Math.floor(i/cols))%11;return `<button type="button" data-action="cell-${i}" class="chart-heat-cell ${state.selected===i?'chart-heat-selected':''}" style="--cell-color:${market?['#e3e8e5','#c2d2c9','#8bb6a0','#417d61'][n%4]:n<7?'#b5d0a0':n<10?'#e1cc8d':'#d89477'}" aria-label="Cell ${i+1}: ${labels[n%3]}" aria-pressed="${state.selected===i}"></button>`;}).join('')}</div><div class="chart-heat-foot"><span class="chart-subtle">${state.selected<0?'Select a zone to inspect':`Zone ${state.selected+1} · ${64+(state.selected*11)%35}% health`}</span><span>Low <i></i><i></i><i></i> High</span></div>`);
    action=a=>{if(a.startsWith('cell-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='progress') {
    const source=item.source; const labels=source==='city'?['Financial District','Battery Park','Chinatown']:source==='sleep'?['Sleep','HRV balance','Recovery']:['North Field','East Field','South Field'];
    const values=source==='city'?[97,88,71]:[92,78,84];
    render=()=>set(`<div class="chart-progress-list">${labels.map((l,i)=>`<button type="button" class="chart-progress-row ${state.selected===i?'chart-selected':''}" data-action="progress-${i}" aria-label="${l}, ${values[i]} percent"><span>${l}<strong>${values[i]}<small>%</small></strong></span><span class="chart-progress-track"><i style="width:${values[i]}%;background:${colors[i]}"></i></span></button>`).join('')}</div><div class="chart-progress-caption">${state.selected<0?'Target 90%':`${labels[state.selected]} · ${values[state.selected]>=90?'target reached':90-values[state.selected]+'% below target'}`}</div>`);
    action=a=>{if(a.startsWith('progress-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='allocation') {
    const city=item.source==='city';
    const labels=city?['No power','Heat / no AC','Signal out','Other']:['XMR','NVDA','MU','GD'];
    const counts=[61,38,27,22], total=counts.reduce((sum,value)=>sum+value,0);
    const vals=city?counts.map(value=>+(value/total*100).toFixed(1)):[52.4,23.5,15.1,9];
    render=()=>set(`<div class="chart-eyebrow"><span>${state.selected<0?(city?'Caller reports':'Portfolio allocation'):labels[state.selected]}</span><strong>${state.selected<0?(city?`${total} calls`:'4 assets'):city?`${counts[state.selected]} calls`:vals[state.selected]+'%'}</strong></div><div class="chart-allocation-bar">${vals.map((v,i)=>`<button type="button" data-action="allocation-${i}" style="flex:${v};--allocation-color:${colors[i]}" class="${state.selected===i?'chart-allocation-selected':''}" aria-label="${labels[i]}, ${city?`${counts[i]} calls, `:''}${v} percent"><span>${v}%</span></button>`).join('')}</div><div class="chart-allocation-legend">${labels.map((l,i)=>`<button type="button" data-action="allocation-${i}" aria-pressed="${state.selected===i}"><i style="background:${colors[i]}"></i>${l}</button>`).join('')}</div><div class="chart-allocation-caption">${state.selected<0?(city?'Select a report category':'Select an asset to inspect'):city?`${labels[state.selected]} · ${vals[state.selected]}% of all calls`:`${labels[state.selected]} · $${Math.round(49553.76*vals[state.selected]/100).toLocaleString()} allocated`}</div>`);
    action=a=>{if(a.startsWith('allocation-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='legend') {
    const labels=item.source==='city'?['On scene','En route','Available']:['Deep','REM','Light','Awake'];
    render=()=>set(`<div class="chart-legend-preview">${labels.map((l,i)=>`<span style="height:${[66,92,48,28][i]}%;background:${colors[i]};opacity:${state.muted.has(i)?'.12':'1'}"></span>`).join('')}</div><div class="chart-toggle-legend">${labels.map((l,i)=>`<button type="button" data-action="legend-${i}" aria-pressed="${!state.muted.has(i)}" class="${state.muted.has(i)?'chart-legend-muted':''}"><i style="background:${colors[i]}"></i>${l}</button>`).join('')}</div><p class="chart-legend-caption">${labels.length-state.muted.size} of ${labels.length} series visible</p>`);
    action=a=>{if(a.startsWith('legend-')){const n=+a.split('-')[1];state.muted.has(n)?state.muted.delete(n):state.muted.add(n);render();}};
  }
  if(id==='slider') {
    state.value=/tank|sprayer/i.test(item.name||'')?41:64;
    render=()=>set(`<div class="chart-slider-head"><span class="chart-subtle">${/tank|sprayer/i.test(item.name||'')?'Tank level':'Fuel level'}</span><output class="chart-slider-value">${state.value}<small>%</small></output></div><input class="chart-range" type="range" aria-label="Adjust fuel level" min="0" max="100" value="${state.value}" data-control="slider" style="--range-progress:${state.value}%"><div class="chart-axis"><span>Empty</span><span>Full</span></div><div class="chart-slider-note"><span class="chart-status-dot"></span><span>${state.value<20?'Refill recommended':'Ready for operation'}</span></div>`);
  }
  if(id==='status') {
    const connection=item.type==='connection-indicator', alert=/alert|summary/.test(item.type||'');
    const initial=connection?['GPS connected','LTE online']:alert?['1 critical','2 on watch']:['Online','Working','Offline'];
    render=()=>set(`<div class="chart-status-grid">${initial.map((l,i)=>`<button type="button" class="chart-status-chip chart-status-${i} ${state.muted.has(i)?'chart-status-off':''}" data-action="status-${i}" aria-pressed="${!state.muted.has(i)}"><i></i>${state.muted.has(i)?'Paused':l}</button>`).join('')}</div><div class="chart-status-separator"></div><div class="chart-status-foot"><span class="chart-signal-bars"><i></i><i></i><i></i><i></i></span><span>${state.muted.size?'Monitoring paused':'All systems reporting'}</span><span class="chart-subtle">Just now</span></div>`);
    action=a=>{if(a.startsWith('status-')){const n=+a.split('-')[1];state.muted.has(n)?state.muted.delete(n):state.muted.add(n);render();}};
  }
  if(id==='insight') {
    const recovery=item.source==='sleep'||/sleep|coffee|wind/i.test(item.name||'');
    render=()=>set(`<div class="chart-insight-title"><span class="chart-insight-star">✧</span><strong>${state.reminder?'Reminder set':recovery?'A little earlier tonight':'A healthier harvest'}</strong><span class="chart-insight-tag">Insight</span></div><p>${recovery?'Coffee after 15:00 reduced your deep sleep by 22 minutes.':'North Field is up 2%. Keep irrigation steady for the next 24 hours.'}</p><button type="button" class="chart-insight-action" data-action="remind">${state.reminder?checkIcon:'<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="5" stroke="currentColor"/><path d="M8 4.5V8l2.5 1.5" stroke="currentColor" stroke-linecap="round"/></svg>'}${state.reminder?'Reminder added · undo':recovery?'Remind me at 14:30':'Remind me tomorrow'}</button>`);
    action=a=>{if(a==='remind'){state.reminder=!state.reminder;render();notify(state.reminder?'Demo reminder added locally.':'Demo reminder removed.');}};
  }
  if(id==='table') {
    const data=[['North','−2m','+1m','−1m'],['East','−1m','−2m','+2m'],['South','+1m','−1m','−2m']];
    render=()=>{
      const order=state.sort?[2,1,0]:[0,1,2];
      set(`<table class="chart-data-table"><thead><tr><th><button type="button" data-action="sort" aria-label="Sort zones ${state.sort?'ascending':'descending'}">Zone <span>${state.sort?'↑':'↓'}</span></button></th><th>Z1</th><th>Z2</th><th>Z3</th></tr></thead><tbody>${order.map(i=>`<tr class="${state.selected===i?'chart-table-selected':''}"><th><button type="button" data-action="row-${i}" aria-pressed="${state.selected===i}">${data[i][0]}</button></th>${data[i].slice(1).map(v=>`<td class="${v.includes('+')?'chart-table-warn':''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table><div class="chart-table-caption">${state.selected<0?'Irrigation offset · minutes':`${data[state.selected][0]} selected · offsets inspected`}</div>`);
    };
    action=a=>{if(a==='sort'){state.sort=!state.sort;render();}else if(a.startsWith('row-')){state.selected=+a.split('-')[1];render();}};
  }
  if(id==='incidents') {
    const incidents=[['Water St blackout','INC-0414','22m','critical'],['Oculus cooling center','INC-0412','13m','watch']];
    render=()=>set(`<div class="chart-incident-list">${incidents.map((r,i)=>`<button type="button" class="chart-incident-row ${state.resolved.has(i)?'chart-incident-resolved':''}" data-action="incident-${i}" aria-label="${state.resolved.has(i)?'Reopen':'Resolve'} ${r[0]}"><span class="chart-incident-dot ${r[3]}">${state.resolved.has(i)?'✓':''}</span><span class="chart-incident-copy"><strong>${r[0]}</strong><small>${r[1]} · ${state.resolved.has(i)?'Resolved':r[3]}</small></span><span class="chart-incident-time">${state.resolved.has(i)?'Done':r[2]}</span></button>`).join('')}</div><div class="chart-incident-footer"><span>${2-state.resolved.size} open incidents</span><span>Click to ${state.resolved.size===2?'reopen':'resolve'}</span></div>`);
    action=a=>{if(a.startsWith('incident-')){const n=+a.split('-')[1];state.resolved.has(n)?state.resolved.delete(n):state.resolved.add(n);render();notify(`${incidents[n][0]} ${state.resolved.has(n)?'resolved':'reopened'} in demo.`);}};
  }

  on('click',e=>{const el=e.target.closest('[data-action]');if(el)action?.(el.dataset.action,e);});
  on('input',e=>{
    if(!e.target.matches('[data-control]'))return;
    state.value=+e.target.value;
    if(e.target.dataset.control==='gauge'){
      const label=root.querySelector('.chart-gauge-number');if(label)label.firstChild.textContent=state.value;
      const arc=root.querySelector('path[pathLength][stroke="#2c866b"]'); if(arc)arc.setAttribute('stroke-dasharray',`${state.value} 100`);
      const circle=root.querySelector('circle[stroke="var(--accent,#2c866b)"]');if(circle)circle.setAttribute('stroke-dasharray',`${402*state.value/100} 402`);
      root.querySelector('svg').setAttribute('aria-label',`${state.value} percent health`);
    } else {
      root.querySelector('output').innerHTML=`${state.value}<small>%</small>`;
      e.target.style.setProperty('--range-progress',`${state.value}%`);
      root.querySelector('.chart-slider-note span:last-child').textContent=state.value<20?'Refill recommended':'Ready for operation';
    }
  });
  // Pointer selection is delegated so every mounted instance has isolated chart state.
  if(hover)on('pointerover',hover);
  render();
  return ()=>{abort.abort();if(root.parentNode===host)root.remove();};
}
