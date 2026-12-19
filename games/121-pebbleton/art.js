// Painted scenery under articulated canvas actors. Coordinates are in the
// 1080 x 1920 broadcast scene. Feet are the pivot for each pedestrian.
export function townArt(c){
 const {sin,cos,PI,max,min}=Math,TAU=PI*2;
 const navy='#172843',brown='#572b24',cream='#fff3cf',gold='#ffc447';
 const grad=(y,h,a,b,z)=>{
   const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);if(z)g.addColorStop(.56,z);g.addColorStop(1,b);return g
 };
 const paint=(fill,stroke,w=3)=>{
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke()}
 };
 function box(x,y,w,h,r,...p){c.beginPath();c.roundRect(x,y,w,h,r);paint(...p)}
 function oval(x,y,w,h,...p){c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);paint(...p)}
 function line(d,...p){
   const path=new Path2D(d);
   if(p[0]){c.fillStyle=p[0];c.fill(path)}
   if(p[1]){c.lineWidth=p[2]||3;c.strokeStyle=p[1];c.stroke(path)}
 }
 function pos(x,y,a=0,k=1){c.save();c.translate(x,y);c.rotate(a);c.scale(k,k)}
 function star(x,y,r,color=gold,outline='#9a5423'){
   c.beginPath();for(let i=0;i<10;i++){let a=i*PI/5-PI/2,f=i%2?r*.5:r;c.lineTo(x+cos(a)*f,y+sin(a)*f)}c.closePath();paint(color,outline,r*.09)
 }
 function words(text,x,y,size,fill,stroke,w=5,font='Lilita'){
   c.font=size+'px '+font;c.textAlign='center';c.textBaseline='middle';
   if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.strokeText(text,x,y)}
   c.fillStyle=fill;c.fillText(text,x,y)
 }
 function shade(hex,n){return '#'+[1,3,5].map(i=>max(0,min(255,parseInt(hex.slice(i,i+2),16)+n)).toString(16).padStart(2,'0')).join('')}
 function face(skin,hair,style,t,mood,blink,look,talk,officer,glasses){
   const edge=shade(skin,-83),dark=shade(hair,-44);
   const hairPaint=grad(-100,155,shade(hair,60),dark,hair);
   oval(0,-10,102,99,hairPaint,dark,5);
   for(const side of [-1,1]){
     const x=side*92;
     oval(x,16,20,23,skin,edge,3);oval(x,16,11,14,shade(skin,-30));
     if(officer)oval(x,38,9,10,gold,brown);
   }
   box(-94,-85,188,177,77,grad(-85,178,shade(skin,26),shade(skin,-19),skin),edge,4);
   const blush=c.createRadialGradient(-19,-17,46,0,10,96);
   blush.addColorStop(0,'#fff6d910');blush.addColorStop(.75,'#c5433010');blush.addColorStop(1,'#8f281d39');
   box(-92,-83,184,173,75,blush);
   oval(0,76,42,10,'#fff7dd33');
   const joy=mood==='celebrate', sad=mood==='jail'||mood==='sad';
   for(const side of [-1,1]){
     const x=side*41;
     pos(x,12,0);
     oval(side*19,30,18,9,'#ff556345');
     for(let i=0;i<3;i++)oval(side*(12+i*6),27+i%2*5,1.7,1.6,'#9b4b3655');
     pos(0,-33-talk*(side>0?6:2),side*(sad?.34:officer?-.15:0));
     line('M -15 0 Q 0 -8 15 -1',null,dark,6);c.restore();
     if(blink||joy){
       line('M-17 5 Q 0 -16 17 5',null,'#33232a',6);
     }else{
       oval(0,0,18,23,'#fffaf1','#683827',2);
       oval(look*6,1,13,19,grad(-17,38,'#231e2c',officer?'#23a6a0':'#985132'));
       oval(look*6,0,9,14,'#231e2c');oval(look*6-5,-8,5,5,'white');oval(look*6+4,6,2,2,'white');
       line('M-17 -8 Q -5 -32 17 -11',null,'#42202a',4);
       if(officer)line('M'+(side*14)+' -13 l'+(side*7)+' -4',null,'#2e202a',4);
       if(sad)oval(9,29+sin(t*.008)*3,4,9,'#91e8ff','#347894',1);
     }
     if(glasses){oval(0,4,31,29,'#cbf9ff15',navy,5);line('M-23 0 Q -16 -21 -4 -17',null,'#ffffff88',3)}
     c.restore()
   }
   if(glasses)line('M-10 11 Q0 6 10 11',null,navy,5);
   oval(0,34,8,5,'#a6553c66');oval(-1,31,5,3,'#fff6d290');
   if(talk>.1||joy){
     pos(0,54);c.scale(joy?1:.77+.21*sin(t*.017),.32+talk*.87+(joy?.39:0));
     line('M-22 -5 Q 0 -1 22 -5 Q17 21 0 21 Q-17 21 -22 -5Z','#54212a','#693024',3);
     oval(0,14,12,5,'#fb7983');line('M-18 -4 Q0 -1 18 -4 L15 2 Q0 6 -15 2Z','#fff');c.restore()
   }else line(sad?'M-17 60 Q0 44 17 60':'M-19 51 Q0 70 19 51',null,'#692d28',5);
   if(style===0||officer){
     line('M-94 6 Q-131 -110 -13 -108 Q114 -122 95 2 Q58 -9 51 -55 Q31 -25 -9 -30 L6 -53 Q-21 -20 -53 -23 L-36 -48 Q-78 -32 -94 6Z',hairPaint,dark,4);
     line('M-76 -39 Q-49 -70 -3 -60 M8 -67 Q46 -82 62 -58',null,'#fff4c744',6);
     line('M-81 -10 Q-68 -43 -31 -50 M59 -49 Q73 -18 89 -13',null,'#ffe48a57',3);
   }else if(style===1){
     for(let i=0;i<7;i++)oval(-89+i*29,-44-sin(i*PI/6)*36,28,30,hairPaint,dark,1.5)
   }else if(style===2){
     line('M-92 2 L-116 -51 L-95 -46 L-104 -98 L-60 -80 L-40 -119 L-14 -90 L44 -125 L39 -91 L94 -92 L106 -38 L93 5 L68 -33 L60 -53 L22 -35 L24 -58 L-43 -27 L-54 -57Z',hairPaint,dark,4);
   }else{
     line('M-97 7 L-104 -62 Q -74 -139 22 -111 Q115 -91 96 1 L74 -26 L55 -62 Q-27 -19 -74 -28Z',hairPaint,dark,4);
   }
 }
 function citizen(viewer,l,x,y,h,walk,mood,label,t,walking,talk,vip=false,close=false){
   const k=h/314,beat=sin(walk),bob=walking?Math.abs(beat)*10:2.5*sin(t/440+x);
   const jumping=mood==='celebrate'?Math.abs(sin(t/155))*31:0;
   pos(x,y,0,k);
   oval(2,1,97,19,'#65362845');
   const cloth=grad(-134,83,shade(l.outfit,47),shade(l.outfit,-62),l.outfit);
   for(const s of [-1,1]){
     pos(s*30,-71,walking?s*beat*.49:0);
     box(-20,0,40,58,13,grad(0,58,shade(l.pants,-55),'#213451'),navy,4);
     box(-25,42,53,27,13,grad(40,32,'#fff1ca','#b88259'),brown,4);
     box(-25,61,54,9,4,'#50322b');c.restore()
   }
   c.translate(0,-bob-jumping);
   box(-61,-149,122,98,30,cloth,shade(l.outfit,-85),5);
   box(-36,-74,72,10,5,'#fff3c577');
   line('M-25 -130 L0 -99 L25 -130Z','#fff8e8');
   if(l.trim===0){
     for(const d of [-1,1])box(d*33-7,-143,14,74,5,'#254167',navy,2);
     box(-48,-91,96,34,7,grad(-93,35,'#41839e','#27415a'),navy,3);
     for(const d of [-1,1])oval(d*33,-85,5,5,gold,brown,1);
   }else if(l.trim===1){
     box(-51,-89,102,12,4,'#fff5dc');
     oval(0,-95,19,19,'#ffe8a0',brown,3);star(0,-95,14,'#f77748');
   }else if(l.trim===2){
     pathScarf(l.outfit);
   }else{
     for(let i=0;i<3;i++)oval(0,-102+16*i,4,4,'#fff3ba',brown,1);
     box(16,-103,25,22,7,shade(l.outfit,-30),shade(l.outfit,-84),2)
   }
   for(const s of [-1,1]){
     pos(s*51,-127,s*(close&&s===1?-1.34+.42*sin(t*.006):mood==='celebrate'?-2.35:walking?.39*beat-.33:-.25));
     box(-18,-9,38,63,17,cloth,shade(l.outfit,-75),4);
     oval(0,56,18,19,l.skin,shade(l.skin,-72),4);c.restore();
   }
   const blink=(t+x*7)%3320<117;
   pos(0,-211+(talk?sin(t*.013)*2:0),sin(walk)*.042+(close?.055*sin(t*.004):0));
   face(l.skin,l.hair,l.hairStyle,t,mood,blink,1,talk?.34+.65*Math.abs(sin(t/83)):0,false,l.glasses);
   if(vip){
     pos(0,-103,0,1.48);
     crown(0,0,t);c.restore()
   }else if(l.hat===1||l.hat===2){
     box(-99,-129,198,64,36,cloth,shade(l.outfit,-85),4);
     box(-107,-85,l.hat===2?214:246,28,14,shade(l.outfit,25),shade(l.outfit,-85),4);
     if(l.hat===2)oval(-9,-135,22,21,cream,brown,3);
   }else if(l.hat===3){
     pos(-12,-88,-.1);box(-62,-73,124,82,17,grad(-71,83,'#5f5273','#251d37'),navy,5);
     box(-62,-23,124,24,4,cloth,navy,3);box(-91,-2,182,17,9,'#412a49',navy,5);
     star(35,-12,15);c.restore()
   }else if(l.hat===5){
     line('M-104 1 C-125 -149 108 -168 105 0',null,navy,17);
     line('M-104 1 C-125 -149 108 -168 105 0',null,shade(l.outfit,34),9);
     for(const side of [-1,1]){
       oval(99*side,7,22,40,cloth,navy,5);oval(101*side,8,11,22,'#fff1ce',navy,3)
     }
   }else if(l.hat===6){
     pos(-22,-102,-.22);
     oval(0,5,88,34,grad(-33,73,'#ff9359','#ae2751'),'#7e2641',4);
     box(-69,18,138,13,6,'#bf3652','#762040',3);
     box(-6,-36,13,19,5,'#c33147',brown,3);star(48,4,16);c.restore()
   }else if(l.hat===4){
     for(const side of [-1,1])oval(69+side*22,-74,25,23,'#ff5d68','#a02752',4);oval(69,-74,13,16,gold,brown,2)
   }
   c.restore();
   if(mood==='jail'){
     box(-127,-378,254,380,22,'#3a405131',navy,10);
     for(let dx=-110;dx<120;dx+=45)box(dx,-373,14,367,6,grad(-370,375,'#b9cfd6','#486075'),navy,3);
     box(-33,-146,66,57,11,gold,brown,5);oval(0,-118,9,13,brown)
   }
   c.restore();
   if(label){
     const name=String(viewer.name).slice(0,h>250?15:10);
     const size=h>250?34:25;
     c.font=size+'px Lilita';
     const w=c.measureText(name).width+84;
     const sx=max(w/2+12,min(1065-w/2,x));
     pos(sx,y-h*(vip||l.hat===3?1.2:1.12)-45-jumping*k);
     box(-w/2,-size*.76,w,size*1.52,26,'#102e47ed','#ffdc83',3);
     TikLive.drawAvatar(c,viewer,-w/2+27,0,20);
     words(name,20,2,size,cream);c.restore()
   }
 }
 function pathScarf(outfit){
   const wool=grad(-138,84,'#fff383','#ee6324');
   line('M-47 -129 L-12 -119 L-23 -59 L-37 -65 L-49 -58Z',wool,brown,3);
   box(-56,-132,112,27,13,wool,brown,3);box(-41,-83,19,6,3,'#fffbd0')
 }
 function officer(t,phase,o,coffee,speaking,stamp,storm){
   const tt=t*.001,slam=t-o.stampAt,hit=o.stampAt&&slam<510,consider=phase==='judge';
   const bounce=hit?sin(slam/74)*Math.exp(-slam/187)*19:0;
   const nod=sin(tt*2.6)*4+(speaking?sin(tt*13)*2.3:0);
   const goldPaint=grad(-7,30,'#fff2a4','#bc671e','#ffc23b');
   pos(720,1120,0,o.scale||1);
   oval(0,0,282,50,'#4929164d');
   pos(0,-109+nod+bounce);
   box(-122,-157,244,208,59,grad(-148,177,'#3b83a5','#112841','#204869'),navy,6);
   line('M-57 -143 L0 -32 L58 -143Z','#fff5cd',navy,3);
   line('M-21 -135 L-9 -99 L-15 -67 L0 -41 L16 -67 L8 -99 L22 -135Z','#d94437','#7e242e',3);
   for(const s of [-1,1]){
     pos(s*102,-123,s*.16);
     box(-34,-7,68,25,11,grad(0,17,'#fff48d','#d38222'),brown,3);c.restore()
   }
   pos(0,-245+nod,consider?-.11:phase==='read'?-.067:sin(tt*1.8)*.038,1.26);
   for(const s of [-1,1]){
     oval(s*88,20,33,75,grad(-60,134,'#bd5f31','#621e1f'),'#522228',4);
     oval(s*83,62+sin(tt*3+s)*4,37,34,'#963a23','#552124',4)
   }
   const expression=stamp&&!speaking&&['approved','visitor'].includes(o.mood)?'celebrate':'neutral';
   face('#ffbe8b','#93391d',0,t,expression,t%3090<130,phase==='idle'?sin(tt*.83)*.7:-1,
     speaking?.33+.62*Math.abs(sin(t/67)*cos(t/158)):0,true,false);
   pos(0,-72,consider?.075:0);
   line('M-103 10 L-134 -26 Q-158 -72 -54 -91 Q-5 -112 47 -93 Q151 -79 134 -27 L105 11Z',grad(-97,113,'#4695b3','#132a4d','#246089'),navy,5);
   line('M-123 -40 Q-75 -79 -6 -81 M79 -70 L108 -58',null,'#afffff6e',6);
   box(-110,-33,220,46,16,'#183450',navy,4);
   box(-109,-17,218,11,5,goldPaint,brown,2);
   line('M-110 4 Q0 -11 110 4 Q73 41 5 29 Q-86 34 -110 4Z',grad(0,33,'#284c6b','#0b1a34'),navy,4);
   line('M-87 14 Q-12 31 80 15',null,'#ffdc66',3);
   line('M-31 -59 L0 -70 L31 -59 L26 -30 Q21 -9 0 -2 Q-25 -12 -31 -37Z',grad(-68,65,'#fff39c','#e89217'),brown,3);
   star(0,-39,19,'#1d4964','#fff7b0');c.restore();c.restore();
   if(t%4970<520){
     const f=(t%4970)/520;
     pos(18+f*36,-397+nod*2,.4+f*2,sin(f*PI));
     line('M-22 0 L-5 -5 0 -31 5 -5 22 0 5 5 0 31 -5 5Z','#fffde4');c.restore()
   }
   // Brass bell and hand on the desk.
   pos(102,-82,.17);box(-28,0,68,87,31,'#245575',navy,6);
   oval(3,74,38,26,'#fff0d7',brown,4);c.restore();
   c.restore();
   const lift=consider||phase==='decision'?57+9*sin(t/167):hit?max(0,bounce):14+5*sin(t/315);
   pos(-118,-208);
   line('M18 -31 Q-28 -19 -57 '+(-lift)+' L-29 '+(32-lift)+' Q31 19 44 -10Z','#295c84',navy,5);
   c.restore();
   pos(0,bounce*.23);
   box(-247,-138,494,144,18,grad(-138,144,'#9f5125','#571e16','#b86532'),'#482329',8);
   for(let i=-2;i<=2;i++)box(i*89-42,-109,84,92,7,grad(-108,92,'#db8842','#8e371d'),'#6e311d',3);
   for(const s of [-1,1]){
     pos(s*211,-61);
     line('M-9 -34 Q2 -18 -8 4 T-5 37 M6 -32 Q20 -10 10 16 L13 33',null,'#7d361b70',3);
     for(const y of [-31,29]){
       oval(1,y+2,8,8,'#763221');oval(1,y,7,7,grad(y-7,14,'#fff4ae','#d48224'),brown,2)
     }
     c.restore()
   }
   box(-274,-167,548,54,15,grad(-167,54,'#ffd07b','#97411d','#da762d'),brown,6);
   box(-267,-163,534,13,6,'#ffdfa1');
   box(-182,-99,364,86,18,grad(-99,80,'#fff09a','#b96218','#e9a538'),brown,6);
   box(-174,-90,348,66,13,grad(-89,60,'#2c6878','#12354a'),brown,3);
   for(const s of [-1,1])star(s*140,-58,15,'#ffe08b');
   words('TOWN HALL',0,-55,41,'#ffebaf','#122b3a',4);
   pos(-105,-166,-.045);
   for(let i=0;i<(storm?12:3);i++)box(-95+sin(i)*7,-i*7,190,13,4,i%2?'#f0c87e':'#fff9dd','#986542',2);
   c.restore();
   // Stamp rises before the decision and snaps to the paper on impact.
   pos(-137,-188-lift,-lift*.002);
   box(-61,-24,122,30,8,'#802e2a','#421e20',5);
   box(-52,-32,104,20,9,grad(-34,25,'#ffbd63','#b65522'),brown,3);
   box(-20,-92,40,66,22,'#c73825',brown,5);
   oval(0,-95,37,31,grad(-123,53,'#ff7956','#971d21'),brown,5);oval(-11,-109,13,6,'#ffcc8c');
   box(-66,-74,77,45,23,'#fff2d6',brown,4);oval(-5,-69,20,12,cream,brown,3);
   line('M-48 -57 L-18 -58 M-47 -46 L-26 -47',null,'#c79570',3);c.restore();
   // Spring-loaded desk bell. Its clapper recoils with the stamp.
   pos(67,-164);
   oval(0,0,54,9,'#76351880');
   box(-49,-17,98,18,8,grad(-17,18,'#82452a','#37152b','#b36230'),brown,4);
   pos(0,-13,hit?bounce*.026:0);
   box(-4,-52,8,22,3,'#9d531c',brown,3);
   oval(0,-54+max(0,bounce*.65),13,6,grad(-60,12,'#fff4b9','#cb731a'),brown,3);
   line('M-42 -3 Q-37 -43 0 -43 Q37 -43 42 -3 Z',grad(-42,43,'#ffeca0','#c66715','#ffba1b'),brown,4);
   line('M-25 -21 Q-21 -29 -11 -32',null,'#fffbd4',7);
   box(-45,-9,90,10,4,'#ffda63',brown,3);
   star(15,-25,4+max(0,sin(tt*3))**13*8,'#fffbd4');
   if(hit)for(const s of [-1,1]){
     c.globalAlpha=max(0,1-slam/510);
     pos(s*(48+slam/36),-34,s*.3);
     line('M0 -8 L0 6 M'+s*10+' -12 v21',null,'#fff5af',5);c.restore()
   }
   c.restore();c.restore();
   pos(176,-164);
   oval(2,-3,58,11,'#733019');
   oval(40,-34,23,23,null,brown,19);oval(40,-34,23,23,null,'#fff4c7',10);
   box(-43,-68,84,67,21,grad(-71,72,cream,'#e6ba82'),brown,5);
   line('M-39 -48 Q0 -38 38 -48 M-33 -13 Q0 -6 31 -13',null,'#b16832',3);
   oval(-1,-65,41,10,'#6e3827',cream,6);
   oval(-1,-31,18,18,'#164058','#ffbc35',3);star(-1,-31,13,'#ffce54');
   line('M-30 -63 q8 -4 20 -3',null,'#ffc67c',3);
   for(let i=0;i<3;i++){const u=(t/1800+i*.33)%1;c.globalAlpha=(1-u)*.8;
     const x=sin(tt*4+i)*9+i*13-15;
     line('M'+x+' '+(-72-u*68)+' q15 -12 0 -27 t3 -32',null,coffee?'#fff5af':'#fff',6)}
   c.restore();
   if(stamp&&hit){pos(-120,-211-slam*.12,0,1+slam/380);c.globalAlpha=max(0,1-slam/500);oval(0,15,70,19,null,'#fff69c',6);c.restore()}
   c.restore();c.restore();
 }
 function town(t,mode,phase,storm,coffee,entering){
   c.clearRect(0,0,1080,1920);c.lineCap='round';c.lineJoin='round';
   for(let i=0;i<31;i++){
     const y=(t*(.019+.004*(i%5))+109*i)%1460;
     const x=(i*313+45*sin(i+t/921)+1200)%1120-20;
     pos(x,y,t/780+i);oval(0,0,3+3*sin(i+t/500),7,i%3?'#ffec9888':'#ffafbfbb');c.restore()
   }
   // Gate arms swing outward for new citizens.
   const open=(phase==='exit'&&entering)||mode==='open';
   arm+=((open?1:0)-arm)*.085;
   for(let s of [-1,1]){
     pos(540+s*113,911);
     box(-9,-101,18,109,8,grad(-101,100,'#fedd62','#9b4a1a'),brown,4);
     oval(0,-105,16,16,'#ffde70',brown,3);
     pos(0,-73,s*arm*1.44);
     c.scale(-s,1);box(0,-10,114,20,5,'#fff3cd',brown,3);
     for(let j=0;j<4;j++)line('M'+(j*25+6)+' -9 l13 0 l-6 18 l-13 0Z','#d94338');
     oval(5,0,8,8,'#db872f',brown,3);c.restore();c.restore()
   }
   if(coffee){c.fillStyle='#ffc13118';c.fillRect(0,0,1080,1920)}
   if(storm)for(let i=0;i<24;i++){
     const y=(t*.42+i*103)%1200,x=540+sin(t/450+i*1.6)*510;
     pos(x,y,t/385+i);box(-24,-34,48,68,3,cream,brown,2);
     for(let j=0;j<4;j++)box(-16,-20+j*9,30,3,1,'#aa784a');c.restore()
   }
 }
 function crown(x,y,t){
   pos(x,y-9+4*sin(t/185),-.09);
   line('M-43 20 L-52 -18 L-24 1 L0 -30 L25 1 L52 -18 L43 20Z',grad(-30,54,'#fff9a1','#da741e','#ffc338'),brown,4);
   for(const d of [-1,0,1])oval(d*50,d?-16:-30,7,7,'#fff1a6',brown,3);
   oval(0,3,7,10,'#f3423d',cream,3);c.restore()
 }
 let arm=0;
 function timer(x,y,s){
   pos(x,y);box(-40,-19,80,38,18,s>5?'#12515b':'#aa3629',cream,3);
   words(max(0,s)+'s',0,1,26,'#fff5a3');c.restore();
 }
 function shoulder(x,y,t,uniform,l,vip=false){
   pos(x,y+5*sin(t*.002),uniform?-.08:.08,1.53);
   oval(0,-28,147,125,grad(-146,146,uniform?'#295077':l.outfit,'#181b36'),navy,6);
   const locks=uniform?'#912f20':l.hair;
   oval(0,-191,137,147,grad(-322,237,shade(locks,21),shade(locks,-57),locks),shade(locks,-64),5);
   if(uniform){
     oval(-102,-121,39,73,'#872919','#582410',4);
     oval(0,-297,169,82,grad(-372,145,'#368eb5','#14264a'),navy,6);
     box(-144,-287,288,60,23,navy);box(-140,-262,280,11,6,'#e19636');
     oval(-135,-272,13,13,gold,brown,3);
   }else{
     for(let i=0;i<4;i++)oval(88-i*52,-268,52,61,grad(-326,123,shade(locks,14),locks));
     oval(129,-164,19,26,l.skin,shade(l.skin,-50),4);
   }
   for(let i=0;i<4;i++){
     const x=(uniform?-1:1)*(61+i*14);
     pos(x,-188,uniform?.28:-.28);
     line('M-8 -49 Q12 -9 2 38',null,i%2?'#ffda8440':'#37131b42',i%2?4:7);c.restore();
   }
   if(uniform){
     line('M-142 -329 Q-100 -374 -26 -362',null,'#9de7ff6b',6);
     for(let i=0;i<5;i++)oval(-116+i*18,-300,5,4,'#163052');
     line('M-117 -263 L-30 -263',null,'#ffe388',5);
     box(-104,-81,114,25,12,grad(-81,25,'#fff49e','#ba6317'),brown,4);
   }else if(vip){
     pos(0,-321,.09,2.65);crown(0,0,t);c.restore()
   }else if(l.hat===1||l.hat===2){
     box(-137,-351,274,103,52,grad(-354,125,shade(l.outfit,46),l.outfit),navy,6);
     box(-141,-279,282,37,15,l.outfit,navy,4);
     for(let i=0;i<10;i++)box(4+i*12,-267,6,13,3,'#fff4ba3b');
   }else if(l.hat===3){
     box(-106,-410,212,134,21,'#272241',navy,4);
     box(-111,-302,222,31,9,l.outfit,navy,5);
     box(-135,-279,270,29,16,'#48314d',navy,4);
   }
   oval(0,-189,137,147,'#210e391c');c.restore();
 }
 // Small background actors share a bounded set of baked gait poses. Only the
 // main two speakers need every eyelid, finger and accessory drawn each frame.
 const extras=new Map();
 function extra(actor,y,t,walk){
   const pose=walk?Math.round((sin(actor.walk)+1)*2):5;
   const key=JSON.stringify(actor.look)+'/'+pose;
   let sprite=extras.get(key);
   if(!sprite){
     if(extras.size>=88)extras.delete(extras.keys().next().value);
     sprite=document.createElement('canvas');sprite.width=180;sprite.height=252;
     const brush=sprite.getContext('2d',{willReadFrequently:true});
     brush.lineCap=brush.lineJoin='round';
     townArt(brush).citizen(actor.viewer,actor.look,90,232,180,
       walk?Math.asin(pose/2-1):0,'neutral','',860,walk);
     extras.set(key,sprite);
   }
   const h=actor.h,bob=walk?Math.abs(sin(actor.walk))*4:sin(t/455+actor.x*.85);
   c.drawImage(sprite,actor.x-h/2,y-h*232/180-bob,h,h*1.4);
 }
 return {town,citizen,officer,crown,timer,shoulder,extra};
}
