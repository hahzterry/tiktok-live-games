// Visuals use the shared room clock so secondary game windows see the same show.
const palette=['#ff72b8','#8bf4ff','#fff58a','#ba92ff','#53ffd2','#ffac4b'];
const {sin,cos,PI,min,max}=Math;
export function fishColor(f,t){
  return f.trail==='rainbow'?'hsl('+((t*.15+f.seed)%360)+' 98% 73%)':f.trail;
}
function twinkle(ctx,x,y,r,c){
  ctx.fillStyle=c;
  ctx.beginPath();ctx.moveTo(x,y-r);
  ctx.quadraticCurveTo(x+1,y-1,x+r,y);ctx.quadraticCurveTo(x+1,y+1,x,y+r);
  ctx.quadraticCurveTo(x-1,y+1,x-r,y);ctx.quadraticCurveTo(x-1,y-1,x,y-r);ctx.fill();
}
export function drawTrail(ctx,f,t,busy){
  if(!f.trail || f.respawnAt>t)return;
  ctx.save();
  ctx.translate(f.x,f.y);ctx.scale(-f.dir,1);
  const reach=busy?54:100;
  const start=(busy?30:48)+f.stage*10;
  const beat=t/182+f.seed;
  ctx.lineCap='round';
  for(let i=0;i<(busy?5:9);i++){
    const k=(i*.218+t/1100+f.seed)%1;
    const color=fishColor(f,t-k*1200);
    const x=start+k*reach, y=sin(beat-k*5)*13+cos(7*i)*k*16;
    ctx.globalAlpha=.92*(1-k*.8);
    if(i%3===0)twinkle(ctx,x,y,12-5*k,color);
    else{
      ctx.strokeStyle=color;ctx.lineWidth=7-5*k;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+12,y-4*cos(beat-k*5));ctx.stroke();
    }
  }
  ctx.restore();
}
export function drawCheers(ctx,state,t,art) {
  for(const arc of state.chat.cheers){
    const k=(t-arc.start)/1340;
    if(k<0 || k>=1)continue;
    const target=state.byName[arc.to];
    if(!target)continue;
    const endX=target.x,endY=target.y;
    ctx.save();
    for(let j=4;j>=0;j--){
      const u=max(0,min(1,(k-j*.033)/.84));
      const x=arc.x+(endX-arc.x)*u;
      const y=arc.y+(endY-arc.y)*u-min(152,min(arc.y,endY)-92)*sin(PI*u);
      ctx.globalAlpha=(1-j*.2)*min(1,8*(1-k));
      art.heart(x,y,(1-j*.17)*(61+11*sin(k*PI*3)));
    }
    ctx.restore();
  }
}
export function drawParty(ctx,end,t,busy){
  const left=end-t;
  if(left<=0)return;
  const age=12000-left;
  const beat=age*PI/480;
  const fade=min(1,max(0,age/450),left/650);
  ctx.save();
  ctx.globalAlpha=fade*(busy ? .42 : .66);
  for(let i=0;i<6;i++){
    const x=i%2?942:90, bottom=516+630*sin(beat*.21+i*3.4);
    const g=ctx.createLinearGradient(x,70,bottom,870);
    g.addColorStop(0,palette[i]+'bd');g.addColorStop(1,palette[i]+'00');
    ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,82);
    ctx.lineTo(bottom-110,862);ctx.lineTo(bottom+110,862);ctx.closePath();ctx.fill();
  }
  // Faceted mirror ball with rotating rows of colored glass tiles.
  ctx.globalAlpha=fade;
  ctx.translate(516,164-118*(1-fade)+5*sin(beat));
  ctx.strokeStyle='#c6fcff';ctx.lineWidth=4;ctx.beginPath();
  ctx.moveTo(0,-110);ctx.lineTo(0,-45);ctx.stroke();
  const halo=ctx.createRadialGradient(0,0,0,0,0,102);
  halo.addColorStop(0,'#ffffff');halo.addColorStop(1,'#7adfff00');
  ctx.fillStyle=halo;ctx.fillRect(-105,-105,210,210);
  ctx.beginPath();ctx.arc(0,0,50,0,2*PI);ctx.fillStyle='#38459c';ctx.fill();ctx.stroke();
  for(let j=-4;j<=4;j++){
    const radius=Math.sqrt(2350-j*j*100);
    for(let i=0;i<24;i++){
      const a=i*PI/12+age*.0024;
      if(cos(a)<0)continue;
      const w=radius*.22*cos(a);
      ctx.fillStyle=cos(a+.7)>.96?'white':palette[(i+j+6)%6];
      ctx.fillRect(radius*sin(a)-w/2,j*10-4,w,8);
    }
  }
  twinkle(ctx,-30,-27,13+6*sin(beat),'white');
  twinkle(ctx,40,19,10+6*cos(beat),'#fff897');
  ctx.restore();
  ctx.save();ctx.globalAlpha=fade*.89;
  for(let i=0;i<(busy?22:48);i++){
    const y=92+(i*217+age*(.12+.012*(i%6)))%795;
    const x=26+(i*179)%985+18*sin(y/59+i);
    twinkle(ctx,x,y,7+4*cos(i+beat*2),palette[i%6]);
  }
  ctx.restore();
}
