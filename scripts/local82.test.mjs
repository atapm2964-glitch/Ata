import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {config,localDataDir,snapshot} from './local82.mjs';
import {DatabaseSync} from 'node:sqlite';
test('local launcher uses stable OS storage, validates options, disables signup by default',()=>{
 assert.equal(localDataDir('win32',{LOCALAPPDATA:'/user/local'},'/home/test'),join('/user/local','AtaVision','Server82'));
 assert.equal(localDataDir('linux',{XDG_DATA_HOME:'/user/data'},'/home/test'),join('/user/data','AtaVision','Server82'));
 assert.equal(localDataDir('darwin',{},'/home/test'),join('/home/test','Library','Application Support','AtaVision','Server82'));
 assert.equal(config(['start']).registration,false);
 assert.equal(config(['start','--register','--port','3100']).registration,true);
 for(const args of [['start','--port','0'],['start','--port','NaN'],['start','--host','0.0.0.0'],['start','--data-dir'],['backup'],['setup','--register']])assert.throws(()=>config(args));
});
test('consistent SQLite snapshot includes committed WAL data and never overwrites',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'av82-local-'));let db;
 try {
  db=new DatabaseSync(join(dir,'atavision.sqlite'));
  db.exec("PRAGMA journal_mode=WAL;CREATE TABLE sample(value TEXT);INSERT INTO sample VALUES('اطلاعات محلی');");
  const destination=join(dir,'snapshot.sqlite');
  await snapshot(dir,destination);
  const copy=new DatabaseSync(destination,{readOnly:true});
  try{assert.equal(copy.prepare('SELECT value FROM sample').get().value,'اطلاعات محلی');}finally{copy.close();}
  await assert.rejects(snapshot(dir,destination));
  const after=new DatabaseSync(destination,{readOnly:true});
  try{assert.equal(after.prepare('SELECT COUNT(*) AS n FROM sample').get().n,1);}finally{after.close();}
  await assert.rejects(snapshot(join(dir,'missing'),join(dir,'missing.sqlite')));
 }finally{db?.close();await rm(dir,{recursive:true,force:true});}
});

test('real launcher starts loopback service, registration is explicit and account survives restart',async()=>{
 const {spawn}=await import('node:child_process');
 const {createServer}=await import('node:net');
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
 const port=probe.address().port;await new Promise(r=>probe.close(r));
 const dir=await mkdtemp(join(tmpdir(),'av82-launch-'));
 const url='http://127.0.0.1:'+port,origin='http://localhost:'+port;
 let child,exited;
 const stop=async()=>{if(child&&child.exitCode===null){child.kill('SIGTERM');await exited;}};
 const start=async register=>{
  let output='';child=spawn(process.execPath,['scripts/local82.mjs','start','--port',String(port),'--data-dir',dir,...(register?['--register']:[])],{env:{...process.env,HOST:'0.0.0.0',PUBLIC_ORIGIN:'https://invalid.test',ALLOW_REGISTRATION:'true'},stdio:['ignore','pipe','pipe']});
  exited=new Promise(r=>child.once('exit',r));child.stdout.on('data',x=>output+=x);child.stderr.on('data',x=>output+=x);
  for(let i=0;i<100;i++) {
   if(child.exitCode!==null)throw Error('Launcher exited: '+output);
   try{if((await fetch(url+'/api/v1/health')).ok)return;}catch{}
   await new Promise(r=>setTimeout(r,30));
  }
  throw Error('Launcher readiness timeout: '+output);
 };
 const payload={username:'local_user',password:'local-test-password-82',first:'نام',last:'محلی'};
 const post=(route,data)=>fetch(url+'/api/v1/auth/'+route,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)});
 try {
  await start(false);assert.equal((await post('register',payload)).status,403);await stop();
  await start(true);assert.equal((await post('register',payload)).status,201);await stop();
  await start(false);const {username,password}=payload;assert.equal((await post('login',{username,password})).status,200);
  assert.equal((await post('register',{...payload,username:'another_user'})).status,403);
 }finally{await stop();await rm(dir,{recursive:true,force:true});}
});
