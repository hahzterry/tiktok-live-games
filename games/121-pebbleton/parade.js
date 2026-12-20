// Serializable for the standalone studio's silent monitor and output handoff.
export function openParade(previous,now,name='',coins=0){
  const carry=previous&&now<previous.end&&!previous.won;
  const tier=coins>=500?3:coins>=100?2:1;
  if(carry){
    // A busy room keeps its earned lights. Repeated gifts refresh the
    // celebration without multiplying timers, music or animation layers.
    if(name)previous.name=Array.from(name).slice(0,17).join('');
    previous.tier=Math.max(previous.tier,tier);
    previous.end=now+15000;
    return previous;
  }
  return {start:now,end:now+15000,tier,name:Array.from(name).slice(0,17).join(''),voters:[],won:0};
}
export function waveAt(p,now,viewer){
  if(!p||now>=p.end||p.won)return 0;
  const id=String(viewer.id||viewer.name).toLowerCase();
  if(!id||p.voters.includes(id))return 0;
  p.voters.push(id);
  p.last=Array.from(viewer.name||'Guest').slice(0,14).join('');
  p.lastTime=now;
  if(p.voters.length===3){p.won=now;p.end=now+4600}
  return p.voters.length;
}
export function paradeStats(p,now){
  if(!p||now>=p.end)return null;
  return {left:Math.ceil((p.end-now)/1000),name:p.name,count:p.voters.length,won:!!p.won,tier:p.tier};
}
export function sparkles(c,p,now,steady){
  if(!p||now>=p.end||steady)return;
  const age=now-(p.won||p.start);
  const palette=['#ffdd65','#ff8293','#90ffff','#fffacc'];
  c.save();
  if(!p.won){
    for(let i=0;i<6*p.tier;i++){
      const angle=i*1.89+age/800;
      const x=(i%2?960:78)+Math.sin(angle)*76;
      const y=1130-((age*.159+i*71)%475);
      c.save();c.translate(x,y);c.rotate(angle*.62);
      c.fillStyle=palette[i%4];c.fillRect(-6,-10,13,20);c.restore();
    }
  }else for(let j=0;j<4+p.tier;j++){
    const f=(age-j*475)/1140;
    if(f<0||f>1)continue;
    const x=j%2?852:192,y=699+103*(j%3);
    c.lineCap='round';
    for(let i=0;i<26;i++){
      const a=i*2.4+j*3,v=126+(i*41%150);
      const tail=Math.max(0,f-.094);
      const at=t=>[x+Math.cos(a)*v*t*(2-t), y+Math.sin(a)*v*t*(2-t)+154*t*t];
      const tip=at(f);
      c.strokeStyle=palette[(i+j)%4];c.globalAlpha=1-f*f;c.lineWidth=6*(1-f)+2;
      c.beginPath();c.moveTo(...at(tail));c.lineTo(...tip);c.stroke();
      c.fillStyle='#fff9ac';c.beginPath();c.arc(...tip,5,0,Math.PI*2);c.fill();
    }
  }
  c.restore();
}
