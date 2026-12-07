const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {chromium}=require('playwright');
(async()=>{
const ext=path.resolve(__dirname,'..'),profile=fs.mkdtempSync(path.join(os.tmpdir(),'kp-mock-'));
let ctx;
try{
 ctx=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH||undefined,ignoreDefaultArgs:['--disable-extensions'],headless:true,args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--no-sandbox','--disable-background-networking'],acceptDownloads:true});
 const fixture=`<!doctype html><html><body><div id="header-bar"><div class="d-stack d-stack--row d-stack--gap-200 d-stack--justify-between d-w100p"><div><div><button id="open">New call</button></div></div></div></div>
 <div id="dialer" hidden><input id="search-input"><button id="new-call-make-call" disabled>Call</button></div>
 <script>window.mockCalls=[];document.getElementById('open').onclick=()=>{document.querySelector('#dialer').hidden=false;document.querySelector('#search-input').value='';document.querySelector('#new-call-make-call').disabled=true};document.querySelector('#search-input').addEventListener('input',e=>document.querySelector('#new-call-make-call').disabled=!e.target.value);document.querySelector('#new-call-make-call').onclick=()=>{window.mockCalls.push(document.querySelector('#search-input').value);document.querySelector('#dialer').hidden=true};</script></body></html>`;
 await ctx.route('**/*',route=>route.request().url().startsWith('https://dialpad.com/app/')?route.fulfill({status:200,contentType:'text/html',body:fixture}):route.abort());
 const page=ctx.pages()[0]||await ctx.newPage();page.on('pageerror',e=>console.error('PAGE ERROR',e));page.on('console',m=>{if(m.type()==='error')console.error('BROWSER',m.text())});
 await page.goto('https://dialpad.com/app/contacts');
 const widget=page.locator('#kp-call-queue-root');
 await widget.getByRole('button',{name:'Upload JSON',exact:true}).waitFor({timeout:15000});
 const chooserPromise=page.waitForEvent('filechooser');await widget.getByRole('button',{name:'Upload JSON',exact:true}).click();const chooser=await chooserPromise;
 await chooser.setFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify([{ownerName:'Mark',phone:'4165550100'},{ownerName:'Aziz',phone:'5145550101'},{ownerName:'Adrian',phone:'6475550102'}]))});
 await widget.getByText('Imported 3 leads.').waitFor();await widget.getByLabel('Auto-dial',{exact:true}).check();await widget.getByRole('button',{name:'Start auto-dial'}).click();
 await widget.getByText('How did the call go with Mark?',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.mockCalls),['+14165550100']);
 await widget.getByRole('textbox',{name:'Agent note'}).fill('Busy. Call Saturday.');
 await widget.getByRole('button',{name:'Callback (CB)',exact:true}).click();
 await widget.getByText('How did the call go with Aziz?',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.mockCalls),['+14165550100','+15145550101']);
 await widget.getByLabel('Auto-dial',{exact:true}).uncheck();await widget.getByRole('textbox',{name:'Agent note'}).fill('Left voicemail');await widget.getByRole('button',{name:'Voicemail',exact:true}).click();
 await widget.getByRole('button',{name:'Call next',exact:true}).waitFor();
 assert.equal((await page.evaluate(()=>window.mockCalls)).length,2);
 await widget.getByRole('button',{name:'View queue'}).click();await widget.getByRole('cell',{name:'Busy. Call Saturday.',exact:true}).waitFor();await widget.getByRole('cell',{name:'Left voicemail',exact:true}).waitFor();await widget.getByRole('button',{name:'Close',exact:true}).click();
 const downloadPromise=page.waitForEvent('download');await widget.getByRole('button',{name:'Export XLSX'}).click();const download=await downloadPromise;await download.saveAs('/tmp/kp-browser-export.xlsx');
 await widget.getByRole('button',{name:'Call next',exact:true}).click();await widget.getByText('How did the call go with Adrian?',{exact:true}).waitFor();
 await page.reload();await widget.getByText('Verify Dialpad is idle; record the correct result.',{exact:false}).waitFor();assert.equal(await widget.getByLabel('Auto-dial',{exact:true}).isChecked(),false);assert.deepEqual(await page.evaluate(()=>window.mockCalls),[]);
 await widget.getByRole('button',{name:'Not interested (NI)',exact:true}).click();await widget.getByText('No pending leads.',{exact:false}).waitFor();
 await page.evaluate(()=>history.pushState({},'','/app/other'));await widget.waitFor({state:'visible'});
 await page.evaluate(()=>history.pushState({},'','/settings'));await widget.waitFor({state:'hidden'});
 console.log('Passed browser mock: upload, dialer selectors, outcomes, notes, auto-advance, pause, XLSX download, refresh recovery and app-wide visibility.');
}finally{await ctx?.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
