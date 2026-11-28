// Verify authenticated responses against all 88 original art hashes; no server port needed.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
process.chdir(resolve(root,'backend'));
const {buildApp}=await import('../backend/dist/src/app.js');
const {Store}=await import('../backend/dist/src/store.js');
const manifest=JSON.parse(await readFile('art-manifest.json','utf8'));
const artDir=resolve(process.argv[2]??resolve(root,'private/server-art'));
const app=await buildApp({rateLimitMax:500,cloud:{store:new Store(':memory:'),secureCookies:false,publicOrigin:'https://app.test',webDir:resolve(root,'web'),artDir,registration:true}});
try {
 const reg=await app.inject({method:'POST',url:'/api/v1/auth/register',headers:{origin:'https://app.test'},payload:{username:'media_check',password:'temporary-test-password-82',first:'Test',last:'Media'}});
 assert.equal(reg.statusCode,201);
 const headers={cookie:'av82='+reg.cookies[0].value};
 let count=0,bytes=0;
 for(const [id,item] of Object.entries(manifest.items)) {
  const res=await app.inject({url:'/media/'+id,headers});
  assert.equal(res.statusCode,200,id);assert.equal(res.headers['content-type'],'image/webp');
  assert.equal(res.rawPayload.length,item.bytes,id);
  assert.equal(createHash('sha256').update(res.rawPayload).digest('hex'),item.sha256,id);
  count++;bytes+=res.rawPayload.length;
 }
 assert.equal(count,88);
 const report={test:'authenticated-art-responses',passed:true,count,bytes,checks:['HTTP 200','image/webp','exact original byte length','SHA-256 against verified manifest'],scope:'Fastify injection with actual art files; not a real-device or browser download test'};
 const {writeFile}=await import('node:fs/promises');
 await writeFile(resolve(root,'docs/SERVER82-MEDIA-TEST.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
} finally {await app.close();}
