importScripts('core.js','file-store.js');
const Q=globalThis.KPQueue,F=globalThis.KPFiles;
let tail=Promise.resolve();
const serial=(fn)=>{const result=tail.then(fn,fn);tail=result.catch(()=>{});return result;};
const load=async()=> Q.upgradeState((await chrome.storage.local.get(Q.STORAGE_KEY))[Q.STORAGE_KEY] || Q.emptyState());
async function save(state,{sync=true}={}){
  state.updatedAt=Q.now();
  // Persist first, even if the external working-file write fails.
  await chrome.storage.local.set({[Q.STORAGE_KEY]:state});
  if(sync && state.file.status!=='unlinked'){
    try{const handle=await F.get('current');await F.write(handle,Q.snapshot(state));state.file.status='saved';state.file.error=null;}
    catch(e){state.file.status='error';state.file.error=e.message||String(e);}
    await chrome.storage.local.set({[Q.STORAGE_KEY]:state});
  }
  return state;
}
const isExtensionPage=(sender)=>sender.url===chrome.runtime.getURL('files.html');
const appOnly=(sender)=>{if(!sender.tab || !Q.isAppUrl(sender.url||sender.tab.url))throw Error('Call controls only work inside the Dialpad app.');};
async function manage(msg,sender){
  const s=await load();
  const tabId=sender.tab?.id;
  const session=msg.session;
  switch(msg.type){
    case 'get':return {state:s};
    case 'clear_queue':{
      appOnly(sender);
      if(s.active)throw Error('Finish the current call before clearing the queue.');
      if(msg.updatedAt!==s.updatedAt)throw Error('The queue changed. Review it before clearing.');
      // Unlink the working file; never write an empty snapshot over the user's backup.
      await F.remove('current');
      return {state:await save(Q.emptyState(),{sync:false})};
    }
    case 'register':appOnly(sender);Q.recover(s,tabId,session);return {state:await save(s,{sync:false})};
    case 'open_files':await chrome.tabs.create({url:chrome.runtime.getURL('files.html')});return {state:s};
    case 'import':case 'import_linked':{
      if(msg.type==='import_linked'&&!isExtensionPage(sender))throw Error('Open the local file manager to link a file.');
      if(s.active)throw Error('Finish the current call before importing.');
      if(s.queue.length && !msg.replace)throw Error('Confirm replacing the current queue first.');
      const data=Q.parseImport(msg.data);
      const ns=Q.emptyState();ns.queue=data.queue;ns.filename=String(msg.filename||'leads.json');
      if(msg.type==='import_linked'){
        const handle=await F.get(msg.handleKey);if(!handle)throw Error('No file handle.');
        await F.set('current',handle);await F.remove(msg.handleKey);ns.file={status:'linked',name:handle.name,error:null};
      }else{await F.remove('current');}
      return {state:await save(ns),warnings:data.warnings};
    }
    case 'link':{
      if(!isExtensionPage(sender))throw Error('Open local file manager.');
      if(s.active)throw Error('Finish the current call before linking a file.');
      if(!s.queue.length)throw Error('Import a queue first.');
      const handle=await F.get(msg.handleKey);if(!handle)throw Error('No file handle.');
      await F.set('current',handle);await F.remove(msg.handleKey);s.file={status:'linked',name:handle.name,error:null};return {state:await save(s)};
    }
    case 'unlink':if(!isExtensionPage(sender))throw Error('Open local file manager.');await F.remove('current');s.file={status:'unlinked',name:null,error:null};return {state:await save(s,{sync:false})};
    case 'sync':if(!isExtensionPage(sender))throw Error('Open local file manager.');return {state:await save(s)};
    case 'toggle':appOnly(sender);if(s.active && (s.active.tabId!==tabId || s.active.session!==session))throw Error('Another tab owns the call.');s.autoDial=!!msg.enabled;return {state:await save(s,{sync:false})};
    case 'begin':{
      appOnly(sender);const {lead,token}=Q.begin(s,msg.id,tabId,session);await save(s);return {state:s,lead,token};
    }
    case 'launched':Q.launched(s,msg.token,tabId,session);return {state:await save(s)};
    case 'dial_failed':Q.failed(s,msg.token,tabId,session,String(msg.error||'Dialer could not be operated.'),!!msg.clicked);return {state:await save(s)};
    case 'outcome':{
      appOnly(sender);Q.finish(s,msg.token,tabId,session,msg.outcome,msg.notes,msg.callbackAt);return {state:await save(s)};
    }
    case 'skip':{
      appOnly(sender);if(s.active)throw Error('Finish current call first.');const l=Q.getLead(s,msg.id);if(l.status!=='pending')throw Error('Lead is not pending.');l.status='skipped';l.outcome='skipped';l.reason='Skipped by operator';return {state:await save(s)};
    }
    case 'requeue':appOnly(sender);Q.requeue(s,msg.id);return {state:await save(s)};
    case 'resolve':appOnly(sender);Q.resolveImported(s,msg.id,msg.outcome,msg.notes,msg.callbackAt);return {state:await save(s)};
    default:throw Error('Unknown command.');
  }
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || !msg || msg.channel!=='kp-dialer')return;
  serial(()=>manage(msg,sender)).then(result=>reply({ok:true,...result}),error=>reply({ok:false,error:error.message||String(error)}));return true;
});
chrome.tabs.onRemoved.addListener(tabId=>{serial(async()=>{const s=await load();if(s.active?.tabId===tabId){s.active.tabId=null;s.active.session=null;s.active.phase='interrupted';Q.getLead(s,s.active.id).status='interrupted';s.autoDial=false;s.lastError='The call tab was closed. Confirm the call ended before recording its outcome.';await save(s);}}).catch(console.error);});
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('files.html')}));
