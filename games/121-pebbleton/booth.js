import {locationAt,stepOf,pads} from './market.js';
export function drawSpeaker(actor,t,fixed){
 const c=document.getElementById('actorFace').getContext('2d'),ink='#272442',pip=actor==='Pip',robot=actor==='Bolt';
 const path=(f,s=ink,w=4)=>{c.fillStyle=f;c.fill();if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke()}};
 function oval(x,y,rx,ry,...args){c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*Math.PI);path(...args)}
 function box(x,y,w,h,r,...args){c.beginPath();c.roundRect(x,y,w,h,r);path(...args)}
 c.clearRect(0,0,138,132);
 oval(69,71,58,57,'#fff6d4','#b2602b',5);
 const talk=fixed?3:4+4*Math.sin(t/59);
 if(robot){
   box(64,10,10,38,5,'#ffd74c');oval(69,13,11,11,'#ff8b52');
   box(9,54,120,34,12,'#ffcb50');box(17,30,104,85,32,'#66d6ef');box(26,44,86,57,24,ink);
   for(const x of [48,90])oval(x,64,7,11,'#aaffee',null);
   for(let i=-2;i<=2;i++){const h=4+talk+4*Math.cos(i*2);box(67+i*8,86-h/2,5,h,3,'#ffcb50',null)}
   return;
 }
 const face=pip?'#ffda49':'#ff9a56';
 if(!pip)for(const x of [37,101]){
   oval(x,40,19,31,face);oval(x,40,10,24,'#fb8392',null)
 }
 oval(69,71,50,46,face);
 if(!pip)oval(69,93,37,19,'#ffefd9',null);
 else {oval(59,25,9,13,face);oval(76,21,9,12,face)}
 for(const x of [47,91]){
   oval(x,66,11,15,'white');oval(x,68,9,12,ink,null);oval(x+3,63,4,4,'white',null);
   oval(x+(x<69?-9:9),84,9,5,'#fc8c80',null)
 }
 oval(69,90,pip?26:10,6+talk,pip?'#ff8d2c':'#ab3252',ink,3);
 if(pip)oval(69,84,25,6,'#ffc84b','#903821',3);
 else oval(69,78,6,4,'#fe9ca2',ink,2);
}
export function booth(solo,emit){
 const el=id=>document.getElementById(id),host=el('stall'),paper=el('marketArt'),c=paper.getContext('2d');
 const {PI,sin,cos}=Math,ink='#492137',shell='#ffe4a0';
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const colors=[['#ff9065','#bb183b'],['#6dceff','#1750ab'],['#9bef92','#0c795b']];
 const gradient=(y,h,...stops)=>{
   const grad=c.createLinearGradient(0,y,0,y+h);
   stops.forEach((v,i)=>grad.addColorStop(i/(stops.length-1),v));return grad
 };
 function paint(f,s,w){
   if(f){c.fillStyle=f;c.fill()}
   if(s){c.strokeStyle=s;c.lineWidth=w||5;c.stroke()}
 }
 function oval(x,y,w,h,...fill){c.beginPath();c.ellipse(x,y,w,h,0,0,2*PI);paint(...fill)}
 function box(x,y,w,h,r,...p){c.beginPath();c.roundRect(x,y,w,h,r);paint(...p)}
 function stroke(d,...p){const path=new Path2D(d);if(p[0]){c.fillStyle=p[0];c.fill(path)}if(p[1]){c.strokeStyle=p[1];c.lineWidth=p[2]||5;c.stroke(path)}}
 function pos(x,y,a=0,k=1){c.save();c.translate(x,y);c.rotate(a);c.scale(k,k)}
 const pop=()=>c.restore();
 function txt(s,x,y,size,color=shell,edge=ink,w=6){
   c.font=size+'px Lilita, sans-serif';c.textAlign='center';c.textBaseline='middle';
   if(edge){c.lineWidth=w;c.strokeStyle=edge;c.strokeText(s,x,y)}
   c.fillStyle=color;c.fillText(s,x,y)
 }
 function star(x,y,r,angle=0){
   pos(x,y,angle,r/60);c.beginPath();
   for(let i=0;i<10;i++){
     const a=i*PI/5-PI/2,l=i%2?34:61;
     c.lineTo(cos(a)*l,sin(a)*l)
   }
   c.closePath();paint(gradient(-55,105,'#ffffc1','#ffcd21','#f4840b'),'#743926',6);
   for(const i of [-1,1])oval(i*13,-2,4,7,ink);
   stroke('M-7 9q7 11 14 0',null,ink,4);pop()
 }
 function cup(id,x,y,t,lift,tilt,shine){
   pos(x,y-lift,tilt);
   oval(0,-158,22,18,gradient(-175,37,'#fff79b','#ffae20','#bf531f'),ink);
   stroke('M-65 -132 Q-61 -158 0 -158 Q61 -158 65 -132 L97 -7 Q0 29 -97 -7Z',gradient(-156,165,'#d09aff','#8d51d2','#4b2788'),ink,7);
   stroke('M-58 -136 Q0 -111 58 -136 M-77 -33 Q0 -10 77 -33',null,'#ffe598',7);
   stroke('M-50 -117L-63 -49',null,'#e6c6ff',14);
   stroke('M30 -118L50 -44',null,'#58278270',19);
   for(let i=0;i<5;i++)oval(-58+i*29,-49-10*Math.abs(i-2),4,4,shell);
   oval(0,-82,29,31,'#623387','#ffdc78',4);
   txt('?',0,-79,51,'#fff1a3',ink,4);
   oval(0,-2,102,22,gradient(-17,40,'#fff68b','#e49232'),ink,6);
   oval(0,-8,96,13,'#573484','#fff098',4);
   if(lift>16)oval(0,2,91,12,'#2b174d');
   if(shine)txt('✦',55+4*sin(t/200),-127,39,'#ffffe8',null);pop()
 }
 function cups(g,t,still){
   const phase=stepOf(g,t),{order,pair,u}=locationAt(g,t);
   const eased=still?Number(u>.5):.5-.5*cos(PI*u);
   const x=i=>i*288+162;
   for(let i=0;i<3;i++){
     oval(x(i),438,134,42,'#34153177');
     oval(x(i),425,132,40,gradient(387,78,...colors[i]),ink,6);
     oval(x(i),416,121,31,null,'#fff1c2',4);
   }
   const items=order.map((id,at)=>{
     const swap=pair?.includes(at),over=pair?.[0]===at;
     const dx=swap?(pair[over?1:0]-at)*eased:0;
     const dy=swap&&!still?(over?-103:50)*sin(PI*u):0;
     const hint=phase==='show'||phase==='result';
     const lift=hint?(still?125:Math.min(1,Math.max(0,(phase==='show'?g.open-t-5200:t-(g.end-5200))/380))*132):0;
     return {id,x:x(at+dx),y:405+dy,lift:lift*(phase==='show'||id===g.origin?1:0),angle:dy*.001}
   });
   for(const it of items.sort((a,b)=>a.y-b.y)){
     if(it.id===g.origin&&it.lift>0)star(it.x,363,61,still?0:.14*sin(t/210));
     cup(it.id,it.x,it.y,t,it.lift,it.angle,phase==='result'&&it.id===g.origin)
   }
   if(still&&pair)txt('Swap '+pads[pair[0]]+' + '+pads[pair[1]],450,153,34);
 }
 function berry(x,y,rot,k=1){
   pos(x,y,rot,k);
   stroke('M0 37Q-65 -25 -16 -29Q-5 -33 0 -28Q60 -43 17 24Q7 39 0 37',gradient(-30,70,'#ff9874','#ed264a','#a11137'),'#7d1632',4);
   for(let i=-1;i<=1;i++)for(let j=0;j<2;j++)oval(i*(15-5*j),j*16-12,2,4,'#fff1a8');
   stroke('M0 -17L-27 -32L-7 -31L2 -45L8 -32L25 -36Z','#7dc040','#33562f',3);pop()
 }
 function bar(x,y,rot){
   pos(x,y,rot);
   box(-30,-36,60,73,7,'#7d351f',ink,4);
   for(let i=0;i<2;i++)for(let j=0;j<3;j++)box(-25+26*i,-30+j*21,23,19,4,gradient(-30+j*21,20,'#e09b5e','#854223'),'#52202b',2);
   pop()
 }
 function bake(g,t,still){
   const cake=g.closed&&g.bowl===6,tt=still?0:t*.005;
   const mix=g.bowl/6,wiggle=still?0:Math.max(0,1-(t-g.lastAt)/500);
   oval(450,446,292,34,'#44152866');
   for(const i of [-1,1]){
     pos(450+308*i,303,0,.98);
     oval(0,124,85,23,'#6f272751');
     box(-55,-24,110,148,20,gradient(-40,163,'#fff8cf',i<0?'#ec5271':'#895035'),ink);
     box(-60,-38,120,31,10,gradient(-35,32,'#ffdf8d','#c2712b'),ink);
     box(-48,12,96,86,15,'#fff2c7',ink,4);
     if(i<0)berry(0,56,-.16);else bar(0,55,.2);
     for(let j=0;j<5;j++)oval(-39+j*20,-23,3,9,'#9e5629');
     pop()
   }
   pos(450,417,wiggle*.046*sin(tt*6),1+wiggle*.045);
   if(cake){
     oval(0,0,242,35,'#fffbed',ink);
     for(let i=0;i<2;i++){
       pos(0,-i*111,0,1-.23*i);
       box(-196,-148,392,140,32,gradient(-139,139,'#ffefd0','#d68133','#a24118'),ink,6);
       box(-196,-86,392,22,8,'#fff3d8','#a95923',3);
       const icing=g.flavor==='Chocolate'?'#aa542f':g.flavor==='Berry'?'#ff7397':i?'#864125':'#fe83aa';
       box(-198,-157,396,45,22,icing,ink);
       for(let j=-6;j<=6;j++)oval(29*j,-121,17,20+9*cos(j*4),icing);
       oval(0,-153,197,31,'#fff1cc',ink);
       for(let j=-2;j<=2;j++)if(g.flavor==='Berry'||(g.flavor==='Swirl'&&j%2))berry(j*63,-174+cos(j)*6,j/7,.86);else bar(j*63,-174+cos(j)*6,j/7);
       pop()
     }
     star(0,-322,38,.1*sin(tt))
   }else{
     pos(62*sin(tt),-163,-.35+.44*sin(tt));
     box(-13,-170,26,223,11,gradient(-167,200,'#ffefac','#a65830'),ink);
     oval(0,-151,5,8,ink);
     for(let i=0;i<3;i++)oval(0,54,16+13*i,69,null,'#fff9ce',6);pop();
     oval(0,-163,206,61,'#3f869e',ink,7);
     oval(0,-155-22*mix,195,35+20*mix,'#ffc359','#fff396',5);
     oval(0,-158-21*mix,105+10*cos(tt),22,null,'#f29231',8);
     stroke('M-204 -164Q0 -87 204 -164 Q185 28 0 6Q-184 28 -204 -164',gradient(-154,170,'#7eeddf','#16acae','#11728a'),ink,8);
     stroke('M-171 -115Q-156 -67 -125 -57',null,'#bdfff1',12);
     for(let x of [-1,1]){
       oval(x*64,-67,13,21,ink);oval(x*64-4,-75,4,6,'white');oval(x*100,-45,18,10,'#ff9e96')
     }
     stroke(g.closed?'M-27 -38Q0 -71 27 -38':'M-27 -59Q0 -19 27 -59',null,ink,7);
     for(let k=0;k<6;k++){
       const a=(tt/5+k*.35)%1;
       if(!still&&k<g.bowl)oval(Math.sin(k*8)*150,-192-90*Math.sin(a*PI),8,13,'#ffd663',ink,2);
     }
   }
   pop()
 }
 const buttons=[...host.querySelectorAll('button')];
 buttons.forEach(btn=>btn.onclick=()=>{if(solo)emit(btn.dataset.word)});
 let prev=-100;
 function draw(g,t,steady){
   if(!g){host.hidden=true;return}
   host.hidden=false;
   if(t-prev<32&&t>=prev)return;
   prev=t;
   const phase=stepOf(g,t),cupsGame=g.game==='CUPS',still=steady||reduced.matches;
   const sec=Math.ceil(Math.max(0,g.end-t)/1000);
   const title=cupsGame?'STAR SHUFFLE':'CAKE CLUB';
   const sub=phase==='show'?'Watch the star!':phase==='shuffle'?'Keep your eyes on the cup…':
     phase==='pick'?'Which color is under the star?':phase==='mix'?(g.bowl===6?'Ready! Pick the frosting.':'Mix the batter  ·  '+g.bowl+' / 6'):
     cupsGame?(pads[g.answer]+'  ·  '+(g.winners?g.winners+' correct!':'The star got away!')):
       (g.bowl===6?g.flavor+' cake!':'Cake soup! Try again.');
   const write=(id,s)=>{if(el(id).textContent!==s)el(id).textContent=s};
   write('marketTitle',title);write('marketTask',sub);
   write('marketTime',phase==='show'||phase==='shuffle'?'LOOK':sec+'s');
   c.clearRect(0,0,900,520);c.lineCap=c.lineJoin='round';
   if(cupsGame)cups(g,t,still);else bake(g,t,still);
   if(g.closed&&g.winners&&!still)for(let i=0;i<44;i++){
     pos((i*433+t*.02)%900,(i*213+t*.18)%520,t*.005+i);
     box(-5,-10,10,20,2,['#ffc747','#fff8d6','#7ee8db','#ed6584'][i%4]);pop()
   }
   const words=cupsGame?pads:['BERRY','STIR','CHOCO'];
   buttons.forEach((b,i)=>{
     const word=words[i],value=cupsGame?g.counts[i]:i===1?g.bowl:g.counts[i/2];
     b.dataset.word=word;
     const label=word+(word==='STIR'?' '+value+'/6':'  '+value);
     if(b.textContent!==label)b.textContent=label;
     b.disabled=!solo||g.closed||t<g.open||word==='STIR'&&g.bowl>=6;
     b.classList.toggle('picked',cupsGame&&g.closed&&i===g.answer);
   });
 }
 return {draw};
}
