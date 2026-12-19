import {campaignArt} from './mascots.js';

// Same joint coordinates as the daylight cast. Each character has an animated
// head pivot for the hat and an independent paw holding a piece of evidence.
export function nightWatch(c){
  const cast=campaignArt(c);
  const {PI,sin,cos}=Math,ink='#371e30',dark='#593029',cream='#fff2c4';
  const save=(x,y,a=0,k=1)=>{c.save();c.translate(x,y);c.rotate(a);c.scale(k,k)};
  const end=()=>c.restore();
  const paint=(p,col,stroke,w=4)=>{
    if(col){c.fillStyle=col;c.fill(p)}
    if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(p)}
  };
  const oval=(x,y,w,h,...args)=>{
    const p=new Path2D();p.ellipse(x,y,w,h,0,0,2*PI);paint(p,...args)
  };
  const box=(x,y,w,h,r,...args)=>{
    const p=new Path2D();p.roundRect(x,y,w,h,r);paint(p,...args)
  };
  const path=(d,...args)=>paint(new Path2D(d),...args);
  function grad(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  const gold=(y,h)=>grad(y,h,'#ffffbc','#ffcf48','#f1870c');
  function star(x,y,size,col){
    save(x,y,0,size/16);path('M0 -16 L4 -5 16 -5 7 3 10 14 0 8 -10 14 -7 3 -16 -5 -4 -5Z',col);end();
  }
  function costume(hat){
    save(0,-80,-.08,.95);
    if(hat==='crown'){
      path('M-65 10 L-74 -53 L-36 -24 0 -77 36 -24 74 -53 64 10 Q0 27 -65 10Z',gold(-60,85),'#7e360d',5);
      for(const x of [-72,0,72])oval(x,x?-55:-78,9,9,gold(-77,19),'#994419');
      path('M-59 3 Q0 15 59 3',null,cream,6);
      path('M0 -47 L16 -25 0 -6 -16 -25Z','#c3274e','#fff1b6');
      oval(-3,-31,4,5,'#ff9baa');
    }else if(hat==='top hat'){
      path('M-55 0 L-65 -85 Q-4 -99 65 -85 L55 0Z',grad(-90,92,'#504872','#131733','#372b56'),ink,6);
      box(-59,-32,118,26,6,grad(-32,27,'#b287f4','#8754c6'),ink);
      box(-86,-7,172,25,13,grad(-9,29,'#494970','#141128'),ink,5);
      path('M-46 -77 L-43 -47 M-35 -79 L-31 -48',null,'#faf0ff77',5);
      star(33,-19,14,'#ffe263');
    }else if(hat==='red cap'){
      path('M-74 -4 C-89 -89 69 -104 81 -7Z',grad(-72,79,'#ff9062','#da2032','#921637'),'#711a22',5);
      path('M-71 -12 Q20 -25 96 -4 Q126 6 95 18 Q48 24 -70 8Z','#e23932','#76112a',5);
      path('M-14 -67 Q-49 -53 -48 -23 M5 -69 Q40 -52 40 -20',null,'#ffbb8266',4);
      oval(1,-68,13,7,'#d63428',dark,3);star(-4,-40,17,'#ffe5a1');
    }else{
      box(-61,-60,122,72,30,gold(-65,70),dark,5);box(-65,-23,130,23,8,'#269c88',ink,3);
      oval(0,4,100,19,gold(-10,26),dark,4);
      for(let i=0;i<8;i++)oval(-48+13*cos(i*PI/4),-21+13*sin(i*PI/4),8,8,'#fff8d7');
      oval(-48,-21,10,10,'#ff8454',dark,2);
    }
    end()
  }
  function evidence(item,t){
    if(item==='key'){
      save(0,-4,.62,1.01);
      path('M-9 -11 L-9 56 10 56 10 47 29 47 29 32 10 32 10 25 24 25 24 11 10 11 10 -12Z',gold(-10,67),dark,4);
      oval(0,-32,32,32,gold(-62,65),dark,4);oval(0,-33,15,15,'#553246','#ffde76',4);
      oval(-16,-47,6,4,'#ffffd4');end()
    }else if(item==='donut'){
      oval(0,5,55,54,grad(-56,118,'#ffdb83','#b45a2e'),dark,5);
      oval(0,-5,53,48,grad(-55,99,'#ffbad1','#fe5a98','#c71b5f'),'#a32b4f',4);
      oval(0,-1,17,16,'#9f552b',dark,3);oval(0,3,14,11,'#391f29');
      for(let i=0;i<15;i++){
        save(35*sin(i*2.1),-4+32*cos(i*2.1),1.3*i);
        box(-3,-6,5,12,2,['#fffabd','#89feda','#fbedff'][i%3]);end();
      }
    }else if(item==='letter'){
      box(-55,-40,110,82,10,grad(-40,80,'#fffcdd','#f7bb71'),dark,5);
      path('M-52 35 L0 -11 51 35 M-52 -33 L0 12 53 -33','#fff4c7','#c4925c',4);
      oval(0,4,18,17,'#d53131','#8f2b1d',3);star(0,4,13,'#ffe987');
    }else{
      oval(40,5,20,23,null,dark,22);oval(40,5,20,23,null,'#9be9ff',12);
      box(-44,-35,86,86,21,grad(-41,87,'#b6f3ff','#4395ce','#26538c'),ink,5);
      oval(-1,-33,43,13,'#712d1a','#e1feff',6);star(0,11,23,'#fffbd4');
      for(let i=0;i<2;i++){save(-8+i*20,-44-6*sin(t/350+i));path('M0 0 q-9 -8 0 -18 t0 -16',null,'#fff8d8dc',5);end()}
    }
  }
  function clover(t,hop,hat){
    const fur=grad(-275,203,'#ffffff','#fff2e3','#c9b7d6'),edge='#563951';
    for(const s of [-1,1]){
      oval(s*34,-14,32,18,'#fffaeb',edge);
      oval(s*67,-60,20,29,fur,edge);
    }
    oval(0,-88,75,72,grad(-125,100,'#83fea3','#228b79','#134665'),ink,6);
    path('M-49 -116 L1 -39 44 -114Z','#ffe9ce',edge,4);
    for(let i=0;i<2;i++)oval(-1,-51-15*i,5,5,'#d38a28');
    save(0,-182+3*sin(t/389),.065*sin(t/361));
    for(const s of [-1,1]){
      save(60*s,-66,s*(.38+.1*sin(t/224+s)));
      oval(0,-48,32,78,'#fffbf3',edge,6);oval(0,-52,20,58,grad(-106,102,'#ffa0b6','#de6b83'));
      end();
      save(s*27,90,s*.25);
      box(-30,-22,59,44,12,grad(-22,45,'#fe917b','#b32c50'),ink,4);end();
    }
    oval(0,93,14,15,'#ffc561',edge,4);
    oval(0,0,101,88,fur,edge,5);
    for(const s of [-1,1]){
      const x=42*s;
      oval(64*s,28,24,12,'#fb90a2bc');
      path('M'+(x-11)+' -38 q11 -10 22 0',null,'#794764',5);
      if(t%3710<150||hop>.65)path('M'+(x-16)+' 5 q16 -21 32 0',null,edge,7);
      else{
        oval(x,1,18,24,'#fff',edge,3);oval(x-3*sin(t/500),0,15,21,grad(-20,42,'#201935','#432d61','#b07cd7'));
        oval(x-6,-8,6,7,'#fff');oval(x+6,5,3,3,'#fff')
      }
    }
    path('M-17 37 Q-9 46 0 34 Q10 46 17 37 M0 34 L0 23',null,edge,4);
    oval(0,22,10,7,'#e97389',edge,3);
    costume(hat);end()
  }
  const xs=[203,534,860];
  function frame(s,t,now,still){
    c.clearRect(0,0,1080,1410);c.lineCap=c.lineJoin='round';
    if(still)t=715;
    s.suspects.forEach((a,i)=>{
      const x=xs[i],win=s.closed&&s.answer===i+1;
      const last=s.latest?.choice===i+1?now-s.latest.at:9000;
      const hop=still?0:win?Math.abs(sin(t*.006))*.86:last<430?Math.sin(last/430*PI)*.69:0;
      save(x,1019);
      const beam=grad(-537,548,win?'#fff7a3dd':'#ffc76c42','#ffe19322',win?'#ffce55e6':'#ffd77132');
      path('M-26 -533 L26 -533 149 -6 Q0 57 -149 -6Z',beam);
      oval(0,-4,153,33,win?'#fff5a1':'#ffce6454');
      oval(2,6,127,18,'#38183170');
      if(s.closed&&!win){c.translate(0,5);c.scale(.92,.92)}
      const k=win?1.18:1.115;
      if(a.name==='Clover'){
        save(0,-37*hop,0,k);clover(t,hop,a.hat);end()
      }else cast.animal(a.name==='Mochi'?'cat':'duck',0,0,k,t,hop,false,false,()=>costume(a.hat));
      save(48,-77+sin(i+t*.004)*6-hop*36,-.19+.075*sin(t*.004+i),1.02);
      evidence(a.item,t);
      oval(-34,29,14,12,a.name==='Pip'?'#ffda46':'#ffefd6',dark,3);end();
      if(win&&!still)for(let j=0;j<17;j++){
        const angle=j*2.37+t*.00044;
        star(137*cos(angle),-178+205*sin(angle),9+6*sin(t*.008+j),'#ffeda4')
      }
      end()
    });
    if(!still){
      for(let j=0;j<39;j++){
        const x=540+457*sin(j*8.43+t*.00035);
        c.globalAlpha=.4+.33*sin(t*.002+j*3);
        oval(x,510+(j*59+t*.026)%510,2+j%3,2+j%3,'#ffea9f')
      }
      c.globalAlpha=1;
    }
  }
  return {frame}
}
