import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildApp} from '../src/app.js';
import {Store,calendarExpiry,digest,token} from '../src/store.js';
import {resolve} from 'node:path';

test('persistent account session, CSRF, isolation, CAS backup, single-use code and revocation',async t=>{
 const store=new Store(':memory:');
 const app=await buildApp({rateLimitMax:200,cloud:{store,secureCookies:false,publicOrigin:'https://app.test',webDir:resolve('../web'),registration:true}});
 t.after(()=>app.close());
 async function register(username:string){
  const res=await app.inject({method:'POST',url:'/api/v1/auth/register',headers:{origin:'https://app.test'},payload:{username,password:'strong-test-password-82',first:'سارا',last:'آزمایشی'}});
  assert.equal(res.statusCode,201);return {cookie:res.cookies[0]!.name+'='+res.cookies[0]!.value,csrf:res.json().csrf};
 }
 const a=await register('user_a'),b=await register('user_b');
 const headers={cookie:a.cookie,origin:'https://app.test','x-csrf-token':a.csrf};
 assert.equal((await app.inject('/api/v1/backup')).statusCode,401);
 const backup={format:'AtaVision.FullBackup',formatVersion:1,physics:{},routine:{}};
 const write=(revision:number,h=headers)=>app.inject({method:'PUT',url:'/api/v1/backup',headers:h,payload:{revision,backup}});
 assert.equal((await write(0,{...headers,'x-csrf-token':'wrong'})).statusCode,403);
 assert.equal((await write(0,{...headers,origin:'https://evil.test'})).statusCode,403);
 const saved=await write(0);assert.equal(saved.statusCode,200);assert.equal(saved.json().revision,1);
 assert.equal((await write(0)).statusCode,409);
 const remote=await app.inject({url:'/api/v1/backup',headers:{cookie:a.cookie}});
 assert.equal(remote.json().sha256,digest(remote.json().body));
 assert.equal((await app.inject({url:'/api/v1/backup',headers:{cookie:b.cookie}})).json().body,null);
 // A stale tab from A must not consume B's session after a cross-tab login.
 for(const url of ['/api/v1/backup','/api/v1/license','/api/v1/auth/me']) {
  const stale=await app.inject({url,headers:{cookie:b.cookie,'x-account-username':'user_a'}});
  assert.equal(stale.statusCode,403);assert.equal(stale.json().error,'Account changed');
 }
 assert.equal((await app.inject({url:'/api/v1/backup',headers:{cookie:a.cookie,'x-account-username':'user_a'}})).statusCode,200);
 assert.equal((await app.inject({url:'/api/v1/backup',headers:{'x-account-username':'user_a'}})).statusCode,401);
 assert.equal((await app.inject({url:'/api/v1/auth/me',headers:{cookie:a.cookie}})).json().password,undefined);
 const code='AV82.'+token(),u=store.user('user_a')!,now=Date.now();
 store.db.prepare('INSERT INTO codes(hash,user_id,issued,expires,months) VALUES(?,?,?,?,?)').run(digest(code),u.id,now,calendarExpiry(now,1),1);
 const redeem=(cookie:string,csrf:string,codeValue=code)=>app.inject({method:'POST',url:'/api/v1/license/redeem',headers:{cookie,origin:'https://app.test','x-csrf-token':csrf},payload:{code:codeValue}});
 assert.equal((await redeem(b.cookie,b.csrf)).statusCode,422);
 assert.equal((await redeem(a.cookie,a.csrf)).json().result.active,true);
 assert.equal((await redeem(a.cookie,a.csrf)).statusCode,422);
 assert.equal((await redeem(a.cookie,a.csrf,'AV80.old')).statusCode,400);
 store.db.prepare('UPDATE entitlements SET revoked=1 WHERE user_id=?').run(u.id);
 assert.equal((await app.inject({url:'/api/v1/license',headers:{cookie:a.cookie}})).json().active,false);
 store.db.prepare('UPDATE entitlements SET revoked=0,expires=? WHERE user_id=?').run(now-1,u.id);
 assert.equal(store.entitlement(u.id).active,false);
 const logout=await app.inject({method:'POST',url:'/api/v1/auth/logout',headers,payload:{}});
 assert.equal(logout.statusCode,200);
 assert.equal((await app.inject({url:'/api/v1/auth/me',headers:{cookie:a.cookie}})).statusCode,401);
});

test('login failure is generic; registration can be disabled; calendar month clamp',async t=>{
 const store=new Store(':memory:');
 const app=await buildApp({cloud:{store,secureCookies:true,publicOrigin:'https://app.test',webDir:'.',registration:false}});t.after(()=>app.close());
 const payload={username:'new_user',password:'long-enough-password',first:'A',last:'B'};
 assert.equal((await app.inject({method:'POST',url:'/api/v1/auth/register',headers:{origin:'https://app.test'},payload})).statusCode,403);
 const res=await app.inject({method:'POST',url:'/api/v1/auth/login',headers:{origin:'https://app.test'},payload:{username:'new_user',password:'long-enough-password'}});
 assert.equal(res.statusCode,401);assert.equal(res.json().error,'Invalid credentials');
 const jan=Date.UTC(2028,0,31,12,13,14);assert.equal(calendarExpiry(jan,1),Date.UTC(2028,1,29,12,13,14));
});

