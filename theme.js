/* Choose the initial palette before first paint, then bind native settings controls. */
(() => {
  'use strict';
  const root=document.documentElement, system=matchMedia('(prefers-color-scheme: dark)');
  const key='desktop_snow_theme';
  const mode=value=>['system','light','dark'].includes(value)?value:'system';
  let choice='system', inputs=[];
  try{choice=mode(localStorage.getItem(key))}catch(_){}
  function apply(){
    const dark=choice==='dark'||(choice==='system'&&system.matches);
    const tone=dark?'dark':'light';
    root.dataset.theme=tone;
    root.style.colorScheme=tone;
    root.style.backgroundColor=dark?'#1b1b1b':'#f8f9f7';
    const meta=document.querySelector('meta[name=theme-color]');
    if(meta)meta.content=dark?'#1f1f1f':'#1d3148';
    inputs.forEach(input=>{input.checked=input.value===choice});
  }
  apply();
  const systemChanged=()=>{if(choice==='system')apply()};
  if(system.addEventListener)system.addEventListener('change',systemChanged);
  else system.addListener(systemChanged);
  window.addEventListener('storage',event=>{
    if(event.key===key||event.key===null){choice=mode(event.newValue);apply()}
  });
  function bind(){
    const dialog=document.querySelector('#personalization'), task=document.querySelector('#task-personalization');
    if(!dialog||!task||!dialog.showModal)return;
    inputs=[...dialog.querySelectorAll('input[name=appearance]')];
    inputs.forEach(input=>input.addEventListener('change',()=>{
      if(!input.checked)return;
      choice=mode(input.value);
      try{localStorage.setItem(key,choice)}catch(_){}
      apply();
    }));
    let opener=task, backdropDown=false;
    function open(from){
      if(dialog.open)return;
      opener=from instanceof HTMLElement?from:task;
      dialog.showModal();
      (dialog.querySelector('input:checked')||dialog.querySelector('button')).focus({preventScroll:true});
    }
    task.addEventListener('click',()=>open(task));
    document.addEventListener('desktop-snow:personalize',event=>open(event.detail));
    dialog.querySelector('#personalization-close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('pointerdown',event=>{backdropDown=event.target===dialog});
    dialog.addEventListener('click',event=>{if(backdropDown&&event.target===dialog)dialog.close();backdropDown=false});
    dialog.addEventListener('close',()=>{backdropDown=false;(opener.isConnected?opener:task).focus({preventScroll:true})});
    apply();task.hidden=false;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});
  else bind();
})();
