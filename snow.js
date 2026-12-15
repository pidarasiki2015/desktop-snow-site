/* WindowDesk 04 · Canvas 2D. Classic Desktop Snow powder and rounded snow ledges. */
'use strict';
window.createDeskSnow=({desktop,panel,win,clock})=>{
 const cap=document.getElementById('window-snow'),scene=document.getElementById('scene-snow');
 const ctx=scene.getContext('2d'),rim=cap.getContext('2d'),host=desktop.closest('.scene');
 const noEffect={shed(){},move(){},geometry(){},setEnabled(){},stopShake(){}};
 if(!ctx||!rim)return noEffect;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),mobile=matchMedia('(max-width:740px)');
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,x)=>a+(b-a)*x;
 const rand=(a,b)=>mix(a,b,Math.random()), smooth=x=>x*x*(3-2*x);
 const N=72,F=100,STEP=1/120, BEAT=1000/60, CAPTOP=34,CAPHEIGHT=49,BLEED=4,R=8;
 const m=new Float32Array(N),vis=new Float32Array(N),profile=new Float32Array(N),foot=new Float32Array(N);
 const floor=Float32Array.from({length:F},(_,i)=>1.1+Math.sin(i*.44)*.56+Math.cos(i*.16)*.31);
 const layers=[.31,.51,.72,.87],stride=40;
 let W=0,H=0, ratio=1, capR=1,edgeR=1,shades,floorShade, count=0,level=0;
 let X=0,Y=0,originX=0,originY=0,width=0,height=0,hasWindow=true;
 let oldX=0,oldY=0,wx=0,wy=0,lag=0,next=0,last=0,sim=0,id=0,reflow=0;
 let shakeStarted=-1,arm=0,shakeIssued=0,gesture=null,lastShed=-100;
 let settling=0,lastCap=-100,lastFloor=-100,capDirty=true, floorDirty=true;
 let observed=false,enabled=true,active=false,clockAt=0, wind=2,windTo=9,gust=0;
 let hits=0,frames=0,rebuilds=0,mean=0,jank=0,busy=0,good=0,leftWater=0,rightWater=0;
 let slides=0,slideMass=0,manualMass=0,spillClock=0,stage=0,drawCounter=0,lastSlide=0,slideSide=0;
 const limit=72, ambient=Array.from({length:184},()=>({x:0,y:0,ox:0,oy:0,z:0,s:0,v:0,dx:0,a:0,rate:0}));
 const loose=Array.from({length:limit},()=>({x:0,y:0,ox:0,oy:0,s:0,vx:0,vy:0,g:0,age:0,end:0,kind:0,tex:0,volume:0,lip:0,side:0,broke:false}));
 let nl=0;
 const probe=typeof window.__deskSnowProbe==='function'?window.__deskSnowProbe:null;
 for(let i=0;i<N;i++){
   const u=i/(N-1);
   let h=2.6 + 2.8*Math.exp(-Math.pow((u-.19)/.12,2)) + 3.45*Math.exp(-Math.pow((u-.67)/.17,2))
     + .74*Math.sin(i*.47)+.49*Math.sin(i*.99)+.40*Math.cos(i*1.71);
   h*=mix(.23,1,smooth(clamp(Math.min(u,1-u)*22,0,1)));
   h+=2.5*Math.exp(-Math.pow((u-.042)/.037,2))+3.1*Math.exp(-Math.pow((u-.947)/.045,2));
   m[i]=vis[i]=h;
 }
 const atlas=document.createElement('canvas');atlas.width=stride*14;atlas.height=stride;
 const a=atlas.getContext('2d');
 const ORIGIN=[20,60,100,140,180,220,260,300,340,380,420,460,500,540];
 function blob(cx,cy,r,oa){
   const g=a.createRadialGradient(cx-r*.13,cy-r*.18,r*.07,cx,cy,r);
   g.addColorStop(0,'rgba(255,255,255,'+oa+')');g.addColorStop(.44,'rgba(249,252,255,'+(oa*.91)+')');
   g.addColorStop(.72,'rgba(236,245,254,'+(oa*.46)+')');g.addColorStop(1,'rgba(228,240,252,0)');
   a.fillStyle=g;a.fillRect(cx-r,cy-r,r*2,r*2);
 }
 // Same principle as the app's antialiased flake bitmap: soft edge, small dense core.
 for(let i=0;i<4;i++){blob(ORIGIN[i],20,17,i===3?.95:.84)}
 // Native loose snow is overlapping little spheres and a soft shadow, never outlined discs.
 for(let i=4;i<12;i++){
   const x=ORIGIN[i],start=(i-3)*.77;
   blob(x,22,14,.20);
   for(let k=0;k<5+i%2;k++){
     const th=start+k*2.39996,r0=5+(k*3+i*7)%6.4;
     blob(x+Math.cos(th)*(6.2+(k%2)*2),19+Math.sin(th)*5,r0,.87);
   }
   for(let k=0;k<6;k++){const th=start+k*2.72;blob(x+Math.cos(th)*12,19+Math.sin(th)*9,1.1+(k%3)*.42,.53)}
 }
 blob(ORIGIN[12],20,18,.46);blob(ORIGIN[13],20,16,.65);
 const shelf=document.createElement('canvas'),floorCtx=shelf.getContext('2d');
 const density=(z)=>z===0?rand(29,53):z===1?rand(47,82):z===2?rand(67,113):rand(83,132);
 function recycle(p,first=false){
   const k=Math.random(),z=p.z=k<.16?0:k<.59?1:k<.94?2:3;
   p.x=p.ox=rand(0,W); p.y=p.oy=first?rand(0,H):rand(-74,-5);
   p.s=z===0?rand(1.16,1.83):z===1?rand(1.58,2.46):z===2?rand(2.11,3.25):rand(2.8,4.65);
   p.dx=rand(-12,18);p.v=density(z);p.a=rand(0,6.28);p.rate=rand(.53,1.12);
 }
 function sizeLayers(){
   if(!W||!H)return;
   const area=(mobile.matches?1050000:1640000)*(level===0?1:level===1?.77:.57);
   ratio=Math.min(devicePixelRatio||1,mobile.matches?1.65:1.65,Math.sqrt(area/(W*H)));
   const cw=Math.max(1,Math.round(W*ratio)),ch=Math.max(1,Math.round(H*ratio));
   if(scene.width!==cw||scene.height!==ch){scene.width=cw;scene.height=ch;rebuilds++}
   ctx.setTransform(cw/W,0,0,ch/H,0,0);ctx.imageSmoothingEnabled=true;
   const n=clamp(Math.round(W*H/(mobile.matches?6700:7900)),mobile.matches?46:64,mobile.matches?78:168);
   const target=Math.round(n*(level===0?1:level===1?.83:.68));
   if(target>count)for(let i=count;i<target;i++)recycle(ambient[i],true);
   count=target;
   edgeR=Math.min(devicePixelRatio||1,2);
   shelf.width=Math.max(1,Math.ceil(W*edgeR));shelf.height=Math.ceil(17*edgeR);
   floorCtx.setTransform(edgeR,0,0,edgeR,0,0);
   floorShade=floorCtx.createLinearGradient(0,5,0,17);
   floorShade.addColorStop(0,'rgba(255,255,255,.85)');floorShade.addColorStop(.68,'rgba(249,251,253,.94)');floorShade.addColorStop(1,'rgba(219,232,242,.94)');
   floorDirty=true;
 }
 // Layout belongs exclusively to ResizeObserver, initialization, and explicit window layout changes.
 // The frame callback below, pointer motion and shake handler never request layout.
 function measure(){
   reflow=0;
   const dw=desktop.clientWidth,dh=desktop.clientHeight;
   if(dw<1||dh<1)return;
   if(dw!==W||dh!==H){W=dw;H=dh;sizeLayers()}
   hasWindow=!panel.hidden;
   if(!hasWindow)return;
   const old=width;
   originX=panel.offsetLeft;originY=panel.offsetTop;
   width=win.offsetWidth; height=win.offsetHeight;
   if(width!==old||!shades){
     capR=Math.min(devicePixelRatio||1,2.5);
     cap.width=Math.max(1,Math.round((width+2*BLEED)*capR));cap.height=Math.ceil(CAPHEIGHT*capR);
     rim.setTransform(capR,0,0,capR,0,0);
     // Native fill shades from the live peak to the rounded window corner.
     // Cache the gradients once per resize, not as new canvas state during a shake.
     shades=Array.from({length:31},(_,k)=>{
       const d=Math.max(5,k),g=rim.createLinearGradient(0,CAPTOP-d,0,CAPTOP+4);
       g.addColorStop(0,'#fffefa');g.addColorStop(.39,'#fdfdff');
       g.addColorStop(.69,'#f0f4fa');g.addColorStop(.88,'#dae4ed');g.addColorStop(1,'#d6e0eb');
       return g;
     });
     const span=Math.max(1,width)/(N-1);
     for(let i=0;i<N;i++){
       const x=Math.min(i,N-1-i)*span;foot[i]=x<R?R-Math.sqrt(Math.max(0,R*R-(R-x)*(R-x))):0;
     }
     capDirty=true;
   }
   wx=oldX=originX+X;wy=oldY=originY+Y;
   if(!active&&observed){paintFloor(0,true);paintCap(0,true);paintStill()}
 }
 function geometry(){
   if(reflow)return;
   reflow=requestAnimationFrame(measure);
 }
 function lipAt(a,u){
   const q=clamp(u*(N-1),0,N-1),i=q|0;
   return mix(a[i],a[Math.min(N-1,i+1)],q-i);
 }
 function add(u,v){
   const i=Math.round(u*(N-1));
   // Locally deposit over five columns like the native height-map kernel.
   for(let k=-2;k<=2;k++){
     const j=i+k,weight=k===0?.40:Math.abs(k)===1?.20:.10;if(j<0){leftWater+=v*weight;continue}if(j>=N){rightWater+=v*weight;continue}
     m[j]+=v*weight;
   }capDirty=true;
 }
 function land(x,v){
   if(x<0||x>=W)return;
   const i=Math.min(F-1,Math.round(x/W*(F-1)));
   floor[i]=Math.min(12,floor[i]+v*.54);
   if(i)floor[i-1]=Math.min(12,floor[i-1]+v*.26);
   if(i+1<F)floor[i+1]=Math.min(12,floor[i+1]+v*.20);
   floorDirty=true;
 }
 function spawn(x,y,sz,vx,vy,kind,vol=0,side=0,lip=0){
   if(nl>=limit)return false;
   const f=loose[nl++];
   f.x=f.ox=x;f.y=f.oy=y;f.s=sz;f.vx=vx;f.vy=vy;f.kind=kind;f.age=0;f.broke=false;
   f.tex=kind===1?(4+(Math.random()*8|0)):kind===2?12:13;
   f.g=kind===2?rand(92,155):kind===1?rand(285,455):rand(192,343);
   f.end=kind===2?rand(.35,.72):rand(1.3,2.72);f.volume=vol;f.lip=lip;f.side=side;
   return true;
 }
 function emitLip(positive, mass){
   const side=positive?1:-1, i=positive?N-3:2; const x=wx+width*i/(N-1),y=wy+foot[i]-m[i];
   // Slip towards the rounded shoulder before detaching. The fragment then breaks up.
   spawn(x,y,clamp(3.4+mass*.46,3.5,8.1),side*rand(34,47),rand(-4,-1),1,mass*.72,side,rand(.15,.22));
   spawn(x-side*2,y-1,rand(1.9,3.25),side*rand(24,46),rand(-10,-1),0,mass*.13,side,.13);
   spawn(x,y,rand(12,18),side*rand(25,52),rand(-3,14),2,0,side,.12);
 }
 function relax(dt){
   let changed=false;
   // Slope relaxation in both directions, with open neighbors at each end.
   // Keep most mass; only excess supported over the final rounded shoulder is released.
   const span=width/(N-1),k=Math.min(.30,dt*8),slope=span*.40;
   for(let pass=0;pass<2;pass++){
     for(let n=0;n<N-1;n++){
       const i=pass?N-2-n:n, diff=m[i]-m[i+1]+foot[i+1]-foot[i];
       const ex=Math.abs(diff)-slope;
       if(ex>0){const shift=Math.sign(diff)*ex*k*.43;
         const moved=shift>0?Math.min(m[i],shift):Math.max(-m[i+1],shift);
         m[i]-=moved;m[i+1]+=moved;changed=true;
       }
     }
   }
   for(let side=0;side<2;side++){
     const i=side?N-1:0,j=side?N-2:1;
     const q0=Math.max(0,m[i]-(1.45+span*.14)),q1=Math.max(0,m[j]-(5.9+span*.09));
     if(q0+q1<=.035)continue;
     const d0=q0*Math.min(.47,dt*8),d1=q1*Math.min(.23,dt*3.7);
     m[i]-=d0; m[j]-=d1;
     if(side)rightWater+=d0+d1;else leftWater+=d0+d1;
     changed=true;
   }
   for(let i=1;i<N-1;i++){
     // Very high isolated mounds relax into neighbors, without creating a straight hard ceiling.
     const hi=25.7 + Math.sin(i*.29)*2.25;
     if(m[i]>hi){const q=(m[i]-hi)*Math.min(.18,dt*5.2);m[i]-=q;m[i-1]+=q*.5;m[i+1]+=q*.5;changed=true}
   }
   if(changed)capDirty=true;
   if(spillClock>0)spillClock-=dt;
   if(spillClock<=0 && Math.max(leftWater,rightWater)>2.3 && nl<limit-9){
     const side=rightWater>leftWater,i=side?N-2:1, j=side?N-3:2;
     const extra1=Math.min(1.2,m[i]*.28),extra2=Math.min(1.50,m[j]*.24);
     m[i]-=extra1;m[j]-=extra2;capDirty=true;
     const amount=(side?rightWater:leftWater)+extra1+extra2;
     if(side)rightWater=0;else leftWater=0;
     emitLip(side,amount);slides++;slideMass+=amount;lastSlide=sim;slideSide=side?1:-1;spillClock=rand(.75,1.33);
   }
 }
 function shakeStep(dt){
   if(!gesture)return;
   const g=gesture;if(nl>limit-9){gesture=null;return;}
   // Emit in small clusters across ~140ms, not one synchronous burst on input.
   let budget=8;
   while(budget-- && g.iter<N){
     const i=(g.iter++*23+g.seed)%N,h=m[i],u=i/(N-1);
     const force=g.power*(.37+.42*Math.exp(-Math.pow((u-g.patch)*3.4,2))+.05*Math.sin(i*.64));
     const take=Math.max(0,h-.37)*force;
     if(take<.012)continue;
     m[i]-=take;
     manualMass+=take;capDirty=true;
     if((i+g.seed)%4===0 && take>.23){
       const px=wx+u*width,py=wy+foot[i]-h*.78,d=g.dir;
       const lateral=d*rand(14,51)+rand(-39,36);
       spawn(px,py,clamp(2.7+take*.67,2.7,8.6),lateral,rand(-107,-43),1,take*.65);
       if((i+g.seed)%8===0){
         spawn(px+rand(-8,8),py-2,rand(1.35,3.75),lateral+rand(-40,40),rand(-112,-28),0,take*.12);
         if((i+g.seed)%16===0)spawn(px,py,rand(12,24),lateral*.64,rand(-27,9),2);
       }
     }
   }
   if(g.iter>=N)gesture=null;
 }
 function motion(t){
   let x=0;
   const age=t-shakeStarted;
   if(shakeStarted>=0 && age>=0 && age<420){
     const u=age/420;
     x=Math.sin(u*6*Math.PI)*Math.pow(1-u,1.48)*arm;
   }else shakeStarted=-1;
   return x;
 }
 function step(dt){
   sim+=dt;gust-=dt;
   if(gust<=0){windTo=rand(-27,36);gust=rand(2.2,5.2)}
   wind+=(windTo-wind)*dt*.53;
   if(hasWindow)shakeStep(dt);
   for(let i=0;i<count;i++){
     const f=ambient[i],z=f.z;
     f.ox=f.x;f.oy=f.y;
     const sway=Math.sin(f.a+sim*f.rate);
     f.x+=dt*(f.dx+wind*(.66+.17*z)+sway*11);
     f.y+=dt*(f.v+Math.sin(f.a+sim*.65)*7);
     if(hasWindow && f.y>wy-40 && f.oy<oldY+9 && Math.abs(wx-oldX)<60){
       // Sweep the falling particle against the moving, sloped surface.
       const u=clamp((f.x-wx)/width,0,1), v0=clamp((f.ox-oldX)/width,0,1);
       const s0=f.oy-(oldY+lipAt(foot,v0)-lipAt(m,v0)),s1=f.y-(wy+lipAt(foot,u)-lipAt(m,u));
       if(s0<0&&s1>=0){
         const at=s0/(s0-s1),hit=mix(f.ox,f.x,at)-mix(oldX,wx,at);
         if(hit>=0&&hit<=width){
           add(hit/width,3.4+f.s*.73);hits++;recycle(f);continue;
         }
       }
     }
     if(f.y>=H){land(f.x,.47);recycle(f);}
     else if(f.x<-11)f.x=f.ox=W+9;else if(f.x>W+11)f.x=f.ox=-9;
   }
   oldX=wx;oldY=wy;
   if(hasWindow)relax(dt);
   for(let i=nl-1;i>=0;i--){
     const f=loose[i];f.age+=dt;f.ox=f.x;f.oy=f.y;
     if(f.age<f.lip){
       const u=f.age/f.lip;
       f.x+=f.side*(26+u*55)*dt;f.y+=(u*u*71-4)*dt;
     }else{
       f.x+=f.vx*dt;f.y+=f.vy*dt;
       f.vy+=f.g*dt;f.vx+=(wind*.28-f.vx)*(f.kind===2?.82:.27)*dt;
       if(f.kind===1&&f.lip>0&&!f.broke&&f.age>f.lip+.18){
         f.broke=true;f.s*=.84;
         for(let j=0;j<3;j++)spawn(f.x,f.y,rand(1.4,2.85),f.vx+rand(-23,24),f.vy*rand(.60,.92),0,f.volume*.12);
         f.volume*=.65;
       }
     }
     if(f.y>=H+f.s*.22||f.age>f.end||f.x<-32||f.x>W+32){
       if(f.y>=H&&f.kind!==2)land(f.x,f.volume*.48+.14);
       const end=loose[--nl];loose[nl]=f;loose[i]=end;
     }
   }
 }
 function drawTop(g,arr,x,y,w,n){
   const dx=w/(n-1);g.beginPath();g.moveTo(x,y+arr[0]);
   for(let i=1;i<n;i++)g.quadraticCurveTo(x+(i-1)*dx,y+arr[i-1],x+(i-.5)*dx,y+(arr[i-1]+arr[i])*.5);
   g.lineTo(x+w,y+arr[n-1]);
 }
 function paintCap(t,force=false){
   if(!hasWindow||!width||!shades||(!force&&t-lastCap<31))return;
   let dirty=capDirty,peak=0;
   for(let i=0;i<N;i++){
     const delta=m[i]-vis[i];if(Math.abs(delta)>.012){vis[i]+=force?delta:delta*(delta<0?.75:.66);dirty=true;}
     profile[i]=foot[i]-vis[i];peak=Math.max(peak,vis[i]);
   }
   if(!force&&!dirty)return;
   capDirty=false;lastCap=t;
   rim.clearRect(0,0,width+2*BLEED,CAPHEIGHT);
   drawTop(rim,profile,BLEED,CAPTOP,width,N);
   // Bottom hugs the actual Windows 11 corner instead of a flat rectangle/blue bar.
   rim.lineTo(BLEED+width,CAPTOP+R);
   rim.quadraticCurveTo(BLEED+width-.45,CAPTOP+.80,BLEED+width-R,CAPTOP+.17);
   rim.quadraticCurveTo(BLEED+width*.51,CAPTOP+.08,BLEED+R,CAPTOP+.17);
   rim.quadraticCurveTo(BLEED+.45,CAPTOP+.80,BLEED,CAPTOP+R);rim.closePath();rim.fillStyle=shades[Math.min(30,Math.round(peak))];rim.fill();
   // Subtle matte grains inside the snow body, not a stroked silhouette.
   for(let i=1;i<N-1;i++){
     const z=vis[i]; if(z<2.4)continue;
     const r=.29+(i%5)*.058,x=BLEED+width*(i+.23*Math.sin(i*2.57))/(N-1),y=CAPTOP+foot[i]-z*(.36+.24*Math.cos(i*1.99));
     rim.fillStyle=i%4===0?'rgba(122,152,173,.15)':'rgba(255,255,255,.67)';
     rim.beginPath();rim.arc(x,y,r,0,6.283);rim.fill();
   }
 }
 function paintFloor(t,force=false){
   if(!floorShade||(!force&&(!floorDirty||t-lastFloor<92)))return;
   floorDirty=false;lastFloor=t;floorCtx.clearRect(0,0,W,17);
   floorCtx.beginPath();floorCtx.moveTo(0,17-floor[0]);const step=W/(F-1);
   for(let i=1;i<F;i++)floorCtx.quadraticCurveTo((i-1)*step,17-floor[i-1],(i-.5)*step,17-(floor[i-1]+floor[i])*.5);
   floorCtx.lineTo(W,17-floor[F-1]);floorCtx.lineTo(W,17);floorCtx.lineTo(0,17);floorCtx.closePath();
   floorCtx.fillStyle=floorShade;floorCtx.fill();
 }
 function stamp(tex,x,y,r){
   ctx.drawImage(atlas,tex*stride,0,stride,stride,x-r,y-r,r*2,r*2);
 }
 function paintStill(){
   if(!W||!H)return;
   ctx.clearRect(0,0,W,H);ctx.drawImage(shelf,0,H-17,W,17);
 }
 function paint(a,t){
   ctx.clearRect(0,0,W,H);
   const rx=originX+X+motion(t),ry=originY+Y;
   for(let i=0;i<count;i++){
     const p=ambient[i],x=mix(p.ox,p.x,a),y=mix(p.oy,p.y,a);
     if(y<-5||y>H+4)continue;
     const behind=hasWindow&&x>rx+2&&x<rx+width-2&&y>ry+4&&y<ry+height-3;
     if(behind&&p.z<2)continue;
     ctx.globalAlpha=layers[p.z]*(behind?.43:1);
     stamp(p.z,x,y,p.s);
   }
   ctx.globalAlpha=1;
   paintFloor(t);ctx.drawImage(shelf,0,H-17,W,17);
   for(let i=0;i<nl;i++){
     const p=loose[i],x=mix(p.ox,p.x,a),y=mix(p.oy,p.y,a);
     const behind=hasWindow&&x>rx+3&&x<rx+width-3&&y>ry+10&&y<ry+height-3;
     const fade=Math.min(1,p.age*22)*Math.min(1,Math.max(0,(p.end-p.age)*4.2));
     ctx.globalAlpha=fade*(p.kind===2?.255:behind?.78:.95);
     stamp(p.tex,x,y,p.kind===2?p.s*(1+p.age*1.35):p.s);
   }
   ctx.globalAlpha=1;paintCap(t);
 }
 function report(t,work,dt){
   if(!probe)return;
   probe({t,work,dt,active,frames,hits,slides,slideMass,manualMass,sim,lastSlide,slideSide,
      loose:nl,particles:count,rebuilds,level,scale:ratio,
      cap:[...m],peak:Math.max(...m),window:hasWindow?{x:wx,y:wy,w:width,h:height}:null,
      surface:[scene.width,scene.height], onShake:shakeIssued>0&&t-shakeIssued<600, shakes:stage});
 }
 function tick(t){
   id=0;if(!active)return;
   if(!last){last=t-16.667;next=t}
   if(t>=next-1.9){
     const start=performance.now(),dt=t-last;last=t;
     if(t-next>24)next=t+BEAT;else next+=BEAT;
     lag+=Math.min(.054,Math.max(.0005,dt*.001));
     const shakeX=motion(t);
     if(shakeX!==settling){win.style.transform=shakeX?'translateX('+shakeX.toFixed(2)+'px)':'';settling=shakeX}
     wx=originX+X+shakeX;wy=originY+Y;
     while(lag>=STEP){step(STEP);lag-=STEP;}
     paint(lag/STEP,t);frames++;drawCounter++;
     if(t>clockAt){clockAt=t+30000;clock()}
     const work=performance.now()-start;
     mean=mean*.968+work*.032;jank=jank*.97+(dt>24?1:0)*.03;
     if(t-shakeIssued>3100&&!gesture&&nl<5 && drawCounter%96===0){
       busy=(mean>6.7 || jank>.25)?busy+1:0;
       good=(mean<3.5 && jank<.09)?good+1:0;
       if(busy>=2&&level<2){busy=0;good=0;level++;sizeLayers()}
       if(good>=8&&level>0){busy=0;good=0;level--;sizeLayers()}
     }
     report(t,work,dt);
   }
   id=requestAnimationFrame(tick);
 }
 function sync(){
   const on=observed&&enabled&&!document.hidden&&!reduced.matches;
   if(on===active){if(!on&&observed){paintFloor(0,true);paintCap(0,true);paintStill()}return}
   active=on;host.dataset.snow=on?'live':'still';
   if(on){last=0;next=0;lag=0;id=requestAnimationFrame(tick);clock()}
   else{
     if(id)cancelAnimationFrame(id);id=0;nl=0;gesture=null;shakeStarted=-1;settling=0;
     win.style.transform='';if(observed&&!document.hidden){paintFloor(0,true);paintCap(0,true);paintStill()}
     report(performance.now(),0,0);
   }
 }
 function shed(power=1,dir=1,animate=true){
   if(!hasWindow||!width)return;
   stage++;shakeIssued=performance.now();
   const strength=clamp(power,.32,1), sign=Math.sign(dir)||1;
   if(active){
     gesture={power:strength,dir:sign,iter:0,seed:(Math.random()*N)|0,patch:rand(.25,.75)};
     if(animate){shakeStarted=shakeIssued;arm=Math.min(21,Math.max(9,W*.022));}
   }else{
     for(let i=0;i<N;i++){const amount=Math.max(0,m[i]-.45)*strength*.55;m[i]-=amount;manualMass+=amount}
     paintCap(0,true);report(shakeIssued,0,0);
   }
 }
 cap.hidden=scene.hidden=false;host.querySelector('.ground').hidden=true;
 host.dataset.snow='still';
 measure();
 report(performance.now(),0,0);
 new IntersectionObserver(([e])=>{observed=e.isIntersecting;sync()},{threshold:0}).observe(desktop);
 new ResizeObserver(measure).observe(desktop);
 new ResizeObserver(geometry).observe(panel);
 document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);
 mobile.addEventListener('change',()=>{sizeLayers();geometry()});
 return {shed,move(x,y){X=x;Y=y;if(!active){wx=originX+X;wy=originY+Y}},geometry,setEnabled(value){enabled=value;sync()},
    stopShake(){shakeStarted=-1;if(settling){settling=0;win.style.transform=''}}};
};
