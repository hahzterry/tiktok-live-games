// A single timeline selects a camera. No new render loop or canvas per cut.
export function cameraRig(stage,ctx,actors){
  const press=document.getElementById('press'),layer=press.getContext('2d');
  const stamp=document.createElement('canvas');
  stamp.width=768;stamp.height=639;
  let ink=stamp.getContext('2d',{willReadFrequently:true});
  const camera=document.getElementById('camera'),bench=document.getElementById('bench');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const fixed=new URLSearchParams(location.search).get('camera')==='fixed';
  const {sin,cos,PI}=Math;
  const clamp=x=>Math.max(0,Math.min(1,x));
  let shot='',since=0,holdUntil=0;
  const assets={};
  for(const name of ['desk','office']){
    const img=new Image();
    img.src=name+'.webp';
    img.decode().then(()=>{assets[name]=img}).catch(()=>{});
  }
  function choose(t,phase,dt,entry,steady,hosting,wide){
    let next='square';
    const still=steady||fixed||reduce.matches;
    stage.classList.toggle('steady',still);
    if(still||entry||wide)holdUntil=0;
    else if(hosting)holdUntil=t+1100;
    if(t<holdUntil)next='officer';
    if(!still&&entry){
      if(phase==='read')next='advocate';
      if(phase==='judge'||phase==='decision')next='officer';
      if((phase==='decision'&&entry.press)||(phase==='stamp'&&dt<1440))next='seal';
    }
    if(next!==shot){
      shot=next;since=t;
      stage.dataset.shot=shot;
      press.hidden=bench.hidden=next!=='seal';
      const art=next==='seal'?'desk':next==='officer'?'office':'';
      stage.classList.toggle('painted',!!assets[art]);
      camera.style.transform='none';
    }
    return shot;
  }
  function dust(t){
    for(let i=1;i<29;i++){
      const x=(i*151+t*.013)%1110-15,y=1110-(i*47+t*.022)%625;
      ctx.globalAlpha=.45+.3*sin(i+t*.004);
      ctx.beginPath();ctx.arc(x,y,2+i%4,0,2*PI);ctx.fillStyle='#fff3a6';ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  function vignette(){
    const shade=ctx.createRadialGradient(535,806,261,535,806,774);
    shade.addColorStop(0,'#24133400');shade.addColorStop(1,'#17092593');
    ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
  }
  function close(t,phase,dt,e,o,talking,coffee,storm){
    ctx.clearRect(0,0,1080,1920);ctx.lineJoin=ctx.lineCap='round';
    if(shot==='seal'){
      strike(phase==='stamp'?dt:dt-e.press-430);
      return;
    }
    vignette();dust(t);
    const push=1-Math.exp(-(t-since)/610);
    const say=talking||(phase==='read'&&dt<2150||phase==='decision'&&dt<2640)&&!e?.voiced;
    if(shot==='advocate'){
      // The clerk's cap and shoulder frame the reverse angle.
      actors.citizen(e.viewer,e.look,422+push*14,1167+push*22,463+push*24,e.walk,'neutral','',t,false,say,e.gold,true);
      actors.shoulder(1065,1240,t,true,e.look);
    }else{
      ctx.save();
      ctx.translate(590-push*16,1277+push*17);
      ctx.scale(1.12+push*.042,1.12+push*.042);ctx.translate(-720,-1120);
      actors.officer(t,phase,{...o,scale:1},coffee,say,false,storm);
      ctx.restore();
      if(e)actors.shoulder(-34,1288,t,false,e.look,e.gold);
    }
  }
  // Oblique handle and metal base drawn in overhead coordinates. The pass
  // stays legible below the solid stamp while the handle rebounds.
  const col=(w,...colors)=>{
    const g=ink.createLinearGradient(-w,0,w,0);
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
    return g;
  };
  function box(x,y,w,h,r,fill,line){
    ink.beginPath();ink.roundRect(x,y,w,h,r);ink.fillStyle=fill;ink.fill();
    if(line){ink.strokeStyle=line;ink.lineWidth=5;ink.stroke()}
  }
  function oval(x,y,w,h,fill){
    ink.beginPath();ink.ellipse(x,y,w,h,0,0,2*PI);ink.fillStyle=fill;ink.fill();
  }
  // Paint the prop once. The camera only moves the finished prop and shadow.
  function buildStamp(){
      ink.scale(1.5,1.5);ink.translate(256,330);
      const gold=col(232,'#8b4212','#ffc260','#fffdbe','#ffbb36','#9f4712','#ffe277','#a25018');
      const red=col(68,'#6c071b','#db2720','#fe872d','#b80e19','#540b20');
      box(-238,-64,476,131,24,'#441528','#3e1226');
      box(-237,-80,474,125,24,gold,'#522718');
      box(-221,-67,442,95,20,col(220,'#863313','#e98b40','#bd4e21','#7b2919'),'#ffc573');
      box(-209,-56,418,68,15,'#682a21','#e3a352');
      for(const x of [-182,182]){
        oval(x,-22,11,11,'#f39833');oval(x-2,-25,9,7,'#ffe892');
      }
      oval(0,-29,97,46,'#431423');oval(0,-41,95,44,gold);
      box(-60,-166,120,133,40,red,'#73172a');
      oval(0,-127,64,27,gold);
      const bulb=ink.createRadialGradient(-40,-225,8,0,-190,116);
      bulb.addColorStop(0,'#ffb567');bulb.addColorStop(.27,'#f44125');
      bulb.addColorStop(.76,'#ae091b');bulb.addColorStop(1,'#410822');
      oval(0,-196,113,99,'#682021');oval(0,-202,108,98,bulb);oval(-43,-256,29,11,'#fff4ccbd');
      ink.fillStyle='#ffc962';ink.font='66px Lilita';ink.textAlign='center';ink.fillText('★',0,-174);
  }
  buildStamp();
  ink=layer;
  function strike(ms){
    ink.clearRect(0,0,1080,1140);
    const f=clamp(1+ms/430),up=clamp(ms/355);
    const height=ms<0?1-f**3:up**1.4;
    if(ms<390){
      ink.save();
      ink.translate(552+height*84,919+height*32);
      ink.rotate(-.105+height*.24);
      ink.globalAlpha=(1-height*.8)*.61;oval(0,0,265,91,'#5d3117');ink.restore();
      ink.save();ink.translate(521+height*160,909-height*240);
      ink.rotate(-.105+height*.24);
      ink.globalAlpha=ms<0?clamp(f*6):clamp((1-up)*3);
      const k=1+height*.48;
      ink.scale(k,k*(1-.09*Math.exp(-Math.abs(ms)/43)));
      ink.drawImage(stamp,-256,-330,512,426);
      ink.restore();
    }
    if(ms>=0&&ms<950){
      const a=ms/950;
      for(let i=0;i<34;i++){
        const angle=i*2.4,rr=160+(1-(1-a)**3)*(196+i%4*38);
        ink.save();ink.translate(516+rr*cos(angle),898+rr*.5*sin(angle)+a*a*83);ink.rotate(i+a*4);
        ink.globalAlpha=1-a;ink.fillStyle=['#ffe875','#df4f34','#3bc59d','#fff9df'][i%4];
        if(i%3)ink.fillRect(-6,-11,11,23);
        else{ink.font='42px Lilita';ink.fillText('✦',0,0)}
        ink.restore();
      }
    }
  }
  return {choose,close};
}
