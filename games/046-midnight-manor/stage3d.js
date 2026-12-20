// Runtime rig for the Blender meshes in cast.json. The 2D theatre remains playable without WebGL.
import * as T from '../../engine/lib/three.module.js';
const {sin,cos,PI}=Math;
const vertex=`
attribute vec4 lacquer;
varying vec4 paint;
varying vec3 normalView;
varying vec3 local;
uniform float flutter;
uniform float clock;
void main(){
  paint=lacquer;
  local=position;
  normalView=normalize(normalMatrix*normal);
  vec3 p=position;
  if(flutter>0.0){
    float cloth=smoothstep(.28,.92,-p.y);
    p.x+=cloth*(.06*sin(clock*4.+5.*p.z));
    p.y+=cloth*(.08*sin(clock*6.+6.*p.x));
  }
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const fragment=`
varying vec4 paint;
varying vec3 local;
varying vec3 normalView;
uniform vec3 tint;
uniform float gleam;
void main(){
  vec3 N=normalize(normalView);
  float metal=paint.a;
  vec3 base=paint.rgb;
  if(metal>.985){gl_FragColor=vec4(base*1.14,1.);return;}
  vec3 key=normalize(vec3(-.55,.86,.65));
  vec3 bounce=normalize(vec3(.70,-.40,.90));
  float edge=pow(max(0.,1.-abs(N.z)),2.35);
  float diff=max(0.,dot(key,N)),fill=max(0.,dot(bounce,N));
  float enamel=smoothstep(.42,.8,metal);
  if(paint.b>.98 && paint.g>.96 && paint.r<.93 && metal<.18)
    base=mix(tint,vec3(.99,1.,1.),smoothstep(-1.,.3,local.y)*.91);
  float spec=pow(max(0.,dot(normalize(key+vec3(0.,0.,1.)),N)),mix(18.,80.,metal));
  vec3 lit=base*(vec3(.53,.46,.65)+.68*diff*vec3(1.,.93,.78)+fill*vec3(.13,.21,.4));
  vec3 R=reflect(vec3(0.,0.,-1.),N);
  float band=smoothstep(.12,.19,R.y)-smoothstep(.38,.56,R.y);
  lit*=1.+enamel*(.27*band+.117*sin(8.*R.y)-.12);
  lit+=spec*(.23+metal)*vec3(1.,.96,.83);
  lit+=edge*mix(vec3(.36,.2,.63),vec3(.16,.65,1.),smoothstep(-.55,.55,N.x));
  lit+=max(0.,-N.y)*vec3(.18,.045,.01)+enamel*.12*base;
  lit+=gleam*vec3(.98,.61,.18);
  gl_FragColor=vec4(lit,1.);
}`;
function unpack([data,idx]){
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const b=bytes(data),view=new DataView(b.buffer),n=b.length/13;
  const position=new Float32Array(n*3),normal=new Float32Array(n*3),color=new Uint8Array(n*4);
  for(let i=0;i<n;i++){
    const o=i*13;
    for(let j=0;j<3;j++){
      position[i*3+j]=view.getInt16(o+j*2,true)/5000;
      normal[i*3+j]=view.getInt8(o+6+j)/127;
    }
    color.set(b.subarray(o+9,o+13),i*4);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(position,3));
  geo.setAttribute('normal',new T.BufferAttribute(normal,3));
  geo.setAttribute('lacquer',new T.BufferAttribute(color,4,true));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes(idx).buffer),1));
  return geo;
}
class Stage {
  constructor(canvas,webgl,pack){
    this.canvas=canvas;this.scene=new T.Scene();
    this.camera=new T.OrthographicCamera(0,1080,0,-1230,.1,4000);
    this.camera.position.z=1900;
    this.renderer=new T.WebGLRenderer({canvas,context:webgl,alpha:true,antialias:true});
    this.renderer.setSize(1080,1230,false);
    this.renderer.setClearColor(0,0);
    this.geo=Object.fromEntries(Object.entries(pack).map(([k,v])=>[k,unpack(v)]));
    this.clock={value:0};this.pulse={value:0};
    const mat=(color,flutter=0,glow=false)=>new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,
      uniforms:{tint:{value:new T.Vector3(...color)},clock:this.clock,flutter:{value:flutter},gleam:glow?this.pulse:{value:0}}
    });
    this.metal=mat([1,1,1]);this.shiny=mat([1,1,1],0,true);
    this.skins=[[1,.45,.56],[.33,.78,1],[.19,1,.73]].map(c=>[mat(c,1),mat(c)]);
    this.spirits=Array.from({length:9},()=>{
      const root=new T.Group();this.scene.add(root);
      const mount=(k,x=0,y=0)=>this.attach(root,k,x,y);
      const body=mount('spirit'),eyes=mount('eyes'),smile=mount('smile');
      const left=mount('fin',-.9),right=mount('fin',.9),hat=mount('crown',0,.75);
      return {root,body,eyes,smile,left,right,hat};
    });
    this.tools=[-1,1].map(side=>{
      const root=new T.Group();this.scene.add(root);
      const paw=this.attach(root,'paw');
      const item=this.attach(root,side<0?'lantern':'key',0,-.21,.24);
      return {root,paw,item,side,v:0,a:0,prevX:0};
    });
    const chest=this.chest=new T.Group();this.scene.add(chest);
    this.attach(chest,'chest');
    this.lid=this.attach(chest,'lid',0,0,-1.13);
    this.coinPile=Array.from({length:36},()=>this.attach(this.scene,'coin'));
    this.flying=this.attach(this.scene,'key');
    this.canvas.addEventListener('webglcontextlost',()=>{
      this.dead=true;this.canvas.hidden=true;document.getElementById('stage').dataset.render='canvas';
    });
    this.renderer.compile(this.scene,this.camera);
  }
  attach(parent,k,x=0,y=0,z=0){
    const m=new T.Mesh(this.geo[k],k==='lid'||k==='lantern'||k==='key'?this.shiny:this.metal);
    m.position.set(x,y,z);parent.add(m);return m;
  }
  // Coordinates are in 1080 × 1920 stage pixels. Only the moving part of the scene is rendered.
  place(m,x,y,z,size){m.position.set(x,190-y,z);m.scale.setScalar(size)}
  ghost(o,index,t,hunt){
    const {root,hat,body,eyes,smile,left,right}=this.spirits[index];
    const shy=o.p.caught,side=o.door-2,breath=t?sin(3*t+o.seed):0,lean=Math.max(-1,Math.min(1,o.vx/950));
    const skin=this.skins[o.door-1];
    body.material=skin[0];right.material=left.material=skin[1];
    root.visible=true;
    this.place(root,o.x,o.y,o.front?150:0,(o.front?44:34)*(shy?.91:1));
    root.rotation.set(.06*cos(2*t+o.seed),-.23*side+.28*lean+.17*breath,-.31*lean+.086*breath);
    body.scale.y=1+.032*breath;
    const blink=t&&(t+o.seed*.654)%3.8<.106;
    eyes.scale.y=blink?.085:(shy||hunt?1.17:1);eyes.position.y=hunt?.14:.025*breath;
    smile.scale.y=shy?1.55:hunt?.45:1;
    smile.position.y=shy?.06:hunt?-.10:0;
    left.rotation.set(0,PI,0,'YXZ');right.rotation.set(0,0,0);
    left.rotation.z=.15+.29*breath+(shy||hunt?.98:0);
    right.rotation.z=.15-.29*breath+(shy||hunt?.98:0);
    const style=o.p.locked?'crown':o.p.style||['crown','wizard','ranger'][o.door-1];
    hat.geometry=this.geo[style];
    hat.scale.setScalar(style==='wizard'?.83:.78);
    hat.position.y=.78+.035*breath;
    hat.rotation.z=.17*side+.09*breath;
  }
  frame(g,show,t,dt,wX,wY,tracking,quiet){
    const vault=g.phase==='vault',hunt=g.phase==='hunt';
    this.clock.value=t;
    this.pulse.value=show.bloom*.86+show.shock*.38;
    let i=0;
    if(!vault)for(const o of show.cast.values())this.ghost(o,i++,t,hunt);
    for(;i<this.spirits.length;i++)this.spirits[i].root.visible=false;
    for(const arm of this.tools){
      const {side,root,paw,item}=arm;
      const swing=quiet?0:sin(2.18*t+side*.83);
      const pawX=wX+(vault?155:185)*side+8*swing;
      const pawY=wY+(vault?29:32)+16*swing+tracking*67;
      this.place(root,pawX,pawY,85,vault?47:57);
      root.rotation.z=side*.125+.13*swing;
      paw.rotation.set(-.19-tracking*.35,-.27*side,side*.15);
      // A damped pendulum follows each wrist. Impulses stay bounded across camera cuts.
      const dx=arm.prevX?Math.max(-42,Math.min(42,pawX-arm.prevX)):0;
      arm.prevX=pawX;
      arm.v+=(-19*arm.a-4.9*arm.v+1.95*swing)*dt-.013*dx;
      arm.a=Math.min(.82,Math.max(-.82,arm.a+arm.v*dt));
      item.rotation.z=quiet?0:arm.a+.32*swing;
      item.rotation.y=side>0?.85*sin(t*2):t*.68;
    }
    this.flying.visible=show.keyFlight>0;
    if(this.flying.visible){
      const a=1-show.keyFlight;
      this.place(this.flying,540+378*a,1240-735*a-460*sin(PI*a),460,62-a*31);
      this.flying.rotation.set(.1,2*PI*a,2*PI*a-.31);
    }
    this.chest.visible=vault;
    if(vault){
      const open=g.vault.opened;
      const u=open?Math.min(1,(g.age-g.vault.openAt)*1.35):0;
      const ease=1-(1-u)**3;
      const lift=quiet?0:Math.exp(-4*g.age)*110*cos(12*g.age)+7*sin(t*2);
      this.place(this.chest,540,802+ease*30+lift,0,139-16*ease);
      this.chest.rotation.set(.145+.078*ease,quiet?0:.24*sin(t*1.52),0);
      this.lid.rotation.x=-1.59*ease;
      if(!quiet && open)this.pulse.value+=.31*(1-u);
    }
    this.coinPile.forEach((coin,k)=>{
      const age=vault&&g.vault.opened?(g.age-g.vault.openAt-k*.045):-1;
      coin.visible=!quiet&&age>=0&&age<2.35;
      if(!coin.visible)return;
      const velocity=610+(k*103%430);
      const x=540+age*(k%2?1:-1)*(110+(k*131%380));
      this.place(coin,x,895-velocity*age+565*age*age,422+k,23+k%10);
      coin.rotation.set(age*6+k,age*5+k,age*1.8);
    });
    this.renderer.render(this.scene,this.camera);
  }
}
async function load(){
  const stage=document.getElementById('stage');if(!stage)return;
  stage.dataset.render='canvas';
  if(new URLSearchParams(location.search).get('quality')==='lite')return;
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'});
  if(!gl)return;
  const pack=await fetch(new URL('cast.json',import.meta.url)).then(r=>r.json());
  const rig=new Stage(canvas,gl,pack);canvas.id='cast3d';canvas.setAttribute('aria-hidden','true');
  document.getElementById('room').insertBefore(canvas,document.getElementById('lights'));
  window.manorRig=rig;stage.dataset.render='webgl';
}
load().catch(()=>{document.getElementById('stage').dataset.render='canvas'});
