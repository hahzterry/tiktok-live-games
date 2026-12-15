// All props are drawn once. Animate small textures with elapsed time so
// the parade looks the same at 30 and 60 fps without allocating per frame.
const tau=Math.PI*2,{sin,cos,min,max}=Math;
function prop(type,i){
  const asset=document.createElement('canvas');asset.width=asset.height=116;
  const c=asset.getContext('2d');c.translate(58,58);c.lineJoin='round';c.lineCap='round';
  const draw=(d,f,s,w=4)=>{
    const p=new Path2D(d);
    if(f){c.fillStyle=f;c.fill(p)}
    if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(p)}
  };
  const oval=(x,y,w,h,f,s,b=3)=>{c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fillStyle=f;c.fill();if(s){c.lineWidth=b;c.strokeStyle=s;c.stroke()}};
  const grad=(a,b)=>{const g=c.createLinearGradient(0,-40,0,44);g.addColorStop(0,a);g.addColorStop(1,b);return g};
  const brown='#803422',pink=i?'#fa629a':'#ff4a50';
  if(type==='pizza'){
    draw('M-42 -31 Q1 -48 43 -31 L3 50 Q0 56 -6 47Z','#ffc037',brown,5);
    draw('M-34 -21 Q0 -35 35 -20 L26 2 Q21 16 17 4 Q11 9 7 29 Q0 42 -4 18 L-15 3Z','#ffed7c');
    for(const [x,y] of [[10,-14],[-14,-8],[1,15]])oval(x,y,8,8,'#f34d25','#b32e20',2);
    draw('M-45 -36 Q0 -56 45 -36 L41 -23 Q0 -37 -41 -23Z',grad('#f8a345','#b75418'),brown);
    draw('M-38 -34 Q-9 -45 20 -38',null,'#ffd583',4);
  }else if(type==='paws'){
    c.rotate(-.33);const col=i?'#f49851':'#e792ce';
    draw('M-37 13 Q0 -37 37 13 Q55 52 8 42 Q2 38 -10 42 Q-56 50 -37 13Z',col,'#76334a');
    for(let j=0;j<4;j++)oval((j-1.5)*23,j===0||j===3?-15:-31,10,15,col,'#76334a');
  }else if(type==='moon'){
    draw('M-2 -48 Q-22 15 44 17 Q16 67 -26 37 Q-68 -9 -2 -48Z',grad('#fffdd7','#ffbf36'),'#cb7617');
    draw('M-32 0 q10 10 18 0',null,brown);oval(1,29,7,6,'#eda440');
    draw('M16 -42 L22 -29 34 -24 22 -20 17 -6 12 -19 0 -24 12 -27Z','#fff9a1')
  }else if(type==='bubbles'){
    const g=c.createRadialGradient(-13,-17,5,0,0,46);
    for(const [u,color] of [[0,'#fcfeff99'],[.55,'#64edff26'],[.82,'#b8fdf9a6'],[.94,'#f8b1ffe0'],[1,'#5ae5ff']])g.addColorStop(u,color);
    oval(0,0,46,46,g,'#fff',3);oval(-19,-23,10,7,'white');oval(-4,-30,4,4,'white');
    draw('M12 35 Q28 31 35 13',null,'#fffaa7',5)
  }else if(type==='hearts'){
    draw('M0 -22 C-28 -69 -91 -15 0 45 C91 -15 28 -69 0 -22Z',grad('#ff95b2',pink),'#ac2646',5);
    oval(-20,-17,10,7,'#fffccb')
  }else if(type==='sweets'){
    c.beginPath();c.arc(0,0,45,0,tau);c.arc(0,0,14,0,tau,true);c.fillStyle='#da6b33';c.fill();c.lineWidth=4;c.strokeStyle=brown;c.stroke();
    c.beginPath();c.arc(0,-6,40,0,tau);c.arc(0,-3,15,0,tau,true);
    c.fillStyle=grad(i?'#fff1d1':'#ffb6c1',i?'#8b59f9':'#fa3886');c.fill();
    for(let j=0;j<12;j++){c.rotate(tau/12);draw('M26 -4 l7 7',null,['#ffe859','white','#5ee5f2'][j%3],5)}
  }else if(type==='disco'){
    draw('M-25 32 V-29 L37 -44 V21 L26 22 V-20 L-14 -10 V33Z',i?'#f95ec1':'#48fbff','#4e1f68');
    oval(-32,32,18,13,i?'#ff84ce':'#91fdff','#4e1f68');oval(19,19,18,13,'#ffdb5d','#4e1f68')
  }else{
    draw('M0 -51 L15 -17 50 -14 23 10 30 45 0 27 -31 45 -24 10 -50 -14 -15 -17Z',grad('#fffabc','#ffae17'),'#cb6716',4);
    draw('M0 -38 L0 4 -37 -10 -10 -12Z','#ffffdd')
  }
  return asset;
}
export function festivalArt(c){
  const cache=new Map();
  function sprite(type,i){
    const id=type+(i%2);
    if(!cache.has(id))cache.set(id,prop(type,i%2));return cache.get(id)
  }
  function lights(t,lit){
    for(const side of [-1,1]){
      c.save();c.translate(side<0?0:1080,0);c.scale(-side,1);
      c.beginPath();c.moveTo(0,84);c.quadraticCurveTo(118,195,295,82);
      c.strokeStyle='#582f21';c.lineWidth=5;c.stroke();
      const colors=['#f44762','#17baa5','#ffba16','#5e86e6','#fa8042','#e13d70'];
      for(let i=0;i<6;i++){
        const p=.08+i*.16;
        c.save();c.translate(236*p+59*p*p,84+222*p-224*p*p);
        c.rotate(.59-p*1.21+.09*sin(t/500+i));c.beginPath();
        c.moveTo(-19,0);c.lineTo(3+6*sin(t/430+i),47-i%2*6);c.lineTo(19,0);c.closePath();
        c.strokeStyle='#6a3927';c.lineWidth=3;c.stroke();c.fillStyle=colors[i];c.fill();
        c.fillStyle='#ffffff6e';c.fillRect(-16,2,32,5);
        c.beginPath();c.arc(0,2,lit?9:6,0,tau);c.fillStyle='#fff7c5';c.fill();
        if(lit){const glow=c.createRadialGradient(0,2,1,0,2,30);
          glow.addColorStop(0,'#fffbd9ee');glow.addColorStop(1,'#ff41b300');c.fillStyle=glow;c.fillRect(-31,-30,62,62)}
        c.restore();
      }
      c.restore()
    }
  }
  function fireworks(age){
    if(age<0||age>5200)return;
    c.save();
    for(let j=0;j<8;j++){
      const f=(age-475*j)/1390;if(f<0||f>=1)continue;
      const x=[137,884,491,271,949,111,653,355][j],y=655+(j*103)%230;
      const color=['#ffe878','#43fcfa','#ff88c6','#fffde8'][j%4];
      const r=(1-Math.pow(1-f,3))*165;
      c.globalAlpha=(1-f)*.95;
      for(let i=0;i<24;i++){
        const a=i*tau/24,xx=cos(a)*(i%2?.66:1),yy=sin(a)*(i%2?.66:1);
        c.strokeStyle=i%3?color:'#fff';c.lineWidth=6*(1-f)+1;
        c.beginPath();c.moveTo(x+xx*r,y+yy*r+98*f*f);c.lineTo(x+xx*r*.83,y+yy*r*.82+81*f*f);c.stroke();
      }
    }
    c.restore()
  }
  function behind(f,t,now){
    const e=f.effect,kind=e?.kind,lit=kind==='moon'||kind==='disco';
    lights(t,lit||!!f.mayor);
    if(f.won)fireworks(now-(f.unlocked||f.won));
    if(!e||e.until<=now)return;
    const age=now-e.since;
    if(e.encores===2)fireworks(now-e.boost);
    if(kind==='disco'){
      c.save();c.globalCompositeOperation='screen';
      for(let i=0;i<4;i++){
        const x=i*345;
        c.save();c.translate(x,264);c.rotate(.46*sin(t/567+i*2));
        c.fillStyle=['#43eeff44','#f271fa40','#ffee7040','#8ffd9c3b'][i];c.beginPath();
        c.moveTo(0,0);c.lineTo(-136,900);c.lineTo(136,900);c.fill();c.restore()
      }
      c.restore()
    }
    for(let i=0;i<17;i++){
      const u=(age/(2400+175*(i%7))+i*.237)%1;
      const rise=kind==='bubbles'||kind==='hearts'||kind==='disco';
      const x=(i*331+20)%1100+47*sin(t/760+i*8);
      const y=rise?1150-u*810:241+u*916;
      const k=27+(i*17)%43;
      c.save();c.translate(x,y);c.rotate(sin(t/580+i)*.48);c.globalAlpha=min(.98,u*8,(1-u)*6,max(0,(e.until-now)/650));
      c.drawImage(sprite(kind,i),-k/2,-k/2,k,k);c.restore()
    }
  }
  function foreground(f,t,now){
    const e=f.effect;if(!e||e.until<=now)return;
    for(let i=0;i<6;i++){
      const u=((now-e.since)/3070+i/6)%1;
      const x=i%2?1015+25*sin(t/850+i):58+27*cos(t/700+i);
      const y=587+u*567,s=62+i*4;
      c.save();c.translate(x,y);c.rotate(.47*sin(i+t/370));c.globalAlpha=min(.97,u*7,(1-u)*6);
      c.drawImage(sprite(e.kind,i),-s/2,-s/2,s,s);c.restore()
    }
  }
  return {behind,foreground}
}
