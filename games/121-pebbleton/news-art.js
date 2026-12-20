import {stories} from './gazette.js';

export function newsDesk(){
  const $=id=>document.getElementById(id);
  const paper=$('gazette'),stage=$('stage'),ink='#28263e',gold='#ffb42a';
  const c=$('postie').getContext('2d'),sin=Math.sin;
  const badges=Array.from($('paperStars').children);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const local=parent===window&&!document.documentElement.hasAttribute('data-town-live')&&!new URLSearchParams(location.search).has('clean');
  for(const id of ['keep','scrap']){
    $(id).disabled=!local;
    if(local)$(id).onclick=()=>TikLive.emit({type:'comment',viewer:{name:'You',id:'solo'},text:id.toUpperCase()});
  }
  const set=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s};
  function layout(p,now){
    stage.classList.toggle('edition',!!p);
    paper.hidden=!p;
    if(!p)return;
    set('issue','No. '+String(p.number).padStart(2,'0'));
    badges.forEach((star,i)=>star.classList.toggle('earned',i<p.KEEP+p.SCRAP));
    const news=stories[p.story][0];
    set('headline',news);
    const panel=$('paperPanel');
    const fraction=Math.max(0,Math.min(1,(p.end-now)/16000));
    panel.style.setProperty('--time',p.result?'1':fraction.toFixed(3));
    panel.classList.toggle('deadline',!p.result&&fraction<.26);
    panel.classList.toggle('final',!!p.result);
    $('headline').style.fontSize=news.length>48?'38px':news.length>37?'41px':'45px';
    set('keep','KEEP  ·  '+p.KEEP);set('scrap','SCRAP  ·  '+p.SCRAP);
    if(local)for(const id of ['keep','scrap']){
      $(id).disabled=!!p.result;
      $(id).setAttribute('aria-pressed',String(p.by['v:solo']===id.toUpperCase()));
    }
    $('paperResult').hidden=!p.result;
    $('paperResult').classList.toggle('scrapped',p.result==='SCRAPPED');
    set('paperResult',p.result);
  }
  const pos=(x,y,a=0)=>{c.save();c.translate(x,y);c.rotate(a)};
  const end=()=>c.restore();
  const fill=(path,color,stroke,w=4)=>{
    if(color){c.fillStyle=color;c.fill(path)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(path)}
  };
  const shapes=new Map();
  function path(d,color,line=ink,w=4){
    if(!shapes.has(d))shapes.set(d,new Path2D(d));
    fill(shapes.get(d),color,line,w);
  }
  function oval(x,y,rx,ry,color,line,w){
    const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,2*Math.PI);fill(p,color,line,w);
  }
  const grad=(y,h,...colors)=>{
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
  };
  let lastTime=-100;
  function paint(p,t,now,talk,fixed){
    if(t-lastTime<30)return;
    lastTime=t;
    const still=fixed||reduced.matches;
    if(still)t=420;
    const entry=still?1:Math.min(1,Math.max(0,(now-p.start)/620));
    const bounce=still?0:Math.max(0,1-(now-p.last)/480);
    const joy=p.result==='PRINTED',flap=still?0:Math.max(0,1-entry,bounce,joy ? .45 : 0);
    c.clearRect(0,0,286,355);c.lineCap=c.lineJoin='round';
    pos(121-270*(1-entry)**3,217+4*sin(t/330)-bounce*22,.06*sin(t/400));
    c.scale(.88,.88);
    // Wing and fanned tail behind the mailbag.
    path('M-35 9Q-136 5-108 27L-84 41Q-114 51-90 58L-34 55Z','#426997');
    pos(52,6,-.5+flap*sin(t/43));
    path('M-13 0Q23-54 72-37Q85-26 59-16Q72-2 46 5Q30 32 0 29Z','#689dcc');
    end();
    for(const x of [-26,28]){
      pos(x,55,.18*sin(t/310+x));
      path('M0-6L0 19M0 11L-10 18M0 11L11 18',null,'#7b3f2f',12);
      path('M0-6L0 19M0 11L-10 18M0 11L11 18',null,gold,6);end();
    }
    oval(0,0,69,68,grad(-65,133,'#45c3d0','#655a98','#8faed6'),ink);
    oval(13,20,49,41,'#d1e9ff');
    path('M-34-48Q-6-15 46 26L34 39Q-20 0-50-42Z','#ad6138','#623030',3);
    pos(35,24,.14);
    path('M-44-19H44V25Q42 33 32 33H-36Q-44 33-44 24Z','#a7502d','#622d26');
    path('M-37-30H36V12H-37Z','#fff1ba','#7a412a',3);
    path('M-37-30L0-5L36-30',null,'#b66332',3);
    path('M-44-8H44L35 14H-34Z','#df8237','#712e23');
    oval(0,9,9,9,gold,'#97391f',3);end();
    pos(-49,-18,flap*sin(t/43)*.85-.22);
    path('M0-19Q-43-25-75 40Q-80 59-51 49Q-46 63-27 46Q-13 59 5 34Q29 11 0-19Z',grad(-26,82,'#9cd6ed','#3765a0'));
    path('M-13 13Q-28 37-48 36M-7 28L-24 43',null,'#24467c',4);end();
    pos(3,-68,.11*sin(t/510)+.08);
    oval(0,0,74,63,grad(-64,132,'#9addf2','#68a5d1','#6f86bd'),ink);
    oval(11,12,59,45,'#e8f7ff');
    for(const x of [-18,44]){
      pos(x,2);
      if(joy||t%3110<105)path('M-13 4Q0-12 13 4',null,ink,6);
      else{
        oval(0,0,15,20,'#fff',ink,3);
        oval(3,1,11,16,'#27243e');oval(5,-6,4,5,'white');oval(1,9,2,3,'#64d9fb');
      }
      oval(-3,23,13,6,'#f6948b');end();
    }
    pos(13,18);
    if(talk)oval(0,5,13,6+6*Math.abs(sin(t/68)),'#a33039',ink,3);
    path('M-18-3Q-2-19 18-3Q0 15-18-3Z',gold,'#924329',3);
    end();
    pos(-8,-45,-.15);
    path('M-57 0Q-90-44-32-57Q12-72 59-51Q79-40 58 0Z',grad(-58,62,'#3577ac','#17294d'));
    path('M-50-36Q-38-49 3-50',null,'#89d1f4',5);
    path('M-58-9Q7-18 58-10L66 4L-56 5Z',gold);
    path('M-28 6Q-14 30 81 10Q92-6 46-6Z','#233158');
    path('M7-45L13-33L26-31L16-22L19-9L7-15L-5-9L-3-22L-12-31L2-33Z','#ffcf56','#794a27',3);
    end();end();end();
  }
  return {paint,layout};
}
