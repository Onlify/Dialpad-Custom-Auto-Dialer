/* Shared queue model. No browser APIs, network requests, or live dialing. */
(() => {
  'use strict';
  const STORAGE_KEY = 'kpCallQueueV1';
  const VERSION = 2;
  const STRICT_PHONE_FORMAT = true;
  const outcomes = [
    ['voicemail','Voicemail'], ['callback','Callback (CB)'],
    ['no_answer','No answer'],
    ['ni','Not interested (NI)'], ['bad_lead','Bad lead'],
    ['transferred','Transferred'], ['wrong_number','Wrong number'],
    ['do_not_call','Do not call'], ['failed','Failed / not dialed'], ['skipped','Skipped']
  ];
  const outcomeMap = Object.fromEntries(outcomes);
  const marks = {ni:'NI',bad_lead:'Bad lead',transferred:'Transferred',callback:'CB'};
  const labels = {pending:'Pending',dialing:'Dialing',awaiting_outcome:'Awaiting outcome',completed:'Completed',skipped:'Skipped',failed:'Failed',interrupted:'Review required'};
  const str = (x) => x == null ? '' : String(x);
  const now = () => new Date().toISOString();
  // datetime-local uses wall time; stored callbacks identify an instant. Never migrate on read.
  function callbackInput(value) {
    if(!value)return '';
    const d=new Date(value),pad=n=>String(n).padStart(2,'0');
    if(!Number.isFinite(d.getTime()))return '';
    return `${String(d.getFullYear()).padStart(4,'0')}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function callbackInstant(local,previous) {
    // Keep seconds, original offset, and the exact occurrence of a repeated DST hour if unchanged.
    if(local===callbackInput(previous))return previous||null;
    if(!local)return null;
    const d=new Date(local);
    if(callbackInput(d)!==local)throw Error('Choose a valid callback date and time in your local time zone.');
    return d.toISOString();
  }
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const knownOutcome = (x) => Object.hasOwn(outcomeMap, x);
  const fromLegacyOutcome = x => typeof x==='string' && /^na[1-4]$/i.test(x) ? 'no_answer' : x;
  function upgradeState(state) {
    if(state.schemaVersion===1){
      for(const lead of state.queue){
        lead.outcome=fromLegacyOutcome(lead.outcome);
        for(const entry of lead.history)entry.outcome=fromLegacyOutcome(entry.outcome);
      }
      state.schemaVersion=VERSION;
    }
    return state;
  }
  function isAppUrl(url) {
    try { const u = new URL(url); return u.origin === 'https://dialpad.com' && u.pathname.startsWith('/app/'); }
    catch { return false; }
  }
  function normalizePhone(value) {
    if (typeof value === 'number' && (!Number.isSafeInteger(value) || value < 0)) return null;
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    const s = String(value).trim();
    // Preserve an explicit extension rather than guessing or dropping digits.
    if (!/^\+?[\d\s().-]+$/.test(s)) {
      const ext=!STRICT_PHONE_FORMAT && /^(\+?[\d ().-]+)(?:ext\.?|x|#)\s*(\d+)$/i.exec(s);
      const base=ext && normalizePhone(ext[1]);
      return base ? `${base} x${ext[2]}` : null;
    }
    const digits = s.replace(/\D/g, '');
    if (digits.length === 10 && !s.startsWith('+')) return '+1' + digits;
    if (digits.length === 11 && digits.startsWith('1')) return '+' + digits;
    if (s.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) return '+' + digits;
    return !STRICT_PHONE_FORMAT && digits ? (s.startsWith('+') ? '+' : '') + digits : null;
  }
  function emptyState() {
    return {schemaVersion:VERSION, queue:[], active:null, autoDial:false, lastError:null,
      filename:null, file:{status:'unlinked',name:null,error:null}, updatedAt:now()};
  }
  const aliases = {
    phone:['phone','phoneNumber','Phone Number','number','telephone','Phone'],
    ownerName:['ownerName','owner','Owner name ','Owner name','Owner Name'],
    businessName:['businessName','business','Business name','Business Name','company'],
    state:['state','province','State'],address:['address','Address'],
    sourceRow:['sourceRow','rowNumber','row','Row ID','id']
  };
  const get = (obj, keys) => keys.map(k=>obj[k]).find(v=>v!==undefined && v!==null);
  function parseImport(payload) {
    const raw = typeof payload === 'string' ? JSON.parse(payload) : payload;
    const arr = Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(raw.leads) ? raw.leads : null;
    if (!arr || !arr.length) throw Error('JSON must contain a non-empty array of numbers or lead objects, or an object with a leads array.');
    if (arr.length > 10000) throw Error('Maximum 10,000 leads per queue. Split the JSON into smaller files.');
    const resume = !Array.isArray(raw) && [1,VERSION].includes(raw.schemaVersion);
    const ids = new Set();
    const seen = new Set();
    const warnings = [];
    const queue = arr.map((item,index)=>{
      const obj = isObj(item) ? item : {phone:item};
      const originalPhone = get(obj,aliases.phone);
      const phone = normalizePhone(originalPhone);
      let id = str(obj.id || `lead-${index+1}`);
      if (ids.has(id)) id = `lead-${index+1}-${id}`;
      while(ids.has(id)) id += '-';
      ids.add(id);
      const sourceRow = get(obj,aliases.sourceRow);
      const importedOutcome=fromLegacyOutcome(obj.outcome);
      const outcome = knownOutcome(importedOutcome) ? importedOutcome : null;
      let status = outcome ? 'completed' : 'pending';
      if (resume && ['pending','completed','skipped','failed','interrupted','dialing','awaiting_outcome'].includes(obj.status)) {
        status = ['dialing','awaiting_outcome'].includes(obj.status) ? 'interrupted' : obj.status;
      }
      if (outcome === 'failed') status = 'failed';
      if (outcome === 'skipped') status = 'skipped';
      let latestOutcome=outcome;
      let reason = resume ? str(obj.reason) : '';
      if (!phone) { status='skipped'; latestOutcome='skipped'; reason='Invalid or unsupported phone number'; warnings.push(`Row ${index+1}: invalid phone`); }
      else if (seen.has(phone) && status==='pending') { status='skipped'; latestOutcome='skipped'; reason='Duplicate phone in this import'; warnings.push(`Row ${index+1}: duplicate phone`); }
      if (phone) seen.add(phone);
      const original = resume && isObj(obj.original) ? obj.original : {...obj};
      // Imported source fields are retained for export, never interpreted as HTML.
      const history = resume && Array.isArray(obj.history) ? obj.history.filter(isObj).map(h=>({
        startedAt:str(h.startedAt), endedAt:str(h.endedAt), outcome:knownOutcome(fromLegacyOutcome(h.outcome))?fromLegacyOutcome(h.outcome):null,
        notes:str(h.notes), callbackAt:str(h.callbackAt)||null, durationSeconds:null
      })) : [];
      return {id, sourceRow:sourceRow??index+1, phone:phone||str(originalPhone),
        ownerName:str(get(obj,aliases.ownerName)),businessName:str(get(obj,aliases.businessName)),
        state:str(get(obj,aliases.state)),address:str(get(obj,aliases.address)),
        status,outcome:latestOutcome, attempts:Number.isSafeInteger(obj.attempts)&&obj.attempts>=0?obj.attempts:history.filter(h=>h.outcome && !['skipped','failed'].includes(h.outcome)).length,
        lastCalledAt:typeof obj.lastCalledAt==='string'?obj.lastCalledAt:null,
        callbackAt:typeof obj.callbackAt==='string'?obj.callbackAt:null,
        notes:str(obj.notes??obj.Notes),reason,history,original};
    });
    const blocked=new Set(queue.filter(l=>l.outcome==='do_not_call'||l.history.some(h=>h.outcome==='do_not_call')).map(l=>l.phone));
    for(const l of queue)if(blocked.has(l.phone)&&l.status==='pending'){l.status='skipped';l.outcome='do_not_call';l.reason='Do-not-call record in this import';}
    return {queue,warnings};
  }
  function counts(state) {
    const q=state.queue;
    return {total:q.length,processed:q.filter(l=>['completed','skipped','failed'].includes(l.status)).length,
      pending:q.filter(l=>l.status==='pending').length, attempts:q.reduce((n,l)=>n+l.attempts,0),
      transferred:q.filter(l=>l.outcome==='transferred').length, callbacks:q.filter(l=>l.outcome==='callback').length,
      voicemail:q.filter(l=>l.outcome==='voicemail').length};
  }
  function nextLead(state) { return state.queue.find(l=>l.status==='pending'); }
  function snapshot(state) {
    return {schemaVersion:VERSION, exportedAt:now(), leads:state.queue.map(l=>({...l,
      status:['dialing','awaiting_outcome'].includes(l.status)?'interrupted':l.status}))};
  }
  function getLead(state,id) { const l=state.queue.find(x=>x.id===id); if(!l)throw Error('Lead not found.'); return l; }
  function begin(state,id,tabId,session) {
    if (state.active) throw Error('A call is already assigned. Finish it and record its outcome first.');
    if (state.queue.some(l=>l.status==='interrupted')) throw Error('Resolve interrupted calls in View queue before dialing again.');
    const lead=id?getLead(state,id):nextLead(state);
    if (!lead || lead.status!=='pending') throw Error('No pending lead selected.');
    if (!normalizePhone(lead.phone)) throw Error('Invalid phone number.');
    const token=crypto.randomUUID();
    state.active={id:lead.id,token,tabId,session,phase:'starting',startedAt:now()};
    lead.status='dialing'; state.lastError=null;
    return {lead,token};
  }
  function checkActive(state,token,tabId,session) {
    const a=state.active;
    if(!a || a.token!==token || a.tabId!==tabId || a.session!==session) throw Error('This call is no longer owned by this tab.');
    return a;
  }
  function launched(state,token,tabId,session) {
    const a=checkActive(state,token,tabId,session);
    if(a.phase!=='starting')throw Error('Call is not in the starting phase.');
    const lead=getLead(state,a.id);
    a.phase='awaiting_outcome'; lead.status='awaiting_outcome';lead.attempts++;lead.lastCalledAt=a.startedAt;
    return lead;
  }
  function failed(state,token,tabId,session,message,possiblyClicked) {
    const a=checkActive(state,token,tabId,session),lead=getLead(state,a.id);
    state.autoDial=false;state.lastError=message;
    if(possiblyClicked) {a.phase='interrupted';lead.status='interrupted';lead.reason=message;}
    else {lead.status='failed';lead.outcome='failed';lead.reason=message;state.active=null;}
  }
  function finish(state,token,tabId,session,outcome,notes,callbackAt) {
    const a=checkActive(state,token,tabId,session),lead=getLead(state,a.id);
    if(!['awaiting_outcome','interrupted'].includes(a.phase)) throw Error('Wait until Dialpad has launched the call.');
    if(!knownOutcome(outcome))throw Error('Select a valid outcome.');
    // An uncertain click is only counted when the operator confirms a dial occurred.
    if(a.phase==='interrupted' && lead.lastCalledAt!==a.startedAt && !['failed','skipped'].includes(outcome)) {lead.attempts++;lead.lastCalledAt=a.startedAt;}
    lead.outcome=outcome;lead.notes=str(notes);lead.callbackAt=outcome==='callback'?(callbackAt||null):null;
    lead.status=outcome==='failed'?'failed':outcome==='skipped'?'skipped':'completed';
    lead.history.push({startedAt:a.startedAt,endedAt:now(),outcome,notes:lead.notes,callbackAt:lead.callbackAt,durationSeconds:null});
    lead.reason='';state.active=null;state.lastError=null;
    if(outcome==='failed')state.autoDial=false;
    return lead;
  }
  function recover(state,tabId,session) {
    if(!state.active) {state.autoDial=false;return;}
    const a=state.active;
    if(a.tabId===tabId && a.session===session)return;
    if(a.tabId===tabId || a.tabId===null) {
      a.tabId=tabId;a.session=session;a.phase='interrupted';
      getLead(state,a.id).status='interrupted';state.autoDial=false;
      state.lastError='An unfinished call was recovered. Verify Dialpad is idle, then record its outcome or mark it failed.';
    }
  }
  function requeue(state,id) {
    if(state.active)throw Error('Finish the current call before requeueing.');
    const l=getLead(state,id);
    const phone=normalizePhone(l.phone);
    if(state.queue.some(x=>normalizePhone(x.phone)===phone&&(x.outcome==='do_not_call'||x.history.some(h=>h.outcome==='do_not_call'))))throw Error('Do-not-call records cannot be requeued.');
    if(l.outcome==='transferred')throw Error('Transferred leads cannot be requeued.');
    if(!phone)throw Error('This record has no valid phone number.');
    l.phone=phone;
    if(l.status==='pending')return;
    l.status='pending';l.outcome=null;l.reason='';state.autoDial=false;state.lastError=null;
  }
  function resolveImported(state,id,outcome,notes,callbackAt) {
    if(state.active)throw Error('Finish the active call first.');
    const l=getLead(state,id);
    if(l.status!=='interrupted')throw Error('This record is not interrupted.');
    if(!knownOutcome(outcome))throw Error('Select a valid outcome.');
    l.outcome=outcome;l.status=outcome==='failed'?'failed':outcome==='skipped'?'skipped':'completed';
    l.callbackAt=outcome==='callback'?(callbackAt===undefined?l.callbackAt:callbackAt):null;
    l.notes=str(notes);l.reason='';state.autoDial=false;
  }
  globalThis.KPQueue={STORAGE_KEY,VERSION,outcomes,outcomeMap,marks,labels,now,str,callbackInput,callbackInstant,isAppUrl,normalizePhone,emptyState,upgradeState,parseImport,counts,nextLead,snapshot,getLead,begin,checkActive,launched,failed,finish,recover,requeue,resolveImported};
})();
