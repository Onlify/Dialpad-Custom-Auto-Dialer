/* Run without installed Chromium. Includes the actual widget and selector adapter. */
const assert=require('node:assert/strict');
class FakeNode {
 constructor(tag,text=''){this.tag=tag;this.text=text;this.attrs={};this.style={};this.children=[];this.events={};this.hidden=false;this.disabled=false;this.checked=false;this.isConnected=true;this.value='';this.selectionStart=0;}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='value')this.value=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
 append(...xs){this.children.push(...xs.map(x=>x instanceof FakeNode?x:new FakeNode('#text',String(x))));}
 replaceChildren(...xs){this.children=[];this.append(...xs);}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join('');}
 set textContent(v){this.children=[];this.text=String(v);}
 attachShadow(){this.shadowRoot=new FakeNode('shadow');return this.shadowRoot;}
 getClientRects(){return this.hidden?[]:[{}];}
 closest(){return this.hidden?this:null;}
 focus(){document.activeElement=this;}
 select(){this.selectionStart=0;}
 setSelectionRange(a,b){this.selectionStart=a;}
 dispatch(type){for(const fn of this.events[type]??[])fn({target:this,currentTarget:this});if(type==='click'&&this.onclick)this.onclick();}
 click(){if(!this.disabled)this.dispatch('click');if(this.attrs.type==='file')picked=this;}
 querySelector(s){return this.walk().find(x=>s==='[aria-label="Agent note"]'&&x.attrs['aria-label']==='Agent note')??null;}
 walk(){return [this,...this.children.flatMap(c=>c.walk())];}
}
class FakeInput extends FakeNode{} class FakeTextarea extends FakeNode{}
let picked;
global.Node=FakeNode;global.HTMLInputElement=FakeInput;global.HTMLTextAreaElement=FakeTextarea;global.getComputedStyle=()=>({visibility:'visible'});
global.location=new URL('https://dialpad.com/app/contacts');
const input=new FakeInput('input'),call=new FakeNode('button'),opener=new FakeNode('button');input.hidden=true;call.hidden=true;call.disabled=true;const calls=[];
opener.onclick=()=>{input.hidden=false;call.hidden=false;input.value='';call.disabled=true;};
call.onclick=()=>{calls.push(input.value);input.hidden=true;call.hidden=true;};
global.document={documentElement:new FakeNode('html'),activeElement:null,createTextNode:t=>new FakeNode('#text',String(t)),createElement:t=>t==='input'?new FakeInput(t):t==='textarea'?new FakeTextarea(t):new FakeNode(t),querySelector:s=>s==='#search-input'?input:s==='#new-call-make-call'?call:s.startsWith('#header-bar >')?opener:null,execCommand:(cmd,_,phone)=>{assert.equal(cmd,'insertText');input.value=phone;call.disabled=false;return true;}};
global.confirm=()=>true;const ticks=[];global.setInterval=fn=>ticks.push(fn);
require('../src/core.js');require('../src/export.js');require('../src/dialpad.js');
let s=KPQueue.emptyState();const Q=KPQueue;let observer,receive;
const handles=new Map(),fileWrites=[];
global.KPFiles={get:async k=>handles.get(k),remove:async k=>handles.delete(k),write:async(h,data)=>fileWrites.push(data)};
global.importScripts=()=>{};
global.chrome={runtime:{id:'mock',onMessage:{addListener:fn=>receive=fn},sendMessage:m=>new Promise(resolve=>receive(m,{id:'mock',url:location.href,tab:{id:1}},resolve))},
 storage:{onChanged:{addListener:fn=>observer=fn},local:{get:async()=>({[Q.STORAGE_KEY]:structuredClone(s)}),set:async data=>{s=structuredClone(data[Q.STORAGE_KEY]);observer?.({[Q.STORAGE_KEY]:{newValue:structuredClone(s)}},'local');}}},
 tabs:{onRemoved:{addListener(){}}},action:{onClicked:{addListener(){}}}};
