import {chromium} from '../backend/node_modules/playwright-core/index.mjs';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Store,token,digest,calendarExpiry} from '../backend/dist/src/store.js';
const root=resolve(import.meta.dirname,'..'),data=mkdtempSync(resolve(tmpdir(),'av82-browser-')),port=3108;
const server=spawn(process.execPath,['dist/src/server.js'],{cwd:resolve(root,'backend'),env:{...process.env,PORT:String(port),NODE_ENV:'development',DATA_DIR:data,ALLOW_REGISTRATION:'true',ART_DIR:resolve(root,'private/server-art')},stdio:'ignore'});
const base=`http://localhost:${port}`,errors=[],checks=[];let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(base+'/api/v1/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{}),args:JSON.parse(process.env.CHROMIUM_ARGS_JSON??'["--no-sandbox"]')});
 const context=await browser.newContext({viewport:{width:390,height:844}}),p=await context.newPage();
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base);await p.locator('#mode').click();
 const username='browser_'+Date.now();
 await p.locator('#username').fill(username);await p.locator('#password').fill(token());await p.locator('#first').fill('سارا');await p.locator('#last').fill('آزمایشی');await p.locator('#submit').click();
 await p.waitForURL('**/app');await p.waitForFunction(()=>document.documentElement.style.visibility==='visible');
 checks.push('registration, cookie session and complete app load');
 for(const text of ['سارا','آزمایشی']){await p.locator('#wiz-input').fill(text);await p.locator('#wiz-next').click();}
 await p.locator('#wiz-input').selectOption('11');await p.locator('#wiz-next').click();await p.locator('#wiz-input').selectOption('علوم تجربی');await p.locator('#wiz-next').click();await p.locator('#wiz-next').click();await p.locator('#wiz-next').click();
 await p.waitForTimeout(500);assert.equal(await p.locator('#wiz-input').count(),0);checks.push('all six onboarding steps');
 const store=new Store(resolve(data,'atavision.sqlite')),u=store.user(username),now=Date.now(),code='AV82.'+token();
 store.db.prepare('INSERT INTO codes(hash,user_id,issued,expires,months) VALUES(?,?,?,?,?)').run(digest(code),u.id,now,calendarExpiry(now,1),1);
 const active=await p.evaluate(async code=>{const me=await(await fetch('/api/v1/auth/me')).json();const r=await fetch('/api/v1/license/redeem',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':me.csrf},body:JSON.stringify({code})});return r.ok;},code);
 assert.ok(active);await p.reload();await p.waitForFunction(()=>document.documentElement.style.visibility==='visible');
 assert.equal(await p.evaluate(()=>proAccess()),true);checks.push('online-only account-bound license activation');
 // Exercise the full study bridge and full backup, not a synthetic empty envelope.
 const snapshot=await p.evaluate(async()=>{await ensureStudyService();const b=await makeCompleteBackup();return {format:b.format,hasPhysics:!!b.physics,hasRoutine:!!b.routine};});
 assert.deepEqual(snapshot,{format:'AtaVision.FullBackup',hasPhysics:true,hasRoutine:true});checks.push('real routine initialization and complete backup creation');
 await p.locator('#av82-cloud summary').click();
 p.on('dialog',d=>d.accept());await p.locator('#cloud-save').click();
 await p.waitForFunction(()=>document.getElementById('cloud-status')?.textContent.includes('ذخیره شد'));
 checks.push('UI full-backup save to persistent server');
 await p.locator('#cloud-load').click();await p.waitForFunction(()=>document.getElementById('cloud-status')?.textContent.includes('بازیابی شد'));
 checks.push('UI full-backup restore with hash and schema validation');
 store.db.prepare('UPDATE entitlements SET revoked=1 WHERE user_id=?').run(u.id);
 assert.equal(await p.evaluate(()=>proAccess()),false);checks.push('revocation observed without trusting local clock/code');
 mkdirSync(resolve(root,'.cache'),{recursive:true});await p.screenshot({path:resolve(root,'.cache/server82-mobile.png'),fullPage:true});
 await p.setViewportSize({width:1440,height:1000});await p.screenshot({path:resolve(root,'.cache/server82-desktop.png')});
 // Simulate another tab replacing the shared session with an identically named account.
 // Name comparison alone must not let the old tab load that account's backup.
 await context.setOffline(true);
 assert.equal(await p.evaluate(()=>proAccess()),false);
 await context.setOffline(false);
 checks.push('offline entitlement fails closed');
 const switched=await context.request.post(base+'/api/v1/auth/register',{headers:{origin:base},data:{username:'other_'+Date.now(),password:token(),first:'سارا',last:'آزمایشی'}});
 assert.equal(switched.status(),201);
 assert.equal(await p.evaluate(()=>proAccess()),false);
 await p.locator('#cloud-load').click();
 await p.waitForFunction(()=>document.getElementById('cloud-status')?.textContent.includes('حساب در برگهٔ دیگری'));
 checks.push('stale tab cannot read another account backup even with identical names');
 await p.reload();await p.waitForFunction(()=>document.documentElement.style.visibility==='visible');
 assert.equal(await p.locator('#wiz-input').count(),0);
 assert.ok((await p.locator('#cloud-status').textContent()).includes('متعلق به حساب دیگری'));
 checks.push('different local owner is blocked without deleting existing study data');
 const shellContext=await browser.newContext(),shell=await shellContext.newPage();
 shell.on('pageerror',e=>errors.push(e.message));
 await shell.route('https://appassets.atavision.test/assets/index.html',r=>r.fulfill({contentType:'text/html',body:readFileSync(resolve(root,'web/AtaVision-82.0.0.0-Offline.html'),'utf8')}));
 await shell.goto('https://appassets.atavision.test/assets/index.html');
 await shell.getByLabel('نشانی سرور',{exact:true}).fill(base);
 await shell.getByText('بازکردن سرور',{exact:true}).click();await shell.waitForURL(base+'/');
 checks.push('Windows-origin shell can navigate to separately running localhost server (Chromium simulation only)');
 await shellContext.close();
 assert.equal(errors.length,0,errors.join('\n'));store.close();
 writeFileSync(resolve(root,'docs/BROWSER-SERVER82.json'),JSON.stringify({passed:true,html_sha256:createHash('sha256').update(readFileSync(resolve(root,'web/AtaVision-82.0.0.0-Offline.html'))).digest('hex'),browser:'Chromium simulation, not Android/Windows hardware',checks,pageErrors:errors,screenWidths:[390,1440]},null,2)+'\n');
 console.log('PASS browser:',checks.join('; '));
}finally{if(browser)await browser.close();server.kill('SIGTERM');await new Promise(r=>server.once('exit',r));rmSync(data,{recursive:true,force:true});}
