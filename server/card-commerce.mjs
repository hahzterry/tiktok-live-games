import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
export const PRICES = Object.freeze({standard:1499,textured:2499});
const CREWS = ['BOLT','ORBIT','WAVE'];
const HASH = /^[a-f0-9]{64}$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const hash = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('base64url');
const equal = (a,b) => timingSafeEqual(Buffer.from(hash(String(a)),'hex'),Buffer.from(hash(String(b)),'hex'));
class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
const err = (status,message) => {throw new HttpError(status,message);};
export function validateOrder(body) {
  const name=typeof body?.name==='string'?body.name.trim().normalize('NFKC'):'';
  if(!/^[\p{L}\p{N} ._'’-]{1,24}$/u.test(name))err(400,'Use a 1–24 character display name: letters, numbers, spaces or simple punctuation.');
  if(!CREWS.includes(body.crew)||!Object.hasOwn(PRICES,body.finish))err(400,'Choose a valid crew and finish.');
  if(body.consent!==true)err(400,'Confirm that you may use this display name.');
  return {card_name:name,crew:body.crew,finish:body.finish,amount:PRICES[body.finish]};
}
export function webhookValid(body,header,key,now=Date.now()){
  const fields=String(header||'').split(',').map(v=>v.trim().split('='));
  const time=fields.find(([k])=>k==='t')?.[1];
  if(!/^\d{1,12}$/.test(time||'')||Math.abs(now/1000-Number(time))>300)return false;
  const expected=createHmac('sha256',key).update(time+'.'+body).digest('hex');
  return fields.some(([k,v])=>k==='v1'&&HASH.test(v||'')&&equal(v,expected));
}
const publicOrder = o => ({payment:o.payment_state,fulfillment:o.fulfillment,tag:o.tag_state,serial:o.serial||null,testMode:o.test_mode});
const safeAdmin = o => ({id:o.id,created_at:o.created_at,stripe_session_id:o.stripe_session_id,card_name:o.card_name,crew:o.crew,finish:o.finish,amount:o.amount,...publicOrder(o)});
function required(env,key){const v=env[key];if(!v)err(503,'Card commerce is not configured.');return v;}
function config(env){
  const base=new URL(required(env,'CARD_PUBLIC_URL'));
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)err(503,'Card public URL must be an HTTPS origin.');
  const stripe=required(env,'STRIPE_SECRET_KEY');
  if(!/^(sk|rk)_(test|live)_/.test(stripe))err(503,'Stripe key is not configured.');
  return {origin:base.origin,stripe,test:stripe.includes('_test_'),db:required(env,'SUPABASE_URL').replace(/\/$/,''),key:required(env,'SUPABASE_SERVICE_ROLE_KEY'),tax:env.CARD_AUTOMATIC_TAX==='true'};
}
function query(fields) {return new URLSearchParams(fields).toString();}
function json(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});}
export function makeHandler(env=process.env,fetcher=fetch){
  return async function handler(req){
    try{
      const url=new URL(req.url),action=url.searchParams.get('action')||'';
      if(req.method!=='POST')return json({error:'Use POST.'},405);
      const c=config(env);
      if(action!=='webhook'&&req.headers.get('origin')&&req.headers.get('origin')!==c.origin)err(403,'Origin not permitted.');
      async function db(method,filter='',data){
        const headers={apikey:c.key,Authorization:'Bearer '+c.key,'Content-Type':'application/json',Prefer:'return=representation'};
        const r=await fetcher(c.db+'/rest/v1/lm_card_orders'+(filter?'?'+filter:''),{method,headers,...(data?{body:JSON.stringify(data)}:{})});
        if(!r.ok)err(502,'Card registry is temporarily unavailable.');
        return r.json();
      }
      const find=async fields=>(await db('GET',query({...fields,limit:'1'})))[0];
      const patch=async (fields,data)=>db('PATCH',query(fields),data);
      async function stripe(path,form,idempotency){
        const r=await fetcher('https://api.stripe.com/v1'+path,{method:form?'POST':'GET',headers:{Authorization:'Bearer '+c.stripe,'Stripe-Version':'2025-09-30.clover',...(form?{'Content-Type':'application/x-www-form-urlencoded'}:{}),...(idempotency?{'Idempotency-Key':idempotency}:{})},...(form?{body:new URLSearchParams(form)}:{})});
        if(!r.ok)err(502,'Checkout service is temporarily unavailable.');
        return r.json();
      }
      async function settle(session){
        const id=session.metadata?.lm_order_id;
        if(!UUID.test(id||'')||session.payment_status!=='paid'||session.mode!=='payment')return null;
        const o=await find({id:'eq.'+id});
        if(!o||o.stripe_session_id!==session.id||o.test_mode!==!session.livemode||session.currency!==o.currency||session.amount_subtotal!==o.amount||!session.payment_intent||typeof session.payment_intent!=='string')return null;
        // Never resurrect a refunded/disputed order or overwrite fulfilled state.
        const changed=await patch({id:'eq.'+id,payment_state:'eq.pending'},{payment_state:'paid',payment_intent:session.payment_intent});
        return changed[0]||o;
      }
      const raw=await req.text();
      if(raw.length>1000000)err(413,'Request too large.');
      if(action==='webhook'){
        if(!webhookValid(raw,req.headers.get('stripe-signature'),required(env,'CARD_STRIPE_WEBHOOK_SECRET')))err(400,'Invalid webhook signature.');
        let e;try{e=JSON.parse(raw);}catch{err(400,'Invalid event.');}
        if(e.type==='checkout.session.completed'||e.type==='checkout.session.async_payment_succeeded'){
          // Retrieve canonical Stripe data rather than trusting browser or webhook fields alone.
          const id=e.data?.object?.id;
          if(typeof id==='string'&&/^cs_(test|live)_[A-Za-z0-9_]+$/.test(id))await settle(await stripe('/checkout/sessions/'+id));
        }else if(e.type==='charge.refunded'||e.type==='charge.dispute.created'){
          const pi=e.data?.object?.payment_intent;
          if(typeof pi==='string'&&/^pi_[A-Za-z0-9_]+$/.test(pi)){
            await patch({payment_intent:'eq.'+pi},{payment_state:'blocked',tag_state:'revoked'});
            // A refund may arrive before checkout settlement. Look up the canonical PI's order reference.
            const intent=await stripe('/payment_intents/'+pi);
            const orderId=intent.metadata?.lm_order_id;
            if(UUID.test(orderId||'')&&intent.id===pi){
              const order=await find({id:'eq.'+orderId});
              if(order&&order.test_mode===!intent.livemode&&(!order.payment_intent||order.payment_intent===pi)){
                await patch({id:'eq.'+orderId},{payment_state:'blocked',tag_state:'revoked',payment_intent:pi});
              }
            }
          }
        }
        return json({received:true});
      }
      if(raw.length>8192)err(413,'Request too large.');
      let body;try{body=JSON.parse(raw||'{}');}catch{err(400,'Invalid JSON.');}
      if(!body||typeof body!=='object'||Array.isArray(body))err(400,'Invalid request.');
      if(action==='checkout'){
        if(env.CARD_COMMERCE_ENABLED!=='true')err(503,'Physical card ordering is not open yet.');
        const card=validateOrder(body);
        const id=randomUUID(),lookup=secret();
        await db('POST','',{id,...card,lookup_hash:hash(lookup),test_mode:c.test});
        const session=await stripe('/checkout/sessions',{
          mode:'payment','payment_method_types[0]':'card',
          'line_items[0][quantity]':'1','line_items[0][price_data][currency]':'usd','line_items[0][price_data][unit_amount]':String(card.amount),'line_items[0][price_data][product_data][name]':'LiveMini Card League — '+card.finish+' edition',
          'shipping_address_collection[allowed_countries][0]':'US','automatic_tax[enabled]':String(c.tax),
          'metadata[lm_order_id]':id,'payment_intent_data[metadata][lm_order_id]':id,
          success_url:c.origin+'/collectibles/status.html#'+lookup,cancel_url:c.origin+'/collectibles/'
        },'lm-card-'+id);
        if(!session.url||!session.id)err(502,'Checkout session not returned.');
        const checkoutUrl=new URL(session.url);if(checkoutUrl.protocol!=='https:'||checkoutUrl.hostname!=='checkout.stripe.com')err(502,'Invalid checkout URL.');
        await patch({id:'eq.'+id},{stripe_session_id:session.id});
        return json({checkoutUrl:session.url,testMode:c.test});
      }
      if(action==='status'){
        if(!TOKEN.test(body.token||''))err(400,'Invalid order link.');
        let o=await find({lookup_hash:'eq.'+hash(body.token)});if(!o)err(404,'Order not found.');
        if(o.payment_state==='pending'&&o.stripe_session_id){await settle(await stripe('/checkout/sessions/'+encodeURIComponent(o.stripe_session_id)));o=await find({id:'eq.'+o.id});}
        return json(publicOrder(o));
      }
      if(action==='verify'){
        if(!TOKEN.test(body.token||''))err(404,'Card not recognized.');
        const o=await find({tag_hash:'eq.'+hash(body.token)});
        if(!o||o.payment_state!=='paid'||o.tag_state!=='active')err(404,'Card tag is not active or recognized.');
        // No customer name, checkout id, address, order history or private token here.
        return json({serial:o.serial,crew:o.crew,finish:o.finish,testMode:o.test_mode,activatedAt:o.activated_at,verification:'Registered static tag URL; not cryptographic proof of the physical chip.'});
      }
      if(!action.startsWith('admin-'))err(404,'Unknown action.');
      const admin=required(env,'CARD_ADMIN_KEY');
      if(admin.length<32||!equal(req.headers.get('authorization')||'','Bearer '+admin))err(401,'Admin authorization required.');
      if(action==='admin-list'){
        const orders=await db('GET',query({order:'created_at.desc',limit:'100',...(body.pendingOnly===true?{payment_state:'eq.pending'}:{})}));
        return json({orders:orders.map(safeAdmin)});
      }
      if(!UUID.test(body.id||''))err(400,'Invalid order ID.');
      let o=await find({id:'eq.'+body.id});if(!o)err(404,'Order not found.');
      if(action==='admin-sync'){
        if(o.stripe_session_id&&o.payment_state==='pending'){await settle(await stripe('/checkout/sessions/'+encodeURIComponent(o.stripe_session_id)));o=await find({id:'eq.'+o.id});}
        return json(safeAdmin(o));
      }
      if(action==='admin-revoke'){
        const changed=await patch({id:'eq.'+o.id},{tag_state:'revoked'});return json(safeAdmin(changed[0]));
      }
      if(o.payment_state!=='paid')err(409,'A paid, unblocked order is required.');
      if(action==='admin-prepare'){
        // Require explicit rotation if the previous URL was lost. Rotation invalidates old tags.
        if(o.tag_state!=='none'&&body.rotate!==true)err(409,'Already prepared; explicit rotation is required.');
        const tag=secret(),serial=o.serial||'LM-'+randomBytes(8).toString('hex').toUpperCase();
        const changed=await patch({id:'eq.'+o.id,payment_state:'eq.paid',tag_hash:o.tag_hash?'eq.'+o.tag_hash:'is.null'},{serial,tag_hash:hash(tag),tag_state:'prepared',activated_at:null});
        if(!changed.length)err(409,'Order changed; reload first.');
        return json({order:safeAdmin(changed[0]),tagUrl:c.origin+'/collectibles/verify.html#'+tag});
      }
      if(action==='admin-activate'){
        if(body.tested!==true||!TOKEN.test(body.token||'')||o.tag_state!=='prepared'||!equal(hash(body.token),o.tag_hash))err(409,'Confirm the programmed tag and supply its current token.');
        const changed=await patch({id:'eq.'+o.id,payment_state:'eq.paid',tag_state:'eq.prepared',tag_hash:'eq.'+o.tag_hash},{tag_state:'active',fulfillment:'printed',activated_at:new Date().toISOString()});
        if(!changed.length)err(409,'Order changed; reload first.');
        return json(safeAdmin(changed[0]));
      }
      if(action==='admin-ship'){
        if(o.tag_state!=='active'||o.fulfillment!=='printed')err(409,'Activate the printed card first.');
        const changed=await patch({id:'eq.'+o.id,payment_state:'eq.paid',tag_state:'eq.active',fulfillment:'eq.printed'},{fulfillment:'shipped'});
        if(!changed.length)err(409,'Order changed; reload first.');
        return json(safeAdmin(changed[0]));
      }
      err(404,'Unknown action.');
    }catch(e){if(e instanceof HttpError)return json({error:e.message},e.status);console.error('card-commerce request failed',e?.name||'Error');return json({error:'Card service unavailable. Please try again later.'},500);}
  };
}