require('../src/background.js');
require('../src/widget.js');
const pause=()=>new Promise(r=>setTimeout(r,10));
const nodes=()=>document.documentElement.children[0].shadowRoot.walk();
const button=t=>nodes().find(n=>n.tag==='button'&&n.textContent===t);
const field=t=>nodes().find(n=>n.attrs['aria-label']===t);
const has=t=>nodes().some(n=>n.textContent===t);
(async()=>{
 await pause();button('Upload JSON').click();picked.files=[{name:'test.json',size:100,text:async()=>JSON.stringify([{ownerName:'Mark',phone:'4165550100','Business name':'Example Cabinetry',state:'Ontario',address:'1 Example Street',city:'Toronto',email:'mark@example.test'},{ownerName:'Aziz',phone:'5145550101',businessName:'Example Renovation',province:'Quebec'},{ownerName:'Adrian',phone:'6475550102'}])}];picked.dispatch('change');await pause();
 let toggle=field('Auto-dial');toggle.checked=true;toggle.dispatch('change');await pause();button('Start auto-dial').click();await pause();
 const panel=()=>nodes().find(n=>n.className==='panel');
 const card=field('Prospect details');assert.deepEqual(card.walk().filter(n=>n.tag==='dd').map(n=>n.textContent),['Example Cabinetry','Mark','Ontario','1 Example Street','+14165550100','Toronto','mark@example.test','1','1']);
 assert(nodes().indexOf(card)<nodes().indexOf(field('Agent note')));assert(nodes().indexOf(field('Agent note'))<nodes().indexOf(button('Callback (CB)')));
 panel().scrollTop=180;observer({[Q.STORAGE_KEY]:{newValue:structuredClone(s)}},'local');assert.equal(panel().scrollTop,180);
 assert(has('How did the call go with Mark?'));assert.deepEqual(calls,['+14165550100']);let note=field('Agent note');note.value='Call Saturday';note.dispatch('input');
 const cb=field('Callback date/time');cb.value='2027-01-16T15:30';cb.dispatch('change');observer({[Q.STORAGE_KEY]:{newValue:structuredClone(s)}},'local');
 assert.equal(field('Callback date/time').value,cb.value);button('Callback (CB)').click();await pause();
 assert.equal(s.queue[0].callbackAt,new Date(cb.value).toISOString());assert.equal(s.queue[0].history[0].callbackAt,s.queue[0].callbackAt);
 assert(has('How did the call go with Aziz?'));assert.deepEqual(calls,['+14165550100','+15145550101']);assert.equal(s.queue[0].notes,'Call Saturday');
 assert.equal(panel().scrollTop,0);assert.match(field('Prospect details').textContent,/Example Renovation/);assert(has('Quebec'));assert(!has('mark@example.test'));
  assert(button('No answer'));assert(!nodes().some(n=>n.tag==='button'&&/NA[1-4]/.test(n.textContent)));
  assert.equal(button('Clear queue and results').disabled,true);
 assert.match((await chrome.runtime.sendMessage({channel:'kp-dialer',type:'clear_queue',updatedAt:s.updatedAt})).error,/Finish the current call/);
 toggle=field('Auto-dial');toggle.checked=false;toggle.dispatch('change');await pause();note=field('Agent note');note.value='Left voicemail';note.dispatch('input');button('Voicemail').click();await pause();assert.equal(calls.length,2);assert.equal(s.queue[1].notes,'Left voicemail');assert(button('Call next'));
  button('View queue').click();assert(has('Call Saturday'));assert(has('Left voicemail'));assert(has('Attempts'));button('Close').click();
 const host=document.documentElement.children[0];location.pathname='/app/conversations/123';await ticks[0]();assert.equal(host.style.display,'');assert.equal(document.documentElement.children.length,1);
 // Simulate an app view with no Call button. Advance the selector deadline and capture only the toast timer.
 const lookup=document.querySelector;document.querySelector=s=>s===KPDialpad.SELECTORS.call?null:lookup(s);
 const realTimeout=global.setTimeout;let dismiss;global.setTimeout=(fn,ms,...args)=>{if(ms===3000){dismiss=fn;return;}return realTimeout(fn,ms,...args);};
 const clock=global.performance;let now=0;global.performance={now:()=>now+=5001};
 try{
   toggle=field('Auto-dial');toggle.checked=true;toggle.dispatch('change');await pause();button('Start auto-dial').click();
   for(let i=0;i<50&&!dismiss;i++)await pause();
   const toast=nodes().find(n=>n.getAttribute('role')==='alert');assert.match(toast.textContent,/Call button is unavailable/);assert.equal(s.autoDial,false);assert.equal(s.active,null);assert.equal(calls.length,2);
   assert.equal(typeof dismiss,'function');dismiss();assert.equal(toast.textContent,'');
 }finally{global.setTimeout=realTimeout;global.performance=clock;document.querySelector=lookup;}
 location.pathname='/settings';await ticks[0]();assert.equal(host.style.display,'none');location.pathname='/app/';await ticks[0]();assert.equal(host.style.display,'');
  handles.set('current',{name:'working.json'});s.file={status:'saved',name:'working.json',error:null};
  const before=structuredClone(s);global.confirm=()=>false;button('Clear queue and results').click();await pause();assert.deepEqual(s,before);assert(handles.has('current'));
  global.confirm=()=>true;button('Clear queue and results').click();await pause();
  assert.deepEqual(s,{...Q.emptyState(),updatedAt:s.updatedAt});assert.equal(handles.has('current'),false);assert.equal(fileWrites.length,0);
  assert(has('Queue and results cleared.'));assert(button('Export XLSX').disabled);assert(button('Export JSON').disabled);assert(button('Clear queue and results').disabled);
  assert.equal(KPExport.resultRows(s).length,1);assert.equal((await chrome.runtime.sendMessage({channel:'kp-dialer',type:'get'})).state.queue.length,0);
  const insert=document.execCommand;document.execCommand=(cmd,ui,value)=>insert(cmd,ui,value.slice(0,-1));
  try{await assert.rejects(()=>KPDialpad.dial('+14165550100',()=>assert.fail('Unexpected click')),/does not match/);}finally{document.execCommand=insert;}
  await assert.rejects(()=>KPDialpad.dial('012345',()=>assert.fail('Unexpected click')),/does not match/);assert.equal(calls.length,2);
  console.log('Mock DOM and worker passed: dialing, routes, toast, queue reset, and strict number verification.');
})().catch(e=>{console.error(e);process.exitCode=1;});
