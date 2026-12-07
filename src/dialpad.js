/* The only dependency on Dialpad's UI. Never accesses private network APIs. */
(() => {
  const SELECTORS={
    open:'#header-bar > div.d-stack.d-stack--row.d-stack--gap-200.d-stack--justify-between.d-w100p > div > div > button:nth-child(1)',
    input:'#search-input', call:'#new-call-make-call'
  };
  const onApp=()=>KPQueue.isAppUrl(location.href);
  const names={open:'New Call button',input:'phone number field',call:'Call button'};
  class ControlUnavailable extends Error {}
  const visible=(el)=>Boolean(el&&el.isConnected&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&!el.closest('[hidden],[aria-hidden="true"]'));
  const enabled=(el)=>visible(el)&&!el.disabled&&el.getAttribute('aria-disabled')!=='true';
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  async function waitFor(key,predicate=visible,timeout=5000){
    const deadline=performance.now()+timeout;
    do{if(!onApp())throw Error('Return to the Dialpad app to continue.');const element=document.querySelector(SELECTORS[key]);if(predicate(element))return element;await sleep(60);}while(performance.now()<deadline);
    throw new ControlUnavailable('Dialpad’s '+names[key]+' is unavailable. No call placed.');
  }
  async function dial(phone,onClick){
    if(!onApp())throw Error('Open the Dialpad app first.');
    // Reuse an already opened New Call panel, otherwise use the supplied selector.
    if(!(visible(document.querySelector(SELECTORS.input))&&visible(document.querySelector(SELECTORS.call)))){
      const open=await waitFor('open',enabled);open.click();
    }
    const input=await waitFor('input',enabled);
    if(!(input instanceof HTMLInputElement))throw Error('Dialer input is no longer a standard input.');
    input.focus();input.select();
    if(document.activeElement!==input)throw Error('Unable to focus Dialpad input.');
    // Confirmed working in the user's Dialpad console.
    document.execCommand('insertText',false,phone);
    const call=await waitFor('call',enabled);
    const actual=document.querySelector(SELECTORS.input);
    const intended=KPQueue.normalizePhone(phone);
    if(!intended||!actual||KPQueue.normalizePhone(actual.value)!==intended)throw Error('Dialpad input does not match the intended number. No call placed.');
    if(!onApp())throw Error('Return to the Dialpad app to continue.');
    if(!enabled(call))throw new ControlUnavailable('Dialpad’s Call button is unavailable. No call placed.');
    onClick();call.click();
  }
  globalThis.KPDialpad={SELECTORS,onApp,dial,ControlUnavailable};
})();
