'use strict';
let register=false;
const $=id=>document.getElementById(id);
$('mode').onclick=()=>{register=!register;$('names').hidden=!register;$('first').required=register;$('last').required=register;$('submit').textContent=register?'ثبت‌نام':'ورود به حساب';$('mode').textContent=register?'حساب دارم':'ساخت حساب تازه';$('password').autocomplete=register?'new-password':'current-password';};
$('auth').onsubmit=async e=>{
 e.preventDefault();$('submit').disabled=true;$('mode').disabled=true;$('status').textContent='در حال اتصال…';
 try{
  const data={username:$('username').value.trim(),password:$('password').value};
  if(register){data.first=$('first').value.trim();data.last=$('last').value.trim();}
  const r=await fetch('/api/v1/auth/'+(register?'register':'login'),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!r.ok)throw Error(r.status===403?'ثبت‌نام توسط مدیر غیرفعال است.':r.status===409?'این شناسه در دسترس نیست.':r.status===429?'درخواست‌های زیاد؛ کمی بعد تلاش کنید.':'ورود ناموفق؛ اطلاعات و شرایط گذرواژه را بررسی کنید.');
  $('password').value='';location.assign('/app');
 }catch(error){$('status').textContent=error.message||'اتصال ممکن نشد.';}
 finally{$('submit').disabled=false;$('mode').disabled=false;}
};
