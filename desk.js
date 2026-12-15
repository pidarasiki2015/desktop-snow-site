/* WindowDesk 07: window controls and hitless drag handoff. */
(() => {
 'use strict';
 const $ = q => document.querySelector(q);
 const { t } = DesktopSnowI18n;
 const scene=$('#demo'), desktop=$('#desktop'), panel=$('#float'), win=$('#window');
 const grip=$('#grip'), shake=$('#shake-demo'), status=$('#demo-status');
 const task=$('#task'), minimize=$('#minimize'), center=$('#center'), intro=$('#intro');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const controls=['.controls','#shake-demo','.demo-actions','.locale','#task','.clock','.switch','#expand','#start','#search','#snow-tray'];
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
 let x=0,y=0,gesture=null,gestureTimer=0,previousMinute=-1;
 const snow=createDeskSnow({desktop,panel,win,clock});
 function label(node,key) {
   node.dataset.i18n=key; node.textContent=t(key);
 }
 function accessible(node,key) {
   for(const a of ['aria-label','title']) {
     node.setAttribute('data-i18n-'+a,key);node.setAttribute(a,t(key));
   }
 }
 function phase(n) {
   scene.dataset.phase=n;label(status,'demo.phase'+n);
 }
 function reset() {
   clearTimeout(gestureTimer);
   snow.stopShake();snow.endDrag();
   phase(0);
 }
 function flurry(power=1,dir=1,manual=false) {
   reset();
   snow.shed(power,dir,!manual);
   phase(reduced.matches?2:1);
   gestureTimer=setTimeout(()=>phase(2),1000);
 }
 function position(dx,dy){
   x=dx;y=dy;snow.move(dx,dy);
 }
 function keepVisible(){
   if(panel.hidden)return;
   const a=panel.getBoundingClientRect(), d=desktop.getBoundingClientRect();
   const safe=Math.max(0,Math.min(12,(d.width-a.width)/2));
   const top=Math.min(Math.max(116,Math.round(a.width*.24)),Math.max(0,d.height-a.height-36));
   position(x+clamp(a.left-d.left,safe,d.width-a.width-safe)-(a.left-d.left),y+clamp(a.top-d.top,top,d.height-a.height-36)-(a.top-d.top));
 }
 function compact(state){
   panel.classList.toggle('compact',state);intro.hidden=state;
   accessible(minimize,state?'demo.restore':'demo.min');
   minimize.querySelector('path').setAttribute('d',state?'M5 5h14v14H5z':'M5 12h14');
   keepVisible();
 }
 function resizeWindow(state) {
   reset();compact(false);panel.classList.toggle('centered',state);
   center.setAttribute('aria-pressed',String(state));accessible(center,state?'demo.restore':'demo.max');
   center.querySelector('path').setAttribute('d',state?'M5 8h11v11H5zM8 8V5h11v11h-3':'M5 5h14v14H5z');
   position(0,0);
   if(state){
     const d=desktop.getBoundingClientRect(),b=panel.getBoundingClientRect();
     position((d.width-b.width)/2-b.left+d.left,(d.height-b.height)/2-b.top+d.top+36);
   }
   keepVisible();snow.geometry();
 }
 function toggle(open) {
   reset();panel.hidden=!open;task.setAttribute('aria-expanded',String(open));
   accessible(task,open?'demo.taskMin':'demo.open');
   if(!open){snow.geometry();task.focus({preventScroll:true});return;}
   compact(false);resizeWindow(false);$('#inline-shake').focus({preventScroll:true});
 }
 for(const el of [shake,$('#inline-shake'),$('.perch')])el.addEventListener('click',()=>flurry());
 grip.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   const d=desktop.getBoundingClientRect(),b=panel.getBoundingClientRect();
   gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:x,oy:y,px:x,py:y,pt:e.timeStamp,vx:0,vy:0,moved:false,
    xMin:x+d.left+8-b.left,xMax:x+d.right-8-b.right,
    yMin:y+d.top+Math.max(100,b.width*.205)-b.top,yMax:y+d.bottom-22-b.bottom};
   grip.setPointerCapture(e.pointerId);
 });
 grip.addEventListener('pointermove',e=>{
   const g=gesture;if(!g||e.pointerId!==g.id)return;
   const batch=e.getCoalescedEvents?.();
   const sample=batch?.length?batch[batch.length-1]:e;
   const dx=sample.clientX-g.sx,dy=sample.clientY-g.sy;
   if(Math.hypot(dx,dy)>6)g.moved=true;
   if(g.moved&&!reduced.matches){
     const nx=clamp(g.ox+dx,g.xMin,g.xMax),ny=clamp(g.oy+dy,g.yMin,g.yMax);
     const elapsed=sample.timeStamp-g.pt,dt=clamp(elapsed,6,92),k=1-Math.exp(-dt/38);
     const vx=1000*(nx-g.px)/dt,vy=1000*(ny-g.py)/dt;
     if(elapsed>120){g.vx=0;g.vy=0}
     g.vx+=k*(vx-g.vx);g.vy+=k*(vy-g.vy);
     snow.drag(g.vx,g.vy);position(nx,ny);
     g.px=nx;g.py=ny;g.pt=sample.timeStamp;
   }
 });
 grip.addEventListener('pointerup',e=>{
   const g=gesture;if(!g||g.id!==e.pointerId)return;
   gesture=null;snow.endDrag();
   if(!g.moved)flurry();
 });
 for(const event of ['pointercancel','lostpointercapture'])grip.addEventListener(event,()=>{gesture=null;snow.endDrag()});
 task.addEventListener('click',()=>toggle(panel.hidden||intro.hidden));
 $('#close').addEventListener('click',()=>toggle(false));
 minimize.addEventListener('click',()=>{reset();compact(!intro.hidden);snow.geometry()});
 center.addEventListener('click',()=>resizeWindow(!panel.classList.contains('centered')));
 $('.back').addEventListener('click',()=>toggle(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();else clock()});
 reduced.addEventListener('change',reset);
 window.addEventListener('resize',()=>{
   if(!panel.hidden){
     if(panel.classList.contains('centered'))resizeWindow(false);
     else {position(0,0);keepVisible()}
   }
   snow.geometry();
 });
 new ResizeObserver(()=>{keepVisible();snow.geometry()}).observe(win);
 function clock(){
   const minute=Math.floor(Date.now()/60000);
   if(previousMinute===minute)return;previousMinute=minute;
   const now=new Date(),time=$('.clock');
   time.dateTime=now.toISOString();
   time.textContent=now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})+'\n'+now.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
 }
 clock();
 const start=$('#start'), search=$('#search'), menu=$('#start-menu'), query=$('#query'), locale=$('#locale'), snowTray=$('#snow-tray');
 let returnFocus=start;
 function menuFilter(){
   const term=query.value.trim().toLowerCase();
   const items=[...menu.querySelectorAll('li')];
   for(const el of items)el.hidden=!el.textContent.toLowerCase().includes(term);
   $('#no-matches').hidden=items.some(el=>!el.hidden);
 }
 function showMenu(from) {
   const open=menu.hidden||from!==returnFocus;
   returnFocus=from;
   menu.hidden=!open;
   start.setAttribute('aria-expanded',String(open&&from===start));
   search.setAttribute('aria-expanded',String(open&&from===search));
   if(open){locale.open=snowTray.open=false;query.value='';menuFilter();(from===search?query:$('#menu-open')).focus()}
 }
 function closeMenu(restore=false){menu.hidden=true;start.setAttribute('aria-expanded','false');search.setAttribute('aria-expanded','false');if(restore)returnFocus.focus({preventScroll:true})}
 start.addEventListener('click',()=>showMenu(start));search.addEventListener('click',()=>showMenu(search));
 query.addEventListener('input',menuFilter);
 $('#menu-open').addEventListener('click',()=>{closeMenu();toggle(true)});
 menu.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>closeMenu()));
 document.addEventListener('pointerdown',e=>{
   if(!menu.hidden&&!e.target.closest('#start-menu,#start,#search'))closeMenu();
   if(locale.open&&!locale.contains(e.target))locale.open=false;
   if(snowTray.open&&!snowTray.contains(e.target))snowTray.open=false;
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){
   if(!menu.hidden){closeMenu(true);e.preventDefault()}
   for(const pop of [locale,snowTray])if(pop.open){pop.open=false;pop.querySelector('summary').focus();e.preventDefault()}
 }});
 function localeState(){
   $('#current-language').textContent=({en:'ENG',ru:'РУС',uk:'УКР'})[document.documentElement.lang]||'ENG';
 }
 new MutationObserver(localeState).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 localeState();locale.querySelectorAll('button').forEach(btn=>btn.addEventListener('click',()=>{locale.open=false;locale.querySelector('summary').focus({preventScroll:true})}));
 let snowfall=true;
 try{snowfall=localStorage.getItem('desktop_snow_preview_snow')!=='off'}catch(_){}
 const switcher=$('#snow-toggle');switcher.setAttribute('aria-pressed',String(snowfall));snow.setEnabled(snowfall);
 switcher.addEventListener('click',()=>{snowfall=!snowfall;switcher.setAttribute('aria-pressed',String(snowfall));snow.setEnabled(snowfall);try{localStorage.setItem('desktop_snow_preview_snow',snowfall?'on':'off')}catch(_){}});
 const intensityInput=$('#snow-intensity'),intensityOutput=$('#intensity-value'),intensityNames=['tray.light','tray.normal','tray.heavy','tray.storm'];
 function updateIntensity(change=false){
   const value=clamp(intensityInput.valueAsNumber||0,0,3),key=intensityNames[value],name=t(key);
   label(intensityOutput,key);intensityInput.setAttribute('aria-valuetext',name);
   document.querySelector('#intensity').style.setProperty('--amount',(value/3*100)+'%');
   if(change){
     snow.setIntensity(value);
     try{localStorage.setItem('desktop_snow_preview_intensity',String(value))}catch(_){}
   }
 }
 try {
   const saved=localStorage.getItem('desktop_snow_preview_intensity');
   if(saved!==null&&/^[0-3]$/.test(saved))intensityInput.value=saved;
 }catch(_){}
 intensityInput.addEventListener('input',()=>updateIntensity(true));
 new MutationObserver(()=>updateIntensity()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 updateIntensity(true);
 const buttons=[...document.querySelectorAll('[data-shot]')];
 const shots=[...document.querySelectorAll('.shot')];
 function select(name){
   shots.forEach(el=>el.hidden=el.id!=='shot-'+name);
   buttons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.shot===name)));
 }
 buttons.forEach(btn=>btn.addEventListener('click',()=>select(btn.dataset.shot)));
 select('snow');
 const viewer=$('#viewer'),media=$('.media'),caption=$('#viewer-name');
 function openShot(){
   const img=$('.shot:not([hidden]) img');
   caption.textContent=img.alt;media.replaceChildren(img.cloneNode());viewer.showModal();
 }
 $('#shots').addEventListener('click',e=>{if(e.target.closest('img'))openShot()});
 $('#expand').addEventListener('click',openShot);
 $('#dismiss').addEventListener('click',()=>viewer.close());
 viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
 viewer.addEventListener('close',()=>{
   const video=media.querySelector('video');
   if(video){video.pause();video.removeAttribute('src');video.load()}
   media.replaceChildren();
 });
 if(scene.dataset.recordingSrc){
   const watch=$('#watch-demo');watch.hidden=false;
   watch.addEventListener('click',()=>{
     const v=document.createElement('video');
     v.controls=v.muted=v.playsInline=true;v.preload='none';
     if(scene.dataset.recordingPoster)v.poster=scene.dataset.recordingPoster;
     v.addEventListener('error',()=>{
       if(!viewer.open||!media.contains(v))return;
       const msg=document.createElement('p');msg.textContent=t('demo.videoError');media.replaceChildren(msg);
     });
     caption.textContent=t('demo.videoStatus');media.replaceChildren(v);
     viewer.showModal();v.src=scene.dataset.recordingSrc;v.play().catch(()=>{});
   });
 }
 controls.forEach(q=>$(q).hidden=false); accessible(task,'demo.taskMin');
 document.body.classList.add('enhanced');
})();

