// Shared by the stage and speech server. Unprefixed proposals still go to court.
export const cast={PIP:'Pip',MOCHI:'Mochi',BOLT:'Bolt'};
export function parseChat(raw){
 const source=String(raw||'').trim().replace(/\s+/g,' ');
 const tagged=/^!?(pip|mochi|bolt|say)(?:\s*:\s*|\s+)(.+)$/i.exec(source);
 const text=tagged?tagged[2].trim():source;
 const who=tagged?.[1].toUpperCase();
 const actor=Object.hasOwn(cast,who)?who:'';
 const room=(kind)=>({kind,text,actor});
 if(/^in (?:this|the) town\b/i.test(text))return room('law');
 if(/^(?:hi+|hello+|hey+|hiya|yo+|sup|good (?:morning|evening)|howdy|hola|hii+)(?:\s+(?:everyone|chat|all|officer|there|guys|pip|mochi|stamps))?[.!? ]*$/i.test(text))return room('hello');
 if(/^(?:(?:thanks|thank you|ty|thx)(?: everyone| so much)?|gg|ggs|bye|goodbye|lol+|lmao|(?:ha){2,}|nice|wow|cool)[!?. ]*$/i.test(text))return room('react');
 if(/^(?:how (?:are|r) (?:you|u)|what'?s up|how'?s it going)\b/i.test(text))return room('greeting');
 const question=/[?？]$|^(?:who|how|why|what|where|when|which|can i|do (?:i|you)|is (?:it|there|this)|are (?:we|you)|tell me|explain|help me)\b/i.test(text);
 if(question){
   if(/\b(xp|points?|level|rank|stats)\b/i.test(text))return room('xp');
   if(/\b(mayor|election|winning)\b/i.test(text))return room('mayor');
   if(/\b(coffee|likes?|taps?|parade)\b/i.test(text))return room('coffee');
   if(/\b(gift|gifts|roses?)\b/i.test(text))return room('gift');
   if(/\b(bake|baking|stir|cake|batter)\b/i.test(text))return room('bake');
   if(/\b(cups?|shells?|shuffle)\b/i.test(text))return room('cups');
   if(/\b(mystery|thief|suspect|clues?|solve)\b/i.test(text))return room('mystery');
   if(/\b(facts?|paper|newspaper|print|scrap)\b/i.test(text))return room('fact');
   if(/\b(vote|yes|no|jury|approve|pass)\b/i.test(text))return room('votes');
   if(/\b(join|play|game|help|work|works|rules?|do i do|do here|this|participate|enter|start)\b/i.test(text))return room('play');
   if(/^(?:what|why) (?:about|did|was)\b.*\b(last|previous|it|that)\b/i.test(text))return room('last');
   return room('ask');
 }
 if(tagged || /^(?:i (?:love|like|hate) (?:this|it|you)|so funny|that'?s funny)\b/i.test(text))return room('chat');
 return room('law');
}
export function chatAnswer(kind,s={},text=''){
 const f=s.fair||{};
 switch(kind){
  case 'hello':return s.activity==='cups'?'Welcome! Watch the cups and type the color hiding the star.':
   s.activity==='bake'?'Grab a spoon! Type stir to help us bake.':
   s.phase==='mystery'?'Welcome, detective! Look at the clues and type one, two or three.':
   s.phase==='read'?'Welcome to the jury! Type yes or no on this proposal.':'Welcome to town! What’s the first rule you’d change?';
  case 'greeting':return s.active?'Fully caffeinated. You might want to hide the stamp.':'I’ve stamped my sleeve twice, but the desk is still standing.';
  case 'react':return /thank|thx|ty/i.test(text)?'Any time, neighbor!':/bye/i.test(text)?'See you back at the gate!':/lol|haha|lmao/i.test(text)?'I’m trying to keep a straight face over here.':'I’ll take that as a good review!';
  case 'xp':return 'You have '+Math.max(0,Math.floor(s.xp||0))+' town XP. Each new newspaper vote earns three more.';
  case 'mayor':return f.joint||f.mayor==='both'?'Pip and Mochi are sharing the mayor’s chair.':
    f.mayor==='duck'?'Pip the duck is mayor. Your odds of approval are up!':f.mayor==='cat'?'Mochi the cat is mayor. The coffee fills twice as fast!':
    f.remaining?'Pip has '+f.duck+' and Mochi has '+f.cat+'. Type duck or cat to vote.':'No mayor yet. Type duck or cat to start an election.';
  case 'coffee':return s.active?'Coffee time is on. The officer is more generous right now!':
    'The cup is '+Math.round(s.coffee||0)+' percent full. Tap likes for coffee and a parade every hundred.';
  case 'gift':return 'Gifts start parades. A hundred likes starts one too. Type wave when you see it!';
  case 'fact':return 'Type fact for the newspaper, then keep to print it or scrap to shred it.';
  case 'mystery':return 'Type mystery, rule out two suspects with the clues, then send one, two or three.';
  case 'cups':return 'Type cups. Follow the hidden star and send the color of its cup.';
  case 'bake':return 'Type bake, then stir to mix the cake. Vote berry or choco for the frosting.';
  case 'votes':return 'During a hearing, type yes or no. Three unanimous yes votes can pass a rule.';
  case 'play':return 'Start with “In this town” and add a silly rule. Or type cups for a quick game.';
  case 'last':return s.lastVerdict?'The last case ended with '+({approved:'approval',denied:'a denial',hold:'a second hearing',visitor:'a short visit',jail:'a trip to town jail'}[s.lastVerdict]||'a stamp')+'.':'No verdict yet. Give the officer a rule to judge!';
  default:return '';
 }
}
