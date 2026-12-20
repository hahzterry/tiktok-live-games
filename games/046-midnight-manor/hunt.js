// The Warden reads previous rounds. A new target is locked before anyone picks.
(() => {
  'use strict';
  const options = new Map([['1',1],['red',1],['heart',1],['2',2],['moon',2],['blue',2],
    ['3',3],['green',3],['clover',3]]);
  const cap = 4000;
  class Hunt {
    constructor(effect = () => {}, random = Math.random, duration = () => 22) {
      this.effect=effect; this.random=random; this.duration=duration; this.reset();
    }
    reset() {
      this.number=0; this.night=1; this.keys=0; this.heat=[0,0,0]; this.last=[];
      this.records=new Map(); this.next=new Map(); this.bank=0; this.savedBank=0;
      this.bursts=0; this.wins=0;this.treasures=0; this.lifetime=0; this.begin();
    }
    choose() {
      // Favour familiar rooms, but leave a real chance of a surprise. No triple repeats.
      const weights=this.heat.map((n,i)=>this.last.length>=2 && this.last.slice(-2).every(d=>d===i+1)?0:1+2*n);
      let dart=this.random()*weights.reduce((a,b)=>a+b);
      return weights.findIndex(w=>(dart-=w)<0)+1 || weights.findLastIndex(w=>w>0)+1;
    }
    begin() {
      if(this.number && this.number%5===0){this.night++;this.keys=0}
      if(this.number%5===0){this.champion=null;this.stars=new Map()}
      this.number++;
      this.round=(this.number-1)%5+1;
      this.phase='hide';this.vault=null;this.age=0;
      this.limit=Math.min(90,Math.max(12,Math.round(this.duration()||22)));
      this.perk='';
      this.danger=this.choose();this.safe=0;
      this.spots=this.next;this.next=new Map();
      this.counts=[0,0,0];
      for (const p of this.spots.values()) this.counts[p.door-1]++;
      this.wands=this.savedBank;this.savedBank=0;
      this.taps=0;this.combo=false;this.bonusUntil=0;this.helpers=new Set();
      this.rescuers=new Set(); this.trapped=[]; this.freed=0;this.escaped=0;
      this.streak=0;this.hero='';this.crowned=false;this.call('start');
      this.charge(this.bank);this.bank=0;
      this.team();
    }
    call(kind,detail={}) { this.effect(kind,detail,this) }
    grant(perk) {
      if(this.phase!=='hide'||this.perk||!['GLOW','EMBER','ECHO'].includes(perk))return false;
      this.perk=perk;
      if(perk==='GLOW')this.charge(30);
      this.call('perk',{perk});return true;
    }
    get left(){return Math.max(0,this.limit-this.age)}
    get caught(){return this.trapped.length-this.freed}
    get saved(){return this.escaped+this.freed}
    get preview(){return !this.spots.size}
    openVault(practice=false){
      // A short co-op encore. Winning the night never depends on winning this bonus.
      const tiles=[1,2,3];
      for(let i=2;i>0;i--){
        const j=Math.floor(this.random()*(i+1));
        [tiles[i],tiles[j]]=[tiles[j],tiles[i]];
      }
      this.phase='vault';this.age=0;this.limit=23;
      this.vault={practice,code:tiles.join(''),opened:false,openAt:0,first:'',solved:new Set(),
        inputs:new Map(),pending:new Map(),attempts:0,light:0,showAt:1.4,replayed:false};
      this.call('vault');
    }
    get signal(){
      if(this.phase!=='vault'||this.vault.opened)return 0;
      const t=this.age-this.vault.showAt;
      return t>=0&&t<3.9&&t%1.30<1.04?Number(this.vault.code[Math.floor(t/1.30)]):0;
    }
    wallet(id,name,n){
      const score=(this.stars.get(id)||0)+n;
      this.stars.set(id,score);
      if(!this.champion||this.champion.score<score)this.champion={name,score};
    }
    tryCode(id,name,digits){
      const v=this.vault;
      if(v.solved.has(id)||(!v.inputs.has(id)&&v.inputs.size>=cap))return;
      const entry=v.inputs.get(id)||{seq:'',retry:0};
      if(entry.retry>this.age)return;
      entry.seq=digits.length===3?digits:(entry.seq+digits).slice(-3);
      v.inputs.set(id,entry);
      if(entry.seq.length!==3){this.call('digit',{id,digits:entry.seq});return}
      const code=entry.seq;entry.seq='';
      // Finish the first melody even in a crowded room. Hold one guess per viewer
      // without leaking which submissions are right before the last note.
      if(!v.replayed&&this.age<v.showAt+3.9){
        v.pending.set(id,{name,code});return;
      }
      this.checkCode(id,name,code);
    }
    checkCode(id,name,code){
      const v=this.vault,entry=v.inputs.get(id);
      v.attempts++;
      if(code!==v.code){
        entry.retry=this.age+1.8;
        this.call('miss',{id,name});return;
      }
      v.solved.add(id);
      if(!v.practice)this.wallet(id,name,5);
      if(!v.opened){
        v.first=name;v.opened=true;v.openAt=this.age;this.limit=this.age+7;
        if(!v.practice)this.treasures++;
        this.call('unlock',{name});
      }else this.call('bonus',{name});
    }
    finishNight(){
      this.phase='dawn';this.age=0;this.limit=5;
      if(this.keys>=3)this.wins++;
      this.call('dawn');
    }
    advance(dt) {
      if(!(dt>0))return;
      const old=this.left;
      this.age+=dt;
      if(this.phase==='hide'){
        if(old>10 && this.left<=10)this.call('warning');
        if(!this.left){
          this.phase='hunt';this.age=0;this.limit=2.65;
          this.call('lock');
        }
      }else if(this.phase==='hunt' && !this.left)this.resolve();
      else if(this.phase==='rescue' && !this.left){
        this.last.push(this.danger); if(this.last.length>4)this.last.shift();
        if(this.spots.size) this.heat=this.heat.map((v,i)=>.45*v+.55*this.counts[i]/this.spots.size);
        if(this.round===5){
          if(this.keys>=3)this.openVault();else this.finishNight();
        }else this.begin();
      }else if(this.phase==='vault'){
        const v=this.vault;
        if(v.pending.size&&this.age>=v.showAt+3.9){
          for(const [id,guess] of v.pending)this.checkCode(id,guess.name,guess.code);
          v.pending.clear();
        }
        if(!v.replayed&&!v.opened&&this.age>=6&&(this.age>=12||v.light>=50)){
          v.showAt=this.age+.2;v.replayed=true;this.call('replay');
        }
        if(!this.left){
          if(v.practice)this.reset();else this.finishNight();
        }
      }else if(this.phase==='dawn' && !this.left) this.begin();
    }
    team() {
      if(!this.combo && this.spots.size>=3){
        this.combo=true; this.bursts++; this.bonusUntil=this.age+2;
        this.charge(20);this.call('team');
      }
    }
    award() {
      if(!this.crowned && this.spots.size && this.saved*2>=this.spots.size){
        this.crowned=true;this.keys=Math.min(3,this.keys+1);
        this.call('key');
      }
    }
    charge(n) {
      if(n<=0)return;
      if(this.phase!=='hide'){this.bank=Math.min(1000,this.bank+n);return}
      this.taps+=n;
      let charges=Math.floor(this.taps/100);this.taps%=100;
      if(!charges)return;
      if(!this.safe){
        this.safe=[1,2,3].filter(i=>i!==this.danger)[Math.floor(this.random()*2)];
        this.call('clue',{door:this.safe});charges--;
      }
      if(charges>0)this.shield(charges);
    }
    shield(n){
      if(this.phase==='rescue' && this.caught) {
        this.free(n); return;
      }
      if(this.phase==='dawn'||this.phase==='rescue')this.savedBank=Math.min(cap,this.savedBank+n);
      else this.wands=Math.min(cap,this.wands+n);
    }
    score(p){
      const before=this.records.get(p.id);
      const run=before?.round===this.number-1 ? before.run+1 : 1;
      if(!before && this.records.size>=cap)this.records.delete(this.records.keys().next().value);
      this.records.set(p.id,{name:p.name,round:this.number,run,best:Math.max(before?.best||0,run)});
      if(run>this.streak){this.hero=p.name;this.streak=run}
      this.wallet(p.id,p.name,p.locked&&!p.rescued?3:1);
      this.lifetime++;
    }
    resolve(){
      this.phase='rescue';this.age=0;this.limit=8;
      for(const p of this.spots.values()){
        if(p.door===this.danger){p.caught=true; this.trapped.push(p)}
        else {this.escaped++;this.score(p)}
      }
      if(this.wands)this.free(this.wands,true);
      this.wands=0;
      this.award();
      this.call('reveal',{door:this.danger});
    }
    free(n,silent=false) {
      const before=this.freed;
      for(let i=0;i<n && this.caught;i++){
        const p=this.trapped[this.freed++];p.caught=false;p.rescued=true;this.score(p);
      }
      this.award();
      if(!silent && this.freed>before)this.call('rescue',{name:this.trapped[before].name,count:this.freed-before});
    }
    pick(id,name,door,lock=false,style='') {
      const current=this.phase==='hide', list=current?this.spots:this.next;
      const prior=list.get(id);
      if(!prior && list.size>=cap)return;
      if(prior?.locked){this.call('locked',{name,door:prior.door});return}
      const locked=lock&&current&&!this.safe;
      if(prior?.door===door&&!locked&&!style)return;
      if(current){
        if(prior)this.counts[prior.door-1]--;
        this.counts[door-1]++;
      }
      list.set(id,{id,name,door,locked,style:style||prior?.style});
      if(current)this.team();
      this.call(current?'pick':'queued',{door,id,name,locked});
    }
    event(e) {
      const id=String(e.viewer.id||e.viewer.name).toLowerCase();
      const name=Array.from(e.viewer.name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,22).join('')||'Guest';
      if(this.phase==='vault'){
        const v=this.vault;
        if(e.type==='comment'){
          const digits=e.text.trim().replace(/[ ,.\-]/g,'');
          if(/^[123]{1,3}$/.test(digits))this.tryCode(id,name,digits);
          else if(/^score$/i.test(digits))this.call('score',{name,stars:this.stars.get(id)||0,streak:this.records.get(id)?.best||0});
        }else if(e.type==='gift'){
          const n=e.tier==='large'?cap:e.tier==='medium'?3:1;
          this.savedBank=Math.min(cap,this.savedBank+n);v.light=50;this.call('gift',{name,n});
        }else if(e.type==='like'||e.type==='share'||e.type==='follow'){
          const light=e.type==='like'?Math.max(1,Math.trunc(e.rawCount||e.count)||1):25;
          v.light=Math.min(50,v.light+light);
          this.charge(light);this.call('like',{name});
        }
        return;
      }
      if(e.type==='like'){
        this.charge(Math.max(1,Math.trunc(e.rawCount||e.count)||1));
        this.call('like',{name});return;
      }
      if(e.type==='gift'){
        const n=e.tier==='large'?cap:e.tier==='medium'?3:1;
        this.shield(n);this.call('gift',{name,n});return;
      }
      if(e.type==='share'||e.type==='follow'||e.type==='join'){
        if(e.type!=='join')this.help(id,e.type,25);
        this.call(e.type,{name});return;
      }
      if(e.type!=='comment')return;
      const token=e.text.trim().toLowerCase().replace(/^[!#]/,'').replace(/[!?.]+$/,'');
      const outfit=token.match(/^([123])\s+(crown|wizard|ranger)$/);
      if(outfit){this.pick(id,name,Number(outfit[1]),false,outfit[2]);return}
      const lock=token.match(/^lock\s*([123])$/);
      if(lock){this.pick(id,name,Number(lock[1]),true);return}
      if(token==='score'){
        this.call('score',{name,stars:this.stars.get(id)||0,streak:this.records.get(id)?.best||0});return;
      }
      const d=options.get(token)||(['me','hide','join'].includes(token)?1+Math.floor(this.random()*3):0);
      if(d){this.pick(id,name,d);return}
      if(['save','revive','help'].includes(token)||token.startsWith('save ')){
        if(this.phase==='rescue' && this.caught && !this.rescuers.has(id)){
          const who=token.slice(5).replace(/^@/,'').trim();
          if(who&&token.startsWith('save ')){
            const i=this.trapped.findIndex((p,i)=>i>=this.freed&&p.name.toLowerCase().replace(/^@/,'')===who);
            if(i<0)return;
            [this.trapped[this.freed],this.trapped[i]]=[this.trapped[i],this.trapped[this.freed]];
          }
          this.rescuers.add(id);this.free(this.perk==='ECHO'?2:1);
        }else if(this.phase==='hide')this.help(id,'boo',10);
        return;
      }
      if(['boo','flare','hush','key','bats','sneak','blaze'].includes(token)){
        if(this.help(id,'boo',this.perk==='EMBER'?25:10))this.call('boo',{name});return;
      }
      if(!/^[!/]/.test(e.text.trim()) && /[\p{L}]/u.test(token))this.call('question',{name,text:e.text});
    }
    help(id,type,n){
      const k=type+':'+id;
      if(this.helpers.has(k)||this.helpers.size>=cap*3)return false;
      this.helpers.add(k);this.charge(n);return true;
    }
    snapshot(){
      return {game:'046-midnight-manor',phase:this.phase,night:this.night,round:this.round,
        turn:this.number,remaining:Math.ceil(this.left),counts:[...this.counts],players:this.spots.size,
        hidingNext:this.next.size,door:this.phase==='rescue'||this.phase==='dawn'?this.danger:0,
        safe:this.safe,light:this.taps,perk:this.perk,shields:this.wands,keys:this.keys,streak:this.streak,
        bestRunner:this.hero,trapped:this.caught,saved:this.saved,freed:this.freed,won:this.wins,
        vault:this.phase==='vault'?{signal:this.signal,opened:this.vault.opened,solvers:this.vault.solved.size,
          first:this.vault.first,practice:this.vault.practice,replays:Number(this.vault.replayed)}:null,
        treasures:this.treasures,recent:this.last.slice(),victories:this.lifetime,champion:this.champion&&{...this.champion}};
    }
  }
  globalThis.ManorHunt=Hunt;
})();
