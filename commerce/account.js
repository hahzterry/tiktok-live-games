(()=>{'use strict';
const $=id=>document.getElementById(id), params=new URLSearchParams(location.search);
const state={config:null,auth:null,me:null,session:null,after:0,poll:null,campaigns:[]};
const notice=(s,error=false)=>{$('notice').textContent=s;$('notice').classList.toggle('error',error)};
function safe(fn){return async e=>{e?.preventDefault();const btn=e?.submitter||e?.currentTarget;if(btn?.tagName==='BUTTON')btn.disabled=true;try{await fn(e)}catch(err){notice(err.message||'Request failed',true)}finally{if(btn?.tagName==='BUTTON'&&!['start','end','connect'].includes(btn.id))btn.disabled=false;else if(btn?.id==='start')btn.disabled=!!state.session||!state.me?.verified_handle||(state.me?.plan!=='pro'&&state.me?.summary.minutes>=300);else if(btn?.id==='end')btn.disabled=!state.session;else if(btn?.id==='connect')btn.disabled=!state.config?.connect}}}
const json=async(r)=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error_description||d.msg||d.message||d.error||'Request failed ('+r.status+')');return d};
function save(a){state.auth=a;try{sessionStorage.setItem('lm-auth',JSON.stringify(a))}catch{}}
async function authApi(path,body){if(!state.config?.url||!state.config?.key)throw new Error('Supabase authentication is not configured yet');return json(await fetch(state.config.url+'/auth/v1/'+path,{method:'POST',headers:{apikey:state.config.key,'Content-Type':'application/json'},body:JSON.stringify(body)}))}
async function authToken(){const a=state.auth;if(!a?.access_token)throw new Error('Sign in first');if(a.expires_at&&a.expires_at<Date.now()/1000+45&&a.refresh_token){save(await authApi('token?grant_type=refresh_token',{refresh_token:a.refresh_token}));}return state.auth.access_token}
async function api(action,body,query={},publicRoute=false){
 const search=new URLSearchParams({action,...query});const headers={'Content-Type':'application/json'};
 if(!publicRoute)headers.Authorization='Bearer '+await authToken();
 return json(await fetch('/api/platform?'+search,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'}))
}
function table(el,headers,rows){el.replaceChildren();if(!rows.length){el.textContent='No recorded activity yet.';return}const wrap=document.createElement('div');wrap.className='table-wrap';const t=document.createElement('table'),h=document.createElement('tr');for(const v of headers){let c=document.createElement('th');c.textContent=v;h.append(c)}t.append(h);for(const row of rows){const tr=document.createElement('tr');for(const v of row){const td=document.createElement('td');td.textContent=v??'—';tr.append(td)}t.append(tr)}wrap.append(t);el.append(wrap)}
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
const num=n=>Number(n||0).toLocaleString();
function csv(file,rows){const val=v=>{let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(val).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function rank(){const r=await api('leaderboard',undefined,{},true);table($('rank'),['Creator','Reported Coins','Gifts'],r.map(x=>[x.display_name,num(x.coins),num(x.gifts)]))}
async function load(){
 const m=state.me=await api('me');$('auth').hidden=true;$('dash').hidden=false;$('logout').hidden=false;
 $('plan').textContent=m.plan==='pro'?'Creator Pro':'Free';$('quota').textContent=num(m.summary.minutes)+' connected minutes · '+(m.plan==='pro'?'no plan cap':Math.max(0,300-m.summary.minutes)+' of 300 minutes remaining');
 $('coins').textContent=num(m.summary.coins);$('gifts').textContent=num(m.summary.gifts);$('handle').textContent=m.verified_handle?'Verified creator: @'+m.verified_handle:'LIVE not verified. Contact support to verify your account.';
 if(!state.session&&m.active_session){state.session=m.active_session;state.after=0;$('end').disabled=false;poll()}
 $('start').disabled=!m.verified_handle||(m.plan!=='pro'&&m.summary.minutes>=300)||!!state.session;
 $('upgrade').hidden=m.plan==='pro';$('creatorId').textContent=m.id;$('display').value=m.display_name;$('rankOpt').checked=m.public_rank;
 table($('audience'),['Viewer (pseudonym)','Reported Coins','Events'],m.summary.audience.map(x=>[x.viewer,num(x.coins),num(x.events)]));
 $('advanced').hidden=m.plan!=='pro';table($('gameStats'),['Game','Sessions','Events','Gifts','Reported Coins'],m.advanced.map(x=>[(window.TL_CATALOGUE||[]).find(g=>g.slug===x.game)?.title||x.game,x.sessions,x.events,x.gifts,x.coins]));
 $('connect').disabled=!state.config.connect;$('connectState').textContent=state.config.connect?(m.connect_account?'Stripe account created; eligibility confirmed at checkout.':'Payout onboarding required.'):'Independent payments are not enabled yet.';
 $('supportLink').hidden=!state.config.connect||!m.connect_account;$('supportLink').href='support.html?creator='+m.id;
 table($('paymentRows'),['Transaction','Gross','Platform fee','Status'],m.payments.map(x=>[x.id,money(x.amount),money(x.fee),x.state]));
 $('agency').hidden=!['agency','admin'].includes(m.role);$('enterprise').hidden=!['enterprise','admin'].includes(m.role);
 if(!$('agency').hidden){const a=await api('agency');$('refLink').textContent=location.origin+'/commerce/account.html?ref='+m.id;table($('agencyRows'),['Invoice','Commission','State'],a.commissions.map(x=>[x.invoice_id,money(x.commission_cents),x.state]));const text=document.createElement('p');text.textContent=a.referrals.length+' referred creators';$('agencyRows').prepend(text)}
 if(!$('enterprise').hidden)await campaigns();
 await rank().catch(()=>{});
 notice(params.has('checkout')?'Checkout returned. Your plan updates after Stripe verifies payment; use Refresh.':'Account ready.');
}
async function campaigns(){const r=await api('enterprise');state.campaigns=r.campaigns;$('campaignSelect').replaceChildren();const rows=[];for(const c of r.campaigns){const o=document.createElement('option');o.value=c.id;o.textContent=c.title;$('campaignSelect').append(o);const counts=new Map(c.members.map(m=>[m.creator_id,{orders:0,cents:0}]));for(const order of c.orders){const x=counts.get(order.creator_id)||{orders:0,cents:0};x.orders++;x.cents+=order.net_cents;counts.set(order.creator_id,x)}for(const [creator,x] of [...counts].sort((a,b)=>b[1].cents-a[1].cents)){rows.push([c.title,c.brand,creator,x.orders,money(x.cents)])}if(!counts.size)rows.push([c.title,c.brand,'No creators',0,money(0)])}table($('campaigns'),['Campaign','Brand','Creator ID','Orders','Net sales (USD)'],rows);state.campaignRows=rows}
async function sign(mode){const email=$('email').value,password=$('password').value;if(!$('login').reportValidity())return;
 const a=await authApi(mode==='signup'?'signup':'token?grant_type=password',{email,password});
 if(!a.access_token){notice('Check your inbox to confirm your email, then sign in.');$('password').value='';return}
 save(a);$('password').value='';await load();const ref=params.get('ref')||sessionStorage.getItem('lm-ref');if(ref&&!state.me.agency_id){try{await api('refer',{agency_id:ref});sessionStorage.removeItem('lm-ref');await load()}catch(e){notice(e.message,true)}}
}
async function redirect(action){const x=await api(action,{});if(!x.url||new URL(x.url).protocol!=='https:')throw new Error('Secure checkout unavailable');location.assign(x.url)}
async function poll(){
 const session=state.session;if(!session)return;
 try{const r=await api('poll',undefined,{session:session.id,after:state.after});if(state.session!==session)return;
 $('liveStatus').textContent=r.active?'Connected · trusted relay active':r.state==='pending'?'Awaiting authorized connector…':r.state==='limit'?'Free LIVE limit reached. Upgrade to continue.':r.state==='ended'?'Session ended.':'Relay disconnected; gameplay delivery paused.';
 if(!r.active){$('liveFrame').hidden=true;if(['ended','limit'].includes(r.state)){state.session=null;$('end').disabled=true;await load();return}}
 else {const f=$('liveFrame');f.hidden=false;if(!f.getAttribute('src'))f.src='../games/'+session.game+'/?panel=1';const engine=f.contentWindow?.TikLive;if(engine)for(const e of r.events){engine.emit(e.payload);state.after=e.seq}}
 }catch(e){$('liveFrame').hidden=true;$('liveStatus').textContent='Connection paused: '+e.message}
 if(state.session===session)state.poll=setTimeout(poll,1500)
}
$('login').onsubmit=safe(()=>sign('login'));$('signup').onclick=safe(()=>sign('signup'));
$('logout').onclick=safe(async()=>{if(state.session)await api('end',{session_id:state.session.id}).catch(()=>{});try{await fetch(state.config.url+'/auth/v1/logout',{method:'POST',headers:{apikey:state.config.key,Authorization:'Bearer '+await authToken()}})}catch{}sessionStorage.removeItem('lm-auth');location.reload()});
$('upgrade').onclick=safe(()=>redirect('checkout'));$('portal').onclick=safe(()=>redirect('portal'));$('connect').onclick=safe(()=>redirect('connect'));$('refresh').onclick=safe(load);$('rankRefresh').onclick=safe(rank);
$('settings').onsubmit=safe(async()=>{await api('settings',{display_name:$('display').value,public_rank:$('rankOpt').checked});await load()});
$('start').onclick=safe(async()=>{if(state.session)return;const s=await api('start',{game:$('game').value});state.session=s;state.after=0;$('liveFrame').removeAttribute('src');$('end').disabled=false;$('start').disabled=true;poll()});
$('end').onclick=safe(async()=>{if(state.session)await api('end',{session_id:state.session.id});state.session=null;clearTimeout(state.poll);$('liveFrame').hidden=true;$('liveFrame').removeAttribute('src');$('liveStatus').textContent='Session ended.';await load()});
$('report').onclick=()=>csv('livemini-monthly-analytics.csv',[['Metric','Value'],['Connected minutes',state.me.summary.minutes],['Reported Coins',state.me.summary.coins],['Gift events',state.me.summary.gifts],['Viewer','Coins','Events'],...state.me.summary.audience.map(x=>[x.viewer,x.coins,x.events]),['Game','Sessions','Events','Gifts','Coins'],...state.me.advanced.map(x=>[x.game,x.sessions,x.events,x.gifts,x.coins])]);
$('campaign').onsubmit=safe(async()=>{await api('campaign-create',{title:$('campaignTitle').value,brand:$('campaignBrand').value});$('campaign').reset();await campaigns()});
$('member').onsubmit=safe(async()=>{await api('campaign-add',{campaign_id:$('campaignSelect').value,creator_id:$('memberId').value});await campaigns()});
$('campaignExport').onclick=()=>csv('livemini-campaign-report.csv',[['Campaign','Brand','Creator','Orders','Net sales (USD)'],...(state.campaignRows||[])]);
(async()=>{try{for(const g of window.TL_CATALOGUE||[]){const o=document.createElement('option');o.value=g.slug;o.textContent=g.title;$('game').append(o)}
 state.config=await api('config',undefined,{},true);if(params.get('ref'))sessionStorage.setItem('lm-ref',params.get('ref'));
 const h=new URLSearchParams(location.hash.slice(1));if(h.get('access_token')){save({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_at:Number(h.get('expires_at'))});history.replaceState(null,'',location.pathname+location.search)}
 else {try{state.auth=JSON.parse(sessionStorage.getItem('lm-auth'))}catch{}}
 if(state.auth?.access_token)await load();else notice(state.config.url?'Sign in or create a free account.':'Account services are not configured. Practice is still available.');
}catch(e){notice(e.message,true)}})();
})();
