export const $=id=>document.getElementById(id);
export const symbols={BOLT:'ϟ',ORBIT:'◎',WAVE:'≈'};
export async function api(action,body={},key=''){
  let r;try{r=await fetch('/api/cards?action='+encodeURIComponent(action),{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'});}catch{throw new Error('Card service unavailable. Check your connection.');}
  let data;try{data=await r.json();}catch{throw new Error('Card service is not configured on this server.');}
  if(!r.ok)throw new Error(data.error||'Card request failed.');
  return data;
}
export function status(message,error=false){const el=$('status');el.textContent=message;el.className='status'+(error?' error':'');}
export function token(){return location.hash.slice(1);}
export function detail(label,value){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;row.append(dt,dd);return row;}
