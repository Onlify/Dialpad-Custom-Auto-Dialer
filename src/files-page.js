(() => {
  const Q=KPQueue,F=KPFiles,X=KPExport,$=id=>document.getElementById(id);
  let state=Q.emptyState(),busy=false;
  async function send(type,params={}){const r=await chrome.runtime.sendMessage({channel:'kp-dialer',type,...params});if(!r?.ok)throw Error(r?.error||'Extension unavailable');if(r.state)state=r.state;return r;}
  function render(){const n=Q.counts(state);$('queue').textContent=n.total+' leads · '+n.processed+' processed · '+n.pending+' pending';$('file').textContent=state.file.status==='unlinked'?'No linked file. Your queue is saved in Chrome.':state.file.name+' — '+(state.file.error||state.file.status);$('sync').disabled=busy||state.file.status==='unlinked';$('unlink').disabled=busy||state.file.status==='unlinked';$('export').disabled=busy||!n.total;$('import').disabled=busy||!!state.active;$('save').disabled=busy||!!state.active||!n.total;}
  async function work(fn){if(busy)return;busy=true;$('notice').textContent='';render();try{await fn();}catch(e){if(e.name!=='AbortError')$('notice').textContent=e.message||String(e);}finally{busy=false;render();}}
  const picker={types:[{description:'JSON lead files',accept:{'application/json':['.json']}}],excludeAcceptAllOption:true};
  const ensure=async h=>{if(await h.queryPermission({mode:'readwrite'})!=='granted'&&await h.requestPermission({mode:'readwrite'})!=='granted')throw Error('Write permission declined. Use Upload JSON and Export JSON instead.');};
  const stash=async(handle,fn)=>{const handleKey=crypto.randomUUID();await F.set(handleKey,handle);try{return await fn(handleKey);}finally{await F.remove(handleKey);}};
  $('import').onclick=()=>work(async()=>{
    if(!window.showOpenFilePicker)throw Error('File linking is not supported by this browser. Use Upload JSON and Export JSON on Dialpad.');
    if(state.queue.length&&!confirm('Replace the current queue with this file? Export your current queue first if needed.'))return;
    const [h]=await showOpenFilePicker(picker);const f=await h.getFile();if(f.size>8*1024*1024)throw Error('Maximum file size is 8 MB.');
    const data=await f.text();Q.parseImport(data);await ensure(h);
    const r=await stash(h,key=>send('import_linked',{handleKey:key,data,filename:f.name,replace:true}));$('notice').textContent=state.file.error||'Linked and imported. '+(r.warnings.length?r.warnings.length+' rows skipped.':'Return to Dialpad.');
  });
  $('save').onclick=()=>work(async()=>{
    if(!window.showSaveFilePicker)throw Error('File linking is unavailable. Export JSON instead.');
    const h=await showSaveFilePicker({...picker,suggestedName:'kp-working-queue.json'});await ensure(h);await stash(h,key=>send('link',{handleKey:key}));$('notice').textContent=state.file.error||'Working file linked. Return to Dialpad.';
  });
  $('sync').onclick=()=>work(async()=>{const h=await F.get('current');if(!h)throw Error('File handle unavailable. Link a new file.');await ensure(h);await send('sync');$('notice').textContent=state.file.error||'File synchronized.';});
  $('unlink').onclick=()=>work(async()=>{await send('unlink');$('notice').textContent='Unlinked. Your local queue is intact.';});
  $('export').onclick=()=>X.json(state);
  chrome.storage.onChanged.addListener((c,a)=>{if(a==='local'&&c[Q.STORAGE_KEY]?.newValue){state=c[Q.STORAGE_KEY].newValue;render();}});
  work(()=>send('get'));
})();
