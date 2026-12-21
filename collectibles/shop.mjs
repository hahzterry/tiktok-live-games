import {$,api,status,symbols} from './shared.mjs';
const form=$('order-form');
function preview(){const c=$('crew').value;$('preview').dataset.crew=c;$('preview-symbol').textContent=symbols[c];$('preview-crew').textContent=c+' CREW';$('preview-name').textContent=$('name').value.trim()||'YOUR NAME';$('price').textContent=$('finish').value==='textured'?'$24.99':'$14.99';}
form.addEventListener('input',preview);preview();
form.addEventListener('submit',async event=>{
  event.preventDefault();$('checkout').disabled=true;status('Creating your checkout…');
  try{const result=await api('checkout',{name:$('name').value,crew:$('crew').value,finish:$('finish').value,consent:$('consent').checked});location.assign(result.checkoutUrl);}
  catch(e){status(e.message,true);$('checkout').disabled=false;}
});
