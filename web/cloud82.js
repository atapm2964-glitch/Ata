/* Server edition. All remote writes are explicit; no silent data overwrite. */
'use strict';
(async function(){
 const panel=document.createElement('details');panel.id='av82-cloud';
 panel.style.cssText='position:fixed;top:env(safe-area-inset-top,8px);inset-inline-end:8px;z-index:19000;max-width:min(94vw,420px);max-height:85vh;overflow:auto;background:var(--surface,#fff);color:var(--ink,#18263a);padding:10px 16px;border:1px solid #859bb3;border-radius:20px;font:14px/1.9 Tahoma,sans-serif;box-shadow:0 12px 32px #18354a30';
 panel.innerHTML='<summary style="cursor:pointer;min-height:44px;display:flex;align-items:center">حساب و سرور · ۸۲</summary><p id="cloud-account">در حال اتصال…</p><p>ذخیره روی سرور دستی است؛ پیش از خروج ذخیره کنید. سقف پشتیبان سرور ۳۲MiB است.</p><button id="cloud-save">ذخیرهٔ کامل روی سرور</button> <button id="cloud-load">دریافت پشتیبان سرور</button> <button id="cloud-logout">خروج از حساب</button><p id="cloud-status" role="status" aria-live="polite"></p>';
 document.body.append(panel);
 const reveal=()=>document.documentElement.style.visibility='visible';
 for(const button of panel.querySelectorAll('button'))button.style.cssText='font:inherit;min-height:44px;padding:8px;margin:4px;border:1px solid #8196b0;border-radius:12px;cursor:pointer';
 const message=text=>panel.querySelector('#cloud-status').textContent=text;
 let me=null,revision=null,busy=false,status={active:false,reason:'missing'};
 const failClosed=()=>{status={active:false,reason:'clock'};return status;};
 async function request(path,method='GET',body){
  const r=await fetch('/api/v1/'+path,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(30000),headers:{...(body?{'Content-Type':'application/json'}:{}),...(me?{'X-CSRF-Token':me.csrf,'X-Account-Username':me.username}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(r.status===401){failClosed();throw Error('نشست پایان یافته؛ از صفحهٔ اصلی دوباره وارد شوید.');}
  if(r.status===403){const error=await r.json().catch(()=>({}));if(error.error==='Account changed'){failClosed();throw Error('حساب در برگهٔ دیگری تغییر کرده است؛ این صفحه را ببندید و از صفحهٔ ورود ادامه دهید.');}}
  if(r.status===409)throw Error('تعارض نسخه: ابتدا پشتیبان تازهٔ سرور را دریافت و جداگانه ذخیره کنید. اطلاعات بازنویسی نشد.');
  if(r.status===413)throw Error('پشتیبان بزرگ‌تر از سقف سرور است؛ آن را به‌صورت فایل محلی نگه دارید.');
  if(!r.ok)throw Error('درخواست سرور انجام نشد ('+r.status+').');
  return r.json();
 }
 // Function bindings from the verified application are overridden only for entitlement authority.
 proCachedStatus=function(){return status;};
 proStatus=async function(){try{status=await request('license');return status;}catch{return failClosed();}};
 proAccess=async function(){return (await proStatus()).active;};
 verifyProCode=async function(){return false;}; // Previewing a code must not redeem it.
 proActivateCode=async function(input){try{const result=await request('license/redeem','POST',{code:String(input).trim()});status=result.result;return result;}catch{failClosed();return {ok:false,result:{active:false,reason:'invalid'}};}};
 const norm=v=>String(v||'').normalize('NFC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\s+/g,' ').trim();
 const serverProStatus=proStatus;
 proStatus=async function(person=profile){
  if(!me||!person||norm(person.first||person.name)!==norm(me.first)||norm(person.last||person.family)!==norm(me.last))return failClosed();
  return serverProStatus();
 };
 if(location.protocol==='file:' || location.hostname==='appassets.androidplatform.net' || location.hostname==='appassets.atavision.test'){
  const localDesktop=location.hostname==='appassets.atavision.test';
  panel.open=true;panel.querySelector('#cloud-account').textContent=localDesktop?'سرور محلی را جداگانه اجرا و http://localhost:3000 را وارد کنید، یا نشانی HTTPS سرورتان را بدهید. این EXE خودش سرور را اجرا نمی‌کند. پیش از مهاجرت از دادهٔ قدیمی پشتیبان کامل بگیرید.':'نسخهٔ سرورمحور: نشانی HTTPS سرور خود را باز کنید. localhost کامپیوتر از گوشی در دسترس نیست. دادهٔ قدیمی روی همین دستگاه باقی می‌ماند؛ پیش از مهاجرت پشتیبان کامل بگیرید.';
  for(const b of panel.querySelectorAll('button'))b.disabled=true;
  const input=document.createElement('input');input.type='url';input.placeholder=localDesktop?'http://localhost:3000':'https://your-server.example';input.setAttribute('aria-label','نشانی سرور');input.dir='ltr';
  const go=document.createElement('button');go.textContent='بازکردن سرور';go.onclick=()=>{try{const u=new URL(input.value);const localAllowed=localDesktop&&u.protocol==='http:'&&u.hostname==='localhost';if((u.protocol!=='https:'&&!localAllowed)||u.username||u.password)throw Error();location.assign(u.origin+'/');}catch{message(localDesktop?'نشانی HTTPS یا http://localhost با پورت سرور محلی وارد کنید.':'نشانی HTTPS معتبر وارد کنید.');}};
  panel.append(input,go);reveal();return;
 }
 try{
  me=await request('auth/me');status=me.entitlement;
  panel.querySelector('#cloud-account').textContent=me.first+' '+me.last+' · '+me.username;
  const ownerKey='atavision_server82_local_owner',owner=localStorage.getItem(ownerKey);
  if(owner && owner!==me.username){
   // Never expose the previous account's cached study state to the next account.
   document.body.replaceChildren(panel);panel.open=true;
   for(const b of panel.querySelectorAll('button'))b.disabled=true;
   message('دادهٔ محلی متعلق به حساب دیگری است. در همان مرورگر به حساب قبلی بازگردید و پشتیبان بگیرید، یا برای حساب جدید از نمایهٔ جداگانهٔ مرورگر استفاده کنید. داده‌ای حذف نشد.');
   const back=document.createElement('a');back.href='/';back.textContent='بازگشت به ورود';panel.append(back);reveal();return;
  }
  // Existing v80 data is never silently claimed or synced under a new account.
  if(!owner && localStorage.getItem('fizikland_profile') && !confirm('دادهٔ محلی در این مرورگر وجود دارد. آیا متعلق به همین حساب است؟ تأیید، فقط مالکیت محلی را ثبت می‌کند و هنوز چیزی به سرور نمی‌فرستد.')){location.assign('/');return;}
  localStorage.setItem(ownerKey,me.username);
  const old=await request('backup');revision=old.revision;
  const gallery=await request('art');
  const label=document.createElement('label');label.textContent=' تصویر بزرگ (۱۵۳۶۰×۹۶۰۰): ';
  const select=document.createElement('select');select.setAttribute('aria-label','انتخاب تصویر بزرگ');
  for(const id of Object.keys(gallery.items)){const option=document.createElement('option');option.value=id;option.textContent=id;select.append(option);}
  const link=document.createElement('a');link.textContent='دریافت تصویر';link.href='/media/'+select.value;link.download='';
  select.onchange=()=>link.href='/media/'+select.value;
  label.append(select);panel.append(label,link);
  proRefreshAnalysisIcon(status);reveal();
 }catch(e){document.body.replaceChildren(panel);panel.open=true;message(e.message);reveal();return;}
 async function operation(fn){if(busy)return;busy=true;for(const b of panel.querySelectorAll('button'))b.disabled=true;try{await fn();}catch(e){message(e.message||'خطا؛ دادهٔ محلی حفظ شد.');}finally{busy=false;for(const b of panel.querySelectorAll('button'))b.disabled=false;}}
 panel.querySelector('#cloud-save').onclick=()=>operation(async()=>{
  if(revision===null)throw Error('نسخهٔ سرور مشخص نیست. صفحه را دوباره باز کنید.');
  if(!confirm('پشتیبان کامل شامل مشخصات، پیشرفت، برنامه و فایل‌های مطالعه به این سرور ارسال شود؟'))return;
  let begun=false;
  try{beginFullOperation();begun=true;message('ساخت و ارسال پشتیبان کامل…');const backup=await makeCompleteBackup();
   if(new Blob([JSON.stringify({revision,backup})]).size>32*1024*1024)throw Error('پشتیبان بیش از ۳۲MiB است. از خروجی فایل محلی استفاده کنید.');
   const result=await request('backup','PUT',{revision,backup});revision=result.revision;message('پشتیبان کامل روی سرور ذخیره شد؛ نسخهٔ '+revision);
  }finally{if(begun)endFullOperation();}
 });
 panel.querySelector('#cloud-load').onclick=()=>operation(async()=>{
  message('دریافت پشتیبان…');const remote=await request('backup');if(!remote.body){revision=0;message('پشتیبانی روی سرور نیست.');return;}
  const bytes=new TextEncoder().encode(remote.body),hash=await crypto.subtle.digest('SHA-256',bytes),hex=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
  if(hex!==remote.sha256)throw Error('هش پشتیبان سرور مطابقت ندارد؛ بازیابی متوقف شد.');
  const parsed=JSON.parse(remote.body);
  let begun=false;try{beginFullOperation();begun=true;const ok=await restoreComplete(parsed);if(ok){revision=remote.revision;message('پشتیبان کامل بازیابی شد.');}else message('بازیابی لغو شد.');}finally{if(begun)endFullOperation();}
 });
 panel.querySelector('#cloud-logout').onclick=()=>operation(async()=>{
  if(!confirm('پیشرفت تازه فقط در صورت ذخیرهٔ دستی روی سرور باقی می‌ماند. خارج شوید؟'))return;
  await request('auth/logout','POST',{});failClosed();location.replace('/');
 });
 const refresh=async()=>{await proStatus();proRefreshAnalysisIcon(status);};
 window.addEventListener('offline',()=>{failClosed();proRefreshAnalysisIcon(status);message('اتصال قطع است؛ اشتراک تأیید نشده و ذخیره روی سرور ممکن نیست. دادهٔ محلی حفظ شد.');});
 window.addEventListener('online',refresh);
 // Do not restore a cached authenticated screen after logout or an account switch.
 window.addEventListener('pagehide',()=>{failClosed();document.documentElement.style.visibility='hidden';});
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){failClosed();proRefreshAnalysisIcon(status);}else refresh();});
 setInterval(refresh,60000);
})().catch(()=>{console.error('Server connection initialization failed');});
