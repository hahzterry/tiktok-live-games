// Two articulated candidates. One drawing rig is used at the desk and on the ballot.
export function campaignArt(c){
  const {sin,cos,PI,max,min}=Math,turn=2*PI;
  const ink='#422433',honey='#a44b15',cream='#fff6d6';
  function g(y,h,...colors){
    const paint=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>paint.addColorStop(i/(colors.length-1),v));return paint
  }
  function light(x,y,r,a,b,z){
    const paint=c.createRadialGradient(x,y,2,x,y,r);
    paint.addColorStop(0,a);paint.addColorStop(.68,b);paint.addColorStop(1,z);return paint
  }
  function fill(f,s,w=4){
    if(f){c.fillStyle=f;c.fill()}
    if(s){c.lineWidth=w;c.strokeStyle=s;c.stroke()}
  }
  function oval(x,y,w,h,...colors){
    c.beginPath();c.ellipse(x,y,w,h,0,0,turn);fill(...colors)
  }
  function path(d,f,s,w=4){
    const p=new Path2D(d);
    if(f){c.fillStyle=f;c.fill(p)}
    if(s){c.lineWidth=w;c.strokeStyle=s;c.stroke(p)}
  }
  function part(x,y,a=0,k=1){c.save();c.translate(x,y);c.rotate(a);c.scale(k,k)}
  const end=()=>c.restore();
  function star(x,y,r,f,s){
    c.beginPath();for(let i=0;i<10;i++){
      const a=i*PI/5-PI/2,r1=i%2?r*.5:r;
      c.lineTo(x+r1*cos(a),y+r1*sin(a))
    }c.closePath();fill(f,s,r*.12)
  }
  function crown(y,t){
    part(7,y+3*sin(t*4),.12);
    path('M-54 -32 L-24 -9 0 -49 25 -10 53 -34 43 11 Q0 24 -44 11Z',g(-45,69,'#fff4a3','#ffcf26','#e87b00'),honey,5);
    path('M-44 7 Q0 18 43 6',null,'#fff38b',6);
    for(const x of [-52,0,52])oval(x,x?-33:-49,7,7,'#fff480',honey,3);
    star(0,-9,17,'#e6394c',cream);end()
  }
  function eye(side,t,blink,happy,cat){
    part(side*41,-2,side*-.07);
    if(blink||happy){path('M-17 6 Q-1 -15 17 6',null,ink,7);end();return}
    oval(0,1,18,24,'#fff5dc','#5e2a24',3);
    part(sin(t*2)*3.5+1,0);
    oval(0,0,15,21,g(-16,40,'#131726','#20243c',cat?'#3bc4a9':'#ce8240'));
    oval(0,-2,11,16,'#17182b');
    oval(-5,-9,6.5,6.5,'white');oval(6,4,3,3,'white');end();
    path('M-14 -31 Q-2 -39 10 -34',null,cat?'#64283e':'#b76821',4);
    end()
  }
  function animal(which,x,y,k,t,cheer=0,won=false,portrait=false,hat=null){
    const cat=which==='cat', a=cat?1:-1;
    const phase=t*.001+(cat?1.27:0),bounce=max(0,cheer);
    const hop=portrait?0:36*bounce, bob=3.6*sin(phase*3.2);
    const edge=cat?'#422238':'#a04815',fur=cat?'#e77733':'#ffbf21';
    const body=light(-22,-117,127,cat?'#ffc470':'#fff899',fur,cat?'#9e3831':'#f27912');
    const scarf=cat?'#8443bc':'#047981',scarfLite=cat?'#c58aff':'#65f6d7';
    part(x,y,0,k);c.lineJoin='round';c.lineCap='round';
    if(!portrait){
      oval(5,2,106-hop*.35,20,'#67330f36');oval(0,-1,84,12,'#562b144a');
    }
    c.translate(0,-hop);
    if(!portrait){
      if(cat){
        part(52,-82,.32*sin(phase*2)-.4);
        path('M0 40 Q61 28 60 -13 T34 -82',null,edge,34);
        path('M0 40 Q61 28 60 -13 T34 -82',null,fur,25);
        path('M53 -40 Q49 -71 34 -82',null,'#ffefd3',24);end()
      }
      for(const s of [-1,1]){
        part(s*34,-12,s*(.06+bounce*.33));
        oval(0,0,33,16,cat?cream:'#ff8531',edge,4);
        if(cat)path('M-9 9 l2 -8 M7 10 l-1 -9',null,'#ba7457',2);
        end()
      }
      c.translate(0,bob);
      oval(0,-93,80,79,body,edge,5);
      oval(1,-81,54,59,cat?'#fff1d1':'#ffe987');
      for(const s of [-1,1]){
        const outer=s===a, wave=sin(phase*4.2);
        part(s*68,-120,-s*(.14+(outer?.32+.19*wave:0)+bounce*1.72));
        if(cat){
          oval(0,35,20,42,fur,edge,4);
          oval(0,63,21,20,cream,edge,4);
          if(bounce>.05){oval(0,61,9,7,'#f6998d');for(let i=-1;i<=1;i++)oval(9*i,72-Math.abs(i)*3,3,3,'#f6998d')}
        }else{
          path('M-9 -1 Q-34 33 -18 70 Q-9 78 -5 66 Q8 85 14 62 Q29 65 26 36 Q26 1 -9 -1Z',body,edge);
          path('M-10 15 Q-19 34 -10 49',null,'#fff9ae',4)
        }
        end()
      }
      // Campaign sash, enamel star and ribbon.
      path('M-65 -109 Q-5 -55 43 -33 L62 -57 Q-4 -92 -40 -136Z',g(-128,101,scarfLite,scarf),ink,3);
      path('M-53 -110 Q-6 -70 46 -44',null,'#ffffff9c',3);
      part(21,-76,-.1);
      oval(0,0,22,22,'#f99715',honey,4);oval(0,-2,19,19,'#ffdf5d',cream,3);star(0,-2,13,scarf,ink);end();
    }
    part(0,-187+(portrait?0:bob),.058*sin(phase*2.4)-a*bounce*.10);
    if(cat){
      for(const s of [-1,1]){
        part(s*62,-57,s*(.13+max(0,sin(phase*4+s)-.88)*1.4));
        path('M-39 12 Q-36 -37 -13 -71 Q-4 -85 10 -68 Q32 -44 39 13Z',g(-70,90,'#ffa54d','#f47a40'),edge,5);
        path('M-25 2 Q-19 -33 -7 -51 Q3 -60 23 -2Z','#f68a88','#a6444b',3);end()
      }
    }else{
      path('M-29 -79 Q-47 -110 -31 -113 Q-17 -114 0 -96 Q-10 -130 8 -121 Q25 -108 26 -73Z','#ffcf31',edge,5)
    }
    const head=light(-27,-54,146,cat?'#ffce71':'#fffdb1',cat?'#ff943f':'#ffdb3b',cat?'#db5531':'#ffa115');
    c.beginPath();c.roundRect(-103,-91,206,179,[95,95,79,79]);fill(head,edge,5);
    path('M-90 -35 Q-68 -80 -24 -79',null,'#fff8c499',7);
    if(cat){
      for(const s of [-1,1]){
        part(s*87,-17,s*.09);c.scale(s,1);
        path('M9 -12 Q-25 -11 -30 -21 Q-6 -37 4 -29Z M12 3 Q-17 3 -19 14 Q1 21 11 16Z','#bd4f2e');end()
      }
      path('M-89 34 Q-77 23 -52 30 Q-23 36 0 10 Q24 36 52 30 Q77 23 89 34 Q77 87 0 86 Q-77 87 -89 34Z',g(16,74,'#fff9dd','#ffd0a6'));
      for(const s of [-1,0,1]){part(23*s,-83+4*Math.abs(s),s*.15);path('M-9 0 Q0 55 10 1Z','#be532b');end()}
    }
    const blink=phase%3.87<.125;
    for(const s of [-1,1]){
      oval(62*s,27,21,10,'#ff576068');
      oval(54*s,26,3,2,'#fff7cdaa');oval(63*s,24,3,2,'#fff7cdaa');
      eye(s,phase,blink,bounce>.5,cat);
      if(cat){part(74*s,26);c.scale(s,1);path('M0 6 L43 3 M3 17 L38 29',null,edge,3);end()}
    }
    if(cat){
      if(bounce>.27)oval(0,47,11,13,'#e0565d',ink,4);
      path('M-23 32 Q-14 49 0 32 Q14 49 23 32 M0 31 L0 22',null,ink,4);
      path('M-10 18 Q0 12 10 18 Q11 24 0 27 Q-11 24 -10 18Z','#e45f66',ink,3)
    }else{
      part(0,27);
      oval(0,12,30,13+11*bounce,'#ff8f21','#9a3714',4);
      if(bounce>.1)oval(0,13,26,12*bounce,'#8f3223');
      path('M-39 4 Q-30 6 -22 -6 Q-19 -13 0 -13 Q19 -13 22 -6 Q30 6 39 4 Q48 18 0 18 Q-48 18 -39 4Z',g(-13,31,'#ffbd36','#ff7a11'),'#9a3714');
      for(const s of [-1,1])oval(s*10,-4,3,2,'#a64a18');end()
    }
    if(won)crown(cat?-87:-103,phase);
    if(hat)hat();
    end();end();
  }
  function booth(f,t,now,strength){
    if(strength<=0)return;
    c.save();c.globalAlpha=strength;
    const cheer=(which)=>{const dt=now-f.cheer,win=now-(f.unlocked||f.won);
      if(win>=0&&win<3100&&(f.unlocked||f.mayor==='both'||f.mayor===which))return Math.abs(sin(win*.006));
      if(f.effect?.kind==='disco')return Math.abs(sin(t/158+(which==='cat'?1:0)))*.85;
      if(dt>=0&&dt<760&&f.lastTeam===which)return Math.abs(sin(dt/760*PI*2));
      const ph=(t+(which==='duck'?800:2800))%7100;
      return ph<710?.66*sin(ph/710*PI):0};
    for(const [team,x,y,k] of [['cat',344,1058,.94],['duck',147,1114,1.02]]){
      const won=f.mayor===team||f.mayor==='both'||!!f.unlocked;
      animal(team,x+(team==='duck'?23:6),y+(1-strength)*170,k*(won?1.04:1),t,cheer(team),won)
    }
    end()
  }
  function medallion(team,won,t,bump,x){
    part(x,117,0,1+bump*.055);
    const cat=team==='cat';
    oval(0,7,84,83,ink);oval(0,0,84,83,g(-82,165,'#fffad9','#ffba4e','#c17824'),ink,4);
    oval(0,-1,74,74,g(-75,146,cat?'#eec5ff':'#fff495',cat?'#9f59df':'#ff9a27'),ink,3);
    c.save();c.beginPath();c.arc(0,-1,72,0,turn);c.clip();
    animal(team,0,109,.54,t,bump,false,true);end();
    if(won)crown(-67,t*.001);end();
  }
  function ballot(f,t,now){
    c.clearRect(0,0,946,220);c.lineJoin='round';c.lineCap='round';
    const bounce=max(0,sin(min(1,(now-f.cheer)/540)*PI));
    medallion('duck',f.unlocked||f.mayor==='duck'||f.mayor==='both',t,f.lastTeam==='duck'?bounce:0,102);
    medallion('cat',f.unlocked||f.mayor==='cat'||f.mayor==='both',t,f.lastTeam==='cat'?bounce:0,844);
  }
  return {booth,ballot,animal}
}
