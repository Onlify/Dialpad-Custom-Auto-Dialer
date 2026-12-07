(() => {
  'use strict';
  const Q=KPQueue,D=KPDialpad,X=KPExport,session=crypto.randomUUID();
  let state=Q.emptyState(),host,shadow,root,toast,toastTimer,collapsed=false,tableOpen=false,busy=false,notice='',search='',filter='all',draftId=null,draftNote='',draftCallback='',registered=false;
  const action=(label,fn,cls='',disabled=false)=>el('button',{class:cls,disabled,onclick:fn},label);
  function el(tag,attrs={},...children){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='checked'||k==='disabled'||k==='hidden')e[k]=!!v;else if(v!==undefined&&v!==null)e.setAttribute(k,v);}for(const ch of children.flat())if(ch!==null&&ch!==undefined)e.append(ch instanceof Node?ch:document.createTextNode(String(ch)));return e;}
  const style=`
:host{all:initial;position:fixed;left:20px;bottom:20px;z-index:2147483647;font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#e7eef6; color-scheme:dark;--ink:#e7eef6;--muted:#9cabbc;--panel:#14212f;--border:#344658;--accent:#70d6b9}
*{box-sizing:border-box}button,input,textarea,select{font:inherit;color:inherit}button{cursor:pointer;border:1px solid var(--border);border-radius:8px;background:#233449;padding:8px 10px;white-space:normal;line-height:1.25;font-weight:600}button:hover:not(:disabled){background:#34495d;border-color:#6b8ca3}button:disabled{opacity:.45;cursor:not-allowed}button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.panel{width:360px;max-width:calc(100vw - 40px);max-height:calc(100vh - 40px);overflow:auto;background:var(--panel);border:1px solid var(--border);border-radius:15px;box-shadow:0 12px 40px #0007}.head,.body,.footer{padding:14px 15px}.head{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border)}.brand{font-size:15px;font-weight:750;letter-spacing:.1px}.sub{font-size:11px;color:var(--muted)}.body{display:grid;gap:12px}.footer{display:grid;gap:8px;border-top:1px solid var(--border)}.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.spread{justify-content:space-between}.grow{flex:1}.muted{color:var(--muted);font-size:12px}.title{font-size:16px;font-weight:700;line-height:1.3}.name{font-size:15px;font-weight:700;overflow-wrap:anywhere}.phone{font-size:23px;font-weight:750;letter-spacing:.3px;overflow-wrap:anywhere}.pill{border-radius:20px;background:#24453f;color:#a6ffe3;font-size:11px;padding:3px 8px;display:inline-block}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.stat{background:#1c2b3a;border-radius:8px;padding:8px}.stat b{display:block;font-size:17px}.progress{height:5px;border-radius:7px;background:#33475a;overflow:hidden}.progress i{display:block;height:100%;background:var(--accent)}.primary{background:#70d6b9;color:#122b29;border-color:#70d6b9;font-weight:750}.primary:hover:not(:disabled){background:#a0e9d3;color:#102929}.danger{color:#ffb9b9}.outcomes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.outcomes button{font-size:12px;padding:9px 6px}.field{display:grid;gap:4px}.field label{font-size:12px;font-weight:650}.note{background:#373522;border:1px solid #827447;min-height:76px;resize:vertical}.note::placeholder{color:#c3bc92}textarea,input:not([type=checkbox]),select{width:100%;border:1px solid var(--border);background:#0f1b29;border-radius:7px;padding:8px}.note{background:#373522!important;border-color:#827447!important}.checks{display:flex;align-items:center;gap:6px;cursor:pointer}.checks input{accent-color:#70d6b9;width:16px;height:16px}.alert{background:#412a2e;color:#ffd1d1;border:1px solid #805256;border-radius:8px;padding:9px;font-size:12px;overflow-wrap:anywhere}.notice{color:#ffda8c;font-size:12px;overflow-wrap:anywhere}.collapsed{border-radius:30px;padding:12px 18px;box-shadow:0 7px 25px #0008;background:var(--panel)}.overlay{position:fixed;inset:0;background:#0009;display:grid;place-items:center;padding:24px}.modal{width:min(1230px,100%);max-height:90vh;background:var(--panel);border:1px solid var(--border);border-radius:15px;display:flex;flex-direction:column;box-shadow:0 20px 70px #0009;overflow:hidden}.modal .head{flex-shrink:0}.toolbar{display:flex;gap:10px;align-items:center;padding:12px 15px;flex-wrap:wrap}.toolbar input{max-width:320px}.toolbar select{width:auto}.table-wrap{overflow:auto;max-height:65vh;border-top:1px solid var(--border)}table{border-collapse:collapse;width:100%;font-size:12px;text-align:left}th,td{padding:9px 10px;border-bottom:1px solid var(--border);vertical-align:top;max-width:310px;overflow-wrap:anywhere}th{position:sticky;top:0;background:#25364a;white-space:nowrap}td{min-width:70px}.notes-col{background:#373522;min-width:180px;white-space:pre-wrap}.current{background:#203c3a}.small{font-size:11px;padding:5px 7px}.empty{padding:10px 0;color:var(--muted)}
.dial-error-toast{position:fixed;top:20px;right:20px;z-index:2147483647;max-width:calc(100vw - 40px);padding:12px 16px;background:#54262c;color:#fff;border:1px solid #ff9c9c;border-radius:8px;box-shadow:0 4px 16px #0006;pointer-events:none}.dial-error-toast:empty{display:none}
.panel{overscroll-behavior:contain}.prospect{border-bottom:1px solid var(--border)}.prospect h2{margin:0;font-size:18px;overflow-wrap:anywhere}.details{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:5px 10px;margin:0}.details dt{color:var(--muted)}.details dt,.details dd{margin:0;overflow-wrap:anywhere}.details dd{white-space:pre-wrap}
`;
  function showDialError(message){clearTimeout(toastTimer);toast.textContent=message;toastTimer=setTimeout(()=>{toast.textContent='';},3000);}
  async function send(type,params={}){const reply=await chrome.runtime.sendMessage({channel:'kp-dialer',type,session,...params});if(!reply?.ok)throw Error(reply?.error||'Extension service unavailable.');if(reply.state)state=reply.state;return reply;}
  const owned=()=>state.active?.session===session;
  const current=()=>state.active?state.queue.find(l=>l.id===state.active.id):Q.nextLead(state);
  function setDraft(lead){if(lead?.id!==draftId){draftId=lead?.id||null;draftNote=lead?.notes||'';draftCallback=Q.callbackInput(lead?.callbackAt);}}
  function callbackField(value,change){
    const input=el('input',{type:'datetime-local','aria-label':'Callback date/time'});
    const update=()=>change(input.validity?.badInput?'incomplete':input.value);
    input.addEventListener('input',update);input.addEventListener('change',update);input.value=value;return input;
  }
  async function work(fn){if(busy)return;busy=true;notice='';render();try{await fn();}catch(e){notice=e.message||String(e);}finally{busy=false;render();}}
  async function launch(){if(!D.onApp())throw Error('Return to the Dialpad app to call.');const lead=Q.nextLead(state);if(!lead)return;let token,clicked=false;
    try{const r=await send('begin',{id:lead.id});token=r.token;render();await D.dial(r.lead.phone,()=>{clicked=true;});await send('launched',{token});}
    catch(e){if(e instanceof D.ControlUnavailable)showDialError(e.message);if(token){try{await send('dial_failed',{token,error:e.message,clicked});}catch(err){notice='Call may have been clicked. Verify manually: '+err.message;}}throw e;}
  }
  async function outcome(code){if(!state.active||!owned())return;const token=state.active.token,notes=draftNote,callbackAt=code==='callback'?Q.callbackInstant(draftCallback,current().callbackAt):null;
    await send('outcome',{token,outcome:code,notes,callbackAt});draftId=null;draftNote='';draftCallback='';if(state.autoDial&&D.onApp()&&Q.nextLead(state))await launch();
  }
  function upload(){const input=el('input',{type:'file',accept:'.json,application/json'});input.addEventListener('change',()=>work(async()=>{const f=input.files?.[0];if(!f)return;if(!/\.json$/i.test(f.name))throw Error('Choose a .json file.');if(f.size>8*1024*1024)throw Error('JSON file too large (8 MB maximum).');const replace=!state.queue.length||confirm('Replace your current queue? Export it first if you want to keep it.');if(!replace)return;const r=await send('import',{filename:f.name,data:await f.text(),replace});notice=r.warnings?.length?r.warnings.length+' invalid or duplicate rows skipped. See View queue.':'Imported '+state.queue.length+' leads.';draftId=null;}));input.click();}
  async function clearQueue(){
    const updatedAt=state.updatedAt;
    if(!confirm(`Clear all ${state.queue.length} leads and their results from this extension? This removes notes, call history, callbacks, do-not-call records, and Excel export data. Linked and downloaded files stay unchanged. Export first if you need a copy.`))return;
    await send('clear_queue',{updatedAt});
    search='';filter='all';tableOpen=false;draftId=null;draftNote='';draftCallback='';
    clearTimeout(toastTimer);toast.textContent='';notice='Queue and results cleared.';
  }
  const internalFields=new Set('history original notes status outcome attempts lastcalledat callbackat reason schemaversion durationseconds na1 na2 na3 na4 ni badlead transferred cb'.split(' '));
  function prospectCard(lead,active){
    const rows=el('dl',{class:'details'}),used=new Set();
    function detail(label,value){if(value==null||!String(value).trim())return;rows.append(el('dt',{},label),el('dd',{},value));}
    function standard(label,value,keys){if(value==null||!String(value).trim())return;detail(label,value);for(const key of keys)used.add(key);}
    standard('Business name',lead.businessName,['businessname','business','company']);
    standard('Contact',lead.ownerName,['ownername','owner']);
    standard('State / province',lead.state,['state','province']);
    standard('Address',lead.address,['address']);
    standard('Phone',lead.phone,['phone','phonenumber','number','telephone']);
    // Show other imported contact columns as text, not HTML or clickable actions.
    for(const [label,value] of Object.entries(lead.original||{})){
      const key=label.toLowerCase().replace(/[^a-z0-9]/g,'');
      if(!label.trim()||used.has(key)||internalFields.has(key)||['sourcerow','rownumber','row','rowid'].includes(key))continue;
      if(key==='id'&&String(value)===String(lead.sourceRow))continue;
      if(['string','number','boolean'].includes(typeof value))detail(label.trim().replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' '),value);
    }
    detail('Source row',lead.sourceRow);detail('Attempts',lead.attempts);
    return el('section',{class:'body prospect','aria-label':'Prospect details'},el('h2',{},active?'Current prospect':'Next prospect'),rows);
  }
  function outcomePanel(lead){const review=state.active.phase==='interrupted';const name=lead.ownerName.trim()||lead.businessName.trim()||lead.phone;
    const opts=Q.outcomes.filter(([id])=>id!=='skipped');const note=el('textarea',{class:'note',placeholder:'What happened? Add details for follow-up…',rows:'3','aria-label':'Agent note',oninput:e=>draftNote=e.target.value});note.value=draftNote;
    const callback=callbackField(draftCallback,value=>draftCallback=value);
    return el('div',{class:'body'},el('div',{class:'title'},'How did the call go with '+name+'?'),el('div',{class:'muted'},review?'Verify Dialpad is idle; record the correct result.':'Hang up first. Add your note, then select an outcome to save and continue.'),
      el('div',{class:'field'},el('label',{},'Agent note'),note),el('div',{class:'field'},el('label',{},'Callback date/time (optional, local time)'),callback),el('div',{class:'muted'},state.autoDial?'Auto-dial is on: selecting an outcome starts the next call.':'Auto-dial is off: selecting an outcome saves and advances.'),
      el('div',{class:'outcomes'},opts.map(([id,label])=>action(label,()=>work(()=>outcome(id)),id==='transferred'?'primary':id==='do_not_call'?'danger':'',busy)))); }
  function modal(){const rows=state.queue.filter(l=>(filter==='all'||l.status===filter||l.outcome===filter)&&[l.phone,l.ownerName,l.businessName,l.notes,l.sourceRow].some(x=>String(x??'').toLowerCase().includes(search.toLowerCase())));
    const searchEl=el('input',{placeholder:'Search name, phone, notes…','aria-label':'Search queue',oninput:e=>{search=e.target.value;refreshRows();}});searchEl.value=search;
    const select=el('select',{'aria-label':'Filter queue',onchange:e=>{filter=e.target.value;refreshRows();}},...['all','pending','completed','failed','skipped','interrupted','callback','voicemail','transferred'].map(k=>el('option',{value:k},k==='all'?'All rows':Q.labels[k]||Q.outcomeMap[k])));select.value=filter;
    const tableBody=el('tbody',{}),count=el('span',{class:'muted'});const table=el('table',{},el('thead',{},el('tr',{},...['Row','Prospect','Business','Phone','Status','Outcome','Attempts','Last called','Callback','Agent note','Action'].map(t=>el('th',{},t)))),tableBody);
    function refreshRows(){const list=state.queue.filter(l=>(filter==='all'||l.status===filter||l.outcome===filter)&&[l.phone,l.ownerName,l.businessName,l.notes,l.sourceRow].some(x=>String(x??'').toLowerCase().includes(search.toLowerCase())));count.textContent=list.length+' / '+state.queue.length+' rows';tableBody.replaceChildren(...list.map(l=>{
      let btn=null;if(!state.active&&l.status==='interrupted'){
        let local=Q.callbackInput(l.callbackAt);const cb=callbackField(local,v=>local=v);cb.hidden=true;
        const choice=el('select',{'aria-label':'Resolve outcome',onchange:e=>cb.hidden=e.target.value!=='callback'},...Q.outcomes.map(([id,label])=>el('option',{value:id},label)));
        btn=el('div',{class:'field'},choice,cb,action('Resolve',()=>work(()=>send('resolve',{id:l.id,outcome:choice.value,notes:l.notes,callbackAt:choice.value==='callback'?Q.callbackInstant(local,l.callbackAt):null})),'small',busy));}
      else if(!state.active&&l.status!=='pending'&&l.outcome!=='do_not_call'&&l.outcome!=='transferred'&&Q.normalizePhone(l.phone)&&!l.reason.startsWith('Duplicate'))btn=action('Requeue',()=>work(()=>send('requeue',{id:l.id})),'small',busy);
      const date=s=>s?new Date(s).toLocaleString():'—';return el('tr',{class:state.active?.id===l.id?'current':''},...([l.sourceRow,l.ownerName,l.businessName,l.phone,Q.labels[l.status]||l.status,Q.outcomeMap[l.outcome]||'—',l.attempts,date(l.lastCalledAt),date(l.callbackAt)].map(v=>el('td',{},v))),el('td',{class:'notes-col'},l.notes||l.reason||''),el('td',{},btn));
    }));}
    refreshRows();return el('div',{class:'overlay',onclick:e=>{if(e.target===e.currentTarget){tableOpen=false;render();}}},el('div',{class:'modal',role:'dialog','aria-label':'Call queue'},el('div',{class:'head'},el('div',{},el('div',{class:'brand'},'Call queue'),el('div',{class:'sub'},state.filename||'No file imported')),action('Close',()=>{tableOpen=false;render();})),el('div',{class:'toolbar'},searchEl,select,count,action('Export JSON',()=>X.json(state),'',!state.queue.length),action('Export XLSX',()=>X.xlsx(state),'primary',!state.queue.length)),el('div',{class:'table-wrap'},table)));
  }
  function render(){
    if(!root||!D.onApp())return;
    const a=state.active,lead=current(),stats=Q.counts(state);setDraft(lead);
    // Avoid replacing the note input as file-status-only changes arrive during typing.
    const focused=shadow.activeElement;const focusLabel=focused?.getAttribute('aria-label');const cursor=focused instanceof HTMLTextAreaElement?focused.selectionStart:null;
    if(collapsed){root.replaceChildren(action('KP Call Queue · '+stats.pending+' left',()=>{collapsed=false;render();},'collapsed'));return;}
    const head=el('div',{class:'head'},el('div',{},el('div',{class:'brand'},'KP Call Queue'),el('div',{class:'sub'},'Local Dialpad assistant')),action('−',()=>{collapsed=true;render();},'small'));
    const stat=(n,label)=>el('div',{class:'stat'},el('b',{},n),el('span',{class:'muted'},label));
    const info=el('div',{class:'body'},el('div',{class:'stats'},stat(stats.processed+'/'+stats.total,'Processed'),stat(stats.pending,'Pending'),stat(stats.attempts,'Dial clicks')),el('div',{class:'progress'},el('i',{style:'width:'+(stats.total?stats.processed/stats.total*100:0)+'%'})),el('div',{class:'row spread'},el('label',{class:'checks'},el('input',{type:'checkbox',checked:state.autoDial,disabled:busy||!!(a&&!owned()),'aria-label':'Auto-dial',onchange:e=>work(()=>send('toggle',{enabled:e.target.checked}))}),'Auto-dial'),el('span',{class:'pill'},a?'Call in progress':state.autoDial?'Ready · Auto':'Manual')));
    if(state.lastError)info.append(el('div',{class:'alert'},state.lastError));if(notice)info.append(el('div',{class:'notice'},notice));
    if(lead){
      if(a&&!owned())info.append(el('div',{class:'alert'},'This call belongs to another Dialpad tab. Use that tab to record its outcome.'),a.tabId===null?action('Recover interrupted call',()=>work(()=>send('register')),'',busy):null);
      else if(!a)info.append(el('div',{class:'row'},action(state.autoDial?'Start auto-dial':'Call next',()=>work(launch),'primary grow',busy||state.queue.some(l=>l.status==='interrupted')),action('Skip',()=>work(()=>send('skip',{id:lead.id})),'',busy)));
      else if(a.phase==='starting')info.append(el('div',{class:'muted'},'Opening Dialpad and entering number…'));
    }else info.append(el('div',{class:'empty'},state.queue.length?'No pending leads. Review or export your results.':'Upload a JSON file to start.'));
    const footer=el('div',{class:'footer'},el('div',{class:'row'},action('Upload JSON',upload,'grow',busy||!!a),action('View queue',()=>{tableOpen=true;render();},'grow',busy)),el('div',{class:'row'},action('Export JSON',()=>X.json(state),'grow',!stats.total),action('Export XLSX',()=>X.xlsx(state),'grow',!stats.total)),el('div',{class:'row spread'},el('span',{class:'muted'},state.file.status==='unlinked'?'Saved in Chrome':state.file.status==='error'?'Local saved · file sync failed':'Linked: '+state.file.name),action('Link JSON file',()=>work(()=>send('open_files')),'small',busy)),state.file.error?el('div',{class:'notice'},state.file.error):null);
    footer.append(action('Clear queue and results',()=>work(clearQueue),'danger',busy||!!a||!stats.total));
    const view=(a?'call:':'preview:')+(lead?.id||''),previous=root.children[0];
    const sameView=previous?.getAttribute('data-view')===view,scrollTop=sameView?previous.scrollTop:0;
    const panel=el('div',{class:'panel','data-view':view},head,lead?prospectCard(lead,!!a):null,a&&owned()&&['awaiting_outcome','interrupted'].includes(a.phase)&&lead?outcomePanel(lead):null,info,footer);
    root.replaceChildren(panel,...(tableOpen?[modal()]:[]));
    if(sameView&&focusLabel==='Agent note'&&cursor!==null){const n=shadow.querySelector('[aria-label="Agent note"]');if(n){n.focus({preventScroll:true});n.setSelectionRange(cursor,cursor);}}
    panel.scrollTop=scrollTop;
  }
  function mount(){if(host)return;host=el('div',{id:'kp-call-queue-root'});shadow=host.attachShadow({mode:'open'});root=el('div',{});toast=el('div',{class:'dial-error-toast',role:'alert'});shadow.append(el('style',{},style),root,toast);document.documentElement.append(host);}
  async function updateRoute(){if(D.onApp()){mount();host.hidden=false;host.style.display='';if(!registered){registered=true;try{await send('register');}catch(e){notice=e.message;registered=false;}render();}}else{registered=false;if(host)host.style.display='none';}}
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[Q.STORAGE_KEY]?.newValue){state=changes[Q.STORAGE_KEY].newValue;if(D.onApp())render();}});
  updateRoute();setInterval(updateRoute,500);
})();
