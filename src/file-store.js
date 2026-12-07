/* File handles live in extension-origin IndexedDB, never Dialpad's origin. */
(() => {
  const open = () => new Promise((resolve,reject)=>{
    const r=indexedDB.open('kpCallQueueFiles',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('handles');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });
  async function operation(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{const t=db.transaction('handles',mode);const req=fn(t.objectStore('handles'));t.oncomplete=()=>resolve(req.result);t.onabort=t.onerror=()=>reject(t.error||req.error);});}finally{db.close();}}
  const get=(key)=>operation('readonly',s=>s.get(key));
  const set=(key,value)=>operation('readwrite',s=>s.put(value,key));
  const remove=(key)=>operation('readwrite',s=>s.delete(key));
  async function write(handle,snapshot){
    if(!handle)throw Error('Linked file handle not found.');
    if(typeof handle.queryPermission==='function' && await handle.queryPermission({mode:'readwrite'})!=='granted')throw Error('File write permission must be granted again.');
    const writer=await handle.createWritable();
    try{await writer.write(JSON.stringify(snapshot,null,2)+'\n');await writer.close();}catch(e){try{await writer.abort();}catch{}throw e;}
  }
  globalThis.KPFiles={get,set,remove,write};
})();
