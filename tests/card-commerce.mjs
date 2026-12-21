import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {makeHandler,validateOrder,webhookValid} from '../server/card-commerce.mjs';
const admin='x'.repeat(40), signing='test-signing-secret';
const env={CARD_COMMERCE_ENABLED:'true',CARD_PUBLIC_URL:'https://livemini.games',STRIPE_SECRET_KEY:'sk_test_example',CARD_STRIPE_WEBHOOK_SECRET:signing,SUPABASE_URL:'https://db.test',SUPABASE_SERVICE_ROLE_KEY:'server-key',CARD_ADMIN_KEY:admin};
const rows=[],sessions={},intents={};
const respond=(x,status=200)=>Response.json(x,{status});
let lastForm, lastCheckout;
async function mock(url,opts){
 const u=new URL(url);
 if(u.hostname==='db.test'){
  assert.equal(opts.headers.Authorization,'Bearer server-key');
  const matches=rows.filter(o=>[...u.searchParams].every(([key,value])=>['order','limit'].includes(key)||value==='is.null'&&o[key]==null||value.startsWith('eq.')&&String(o[key])===value.slice(3)));
  if(opts.method==='POST'){const data=JSON.parse(opts.body);rows.push({currency:'usd',payment_state:'pending',tag_state:'none',fulfillment:'awaiting',tag_hash:null,serial:null,created_at:'2026-12-21',...data});return respond([rows.at(-1)],201);}
  if(opts.method==='PATCH'){const data=JSON.parse(opts.body);matches.forEach(o=>Object.assign(o,data));return respond(matches);}
  return respond(matches);
 }
 if(u.pathname==='/v1/checkout/sessions'){lastForm=new URLSearchParams(opts.body);const id='cs_test_'+(Object.keys(sessions).length+1);const session={id,url:'https://checkout.stripe.com/c/pay/'+id,mode:'payment',payment_status:'unpaid',livemode:false,amount_subtotal:Number(lastForm.get('line_items[0][price_data][unit_amount]')),currency:'usd',metadata:{lm_order_id:lastForm.get('metadata[lm_order_id]')},payment_intent:'pi_'+id};sessions[id]=session;intents[session.payment_intent]={id:session.payment_intent,livemode:false,metadata:session.metadata};lastCheckout=session;return respond(session);}
 if(u.pathname.includes('/checkout/sessions/'))return respond(sessions[u.pathname.split('/').at(-1)]);
 if(u.pathname.includes('/payment_intents/'))return respond(intents[u.pathname.split('/').at(-1)]);
 throw new Error(url);
}
const handler=makeHandler(env,mock);
async function request(action,data={},key='',origin='https://livemini.games'){const r=await handler(new Request('https://livemini.games/api/cards?action='+action,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(data)}));return {status:r.status,value:await r.json()};}
async function event(type,object,bad=false){const raw=JSON.stringify({type,data:{object}}),t=Math.floor(Date.now()/1000),sig=createHmac('sha256',signing).update(t+'.'+raw).digest('hex');return handler(new Request('https://livemini.games/api/cards?action=webhook',{method:'POST',headers:{'stripe-signature':'t='+t+',v1='+(bad?'0'.repeat(64):sig)},body:raw}));}
assert.throws(()=>validateOrder({name:'<script>',crew:'BOLT',finish:'standard',consent:true}));
assert.equal(webhookValid('hi','t=1,v1='+'0'.repeat(64),signing),false);
assert.equal((await request('checkout',{name:'Ava',crew:'BOLT',finish:'standard',consent:true},'','https://evil.test')).status,403);
assert.equal((await request('admin-list')).status,401);
const checkout=await request('checkout',{name:'Ava',crew:'BOLT',finish:'textured',amount:1,consent:true});
assert.equal(checkout.status,200);assert.equal(rows[0].amount,2499);assert.equal(lastForm.get('shipping_address_collection[allowed_countries][0]'),'US');
const token=new URL(lastForm.get('success_url')).hash.slice(1),id=rows[0].id;
assert.equal((await request('status',{token})).value.payment,'pending');
assert.equal((await request('admin-prepare',{id},admin)).status,409);
lastCheckout.payment_status='paid';
assert.equal((await event('checkout.session.completed',{id:lastCheckout.id},true)).status,400);
assert.equal((await event('checkout.session.completed',{id:lastCheckout.id})).status,200);
assert.equal((await request('status',{token})).value.payment,'paid');
const prep=await request('admin-prepare',{id},admin);assert.equal(prep.status,200);
const tag=new URL(prep.value.tagUrl).hash.slice(1);
assert.equal((await request('verify',{token:tag})).status,404);
assert.equal((await request('admin-activate',{id,token:tag,tested:false},admin)).status,409);
assert.equal((await request('admin-activate',{id,token:tag,tested:true},admin)).status,200);
const verified=await request('verify',{token:tag});assert.equal(verified.status,200);assert.equal(verified.value.serial,prep.value.order.serial);assert.equal(verified.value.card_name,undefined);
assert.equal((await request('admin-ship',{id},admin)).value.fulfillment,'shipped');
const rotate=await request('admin-prepare',{id,rotate:true},admin);assert.equal(rotate.status,200);assert.equal((await request('verify',{token:tag})).status,404);
const tag2=new URL(rotate.value.tagUrl).hash.slice(1);assert.equal((await request('admin-activate',{id,token:tag2,tested:true},admin)).status,200);
assert.equal((await event('charge.refunded',{payment_intent:lastCheckout.payment_intent})).status,200);assert.equal((await request('verify',{token:tag2})).status,404);assert.equal((await request('status',{token})).value.payment,'blocked');
assert.equal((await event('checkout.session.completed',{id:lastCheckout.id})).status,200);assert.equal((await request('status',{token})).value.payment,'blocked');
console.log('PASS validation, server-owned pricing, signed checkout, admin authorization, NFC prepare/activate/rotate/revoke-on-refund, private status');
