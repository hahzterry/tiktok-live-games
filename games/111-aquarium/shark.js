// The clock and the frozen fish positions fully describe a raid. Spectators
// and a replacement owner can jump into the same animation at any frame.
function createSharkKing(ctx,drawSprite) {
  const king=new Image();
  king.src='king.png';
  const plunge=1650, leg=2260, finish=plunge+leg*3, duration=finish+1450;
  const {sin,cos,max,min,PI}=Math;
  const clamp=x=>max(0,min(1,x));
  const ease=x=>x*x*(3-2*x);

  function pose(age) {
    if(age<plunge) {
      const k=clamp((age-260)/(plunge-260));
      return {x:620-1020*k*k,y:-225+525*(1-(1-k)**3)+152*sin(k*PI),dir:-1,width:770,angle:-1.22*(1-k)**2+.32*k};
    }
    const route=(age-plunge)/leg, row=min(2,Math.floor(route)), u=route-row;
    const dir=row===1?-1:1;
    const x=dir>0?-388+1810*u:1420-1810*u;
    return {x,y:255+row*232+60*sin(u*PI*2+.2),dir,width:668+58*sin(PI*u),angle:.145*cos(u*PI*2)};
  }
  function biteAt(fish) {
    const row=max(0,min(2,Math.floor((fish.y-141)/232)));
    const x=row===1?1032-fish.x:fish.x;
    return plunge+row*leg+(x+178)/1810*leg;
  }
  function puff(x,y,r,alpha) {
    ctx.globalAlpha=alpha;
    ctx.strokeStyle='#afffff';ctx.lineWidth=2.4;
    ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.stroke();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x-r*.33,y-r*.39,r*.21,0,PI*2);ctx.fill();
    ctx.globalAlpha=1;
  }
  function streaks(age) {
    const veil=ctx.createLinearGradient(0,70,0,950);
    veil.addColorStop(0,'#07143c00');veil.addColorStop(.27,'#092053be');
    veil.addColorStop(.78,'#162160b3');veil.addColorStop(1,'#16216a00');
    ctx.fillStyle=veil;ctx.fillRect(0,0,1032,950);
    for(let j=0;j<44;j++){
      const x=(j*237+age*(.49+j%9*.039))%1390-192;
      const y=100+j*127%780;
      ctx.fillStyle=j%3?'#b5ffff35':'#ffe98c62';
      ctx.fillRect(x,y,42+(j*19)%113,1+j%4);
    }
  }
  function swim(pos,age,open) {
    if(!king.naturalWidth)return;
    ctx.save();ctx.translate(pos.x,pos.y);ctx.scale(pos.dir,1);ctx.rotate(pos.angle);
    const w=pos.width;
    for(let b=0;b<25;b++){
      const q=(age*.0017+b*.131)%1;
      puff(-w*(.38+.64*q),sin(b*32+q*2.1)*(63+q*96),3+b%13,(1-q)*.86);
    }
    const sy=open?612:0, sh=open?626:588;
    const h=w*sh/1254;
    // Flex the rear body while the head and crown stay rigid.
    const columns=14;
    for(let i=0;i<columns;i++){
      const tail=max(0,1-i/8);
      const kick=sin(age*.018-tail*2.4)*tail*tail*w*.064;
      ctx.drawImage(king,1254*i/columns,sy,1254/columns,sh,
        -w/2+i*w/columns,-w*.23+kick,w/columns+.65,h);
    }
    ctx.restore();
  }
  function draw(t,state,owner) {
    const age=t-state.raid.start;
    const pos=pose(age);
    ctx.save();
    streaks(age);
    let eaten=0, chomp=false;
    for(const f of state.fish) {
      const bite=biteAt(f), left=bite-age;
      const jaw=pose(bite);
      const jx=jaw.x+jaw.dir*213,jy=jaw.y+32+jaw.angle*215;
      if(left<145 && left>-35)chomp=true;
      if(left<=0) {
        eaten++;
        if(left>-520) {
          const k=-left/520;
          for(let n=0;n<9;n++) {
            const a=n*2.4+f.seed;
            puff(jx+cos(a)*(18+k*118),jy+sin(a)*(18+k*88)-k*60,(6+n*1.55)*(1-k*.66),1-k);
          }
        }
        continue;
      }
      const pull=ease(clamp(1-left/535));
      const x=f.x+(jx-f.x)*pull+sin(t/65+f.seed)*7*(1-pull);
      const y=f.y+(jy-f.y)*pull+cos(t/80+f.seed)*10*(1-pull)-49*sin(PI*pull);
      ctx.save();ctx.translate(x,y);
      ctx.rotate(.19*sin(t/72+f.seed)+pull*jaw.dir*PI);
      ctx.scale(jaw.dir,1);
      drawSprite(f.stage, (state.fish.length>20?89:130+f.stage*18)*(1-pull*.94),t,f.seed,true);
      ctx.restore();
    }
    if(owner && eaten>state.raid.eaten) {
      state.raid.eaten=eaten;
      if(t-(state.raid.pop||0)>135){TikLive.audio.pop();state.raid.pop=t}
    }
    if(age<finish)swim(pos,age,chomp || (age<plunge && age>460 && age<1120));
    if(age>finish-420) {
      const k=clamp((age-finish+420)/1750);
      for(let n=0;n<85;n++) {
        const x=n*173%1070, y=1120-k*(1240+n*24%690)+n*69%220;
        puff(x+24*sin(n+k*7),y,12+n*83%50,.72);
      }
      ctx.globalAlpha=clamp((age-finish)/200);
      ctx.textAlign='center';ctx.lineJoin='round';ctx.lineWidth=19;
      ctx.strokeStyle='#072458';ctx.fillStyle='#ffed89';ctx.font='105px Lilita';
      ctx.strokeText('TANK CLEARED!',516,498);ctx.fillText('TANK CLEARED!',516,498);
      ctx.font='48px Lilita';ctx.fillStyle='white';
      ctx.strokeText(eaten+' fish gulped',516,573);ctx.fillText(eaten+' fish gulped',516,573);
    }
    ctx.restore();
  }
  return {draw,duration,swim};
}
