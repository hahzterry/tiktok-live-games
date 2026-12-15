// All decorative motion runs on the room clock. Drawing never consumes game RNG.
function createReefArt(ctx, lagoon) {
  'use strict';
  const waterline = lagoon.getContext('2d');
  const atlas = new Image();
  atlas.src = 'treasure.png';
  const TAU = Math.PI * 2;
  const {sin, cos, min, max} = Math;
  let lastFrame = 0;

  function prop(index, x, y, size, stretch=1) {
    if (!atlas.naturalWidth) return;
    const side = atlas.naturalWidth/3;
    ctx.drawImage(atlas, index%3*side, index>=3 ? side : 0, side, side,
      x-size*stretch/2, y-size/2, size*stretch, size);
  }
  function star(c,x,y,r,colour) {
    c.fillStyle=colour;
    c.beginPath();
    c.moveTo(x,y-r);
    c.quadraticCurveTo(x+r*.12,y-r*.1,x+r*.8,y);
    c.quadraticCurveTo(x+r*.12,y+r*.1,x,y+r);
    c.quadraticCurveTo(x-r*.12,y+r*.1,x-r*.8,y);
    c.quadraticCurveTo(x-r*.12,y-r*.1,x,y-r);
    c.fill();
  }
  function glow(c,x,y,r,colour) {
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,colour);
    light.addColorStop(1,'transparent');
    c.fillStyle=light;
    c.fillRect(x-r,y-r,r*2,r*2);
  }

  // Tilted shafts of sunlight converge at the surface. A low resolution layer
  // keeps the broad highlights cheap even on a 1080 x 1920 stream.
  function sunlight(c,s,frenzy) {
    c.save();
    c.globalCompositeOperation='lighter';
    for(let i=0;i<13;i++) {
      const x=450+i*48+sin(i*3+s*.7)*27;
      const end=x-475+sin(s*.42+i*.35)*142;
      const width=47+(i*37%109);
      const beam=c.createLinearGradient(x,8,end,1200);
      beam.addColorStop(0,frenzy?'#fff393':'#fffbc0');
      beam.addColorStop(.37,frenzy?'#ffd89488':'#83fff388');
      beam.addColorStop(1,'#55dfff00');
      c.fillStyle=beam;
      c.globalAlpha=.104+.067*sin(i*4+s*.87);
      c.beginPath();
      c.moveTo(x,0); c.lineTo(x+width*.24,0);
      c.lineTo(end+width,1210);c.lineTo(end-width*.52,1210);
      c.closePath();c.fill();
    }
    // Reflections on the ripples and the ribbons of light on the sand.
    for(let row=0;row<16;row++) {
      const sand=row>=8, a=row*13.1;
      const y=sand?1650+(row-8)*39:row*14;
      c.globalAlpha=(sand ? .23 : .55)*(.68+.29*sin(s*1.8+a));
      c.lineWidth=sand?4:3;
      c.strokeStyle=sand?'#fff7aa':'#f8ffff';
      c.beginPath();
      for(let j=0;j<=70;j++) {
        const x=(sand?220:0)+j*(sand?9:16);
        const yy=y+sin(x*.024+s*1.1+a)*(sand?12:9)+cos(x*.044-s*1.25+row)*7+sin(x*.006+s)*9;
        if(j===0 || cos(j*.29+a+s)<-.22)c.moveTo(x,yy);
        else c.lineTo(x,yy);
        if(!sand && cos(j*.3+a-s)>.976) {
          c.fillStyle='white';c.fillRect(x,yy-2,12,4);
        }
      }
      c.stroke();
    }
    c.restore();
  }

  // A school of small fish in the distance. The body, tail and fins turn
  // independently as the school banks through the light.
  function shoal(c,s,id,busy) {
    c.save();
    const dir=id?-1:1;
    const drift=(s*(id?48:68)+id*822)%1620-180;
    const y0=id?921:598;
    c.translate(id?1080-drift:drift,y0+sin(s*.58+id)*82);
    c.scale(dir,1);
    for(let i=0;i<(busy?7:14);i++) {
      const phase=i*2.7+s*5;
      const x=-(i*103%335)+sin(s*.8+i)*18;
      const y=(i*47%146-70)*min(1,.6-x/400)+sin(s*1.3+i)*8;
      const scale=(id ? .84 : 1)*(.56+(i*19%46)/70);
      c.save();
      c.translate(x,y);
      c.rotate(.13*cos(s*.82+i*.21));
      c.scale(scale,scale);
      c.globalAlpha=(busy ? .12 : .24)+sin(i+1.8*s)*.052;
      c.fillStyle='#00336b';
      c.beginPath();
      c.moveTo(23,0);
      c.quadraticCurveTo(9,-13,-3,-10);
      c.lineTo(-12,-16);c.lineTo(-10,-8);
      c.lineTo(-21,-2);
      const tail=-32+5*sin(phase);
      c.lineTo(tail,-10);c.lineTo(-27,0);c.lineTo(tail,10);
      c.lineTo(-20,2);c.quadraticCurveTo(7,18,23,0);
      c.fill();
      c.globalAlpha=(.5+.5*sin(phase*.36))*.46;
      c.fillStyle='#8afaff';
      c.beginPath();c.moveTo(-17,1);c.quadraticCurveTo(1,14,18,3);
      c.quadraticCurveTo(3,6,-17,1);c.fill();
      c.restore();
    }
    c.restore();
  }

  function fronds(c,s,side) {
    c.save();
    c.translate(side?1080:0,1930);
    c.scale(side?-1:1,1);
    for(let i=0;i<9;i++) {
      const x=i*15-22, h=115+(i*89%230)-i*11;
      const sway=sin(s*1.15+i*.65+side)*27;
      const bend=cos(i*2.14)*77+sway+12;
      const leaf=c.createLinearGradient(x,0,x+bend,-h);
      const purple=i%4===1;
      leaf.addColorStop(0,'#04295e');
      leaf.addColorStop(.6,purple?'#7534a0':'#04788d');
      leaf.addColorStop(1,purple?'#fa89e9':'#49f4c3');
      c.fillStyle=leaf;
      c.beginPath();c.moveTo(x-16,10);
      c.bezierCurveTo(x+sway*.4-45,-h*.45,x+bend+20,-h*.7,x+bend,-h);
      c.bezierCurveTo(x+bend+52,-h*.73,x+sway*.4+15,-h*.5,x+19,10);
      c.fill();
      c.strokeStyle='#97eeff47';c.lineWidth=2;
      c.beginPath();c.moveTo(x,0);
      c.bezierCurveTo(x+sway*.4-17,-h*.48,x+bend+35,-h*.7,x+bend,-h);
      c.stroke();
    }
    c.restore();
  }

  function water(t, frenzy, busy) {
    const s=t/1000;
    if (t-lastFrame>=15) {
      lastFrame=t;
      const c=waterline;
      c.setTransform(.5,0,0,.5,0,0);
      c.clearRect(0,0,1080,1920);
      sunlight(c,s,frenzy);
      shoal(c,s,0,busy);
      shoal(c,s,1,busy);
      fronds(c,s,0);fronds(c,s,1);
      c.save();
      for(let i=0;i<(busy?56:108);i++) {
        const x=28+(i*197%1034)+sin(s*.48+i)*39;
        const y=1950-((s*(16+i%9*3)+i*151)%1990);
        const pulse=.5+.5*sin(i*9.3+s*2.1);
        c.globalAlpha=.21+.7*pulse;
        if(i%8===1)star(c,x,y,4+pulse*7,frenzy?'#fff699':'#ceffff');
        else {
          c.fillStyle=i%4?'#b5ffff':'#f9ffae';
          c.beginPath();c.arc(x,y,1.4+pulse*2,0,TAU);c.fill();
        }
      }
      c.restore();
    }
    ctx.save();
    ctx.globalAlpha=busy ? .48 : .94;
    // Seahorse drifts beside the arches, rocking as the current turns.
    const rise=s*.91;
    ctx.translate(916+42*cos(s*.58),423+82*sin(rise)+8*sin(3*rise));
    ctx.rotate(.13*sin(rise+.9));
    prop(4,0,0,141);
    ctx.restore();
  }

  function crown(x,y,size,t) {
    if (!atlas.naturalWidth) return false;
    const bob=4*sin(t/320);
    prop(5,x,y+bob,size);
    star(ctx,x-size*.23,y+bob-size*.22,7+6*sin(t/240),'#fffadb');
    return true;
  }

  function coin(x,y,diameter,angle) {
    prop(2,x,y,diameter,.12+.88*Math.abs(cos(angle)));
  }

  function power(fish,t,size,busy) {
    if(fish.ambient || fish.respawnAt>t) return;
    const evolution=t-fish.evolvedAt, loot=t-fish.treasureAt;
    const gift=fish.auraUntil>t;
    if (!(evolution<1280 || loot<2150 || gift)) return;
    ctx.save();
    ctx.translate(fish.x,fish.y);
    const colour=fish.aura==='medium'?'#ffadf9':fish.aura==='small'?'#76ffdc':'#ffed77';
    if (evolution<1280) {
      const k=evolution/1280;
      ctx.globalAlpha=(1-k)*(busy ? .38 : .8);
      ctx.rotate(k*.85);
      const length=(size+98)*(.44+.56*sin(Math.PI*k));
      const rays=ctx.createRadialGradient(0,0,18,0,0,length);
      rays.addColorStop(0,'#ffffe8');
      rays.addColorStop(.59,colour);
      rays.addColorStop(1,'#ffffff00');
      ctx.fillStyle=rays;
      for(let i=0;i<12;i++) {
        ctx.rotate(TAU/12);
        ctx.beginPath();ctx.moveTo(0,0);
        ctx.lineTo(length,-17);ctx.lineTo(length,17);ctx.closePath();ctx.fill();
      }
      ctx.strokeStyle='#ffffcb';
      ctx.lineWidth=6*(1-k);
      ctx.beginPath();ctx.arc(0,0,(size+97)*(1-(1-k)**3),0,TAU);ctx.stroke();
    }
    if (gift) {
      const r=size*.71+42;
      const count=fish.aura==='large'?8:fish.aura==='medium'?6:4;
      ctx.globalAlpha=min(1,(fish.auraUntil-t)/600);
      for(let i=0;i<count;i++) {
        const a=t/550+i*TAU/count;
        const x=r*cos(a), y=r*sin(a);
        if (i%2 && fish.aura!=='small') coin(x,y,35,a*2.5);
        else star(ctx,x,y,14+4*cos(t/138+i),colour);
      }
    }
    if (loot<2150) {
      const k=loot/2150;
      ctx.globalAlpha=1-k**3;
      const a=k*4.5+fish.seed;
      coin(cos(a)*(size*.6+32),sin(a)*28-size*.48-51*k,54-15*k,k*11);
    }
    ctx.restore();
  }

  function shower(t,age,busy) {
    // Stagger the coin launches. Each follows its own ballistic arc, with
    // underwater drag slowing the fall, and turns in and out of the light.
    for(let i=0;i<(busy?18:34);i++) {
      const u=(age-i*44)/(2150+(i*593%550));
      if(u<0 || u>1)continue;
      const x=122+(i*257%967-65)*(1-(1-u)**1.55);
      const y=736+196*u-(351+i*49%340)*4*u*(1-u);
      const d=34+i*57%43;
      ctx.globalAlpha=min(1,5*(1-u),12*u);
      coin(x,y,d,i+u*11);
      if(i%3===0)star(ctx,x+d*.26,y-d*.23,10+6*sin(t/80+i),'white');
    }
    ctx.globalAlpha=1;
  }

  function treasure(t,chest,busy) {
    if (!atlas.naturalWidth) return;
    const s=t/1000;
    const age=t-chest.openedAt;
    const open=age<6000;
    const ready=t>=chest.readyAt;
    const hit=min(1,(t-chest.hitAt)/650);
    const hop=sin(Math.PI*hit)*(1-hit)*2;
    const x=122, y=757-15*hop+4*sin(s*2.3);
    ctx.save();
    // Crab shuffles on the right coral ledge and jumps with each key.
    const step=s*1.1;
    const scuttle=sin(step)*42;
    ctx.translate(921+scuttle,844+4*cos(step*9)-hop*53-(open?22*Math.abs(sin(s*6)):0));
    ctx.scale(-1,1);
    ctx.rotate(.065*sin(step*8)+hop*.13);
    prop(3,0,0,130+12*hop);
    ctx.restore();

    ctx.save();
    if(open || ready) {
      glow(ctx,x,y,open?199:118,open?'#ffdf39ee':'#fff19696');
      if (open) {
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(age*.0008);
        const ray=ctx.createLinearGradient(0,0,230,0);
        ray.addColorStop(0,'#fff58e');ray.addColorStop(1,'#fff98700');
        ctx.fillStyle=ray;
        for(let i=0;i<10;i++) {
          ctx.rotate(TAU/10);ctx.beginPath();
          ctx.moveTo(0,0);ctx.lineTo(230,-29);ctx.lineTo(230,29);ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(hop*sin(hit*16)*.18);
    if(!open && !ready)ctx.globalAlpha=.74;
    prop(open?1:0,0,open?-13:0,(open?194:ready?165:135)+hop*30);
    ctx.restore();
    if(ready || open) {
      for(let i=0;i<5;i++) {
        const a=i*2.4+s*.68;
        const scale=max(0,cos(i*1.7+s*2.8));
        star(ctx,x+cos(a)*80,y+sin(a)*67-15,15*scale,'#fffaac');
      }
      star(ctx,x-5,y+8,9+8*sin(s*4),'white');
    }
    // Compact always-visible caption leaves the main mission free for events.
    const label=ready?'OPEN  '+chest.keys+'/3':open?'+'+chest.bonus+' EACH':Math.ceil((chest.readyAt-t)/1000)+'s';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.font='36px Lilita';
    const width=max(112,ctx.measureText(label).width+40);
    ctx.beginPath();ctx.roundRect(x-width/2,823,width,54,27);
    ctx.fillStyle=open?'#86400c':'#052551ee';ctx.fill();
    ctx.lineWidth=3;
    ctx.strokeStyle=ready || open?'#ffde6d':'#90dde9';ctx.stroke();
    ctx.fillStyle=ready || open?'#fff2a3':'#c2f3ff';
    ctx.fillText(label,x,852);
    if(open)shower(t,age,busy);
    ctx.restore();
  }

  // Stretch from the top edge, with the deepest sag mid-span. Cut halves
  // separate at the seam when chat succeeds, otherwise the net reels back in.
  // Physics and rendering share the rope height. The cast reaches even the
  // lowest swimming lane before tightening around the caught fish.
  function netEdge(t,depth,x) {
    const a=max(0,t-depth.lastHazardAt);
    const drop=1-(1-min(1,a/2550))**2;
    const haul=min(1,max(0,(a-3100)/1450));
    const sag=drop*(835-359*haul*haul*(3-2*haul));
    return 82+sag*(.966+.034*cos((x-516)/166))+7*sin(t/475+x/121);
  }
  function net(t,depth) {
    const age=t-depth.lastHazardAt;
    const cut=depth.netCutAt>=depth.lastHazardAt;
    const leave=cut ? (t-depth.netCutAt)/850 : max(0,(t-(depth.hauledAt>=depth.lastHazardAt?depth.hauledAt:depth.hazardUntil))/850);
    if (!depth.lastHazardAt || leave>=1) return;
    const floor=x=>netEdge(t,depth,x);
    ctx.save();
    ctx.globalAlpha=1-leave;
    ctx.lineCap='round';
    for(const side of [-1,1]) {
      ctx.save();
      ctx.translate(cut?side*leave**2*590:0,cut?leave*110:-720*leave*leave);
      const left=side<0?-30:516;
      const right=side<0?516:1062;
      ctx.beginPath();
      ctx.moveTo(left,76);ctx.lineTo(right,76);
      for(let x=right;x>=left;x-=13)ctx.lineTo(x,floor(x));
      ctx.closePath();
      ctx.fillStyle='#05183b44';ctx.fill();
      ctx.save();ctx.clip();
      ctx.beginPath();
      for(let k=-12;k<24;k++) {
        for(const d of [-1,1]){
          const start=k*82+sin(t/540)*13;
          ctx.moveTo(start,72);
            ctx.quadraticCurveTo(start+d*314,505,start+d*641,956);
        }
      }
      ctx.strokeStyle='#062a5187';ctx.lineWidth=6;ctx.stroke();
      ctx.strokeStyle='#efffff88';ctx.lineWidth=2;ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      for(let x=left;x<=right;x+=13)ctx.lineTo(x,floor(x));
      ctx.strokeStyle='#49224f';ctx.lineWidth=14;ctx.stroke();
      ctx.strokeStyle='#fb8542';ctx.lineWidth=9;ctx.stroke();
      ctx.strokeStyle='#ffe8ac';ctx.lineWidth=6;
      ctx.setLineDash([6,12]);ctx.stroke();ctx.setLineDash([]);
      for(let i=0;i<4;i++) {
        const x=left+69+i*135,y=floor(x);
        const light=ctx.createRadialGradient(x-5,y-7,2,x,y,17);
        light.addColorStop(0,'#fffaf3');
        light.addColorStop(.45,'#ff7151');
        light.addColorStop(1,'#951138');
        ctx.fillStyle=light;ctx.strokeStyle='#fff1cf';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(x,y,15,0,TAU);ctx.fill();ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function weather(t,depth) {
    const remaining=depth.overflowUntil-t;
    if(remaining>3500) {
      const u=(8000-remaining)/4500;
      ctx.save();
      ctx.translate(516,480);
      ctx.scale(1,.67);
      ctx.rotate(-u*5);
      ctx.globalAlpha=min(1,u*5,(1-u)*4);
      glow(ctx,0,0,380,'#002978c9');
      for(let i=0;i<9;i++) {
        ctx.rotate(TAU/9);
        ctx.beginPath();
        for(let j=0;j<=34;j++){
          const a=j*.11;
          const r=33+j*11;
          ctx.lineTo(r*cos(a),r*sin(a));
        }
        ctx.lineWidth=3+(i%3)*2;
        ctx.strokeStyle=i%3?'#80eaff66':'#defcff99';ctx.stroke();
      }
      for(let i=0;i<38;i++){
        const q=(i*.61+u*3)%1;
        const a=i*2.61-5*q;
        const r=370*(1-q)+20;
        ctx.fillStyle='#c7ffffbd';
        ctx.beginPath();ctx.arc(r*cos(a),r*sin(a),1+6*(1-q),0,TAU);ctx.fill();
      }
      ctx.restore();
    }
  }

  const icons=new Image();
  icons.src='powers.png';
  function heart(x,y,size) {
    if(!icons.naturalWidth) return;
    const side=icons.naturalWidth/3;
    ctx.drawImage(icons,side*2,0,side,side,x-size/2,y-size/2,size,size);
  }
  function gold(x,y,t) {
    glow(ctx,x,y,40,'#ffda49bf');
    coin(x,y,48,t/335+x);
    star(ctx,x+10,y-11,8+4*cos(t/135+x),'#fff');
  }
  function rain(t,start,buffet) {
    const age=t-start;
    if(age>1950 && !buffet)return;
    ctx.save();
    for(let i=0;i<(buffet?42:24);i++){
      const u=buffet?((t+i*109)%2600)/2600:(age-i*26)/1300;
      if(u<0 || u>=1)continue;
      const x=40+i*349%950+24*sin(i+5*u);
      const y=90+u*(buffet?780:485);
      ctx.globalAlpha=(1-u)*.9;
      star(ctx,x,y,6+14*sin(Math.PI*u),i%2?'#fff2a6':'#ffea51');
    }
    if(age<1420) {
      const k=age/1420;
      ctx.globalAlpha=Math.min(1,k*9,4*(1-k));
      ctx.translate(516,200-50*k);
      const size=.86+.14*Math.sin(Math.PI*k);
      ctx.scale(size,size);
      ctx.font='55px Lilita';ctx.textAlign='center';ctx.lineJoin='round';
      ctx.strokeStyle='#112559';ctx.lineWidth=14;ctx.fillStyle='#fff387';
      const label=buffet?'GOLD BUFFET!':'FOOD DROP!';
      ctx.strokeText(label,0,0);ctx.fillText(label,0,0);
      heart(-189,-17,62);heart(189,-17,62);
    }
    ctx.restore();
  }
  return {water, power, crown, treasure, weather, heart, gold, rain, net, netEdge};
}
