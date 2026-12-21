const crypto=require('node:crypto');
const titles=require('../tools/game-titles.json');
const env=process.env;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const need=(k)=>env[k]||fail(503,'Service not configured: '+k);
const uid=v=>{if(!UUID.test(v||''))fail(400,'Invalid identifier');return v};
const short=(v,n=100)=>String(v??'').trim().slice(0,n);
const base=()=>new URL(need('APP_URL')).origin;
const eq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
const hash=(x)=>crypto.createHmac('sha256',need('GIFT_ID_SECRET')).update(String(x)).digest('hex');
const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)fail(400,'Invalid numeric value');return v};
async function remote(url,headers,method='GET',body) {
 const r=await fetch(url,{method,headers,body,signal:AbortSignal.timeout(12000)});
 const t=await r.text();let data;try{data=JSON.parse(t)}catch{data=null}
 if(!r.ok) {console.error('Upstream error',new URL(url).hostname,r.status);fail(r.status===401||r.status===403?502:502,'Upstream request failed');}
 return data;
}
const authHeaders=(key,token=key)=>({apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'});
const db=async(path,method='GET',data,prefer='return=representation')=>remote(need('SUPABASE_URL')+'/rest/v1/'+path,{...authHeaders(need('SUPABASE_SERVICE_ROLE_KEY')),Prefer:prefer},method,data===undefined?undefined:JSON.stringify(data));
const rpc=(name,data={})=>db('rpc/'+name,'POST',data);
const q=(v)=>encodeURIComponent(String(v));
const one=async(table,filter)=>(await db(table+'?'+filter+'&limit=1'))?.[0];
const patch=(table,filter,data)=>db(table+'?'+filter,'PATCH',data);
const upsert=(table,data)=>db(table,'POST',data,'resolution=merge-duplicates,return=representation');
async function stripe(path,method='GET',params={},key) {
 const p=new URLSearchParams();for(const [k,v] of Object.entries(params))if(v!==undefined)p.set(k,String(v));
 const headers={Authorization:'Bearer '+need('STRIPE_SECRET_KEY'),'Content-Type':'application/x-www-form-urlencoded','Stripe-Version':'2024-06-20'};
 if(key)headers['Idempotency-Key']=key;
 return remote('https://api.stripe.com/v1/'+path+(method==='GET'&&p.size?'?'+p:''),headers,method,method==='GET'?undefined:p);
}
async function profile(req){
 const token=(req.headers.authorization||'').replace(/^Bearer /i,'');
 if(!token)fail(401,'Sign in first');
 const r=await fetch(need('SUPABASE_URL')+'/auth/v1/user',{headers:authHeaders(need('SUPABASE_ANON_KEY'),token),signal:AbortSignal.timeout(10000)});
 if(!r.ok)fail(401,'Session expired. Sign in again.');
 const u=await r.json();uid(u.id);
 await db('lm_creators','POST',{id:u.id},'resolution=ignore-duplicates,return=minimal');
 return {...await one('lm_creators','id=eq.'+u.id),email:u.email};
}
const pro=c=>c.plan==='pro'&&['active','trialing'].includes(c.subscription_status)&&Date.parse(c.paid_until)>Date.now();
async function customer(c){
 if(c.stripe_customer)return c.stripe_customer;
 const x=await stripe('customers','POST',{email:c.email,'metadata[creator_id]':c.id},'lm-customer-'+c.id);
 await patch('lm_creators','id=eq.'+c.id,{stripe_customer:x.id});return x.id;
}
function bridge(req){if(!eq(req.headers.authorization||'','Bearer '+need('LIVEMINI_BRIDGE_TOKEN')))fail(403,'Invalid relay credentials')}
async function raw(req){let size=0,chunks=[];for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>262144)fail(413,'Payload too large');chunks.push(b)}return Buffer.concat(chunks)}
async function json(req){if(req.body&&typeof req.body==='object'&&!Buffer.isBuffer(req.body))return req.body;const b=typeof req.body==='string'?req.body: (await raw(req)).toString();try{return b?JSON.parse(b):{}}catch{fail(400,'Invalid JSON')}}
function signature(body,header,secret,now=Date.now()){
 const items=String(header||'').split(',').map(s=>s.split('='));const t=items.find(x=>x[0]==='t')?.[1];if(!t||!/^\d+$/.test(t)||Math.abs(now/1000-Number(t))>300)return false;
 const digest=crypto.createHmac('sha256',secret).update(t+'.').update(body).digest('hex');
 return items.some(x=>x[0]==='v1'&&eq(x[1],digest));
}
async function syncSub(customerId){
 const c=await one('lm_creators','stripe_customer=eq.'+q(customerId));if(!c)return;
 const list=await stripe('subscriptions','GET',{customer:customerId,status:'all',limit:100});
 const valid=list.data.filter(s=>['active','trialing'].includes(s.status)&&s.items.data.some(i=>i.price.id===need('STRIPE_PRICE_CREATOR_PRO'))&&s.current_period_end*1000>Date.now()).sort((a,b)=>b.current_period_end-a.current_period_end)[0];
 await patch('lm_creators','id=eq.'+c.id,{plan:valid?'pro':'free',subscription_status:valid?.status||'inactive',paid_until:valid?new Date(valid.current_period_end*1000).toISOString():null});
}
async function webhook(req){
 const body=await raw(req);
 if(!signature(body,req.headers['stripe-signature'],need('STRIPE_WEBHOOK_SECRET')))fail(400,'Invalid signature');
 let e;try{e=JSON.parse(body)}catch{fail(400,'Invalid event')}
 if(await one('lm_billing_events','id=eq.'+q(e.id)))return {received:true};
 const o=e.data.object;
 if(e.type.startsWith('customer.subscription.')||e.type==='invoice.paid'||e.type==='invoice.payment_failed'||(e.type==='checkout.session.completed'&&o.mode==='subscription')){
  if(o.customer)await syncSub(o.customer);
  if(e.type==='invoice.paid'&&o.currency==='usd'&&o.amount_paid>0&&o.lines?.data?.some(l=>l.price?.id===need('STRIPE_PRICE_CREATOR_PRO'))){
   const c=await one('lm_creators','stripe_customer=eq.'+q(o.customer));
   if(c?.agency_id)await db('lm_referrals','POST',{invoice_id:o.id,agency_id:c.agency_id,creator_id:c.id,commission_cents:Math.floor(o.amount_paid*.20)},'resolution=ignore-duplicates,return=minimal');
  }
 }
 if(e.type==='checkout.session.completed'&&o.metadata?.kind==='support'&&o.payment_status==='paid'){
  const c=await one('lm_creators','id=eq.'+uid(o.metadata.creator_id));
  if(c&&o.currency==='usd'&&o.amount_total===500) {
   const pi=await stripe('payment_intents/'+q(o.payment_intent));
   if(pi.status==='succeeded'&&pi.amount===500&&pi.application_fee_amount===50&&pi.transfer_data?.destination===c.stripe_account)
    await db('lm_payments','POST',{id:o.id,creator_id:c.id,amount:500,fee:50,state:'paid',payment_intent:pi.id},'resolution=ignore-duplicates,return=minimal');
  }
 }
 if(['charge.refunded','charge.dispute.created','charge.dispute.closed'].includes(e.type)&&o.payment_intent)
  await patch('lm_payments','payment_intent=eq.'+q(o.payment_intent),{state:e.type==='charge.refunded'?'refund_review':'dispute_review'});
 // Affiliate commissions remain pending until manual reconciliation of refunds/disputes.
 await db('lm_billing_events','POST',{id:e.id,type:e.type},'resolution=ignore-duplicates,return=minimal');
 return {received:true};
}
async function relay(action,b,req){
 bridge(req);
 if(action==='relay-queue')return db('lm_sessions?state=in.(pending,live)&select=id,game,handle,room_id,state,lease_until,created_at&order=created_at.desc&limit=100');
 if(action==='relay-lease')return rpc('lm_lease',{p_session:uid(b.session_id),p_room:short(b.room_id,120)||fail(400,'Room required')});
 if(action==='relay-end')return patch('lm_sessions','id=eq.'+uid(b.session_id),{state:'ended',lease_until:new Date().toISOString()});
 if(action==='relay-event'){
  const kind=b.type;if(!['comment','like','gift','share','follow','join'].includes(kind))fail(400,'Invalid event type');
  if(!b.event_id||!b.viewer_id||!b.room_id)fail(400,'Stable provider identifiers required');
  const viewer=hash(b.room_id+':'+b.viewer_id);
  const coins=kind==='gift'?integer(b.coins,0,10000000):0;
  const payload={type:kind,viewer:{id:viewer,name:'Viewer '+viewer.slice(0,6)},text:short(b.text,200),coins,count:integer(b.count??1,1,1000000),giftName:short(b.gift_name),giftId:short(b.gift_id),platform:'tiktok'};
  return {accepted:await rpc('lm_ingest',{p_session:uid(b.session_id),p_room:short(b.room_id,120),p_event:hash(b.event_id),p_viewer:viewer,p_kind:kind,p_coins:coins,p_payload:payload})};
 }
 if(action==='relay-shop'){
  if(env.ENABLE_COMMERCE_INGEST!=='true')fail(503,'Commerce connector not enabled');
  const campaign=uid(b.campaign_id),creator=uid(b.creator_id);
  if(!b.order_id||b.currency!=='usd')fail(400,'Valid authorized USD order required');
  if(!await one('lm_campaign_creators','campaign_id=eq.'+campaign+'&creator_id=eq.'+creator))fail(403,'Creator not in campaign');
  return upsert('lm_shop_orders',{campaign_id:campaign,creator_id:creator,provider_order_id:hash(String(b.order_id)),net_cents:integer(b.net_cents,0,100000000),currency:'usd'});
 }
 fail(404,'Unknown relay action');
}
async function dispatch(req){
 const url=new URL(req.url,'http://localhost'), action=url.searchParams.get('action')||'config';
 if(action==='webhook'){if(req.method!=='POST')fail(405,'Method not allowed');return webhook(req)}
 const gets=['config','me','leaderboard','poll','relay-queue','agency','enterprise','support-profile'];
 if(req.method!==(gets.includes(action)?'GET':'POST'))fail(405,'Method not allowed');
 const b=req.method==='POST'?await json(req):{};
 if(action==='config')return {url:env.SUPABASE_URL||'',key:env.SUPABASE_ANON_KEY||'',connect:env.ENABLE_CONNECT_PAYMENTS==='true',commerce:env.ENABLE_COMMERCE_INGEST==='true'};
 if(action==='leaderboard')return rpc('lm_rank');
 if(action.startsWith('relay-'))return relay(action,b,req);
 if(action==='support-profile'){
  if(env.ENABLE_CONNECT_PAYMENTS!=='true')fail(503,'Creator support not enabled');
  const c=await one('lm_creators','id=eq.'+uid(url.searchParams.get('creator')));
  if(!c?.stripe_account)fail(404,'Creator not available');
  const a=await stripe('accounts/'+q(c.stripe_account));if(!a.charges_enabled||!a.payouts_enabled)fail(409,'Creator not ready');
  return {name:c.display_name};
 }
 if(action==='support'){
  if(env.ENABLE_CONNECT_PAYMENTS!=='true')fail(503,'Creator support not enabled');
  const c=await one('lm_creators','id=eq.'+uid(b.creator_id));if(!c?.stripe_account)fail(404,'Creator unavailable');
  const a=await stripe('accounts/'+q(c.stripe_account));if(!a.charges_enabled||!a.payouts_enabled)fail(409,'Creator not ready');
  const s=await stripe('checkout/sessions','POST',{mode:'payment',success_url:base()+'/commerce/support.html?creator='+c.id+'&paid=1',cancel_url:base()+'/commerce/support.html?creator='+c.id,'line_items[0][price_data][currency]':'usd','line_items[0][price_data][product_data][name]':'Optional creator support','line_items[0][price_data][unit_amount]':500,'line_items[0][quantity]':1,'payment_intent_data[application_fee_amount]':50,'payment_intent_data[transfer_data][destination]':a.id,'metadata[kind]':'support','metadata[creator_id]':c.id});
  return {url:s.url};
 }
 const c=await profile(req), id=c.id;
 if(action==='me'){
  const summary=await rpc('lm_summary',{p_creator:id});
  const active_session=await one('lm_sessions','creator_id=eq.'+id+'&state=in.(pending,live)&select=id,game,state,created_at');
  const advanced=pro(c)?await rpc('lm_game_summary',{p_creator:id}):[];
  const payments=await db('lm_payments?creator_id=eq.'+id+'&select=id,amount,fee,currency,state,created_at&order=created_at.desc&limit=100');
  return {id,display_name:c.display_name,verified_handle:c.verified_handle,public_rank:c.public_rank,role:c.role,plan:pro(c)?'pro':'free',summary,advanced,active_session,payments,connect_account:!!c.stripe_account,agency_id:c.agency_id};
 }
 if(action==='settings'){
  const data={display_name:short(b.display_name,60)||'Creator',public_rank:b.public_rank===true};
  await patch('lm_creators','id=eq.'+id,data);return {ok:true};
 }
 if(action==='refer'){
  const agency=uid(b.agency_id);if(agency===id||c.agency_id||c.stripe_customer)fail(409,'Referral cannot be changed');
  const a=await one('lm_creators','id=eq.'+agency+'&role=eq.agency');if(!a)fail(404,'Agency unavailable');
  await patch('lm_creators','id=eq.'+id+'&agency_id=is.null',{agency_id:agency});return {ok:true};
 }
 if(action==='checkout'){
  const cid=await customer(c);await syncSub(cid);const fresh=await one('lm_creators','id=eq.'+id);if(pro(fresh))fail(409,'Pro already active. Manage billing instead.');
  const price=await stripe('prices/'+q(need('STRIPE_PRICE_CREATOR_PRO')));
  if(price.unit_amount!==499||price.currency!=='usd'||price.recurring?.interval!=='month'||price.recurring?.interval_count!==1||!price.active)fail(503,'Stripe price must be active USD $4.99 monthly');
  const s=await stripe('checkout/sessions','POST',{mode:'subscription',customer:cid,success_url:base()+'/commerce/account.html?checkout=success',cancel_url:base()+'/commerce/account.html', 'line_items[0][price]':price.id,'line_items[0][quantity]':1,'subscription_data[metadata][creator_id]':id},'lm-checkout-'+id+'-'+Math.floor(Date.now()/1800000));
  return {url:s.url};
 }
 if(action==='portal'){
  if(!c.stripe_customer)fail(409,'No billing account yet');
  const x=await stripe('billing_portal/sessions','POST',{customer:c.stripe_customer,return_url:base()+'/commerce/account.html'});return {url:x.url};
 }
 if(action==='start'){
  if(!Object.hasOwn(titles,b.game))fail(400,'Unknown game');
  if(!c.verified_handle)fail(403,'Bring an eligible LIVE account to support for ownership verification.');
  const s=await rpc('lm_summary',{p_creator:id});if(!pro(c)&&s.minutes>=300)fail(402,'Five free LIVE hours used. Upgrade to Pro.');
  return rpc('lm_new_session',{p_creator:id,p_game:b.game});
 }
 if(action==='end'){await patch('lm_sessions','id=eq.'+uid(b.session_id)+'&creator_id=eq.'+id,{state:'ended',lease_until:new Date().toISOString()});return {ok:true}}
 if(action==='poll'){
  const session=await one('lm_sessions','id=eq.'+uid(url.searchParams.get('session'))+'&creator_id=eq.'+id);
  if(!session)fail(404,'Session not found');
  const after=integer(Number(url.searchParams.get('after')||0),0,Number.MAX_SAFE_INTEGER);
  const active=session.state==='live'&&Date.parse(session.lease_until)>Date.now();
  return {state:session.state,active,events:active?await db('lm_events?session_id=eq.'+session.id+'&seq=gt.'+after+'&select=seq,payload&order=seq.asc&limit=200'):[]};
 }
 if(action==='connect'){
  if(env.ENABLE_CONNECT_PAYMENTS!=='true')fail(503,'Creator payouts not enabled');
  let aid=c.stripe_account;if(!aid){const a=await stripe('accounts','POST',{type:'express',email:c.email,'capabilities[card_payments][requested]':true,'capabilities[transfers][requested]':true},'lm-connect-'+id);aid=a.id;await patch('lm_creators','id=eq.'+id,{stripe_account:aid})}
  const link=await stripe('account_links','POST',{account:aid,type:'account_onboarding',refresh_url:base()+'/commerce/account.html',return_url:base()+'/commerce/account.html'});return {url:link.url};
 }
 if(action==='agency'){
  if(c.role!=='agency'&&c.role!=='admin')fail(403,'Agency access required');
  return {referrals:await db('lm_creators?agency_id=eq.'+id+'&select=display_name,plan,subscription_status,created_at'),commissions:await db('lm_referrals?agency_id=eq.'+id+'&select=invoice_id,commission_cents,state,created_at')};
 }
 if(action==='enterprise'||action==='campaign-create'||action==='campaign-add'){
  if(!['enterprise','admin'].includes(c.role))fail(403,'Enterprise access required');
  if(action==='campaign-create')return db('lm_campaigns','POST',{owner_id:id,title:short(b.title,120)||fail(400,'Title required'),brand:short(b.brand,100)||fail(400,'Brand required')});
  if(action==='campaign-add'){
   const campaign=uid(b.campaign_id);if(!await one('lm_campaigns','id=eq.'+campaign+'&owner_id=eq.'+id))fail(404,'Campaign unavailable');
   return db('lm_campaign_creators','POST',{campaign_id:campaign,creator_id:uid(b.creator_id)},'resolution=ignore-duplicates,return=minimal');
  }
  const campaigns=await db('lm_campaigns?owner_id=eq.'+id+'&order=created_at.desc&limit=50');
  for(const camp of campaigns){camp.members=await db('lm_campaign_creators?campaign_id=eq.'+camp.id+'&select=creator_id');camp.orders=await db('lm_shop_orders?campaign_id=eq.'+camp.id+'&select=creator_id,net_cents,observed_at&limit=1000');}
  return {campaigns};
 }
 fail(404,'Unknown action');
}
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{const result=await dispatch(req);res.statusCode=200;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result??{ok:true}))}
 catch(e){res.statusCode=e.status||500;res.setHeader('Content-Type','application/json');if(!e.status)console.error('Platform failure',e.name);res.end(JSON.stringify({error:e.status?e.message:'Internal service error'}))}
}
module.exports={handler,signature,pro};
