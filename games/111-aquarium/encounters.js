// Elapsed time and snapshot fields drive both the owner and any mirror views.
export const idleMs=60000, warnMs=10000, netMs=8000, towMs=850, releaseMs=5000;
export const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>x*x*(3-2*x);
export function touch(tank,name,t) {
  const f=tank.byName[name] || tank.waiting.find(w=>w.name===name);
  if(!f)return;
  f.lastActive=t;
  // A player may still dodge the patrol right up to contact with its jaws.
  if(f.chompAt){delete f.chompAt;f.sparkleUntil=t+900;f.shieldUntil=Math.max(f.shieldUntil,t+1500)}
}
function bank(tank,f){
  const amount=(f.growth||0)+(f.credit||0);
  if(amount) tank.resting[f.name]=(tank.resting[f.name]||0)+amount;
}
export function trimQueue(tank,t){
  if(!tank.waiting.length)return;
  tank.waiting=tank.waiting.filter(w=>{
    w.lastActive??=t;
    if(t-w.lastActive<idleMs)return true;
    bank(tank,w);
    return false;
  });
}

// A horizontal pass with a small vertical arc. The mouth passes each target
// at its own x coordinate. Targets are pulled towards it in the final 550 ms.
const startX=-320,travel=1690,passMs=3350, jawX=144;
export function patrolPose(p,t){
  const u=clamp((t-p.start)/passMs);
  const x=startX+travel*u, y=p.y+58*Math.sin(u*2*Math.PI);
  return {x,y,dir:1,width:465,angle:.09*Math.cos(u*2*Math.PI)};
}
export function jawAt(p,t){
  const pose=patrolPose(p,t);
  return {x:pose.x+jawX,y:pose.y+24+jawX*pose.angle};
}
export function patrolStep(tank,depth,t,removed){
  const p=tank.patrol;
  if(!p){
    if(tank.phase!=='swim'||depth.snip||t-depth.hauledAt<towMs)return;
    const targets=tank.fish.filter(f=>!f.ambient&&!f.net&&!f.tow&&t-f.lastActive>=idleMs);
    if(!targets.length)return;
    const y=targets.reduce((sum,f)=>sum+f.y,0)/targets.length;
    tank.patrol={start:t,y:Math.max(260,Math.min(690,y-24)),eaten:0};
    for(const f of targets){
      f.chompAt=t+Math.round(passMs*(f.x-jawX-startX)/travel);
      f.target=null;f.respawnAt=0;f.dash=null;
    }
    return;
  }
  for(let i=tank.fish.length-1;i>=0;i--){
    const f=tank.fish[i];
    if(!f.chompAt || t<f.chompAt)continue;
    if(t-f.lastActive<idleMs){delete f.chompAt;continue}
    bank(tank,f);
    delete tank.byName[f.name];delete tank.viewers[f.name];
    if(tank.crownHolder===f.name)tank.crownHolder=null;
    if(depth.comeback?.target===f.name)depth.comeback=null;
    tank.fish.splice(i,1);
    p.eaten++;
    tank.patrolMeals=(tank.patrolMeals||0)+1;
    removed(f,jawAt(p,f.chompAt));
  }
  if(t-p.start>=passMs)tank.patrol=null;
}

export const held=f=>!!(f.net||f.tow||f.chompAt);
export const canCatch=(f,t)=>!f.ambient&&!held(f)&&!f.dash&&!(f.respawnAt>t)&&!(f.shieldUntil>t);
export function castStep(tank,depth,t,edge){
  const cast=depth.snip;
  if(!cast||t>=depth.hazardUntil)return;
  cast.caught??=0;
  if(cast.caught>=3)return;
  for(const f of tank.fish){
    if(!canCatch(f,t)||edge(t,depth,f.x)<f.y)continue;
    f.net={at:t,x:f.x,y:f.y,slot:cast.caught++};
    f.target=null;f.trickUntil=0;
    if(cast.caught===3)break;
  }
}
export function restrain(f,t,depth,edge){
  if(f.net){
    const n=f.net;
    const k=ease(clamp((t-n.at)/740));
    const slot=[516,227,805][n.slot];
    f.x=n.x+(slot-n.x)*k+9*k*Math.sin(t/75+f.seed);
    const y=Math.max(152,edge(t,depth,f.x)-88);
    f.y=n.y+(y-n.y)*k+7*k*Math.sin(t/53+f.seed);
    f.vx=f.vy=0;
    return true;
  }
  if(f.tow){
    const elapsed=t-f.tow.at;
    if(elapsed<releaseMs){
      const u=clamp(elapsed/towMs);
      f.y=f.tow.y-(f.tow.y+145)*u*u;
      return true;
    }
    f.y=168;f.vy=140;f.vx=60*f.dir;
    delete f.tow;f.sparkleUntil=t+1200;
    f.shieldUntil=Math.max(f.shieldUntil,t+2200);
  }
  return !!f.chompAt;
}
export function resolveNet(tank,depth,t,success){
  let count=0;
  for(const f of tank.fish){
    if(!f.net)continue;
    delete f.net;count++;
    if(success){
      f.vy=190;f.vx=115*f.dir;
      f.shieldUntil=Math.max(f.shieldUntil,t+3000);
      f.sparkleUntil=t+1400;
    }else{
      f.tow={at:t,y:f.y};
    }
  }
  depth.lastCatch=count;
  if(!success)depth.hauledAt=t;
  return count;
}
