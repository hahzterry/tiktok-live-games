(() => {
 const modal=document.getElementById('lmEnterprise');
 document.querySelectorAll('[data-enterprise]').forEach(el=>el.addEventListener('click',()=>modal.showModal()));
 modal?.querySelector('.close')?.addEventListener('click',()=>modal.close());
 modal?.querySelector('form')?.addEventListener('submit',e=>{
  e.preventDefault();const data=new FormData(e.target);
  const subject='LiveMini.games Enterprise inquiry — '+data.get('company');
  const body='Name: '+data.get('name')+'\nCompany: '+data.get('company')+'\nEmail: '+data.get('email')+'\n\n'+data.get('message');
  location.href='mailto:hahz5d@pm.me?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  modal.close();
 });
})();