test('disk database survives server restart: session, backup, single-use code and revocation',async t=>{
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const dir=await mkdtemp(resolve(tmpdir(),'av82-restart-'));
 const path=resolve(dir,'state.sqlite');
 let store=new Store(path);
 const open=()=>buildApp({rateLimitMax:200,cloud:{store,secureCookies:false,publicOrigin:'https://app.test',webDir:'.',registration:true}});
 let app=await open();
 t.after(async()=>{await app.close();await rm(dir,{recursive:true,force:true});});
 const reg=await app.inject({method:'POST',url:'/api/v1/auth/register',headers:{origin:'https://app.test'},payload:{username:'restart_user',password:'restart-test-password-82',first:'نام',last:'آزمایش'}});
 assert.equal(reg.statusCode,201);
 const cookie='av82='+reg.cookies[0]!.value,csrf=reg.json().csrf;
 const headers={cookie,origin:'https://app.test','x-csrf-token':csrf};
 const backup={format:'AtaVision.FullBackup',formatVersion:1,physics:{notes:'آزمون ماندگاری'},routine:{days:[1,2,3]}};
 assert.equal((await app.inject({method:'PUT',url:'/api/v1/backup',headers,payload:{revision:0,backup}})).statusCode,200);
 const user=store.user('restart_user')!,now=Date.now(),code='AV82.'+token();
 store.db.prepare('INSERT INTO codes(hash,user_id,issued,expires,months) VALUES(?,?,?,?,?)').run(digest(code),user.id,now,calendarExpiry(now,1),1);
 const redeem=()=>app.inject({method:'POST',url:'/api/v1/license/redeem',headers,payload:{code}});
 assert.equal((await redeem()).statusCode,200);
 await app.close();store=new Store(path);app=await open();
 assert.equal((await app.inject({url:'/api/v1/auth/me',headers:{cookie}})).statusCode,200);
 const saved=(await app.inject({url:'/api/v1/backup',headers:{cookie}})).json();
 assert.equal(saved.revision,1);assert.deepEqual(JSON.parse(saved.body),backup);assert.equal(saved.sha256,digest(saved.body));
 assert.equal((await redeem()).statusCode,422);
 assert.equal(store.entitlement(user.id).active,true);
 store.db.prepare('UPDATE entitlements SET issued=? WHERE user_id=?').run(Date.now()+86400000,user.id);
 assert.equal(store.entitlement(user.id).reason,'future');assert.equal(store.entitlement(user.id).active,false);
 store.db.prepare('UPDATE entitlements SET issued=?,revoked=1 WHERE user_id=?').run(now,user.id);
 await app.close();store=new Store(path);app=await open();
 assert.equal(store.entitlement(user.id).reason,'revoked');
 assert.equal((await app.inject({method:'POST',url:'/api/v1/auth/logout',headers,payload:{}})).statusCode,200);
 await app.close();store=new Store(path);app=await open();
 assert.equal((await app.inject({url:'/api/v1/auth/me',headers:{cookie}})).statusCode,401);
 const login=await app.inject({method:'POST',url:'/api/v1/auth/login',headers:{origin:'https://app.test'},payload:{username:'restart_user',password:'restart-test-password-82'}});
 assert.equal(login.statusCode,200);assert.equal(login.json().entitlement.active,false);
});

test('media requires authentication and rejects absent, inherited and corrupted manifest paths',async t=>{
 const {mkdtemp,rm,readFile,mkdir,writeFile}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {dirname}=await import('node:path');
 const dir=await mkdtemp(resolve(tmpdir(),'av82-media-'));
 const store=new Store(':memory:');
 const app=await buildApp({rateLimitMax:200,cloud:{store,secureCookies:false,publicOrigin:'https://app.test',webDir:'.',artDir:dir,registration:true}});
 t.after(async()=>{await app.close();await rm(dir,{recursive:true,force:true});});
 const manifest=JSON.parse(await readFile('art-manifest.json','utf8'));
 const [id,item]=Object.entries(manifest.items)[0] as [string,{name:string}];
 assert.equal((await app.inject('/media/'+id)).statusCode,401);
 assert.equal((await app.inject('/api/v1/art')).statusCode,401);
 const reg=await app.inject({method:'POST',url:'/api/v1/auth/register',headers:{origin:'https://app.test'},payload:{username:'media_user',password:'media-test-password-82',first:'A',last:'B'}});
 assert.equal(reg.statusCode,201);const headers={cookie:'av82='+reg.cookies[0]!.value};
 assert.equal(Object.keys((await app.inject({url:'/api/v1/art',headers})).json().items).length,88);
 for(const name of [id,'nonexistent','constructor','__proto__','toString']) assert.equal((await app.inject({url:'/media/'+name,headers})).statusCode,404);
 const path=resolve(dir,item.name);await mkdir(dirname(path),{recursive:true});await writeFile(path,'corrupted art');
 const corrupted=await app.inject({url:'/media/'+id,headers});
 assert.equal(corrupted.statusCode,503);assert.equal(corrupted.json().error,'Art integrity failed');
});
