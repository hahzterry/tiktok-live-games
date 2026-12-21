import {$,api,status,token,detail} from './shared.mjs';
let busy=false;
async function check(){if(busy)return;busy=true;$('refresh').disabled=true;status('Checking your order…');$('details').replaceChildren();try{const d=await api('status',{token:token()});status(d.testMode?'Test order — no commercial fulfillment.':'Order located.');$('details').append(detail('Payment',d.payment),detail('Production',d.fulfillment),detail('Card serial',d.serial||'Assigned after payment'));}catch(e){status(e.message,true);}finally{busy=false;$('refresh').disabled=false;}}
$('refresh').onclick=check;$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);status('Private order link copied.');}catch{status('Copy the address from your browser.',true);}};check();
