// Fixed virtual stage, one batched particle simulation and a small cast of articulated ghosts.
(() => {
  'use strict';
  const colors=['#ff686d','#59dcff','#66ffc9'], X=d=>540+(d-2)*324;
  const pi=Math.PI, tau=pi*2, sin=Math.sin, cos=Math.cos;
  const clamp=x=>Math.min(1,Math.max(0,x)), reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function dot(c,x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
  }
  function spark(c,x,y,r,angle,color){
    c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();
    for(let j=0;j<8;j++){
      let a=j*pi/4,radius=j%2?r*.28:r;
      c.lineTo(cos(a)*radius,sin(a)*radius*1.28);
    }
    c.closePath();c.fill();c.restore();
  }
  function ghost(c,o,t,caught,blink) {
    const w=sin(t*4+o.seed),n=o.tint;
    c.save();c.translate(o.x,o.y);c.rotate(Math.max(-.45,Math.min(.45,o.vx/1900)));c.scale(o.scale,o.scale);
    // Each skirt has three trailing waves. Hands swivel independently.
    c.save();c.scale(1,.22);dot(c,0,206,43,'#0c092452');c.restore();
    for(const sign of [-1,1]){
      c.save();c.translate(sign*32,0);c.rotate(sign*(caught?-1.2:.32*w));
      c.fillStyle=n;c.beginPath();c.ellipse(sign*12,-2,17,10,-sign*.6,0,tau);c.fill();c.restore();
    }
    c.beginPath();c.moveTo(-38,12);c.bezierCurveTo(-45,-66,46,-66,38,11);
    c.quadraticCurveTo(37,23,42+4*w,37);
    for(let j=0;j<3;j++){let a=42-j*28;c.quadraticCurveTo(a-9,19+w*6,a-16,34);c.quadraticCurveTo(a-22,46-w*3,a-28,37)}
    c.closePath();
    const body=c.createRadialGradient(-12,-23,3,0,3,55);
    body.addColorStop(0,'#fff');body.addColorStop(.4,caught?'#ffdbcf':'#fbfeff');body.addColorStop(1,n);
    c.fillStyle=body;c.strokeStyle='#391f4d';c.lineWidth=4;c.stroke();c.fill();
    for(const sign of [-1,1]){
      c.fillStyle='#261938';c.beginPath();c.ellipse(sign*14,-5,5,blink?1:8,0,0,tau);c.fill();
      if(!blink)dot(c,sign*14+1,-8,2,'white');
      dot(c,sign*24,6,5,'#ff889ab0');
    }
    c.strokeStyle='#251939';c.lineWidth=3;c.beginPath();c.arc(0,7,6,0,pi);c.stroke();
    if(caught)dot(c,0,9,7,'#341935');
    if(o.name){
      c.save();c.translate(0,-36);c.rotate(-.17);
      if(o.p.locked||o.seed%3===0) {
        c.fillStyle='#ffcf55';c.beginPath();c.moveTo(-18,2);c.lineTo(-23,-20);c.lineTo(-6,-10);
        c.lineTo(0,-26);c.lineTo(9,-10);c.lineTo(23,-21);c.lineTo(17,2);c.fill();
        dot(c,0,-6,4,'#f75d5a');
      }else if(o.seed%3===1) {
        c.fillStyle='#351535';c.fillRect(-14,-22,28,21);c.fillRect(-22,-4,44,6);c.fillStyle=n;c.fillRect(-14,-11,28,7);
      }else spark(c,17,3,15,t,'#ffbe39');
      c.restore();
    }
    c.restore();
  }
  class Theatre {
    constructor() {
      this.c=document.querySelector('#lights').getContext('2d');
      this.warden=document.querySelector('#hunter');this.room=document.querySelector('#room');
      this.room.style.setProperty('--scale',1);
      this.cast=new Map();this.bits=[];this.bats=[];this.clock=0;this.shock=0;this.bloom=0;this.keyFlight=0;
      this.dust=Array.from({length:66},()=>[Math.random()*1080,Math.random()*1900,Math.random()*2.5+1]);
    }
    clear(){this.cast.clear();this.bits.length=0;this.bats.length=0;this.shock=this.bloom=this.keyFlight=0}
    sync(g){
      const wanted=new Set(),lists=[[],[],[]];
      if(!g.preview)for(const p of g.spots.values()){
        lists[p.door-1].push(p);
      }
      lists.forEach((array,index)=>{
        const d=index+1;
        // Rotate visible guests so early players also get time on screen in a busy room.
        if(array.length>1){
          const n=array.length, end=n-1-((this.shift||0)%n);
          array=Array.from({length:Math.min(3,n)},(_,i)=>array[(n+end-Math.min(3,n)+1+i)%n]);
        }
        if(g.preview)array.push({id:'house'+d,door:d,name:''});
        array.forEach((p,i)=>{
          const id=p.id;
          wanted.add(id);
          const seed=Array.from(id).reduce((n,x)=>(n*31+x.codePointAt(0))%997,0);
          let o=this.cast.get(id);
          if(!o)o={x:X(d)+(seed%170)-80,y:p.name?1350:1260,vx:0,vy:0,seed};
          const front=i===array.length-1;
          Object.assign(o,{door:d,offset:front?0:i?-74:74,front,name:p.name,p,scale:front?1.16:.84,tint:colors[index]});
          this.cast.set(id,o);
        });
      });
      for(const k of this.cast.keys())if(!wanted.has(k))this.cast.delete(k);
    }
    burst(x,y,color,count,amount=1){
      if(reduced.matches)return;
      for(let i=0;i<count && this.bits.length<128;i++){
        const a=Math.random()*tau, v=amount*(125+Math.random()*340);
        this.bits.push({x,y,vx:cos(a)*v,vy:sin(a)*v-175,age:0,life:.65+Math.random()*.8,size:4+Math.random()*11,color:i%3?color:'#fff0a8'});
      }
    }
    move(kind,d,g) {
      if(kind==='key'&&!reduced.matches)this.keyFlight=1;
      if(kind==='pick')this.burst(X(d.door),1200,colors[d.door-1],9);
      if(kind==='clue'||kind==='rescue'||kind==='key')this.burst(X(d.door||g.danger),kind==='key'?560:945,'#76ffdc',37);
      if(kind==='team'||kind==='gift'||kind==='dawn'||kind==='unlock'){
        for(let i=1;i<=3;i++)this.burst(X(i),kind==='gift'?800:1000,'#ffbd38',25,1.5);
        this.bloom=.32;
      }
      if(kind==='like'&&this.bits.length<44)this.burst(440+Math.random()*200,1570,'#ffa0b4',3,.48);
      if(kind==='reveal'){this.shock=.44;this.burst(X(d.door),960,'#ff4275',48,1.4)}
      if((kind==='lock'||kind==='boo'||kind==='reveal') && this.bats.length<9 && !reduced.matches){
        for(let j=0;j<(kind==='boo'?4:12);j++){
          this.bats.push({x:kind==='reveal'?X(g.danger):540,y:kind==='reveal'?980:447,age:-j*.055,vx:(Math.random()-.5)*1210,vy:Math.random()*-510-80});
        }
      }
    }
    frame(g,dt){
      this.clock+=dt;
      const c=this.c,t=reduced.matches?0:this.clock;
      const rig=window.manorRig?.dead?null:window.manorRig;
      const hunt=g.phase==='hunt',res=g.phase==='rescue',dawn=g.phase==='dawn';
      const swipe=hunt?clamp((g.age-1.6)/1.05):res?clamp(1-g.age/1.8):0;
      const tracking=swipe*swipe*(3-2*swipe);
      const shake=reduced.matches?0:this.shock*19;
      this.shock=Math.max(0,this.shock-dt);this.bloom=Math.max(0,this.bloom-dt);
      this.room.style.transform=`translate3d(${shake*sin(t*77)}px,${shake*cos(t*56)}px,0) scale(${1+(reduced.matches?0:.036*tracking)})`;
      const wX=540+(reduced.matches?0:sin(t*1.32)*24+(hunt?sin(g.age*5.9)*178:0))*(1-tracking)+tracking*(X(g.danger)-540)*.88;
      const vault=g.phase==='vault';
      const wY=(vault?361:446)+sin(t*2.1)*14+tracking*139;
      this.warden.style.transform=`translate3d(${wX}px,${wY}px,0) rotate(${sin(t*1.6)*3+tracking*(g.danger-2)*9}deg) scale(${vault?.68:1+tracking*.16})`;
      c.clearRect(0,0,1080,1920);
      c.save();
      for(const [x,y,r] of this.dust){
        c.globalAlpha=.56+.41*sin(2*t+x);dot(c,x+22*sin(t+y),1920-(y+t*r*12)%1920,r,'#ffe498');
      }
      c.globalAlpha=1;
      if(hunt||this.shock||this.bloom){
        c.fillStyle=hunt?'#0e062940':this.shock?'#ff467438':'#ffd25a28';
        c.fillRect(0,0,1080,1920);
      }
      if(rig){
        const lx=wX-(vault?155:185),ly=wY+(vault?100:124);
        const glow=c.createRadialGradient(lx,ly,3,lx,ly,118+8*sin(t*6));
        glow.addColorStop(0,'#afffff9c');glow.addColorStop(.4,'#29dfff50');glow.addColorStop(1,'#21afff00');
        c.fillStyle=glow;c.fillRect(lx-130,ly-130,260,260);
      }
      if(!reduced.matches){
        const r=vault?.68:1+tracking*.16;
        c.save();c.translate(wX,wY);c.scale(r,r);
        c.rotate((sin(t*1.6)*3+tracking*(g.danger-2)*9)*pi/180);
        for(const side of [-1,1]){
          const eyeX=side*94+9*sin(t*1.55),eyeY=-67+3*cos(t*1.4);
          spark(c,eyeX-16,eyeY-9,6+2*sin(t*4),t*.75,'#fffcd5');
          if(hunt||this.shock>0){
            const aura=c.createRadialGradient(eyeX,eyeY,2,eyeX,eyeY,64);
            aura.addColorStop(0,'#fffbd9');aura.addColorStop(.18,'#ffd533c0');aura.addColorStop(1,'#ff430400');
            c.fillStyle=aura;c.fillRect(eyeX-64,eyeY-64,128,128);
          }
        }
        c.restore();
      }
      if(g.safe&&g.phase==='hide')for(let j=0;j<10;j++) {
        const a=t+j*tau/10;
        spark(c,X(g.safe)+137*cos(a),970+235*sin(a),11+4*sin(a*4),a,'#baffeb');
      }
      if(res){
        const center=X(g.danger);
        for(const side of [-1,1]){
          c.save();c.translate(center+side*37,953);c.rotate(-side*.4);c.fillStyle='#fff588';
          c.beginPath();c.ellipse(0,0,26,13+2*sin(t*6),0,0,tau);c.fill();
          dot(c,1,0,7,'#450b22');c.restore();
        }
      }
      // Three scratch marks carve through the opening from right to left.
      if(res && g.age<1.15 && !reduced.matches){
        c.save();c.globalAlpha=clamp((1.15-g.age)*2);
        for(let j=0;j<3;j++){
          const y=820+52*j,x=X(g.danger)+126;
          c.beginPath();c.moveTo(x,y);const reach=clamp((g.age-.09*j)*5);
          c.quadraticCurveTo(x-140*reach,y+38*reach,x-265*reach,y+178*reach);
          c.strokeStyle='#e11b59';c.lineWidth=15;c.stroke();
          c.strokeStyle='#ffeab6';c.lineWidth=5;c.stroke();
        }
        c.restore();
      }
      if(this.keyFlight>0){
        this.keyFlight=Math.max(0,this.keyFlight-dt*.85);
        const t1=1-this.keyFlight;
        const kx=540+378*t1,ky=1300-755*t1-470*sin(pi*t1);
        if(!rig){c.save();c.translate(kx,ky);c.rotate(tau*t1+pi/6);
        c.strokeStyle='#ffef9f';c.lineWidth=11;c.lineCap='round';c.shadowColor='#ffa42b';c.shadowBlur=24;
        c.beginPath();c.arc(0,-24,24,0,tau);c.moveTo(0,0);c.lineTo(0,59);
        c.lineTo(22,59);c.moveTo(0,36);c.lineTo(18,36);c.stroke();c.restore()}
        if(this.bits.length<42)this.burst(kx,ky,'#ffcd56',1,.15);
      }
      const small=[];
      if(!vault)for (const o of this.cast.values()){
        const caught=o.p.caught;
        const x=X(o.door)+o.offset+sin(t*1.8+o.seed)*9;
        const y=(caught?1035:hunt?1096:1260)+(o.front?0:5)+sin(t*3.4+o.seed)*8;
        o.vx+=(x-o.x)*dt*100;o.vy+=(y-o.y)*dt*100;
        o.vx*=Math.exp(-dt*11);o.vy*=Math.exp(-dt*11);
        o.x+=reduced.matches?x-o.x:o.vx*dt;o.y+=reduced.matches?y-o.y:o.vy*dt;
        if(o.front)small.push(o);else if(!rig)ghost(c,o,t,caught,false);
      }
      for(const o of small){
        if(!rig)ghost(c,o,t,o.p.caught,(t+o.seed)%4<.12);
        if(o.name){
          const name=Array.from(o.name).slice(0,13).join('');
          c.font='1000 34px Round, sans-serif';c.textAlign='center';c.lineWidth=10;c.lineJoin='round';
          c.strokeStyle='#140c25';c.fillStyle=o.p.rescued?'#85ffce':o.p.locked?'#ffdd72':'#fff5de';
          c.strokeText(name,o.x,o.y+85,276);c.fillText(name,o.x,o.y+85,276);
        }
      }
      if(rig)rig.frame(g,this,t,dt,wX,wY,tracking,reduced.matches);
      if(vault&&g.vault.opened&&!reduced.matches && this.bits.length<52){
        this.burst(540+200*sin(t*17),820,'#ffcf54',3,1.5);
      }
      for(let i=this.bats.length-1;i>=0;i--){
        const b=this.bats[i];b.age+=dt;if(b.age<0)continue;if(b.age>1.65){this.bats.splice(i,1);continue}
        b.x+=b.vx*dt;b.y+=b.vy*dt;
        c.save();c.translate(b.x,b.y+18*sin(t*8+i));c.rotate(b.vx/1350);
        c.scale(1+.8*b.age,1+.8*b.age);c.fillStyle='#170e30';
        const flap=18*sin(24*t+i);
        for(const side of [-1,1]){
          c.save();c.scale(side,1);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(13,-23,30,flap-9);
          c.quadraticCurveTo(23,flap-2,22,flap+5);c.quadraticCurveTo(12,1,5,9);c.fill();c.restore();
        }
        dot(c,0,0,6,'#190c22');dot(c,1,-1,1.8,'#ff7956');c.restore();
      }
      for(let i=this.bits.length-1;i>=0;i--){
        const b=this.bits[i];b.age+=dt;
        if(b.age>b.life){this.bits.splice(i,1);continue}
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=655*dt;
        c.globalAlpha=clamp(2-2*b.age/b.life);
        spark(c,b.x,b.y,b.size,b.age*3,b.color);
      }
      c.restore();
    }
  }
  window.ManorTheatre=Theatre;
})();
