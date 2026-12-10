/* Pass-3 shared 3D mascot layer. Presentation only; mechanics untouched.
   Per game: window.Mascot3DConfig = {species,body,belly,accent,hat,prop,side,size,bottom}
   species: cat|dog|rabbit|bear|fox|robot|alien|ghost|owl|frog|penguin|blob
   hat: none|cap|crown|party|chef|helmet|halo|bow   prop: none|star|heart|gem|ball|mic|sword|flower|coin|flag */
import * as THREE from './lib/three.module.js';

const cfg = Object.assign({species:'cat',body:'#f5a04e',belly:'#fff3df',accent:'#ff5d8f',
  hat:'none',prop:'star',side:'right',size:.34,bottom:.01}, window.Mascot3DConfig||{});
// Pass-9 presence floor: pass 8 shrank mascots to .26-.38 to clear labels;
// do not shrink further globally — presence is kept by moving (label
// avoidance in align), not by going smaller. Default size .34, floor .26.
cfg.size = Math.max(.26, cfg.size || .34);

function mount(){
  const stage=document.getElementById('stage');
  const profile=window.TikLiveSceneProfiles&&window.__tiklive&&window.TikLiveSceneProfiles[window.__tiklive.gameId];
  if(!stage||!profile)return;
  const surface=stage.querySelector(profile[0]); if(!surface)return;

  const wrap=document.createElement('div');
  wrap.className='tl-mascot3d'; wrap.setAttribute('aria-hidden','true');
  Object.assign(wrap.style,{position:'absolute',zIndex:4,pointerEvents:'none'});
  stage.append(wrap);

  const ren=new THREE.WebGLRenderer({antialias:true,alpha:true});
  ren.setPixelRatio(Math.min(devicePixelRatio,2)); ren.shadowMap.enabled=true;
  wrap.append(ren.domElement);
  const scene=new THREE.Scene();
  const cam=new THREE.PerspectiveCamera(36,1,.1,50); cam.position.set(0,1.55,5.6); cam.lookAt(0,1.35,0);
  scene.add(new THREE.HemisphereLight(0xffffff,0xffe0c8,1.7));
  const key=new THREE.DirectionalLight(0xffffff,2.3); key.position.set(3,5,4); key.castShadow=true; scene.add(key);
  const rim=new THREE.DirectionalLight(new THREE.Color(cfg.accent),1.1); rim.position.set(-4,3,-3); scene.add(rim);
  const ground=new THREE.Mesh(new THREE.CircleGeometry(1.05,36),new THREE.ShadowMaterial({opacity:.2}));
  ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; scene.add(ground);

  const M=(c,r=.85,m=0)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
  const bodyM=M(cfg.body),bellyM=M(cfg.belly,.95),accM=M(cfg.accent,.55),
        darkM=M('#241a1a',.25),pinkM=M('#ff8fab',.7),whiteM=M('#ffffff',.4),
        goldM=M('#ffc93c',.3,.8);
  const root=new THREE.Group(); scene.add(root);
  const P={};
  function add(name,geo,mat,x,y,z,sx=1,sy=1,sz=1,parent=root){
    const o=new THREE.Mesh(geo,mat); o.position.set(x,y,z); o.scale.set(sx,sy,sz);
    o.castShadow=true; parent.add(o); P[name]=o; return o;
  }
  const S=(r=1)=>new THREE.SphereGeometry(r,28,22);
  const ghost=cfg.species==='ghost', robot=cfg.species==='robot';

  // body + belly + feet
  add('body',S(.62),bodyM,0,.72,0,1,.98,.9);
  if(ghost){add('skirt',new THREE.CylinderGeometry(.6,.72,.55,28,1,true),bodyM,0,.3,0);}
  else{
    add('belly',S(.42),bellyM,0,.66,.34,.88,1.05,.55);
    add('footL',S(.24),bellyM,-.34,.13,.3,1.05,.6,1.35);
    add('footR',S(.24),bellyM,.34,.13,.3,1.05,.6,1.35);
    add('padL',S(.1),pinkM,-.34,.1,.58,1,.5,.4);
    add('padR',S(.1),pinkM,.34,.1,.58,1,.5,.4);
  }
  // arms: left down, right raised (wave arm group at shoulder)
  add('armL',S(.22),bodyM,-.64,.82,.08,.72,1.4,.72).rotation.z=.5;
  add('pawL',S(.15),bellyM,-.78,.52,.16);
  const armG=new THREE.Group(); armG.position.set(.56,1.02,.05); root.add(armG); P.armG=armG;
  add('armR',S(.21),bodyM,.17,.2,0,.72,1.45,.72,armG).rotation.z=-.55;
  add('pawR',S(.16),bellyM,.34,.48,.06,1,.85,1.05,armG);
  add('padW',S(.075),pinkM,.34,.48,.2,1,.9,.4,armG);

  // head group (tilt pivot at neck)
  const headG=new THREE.Group(); headG.position.set(0,1.28,0); root.add(headG); P.headG=headG;
  const H=(n,g,m,x,y,z,sx,sy,sz)=>add(n,g,m,x,y-.0,z,sx,sy,sz,headG);
  H('head',S(.78),bodyM,0,.62,0,1.1,.94,.94);
  H('muzzle',S(.3),bellyM,0,.4,.58,1.3,.65,.65);
  H('nose',S(.075),pinkM,0,.5,.84,1.35,.7,.6);
  H('eyeL',S(.14),darkM,-.33,.68,.64,.88,1.3,.45);
  H('eyeR',S(.14),darkM,.33,.68,.64,.88,1.3,.45);
  H('shineL',S(.045),whiteM,-.38,.78,.74); H('shineR',S(.045),whiteM,.28,.78,.74);
  H('shine2L',S(.025),whiteM,-.26,.58,.75); H('shine2R',S(.025),whiteM,.4,.58,.75);
  H('blushL',S(.13),pinkM,-.58,.46,.52,1.25,.6,.3);
  H('blushR',S(.13),pinkM,.58,.46,.52,1.25,.6,.3);
  // mouth: two small torus arcs + tongue
  const arc=new THREE.TorusGeometry(.085,.018,10,20,Math.PI);
  const mL=H('mouthL',arc,darkM,-.085,.38,.82); mL.rotation.z=Math.PI;
  const mR=H('mouthR',arc,darkM,.085,.38,.82); mR.rotation.z=Math.PI;
  H('tongue',S(.075),pinkM,0,.3,.8,1,.75,.4);

  // species features
  const sp=cfg.species;
  if(['cat','fox'].includes(sp)){
    for(const s of[-1,1]){
      const e=H('ear'+s,new THREE.ConeGeometry(.3,.58,24),bodyM,s*.52,1.32,0,1,1,.5); e.rotation.z=-s*.22;
      const i=H('inner'+s,new THREE.ConeGeometry(.16,.36,20),pinkM,s*.52,1.28,.12,1,1,.3); i.rotation.z=-s*.22;
    }
    if(sp==='fox')H('cheek',S(.5),bellyM,0,.34,.3,1.25,.75,.8);
  }else if(sp==='dog'){
    for(const s of[-1,1]){const e=H('ear'+s,S(.24),M(cfg.accent,.9),s*.78,.78,0,.55,1.5,.8);e.rotation.z=s*.25;}
    H('spot',S(.2),M(cfg.accent,.9),-.36,.82,.58,1,1.1,.35);
  }else if(sp==='rabbit'){
    for(const s of[-1,1]){
      const e=H('ear'+s,S(.17),bodyM,s*.3,1.72,0,.75,2.6,.5); e.rotation.z=-s*.14;
      const i=H('inner'+s,S(.1),pinkM,s*.3,1.7,.09,.7,2.4,.3); i.rotation.z=-s*.14;
    }
    H('tooth',new THREE.BoxGeometry(.11,.14,.04),whiteM,0,.28,.84);
  }else if(sp==='bear'||sp==='penguin'){
    for(const s of[-1,1]){H('ear'+s,S(.2),bodyM,s*.58,1.24,0);H('inner'+s,S(.11),pinkM,s*.58,1.24,.13);}
    if(sp==='penguin'){H('face',S(.6),bellyM,0,.56,.3,1.02,.92,.72);
      const b=H('beak',new THREE.ConeGeometry(.11,.24,18),M('#ff9f1c',.6),0,.48,.86);b.rotation.x=Math.PI/2;}
  }else if(sp==='owl'){
    for(const s of[-1,1]){
      H('disc'+s,S(.26),bellyM,s*.3,.7,.56,1,1.1,.4);
      const e=H('tuft'+s,new THREE.ConeGeometry(.11,.3,14),bodyM,s*.56,1.3,0);e.rotation.z=-s*.4;
    }
    const b=H('beak',new THREE.ConeGeometry(.09,.2,16),M('#ff9f1c',.6),0,.48,.84);b.rotation.x=Math.PI/2;
  }else if(sp==='frog'){
    for(const s of[-1,1]){H('stalk'+s,S(.17),bodyM,s*.36,1.3,.18);H('eyeball'+s,S(.13),whiteM,s*.36,1.34,.3);}
    P.eyeL.position.set(-.36,1.34,.4);P.eyeR.position.set(.36,1.34,.4);
    P.shineL.position.set(-.41,1.42,.5);P.shineR.position.set(.31,1.42,.5);
  }else if(sp==='alien'){
    for(const s of[-1,1]){const a=H('ant'+s,new THREE.CylinderGeometry(.03,.03,.4,10),accM,s*.3,1.5,0);a.rotation.z=-s*.35;
      H('antTip'+s,S(.08),accM,s*.37,1.7,0);}
    P.eyeL.scale.set(1.15,1.7,.45);P.eyeR.scale.set(1.15,1.7,.45);
  }else if(robot){
    H('panel',new THREE.BoxGeometry(.9,.62,.16),M('#3a4452',.4,.6),0,.62,.55);
    P.eyeL.material=M('#54f0ff',.2);P.eyeL.material.emissive=new THREE.Color('#1b7f8c');
    P.eyeR.material=P.eyeL.material;
    const a=H('ant',new THREE.CylinderGeometry(.03,.03,.42,10),goldM,0,1.55,0);
    H('antTip',S(.09),accM,0,1.8,0);
    for(const s of[-1,1]){const e=H('ear'+s,new THREE.CylinderGeometry(.13,.13,.1,18),goldM,s*.86,.66,0);e.rotation.z=Math.PI/2;}
  }else if(sp==='blob'){
    H('sprout',new THREE.CylinderGeometry(.03,.045,.3,10),M('#57cc5e',.8),0,1.48,0);
    const leaf=H('leaf',S(.14),M('#57cc5e',.8),.13,1.62,0,1.5,.5,.8);leaf.rotation.z=-.5;
  }
  // tail
  if(['cat','fox','dog'].includes(sp)){
    const pts=[[.45,.45,-.35],[.85,.5,-.3],[1,.85,-.22],[.92,1.2,-.15]].map(p=>new THREE.Vector3(...p));
    const tail=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,.13,12),bodyM);
    tail.castShadow=true;root.add(tail);P.tail=tail;
    add('tailTip',S(.15),bellyM,.92,1.24,-.15);
  }
  // hat
  const hat=cfg.hat;
  if(hat==='cap'){const c=H('hat',S(.62),accM,0,1.12,0,1.05,.62,1);H('brim',S(.4),accM,0,1.06,.62,1.15,.18,.9);}
  else if(hat==='crown'){H('hat',new THREE.CylinderGeometry(.34,.38,.3,8),goldM,0,1.42,0);
    for(let i=0;i<5;i++){const a=i/5*Math.PI*2;H('spike'+i,new THREE.ConeGeometry(.07,.2,8),goldM,Math.cos(a)*.3,1.66,Math.sin(a)*.3);}}
  else if(hat==='party'){const c=H('hat',new THREE.ConeGeometry(.34,.72,24),accM,.1,1.62,0);c.rotation.z=-.16;H('pom',S(.1),whiteM,.22,1.98,0);}
  else if(hat==='chef'){H('hatBand',new THREE.CylinderGeometry(.52,.55,.26,24),whiteM,0,1.3,0);
    H('hatTop',S(.52),whiteM,0,1.56,0,1.05,.8,1.05);}
  else if(hat==='helmet'){H('hat',S(.84),accM,0,.72,-.06,1.12,.98,.98);
    H('visor',S(.6),new THREE.MeshStandardMaterial({color:'#9fd8ef',roughness:.15,metalness:.1,transparent:true,opacity:.38}),0,.72,.42,1.02,.72,.72);}
  else if(hat==='halo'){const h=H('hat',new THREE.TorusGeometry(.34,.045,12,36),goldM,0,1.62,0);h.rotation.x=Math.PI/2.4;}
  else if(hat==='bow'){for(const s of[-1,1]){const b=H('bow'+s,S(.16),accM,.52+s*.17,1.34,.28,1.4,.75,.55);b.rotation.z=s*.5;}
    H('bowKnot',S(.08),accM,.52,1.34,.36);}

  // prop in raised paw
  const propG=new THREE.Group(); propG.position.set(.36,.62,.14); armG.add(propG); P.propG=propG;
  const pr=cfg.prop;
  if(pr==='star'){const sh=new THREE.Shape();for(let i=0;i<10;i++){const a=i/10*Math.PI*2-Math.PI/2,r=i%2?.11:.24;
      const x=Math.cos(a)*r,y=Math.sin(a)*r;i?sh.lineTo(x,y):sh.moveTo(x,y);}
    add('prop',new THREE.ExtrudeGeometry(sh,{depth:.07,bevelEnabled:false}),goldM,0,0,0,1,1,1,propG);}
  else if(pr==='heart'){add('prop',S(.15),accM,-.09,.06,0,1,1,.6,propG);add('prop2',S(.15),accM,.09,.06,0,1,1,.6,propG);
    const c=add('prop3',new THREE.ConeGeometry(.19,.3,20),accM,0,-.12,0,1,1,.6,propG);c.rotation.x=Math.PI;}
  else if(pr==='gem'){add('prop',new THREE.OctahedronGeometry(.2),M(cfg.accent,.2,.3),0,0,0,1,1.4,1,propG);}
  else if(pr==='ball'){add('prop',S(.2),accM,0,0,0,1,1,1,propG);add('stripe',new THREE.TorusGeometry(.2,.035,10,28),whiteM,0,0,0,1,1,1,propG);}
  else if(pr==='mic'){add('prop',S(.15),darkM,0,.14,0,1,1.15,1,propG);
    add('handle',new THREE.CylinderGeometry(.045,.05,.3,12),goldM,0,-.12,0,1,1,1,propG);}
  else if(pr==='sword'){add('prop',new THREE.BoxGeometry(.07,.52,.03),M('#dfe9f5',.25,.8),0,.24,0,1,1,1,propG);
    add('guard',new THREE.BoxGeometry(.24,.05,.06),goldM,0,-.04,0,1,1,1,propG);}
  else if(pr==='flower'){for(let i=0;i<6;i++){const a=i/6*Math.PI*2;
      add('petal'+i,S(.09),accM,Math.cos(a)*.13,.1+Math.sin(a)*.13,0,1,1,.5,propG);}
    add('prop',S(.08),goldM,0,.1,.04,1,1,.6,propG);
    add('stem',new THREE.CylinderGeometry(.025,.025,.34,8),M('#57cc5e',.8),0,-.16,0,1,1,1,propG);}
  else if(pr==='coin'){const c=add('prop',new THREE.CylinderGeometry(.19,.19,.05,28),goldM,0,0,0,1,1,1,propG);c.rotation.x=Math.PI/2;}
  else if(pr==='flag'){add('pole',new THREE.CylinderGeometry(.025,.025,.62,8),whiteM,-.14,0,0,1,1,1,propG);
    add('prop',new THREE.BoxGeometry(.34,.22,.02),accM,.04,.2,0,1,1,1,propG);}

  // layout: align overlay to play surface, bottom corner
  function align(){
    const b=surface.getBoundingClientRect(),sb=stage.getBoundingClientRect();
    if(!b.width||!sb.width)return;
    const scale=sb.width/stage.offsetWidth;
    const w=(b.width/scale)*cfg.size;
    wrap.style.width=w+'px'; wrap.style.height=w+'px';
    let left=(b.left-sb.left)/scale + (cfg.side==='left'?4:(b.width/scale)-w-4);
    let top=(b.top-sb.top)/scale + (b.height/scale) - w - (b.height/scale)*cfg.bottom;
    // pass-7: mascot never sits under the prompt/CTA zone — lift clear of it
    document.querySelectorAll('[class*="-cta"],[class*="-prompt"],[class*="-join"],[id$="-cta"],#prompt').forEach(el=>{
      const r=el.getBoundingClientRect(); if(r.width<8||r.height<8)return;
      const pl=(r.left-sb.left)/scale,pt=(r.top-sb.top)/scale,pr=pl+r.width/scale,pb=pt+r.height/scale;
      const ox=Math.min(left+w,pr)-Math.max(left,pl), oy=Math.min(top+w,pb)-Math.max(top,pt);
      if(ox>w*0.25&&oy>w*0.1) top-=Math.min(oy+10,w*0.65);
    });
    // Pass-9 label avoidance: if the mascot box covers >25% of a visible
    // name/label element, slide toward its own stage edge first, then up
    // (capped) — move, don't shrink. Deterministic per align() tick.
    let shiftX=0,shiftY=0;
    document.querySelectorAll('[class*="-name"],[class*="-label"],[id*="-name"],[id*="-label"]').forEach(el=>{
      if(el.closest('.tl-mascot3d'))return;
      const r=el.getBoundingClientRect();
      if(r.width<20||r.height<10||r.width>sb.width*0.6)return;
      const pl=(r.left-sb.left)/scale,pt=(r.top-sb.top)/scale,pr=pl+r.width/scale,pb=pt+r.height/scale;
      const ox=Math.min(left+w,pr)-Math.max(left,pl), oy=Math.min(top+w,pb)-Math.max(top,pt);
      if(ox>0&&oy>0&&(ox*oy)>0.25*(pr-pl)*(pb-pt)){
        const edgeRoom=cfg.side==='left'?Math.max(0,left-2):Math.max(0,(sb.width/scale)-(left+w)-2);
        const moveX=Math.min(ox+6,w*0.4,edgeRoom);
        shiftX=cfg.side==='left'?-Math.max(Math.abs(shiftX),moveX):Math.max(shiftX,moveX);
        if(moveX<ox*0.6)shiftY=Math.max(shiftY,Math.min(oy+6,w*0.45));
      }
    });
    left+=shiftX; top-=shiftY;
    wrap.style.left=left+'px';
    wrap.style.top=top+'px';
    if(Math.abs((align._w||0)-w)>1){align._w=w;ren.setSize(w,w);}
  }
  new ResizeObserver(align).observe(surface); addEventListener('resize',align); align(); setInterval(align,900); // prompt height changes as text wraps

  // animation states
  let mode='idle',t0=performance.now(),lastReact=0,lastTalk=0;
  // attention: lean/look toward the action (scene centre = inward from the
  // mascot's corner) whenever events land; decays back to idle sway.
  let lean=0,leanTarget=0,lookY=0,lookTarget=0,leanUntil=0;
  const inward=cfg.side==='left'?1:-1; // +x toward centre when on the left
  const attend=(strength,ms)=>{leanTarget=inward*strength;lookTarget=1;
    leanUntil=performance.now()+ms;};
  const setMode=(m,hold=2200)=>{mode=m;t0=performance.now();
    clearTimeout(setMode._t); if(m!=='idle')setMode._t=setTimeout(()=>{mode='idle'},hold);};
  window.Mascot3D={setMode,config:cfg,
    presence:{size:cfg.size,bottom:cfg.bottom,side:cfg.side,sizeFloor:.26,sizeDefault:.34}};
  if(window.TikLive&&TikLive.on){
    TikLive.on('gift',e=>{setMode('celebrate',e&&e.tier==='large'?3400:2400);attend(.16,2600);});
    // talk on comment, throttled; never interrupts a celebration
    TikLive.on('comment',()=>{const n=performance.now();attend(.10,1800);
      if(n-lastTalk>6000&&mode==='idle'){lastTalk=n;setMode('talk',1600);}});
    TikLive.on('like',()=>attend(.07,1200));
    TikLive.on('join',()=>attend(.08,1400));
    const cue=profile[4];
    if(cue&&cue!=='gift')TikLive.on(cue,()=>{const n=performance.now();
      if(n-lastReact>4000&&mode==='idle'){lastReact=n;setMode('wave',1800);}});
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function tick(now){
    requestAnimationFrame(tick);
    if(document.hidden)return;
    const t=now/1000,p=(now-t0)/1000;
    let y=Math.abs(Math.sin(t*2.4))*.05,spin=0,sq=1+Math.sin(t*2.4)*.02,
        tilt=Math.sin(t*1.6)*.06,wave=Math.sin(t*2.2)*.12,mouth=1;
    const eye=(t%3.4)>3.28?.12:1;
    if(!reduced.matches){
      if(mode==='wave'){wave=Math.sin(t*9)*.55;tilt=Math.sin(t*4.5)*.08;}
      else if(mode==='talk'){mouth=1+Math.abs(Math.sin(t*11))*.9;tilt=Math.sin(t*3.2)*.1;wave=Math.sin(t*5)*.25;}
      else if(mode==='celebrate'){spin=Math.sin(Math.min(p/2.2,1)*Math.PI)*1.2;
        y+=Math.abs(Math.sin(t*7))*.22;wave=Math.sin(t*14)*.7;sq=1+Math.sin(t*14)*.05;}
      else if(mode==='sleep'){y=Math.sin(t*1.4)*.02;sq=1+Math.sin(t*1.4)*.015;tilt=.16;wave=0;}
    }
    // attention lean: ease toward target while events are landing, decay after
    if(now>leanUntil){leanTarget=0;lookTarget=0;}
    lean+=(leanTarget-lean)*.06; lookY+=(lookTarget-lookY)*.06;
    const leanAmt=reduced.matches?0:lean, lookAmt=reduced.matches?0:lookY;
    root.position.y=y; root.position.x=leanAmt*.55;
    root.rotation.y=Math.sin(t*1.1)*.16+spin+leanAmt*1.1;
    root.rotation.z=-leanAmt*.55;
    root.scale.set(sq,2-sq,sq);
    headG.rotation.z=tilt-leanAmt*.35;
    headG.rotation.y=leanAmt*1.6;
    headG.rotation.x=mode==='sleep'?.2:Math.sin(t*2)*.03-lookAmt*.14;
    armG.rotation.z=wave;
    if(P.tail)P.tail.rotation.y=Math.sin(t*3)*.18;
    if(P.propG)P.propG.rotation.z=Math.sin(t*2.6)*.14;
    P.eyeL.scale.y=(cfg.species==='alien'?1.7:1.3)*(mode==='sleep'?.08:eye);
    P.eyeR.scale.y=P.eyeL.scale.y;
    for(const n of['mouthL','mouthR','tongue'])if(P[n])P[n].scale.y=mouth;
    ren.render(scene,cam);
  }
  requestAnimationFrame(tick);
}
if(document.readyState==='loading')addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
