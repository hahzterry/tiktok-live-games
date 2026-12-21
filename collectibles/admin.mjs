import {$,api,status,symbols} from './shared.mjs';
let prepared=null,busy=false;
const key=()=>$('key').value;
const request=(a,b={})=>api('admin-'+a,b,key());
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;}
function display(o){
 const row=document.createElement('article');row.className='order';const title=document.createElement('h3');title.textContent=o.card_name+' · '+o.crew+' · '+o.finish;const meta=document.createElement('p');meta.textContent=(o.testMode?'TEST · ':'')+'$'+(o.amount/100).toFixed(2)+' · '+o.payment+' / '+o.fulfillment+' / '+o.tag+' · '+(o.serial||'No serial yet');const stripe=document.createElement('p');stripe.textContent='Stripe session: '+(o.stripe_session_id||'not created');const a=document.createElement('div');a.className='actions';
 if(o.payment==='pending')a.append(button('Check payment',()=>run(async()=>{await request('sync',{id:o.id});await load();})));
 if(o.payment==='paid'){
   a.append(button(o.tag==='none'?'Prepare card':'Rotate NFC link',()=>run(async()=>{
     if(o.tag!=='none'&&!confirm('Invalidate previous NFC link and prepare a replacement?'))return;
     prepared=await request('prepare',{id:o.id,rotate:o.tag!=='none'});$('tag-url').value=prepared.tagUrl;$('tag-heading').textContent=prepared.order.card_name+' · '+prepared.order.serial;$('tag-tools').hidden=false;$('tested').checked=false;$('tag-tools').scrollIntoView({block:'start',behavior:'smooth'});await load();
   })));
   if(o.tag==='active'&&o.fulfillment==='printed')a.append(button('Mark shipped',()=>run(async()=>{await request('ship',{id:o.id});await load();})));
   if(['prepared','active'].includes(o.tag))a.append(button('Revoke link',()=>run(async()=>{if(confirm('Revoke this card link?')){await request('revoke',{id:o.id});await load();}})));
 }
 row.append(title,meta,stripe,a);return row;
}
async function load(){const result=await request('list');$('orders').replaceChildren(...result.orders.map(display));status(result.orders.length+' recent orders.');}
async function run(fn){if(busy)return;busy=true;$('load').disabled=true;try{await fn();}catch(e){status(e.message,true);}finally{busy=false;$('load').disabled=false;}}
$('load').onclick=()=>run(load);
$('copy').onclick=()=>run(async()=>{await navigator.clipboard.writeText($('tag-url').value);status('NFC programming link copied.');});
$('activate').onclick=()=>run(async()=>{
 if(!prepared||!$('tested').checked)throw new Error('Confirm printing and tag programming first.');
 await request('activate',{id:prepared.order.id,token:new URL(prepared.tagUrl).hash.slice(1),tested:true});
 prepared=null;$('tag-url').value='';$('tag-tools').hidden=true;await load();status('Card activated. Scan again to verify active status.');
});
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
function art(o,front){
 const tint={BOLT:'#b7f3d0',ORBIT:'#b9a6ff',WAVE:'#81d6ff'}[o.crew], serial=esc(o.serial), name=esc(o.card_name);
 // Trim-size artwork. Print operator is responsible for bleed, materials and white/varnish layers.
 const affix=front?'<text x="375" y="430" font-size="280" text-anchor="middle" fill="'+tint+'">'+symbols[o.crew]+'</text><text x="42" y="690" font-size="'+Math.min(76,Math.floor(880/o.card_name.length))+'" fill="white" font-weight="bold">'+name+'</text><text x="42" y="765" fill="'+tint+'" font-size="42">'+o.crew+' CREW</text>':'<text x="42" y="340" font-size="76" fill="white" font-weight="bold">TAP TO VERIFY</text><text x="42" y="414" font-size="35" fill="'+tint+'">NFC · CARD REGISTRY</text><text x="42" y="520" fill="white" font-size="30">Match serial on verification page.</text><text x="42" y="575" font-size="28" fill="white">Static NFC link · not proof of ownership.</text>';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="2.5in" height="3.5in" viewBox="0 0 750 1050"><rect width="750" height="1050" fill="#101820"/><rect x="15" y="15" width="720" height="1020" rx="35" fill="none" stroke="'+tint+'" stroke-width="7"/><path d="M0 600 L750 140 M0 730 L750 270" stroke="'+tint+'" stroke-opacity=".09" stroke-width="45"/><g font-family="Arial,sans-serif"><text x="42" y="96" font-size="34" fill="'+tint+'" font-weight="bold">LIVE MINI / CARD LEAGUE</text>'+affix+'<text x="42" y="940" font-size="29" fill="'+tint+'">'+serial+'</text><text x="42" y="990" font-size="24" fill="white">'+(o.testMode?'TEST CARD · ':'')+'PERSONALIZED COLLECTIBLE</text></g></svg>';
}
function download(front){if(!prepared)return;const url=URL.createObjectURL(new Blob([art(prepared.order,front)],{type:'image/svg+xml'}));const a=document.createElement('a');a.href=url;a.download=prepared.order.serial+(front?'-front.svg':'-back.svg');a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
$('front').onclick=()=>download(true);$('back').onclick=()=>download(false);
