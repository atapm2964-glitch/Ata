import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { Store, passwordHash, passwordMatches, token, digest, type User } from './store.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';

export type CloudOptions = { store: Store; secureCookies: boolean; publicOrigin?: string; webDir: string; artDir?: string; registration: boolean };
export async function cloudRoutes(app: FastifyInstance, options: CloudOptions) {
  const {store} = options;
  await app.register(cookie);
  const name = options.secureCookies ? '__Host-av82' : 'av82';
  const cookieOptions = { httpOnly: true, secure: options.secureCookies, sameSite: 'strict' as const, path: '/' };
  const identify = (r: FastifyRequest) => store.session(r.cookies[name] ?? '');
  const auth = async (r: FastifyRequest, reply: FastifyReply) => {
    if (!identify(r)) return reply.code(401).send({error:'Authentication required'});
  };
  // All state changes require same-origin requests; authenticated ones also need CSRF.
  app.addHook('preHandler', async (r, reply) => {
    // A tab opened by account A must not read B's backup after another tab logs in.
    // This is an additional consistency guard, not a substitute for session auth/CSRF.
    if (r.url.startsWith('/api/') && r.headers['x-account-username'] !== undefined) {
      const current = identify(r);
      if (!current) return reply.code(401).send({error:'Authentication required'});
      if (r.headers['x-account-username'] !== current.username) return reply.code(403).send({error:'Account changed'});
    }
    if (!['POST','PUT','DELETE','PATCH'].includes(r.method) || !r.url.startsWith('/api/')) return;
    const origin = r.headers.origin;
    const expected = options.publicOrigin ?? `${r.protocol}://${r.host}`;
    if (origin !== expected || r.headers['sec-fetch-site'] === 'cross-site') return reply.code(403).send({error:'Origin rejected'});
    if (r.url.split('?')[0] === '/api/v1/auth/login' || r.url.split('?')[0] === '/api/v1/auth/register') return;
    const user = identify(r);
    if (!user) return reply.code(401).send({error:'Authentication required'});
    if (r.headers['x-csrf-token'] !== user.csrf) return reply.code(403).send({error:'CSRF token required'});
  });
  const session = (user: User, reply: FastifyReply) => {
    store.db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    const raw = token(), csrf = token();
    store.db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(digest(raw), user.id, csrf, Date.now()+7*86400000);
    reply.setCookie(name, raw, {...cookieOptions, maxAge: 7*86400});
    return { username:user.username, first:user.first, last:user.last, csrf, entitlement:store.entitlement(user.id) };
  };
  const credentials = {type:'object', additionalProperties:false, required:['username','password'], properties:{
    username:{type:'string',pattern:'^[a-z0-9_]{3,40}$'},password:{type:'string',minLength:12,maxLength:128},
  }};
  app.post<{Body:{username:string;password:string;first:string;last:string}}>('/api/v1/auth/register', {
    config:{rateLimit:{max:5,timeWindow:'1 minute'}},
    schema:{body:{...credentials,required:['username','password','first','last'],properties:{...credentials.properties,
      first:{type:'string',minLength:1,maxLength:120},last:{type:'string',minLength:1,maxLength:120}}}},
  }, async (r, reply) => {
    if (!options.registration) return reply.code(403).send({error:'Registration disabled'});
    const b=r.body;
    const first=b.first.normalize('NFC').trim(),last=b.last.normalize('NFC').trim();
    if (!first || !last) return reply.code(400).send({error:'Name required'});
    const password=await passwordHash(b.password);
    try { store.db.prepare('INSERT INTO users(username,first,last,password) VALUES(?,?,?,?)').run(b.username,first,last,password); }
    catch (e) { if(store.user(b.username)) return reply.code(409).send({error:'Username unavailable'}); throw e; }
    return reply.code(201).send(session(store.user(b.username)!,reply));
  });
  const dummy = await passwordHash(token());
  app.post<{Body:{username:string;password:string}}>('/api/v1/auth/login', {
    schema:{body:credentials},config:{rateLimit:{max:10,timeWindow:'1 minute'}},
  }, async (r,reply) => {
    const u=store.user(r.body.username);
    const valid=await passwordMatches(r.body.password,u?.password??dummy);
    if(!u||!valid) return reply.code(401).send({error:'Invalid credentials'});
    return session(u,reply);
  });
  app.get('/api/v1/auth/me',{preHandler:auth},async r=>{
    const u=identify(r)!;return {username:u.username,first:u.first,last:u.last,csrf:u.csrf,entitlement:store.entitlement(u.id)};
  });
  app.post('/api/v1/auth/logout',{preHandler:auth},async (r,reply)=>{
    store.db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(r.cookies[name]!));
    reply.clearCookie(name,cookieOptions);return {ok:true};
  });
  app.get('/api/v1/backup',{preHandler:auth},async r=>{
    const u=identify(r)!;
    const row=store.db.prepare('SELECT revision,body,sha256,updated FROM backups WHERE user_id=?').get(u.id);
    return row??{revision:0,body:null,sha256:null,updated:null};
  });
  app.put<{Body:{revision:number;backup:Record<string,unknown>}}>('/api/v1/backup',{
    preHandler:auth,bodyLimit:32*1024*1024,
    schema:{body:{type:'object',required:['revision','backup'],additionalProperties:false,properties:{
      revision:{type:'integer',minimum:0,maximum:2147483646},backup:{type:'object',required:['format','formatVersion','physics','routine'],properties:{
        format:{const:'AtaVision.FullBackup'},formatVersion:{const:1},physics:{type:'object'},routine:{type:'object'}},additionalProperties:true}
    }}},
  },async (r,reply)=>{
    const u=identify(r)!,body=JSON.stringify(r.body.backup),sha=digest(body);
    const result=store.transaction(()=>{
      const old=store.db.prepare('SELECT revision FROM backups WHERE user_id=?').get(u.id);
      const current=Number(old?.revision??0);
      if(current!==r.body.revision) return null;
      const revision=current+1,updated=Date.now();
      store.db.prepare('INSERT INTO backups VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,body=excluded.body,sha256=excluded.sha256,updated=excluded.updated').run(u.id,revision,body,sha,updated);
      return {revision,sha256:sha,updated};
    });
    return result??reply.code(409).send({error:'Conflict: fetch latest revision before retrying'});
  });
  app.get('/api/v1/license',{preHandler:auth},async r=>store.entitlement(identify(r)!.id));
  app.post<{Body:{code:string}}>('/api/v1/license/redeem',{
    preHandler:auth,config:{rateLimit:{max:10,timeWindow:'1 minute'}},
    schema:{body:{type:'object',required:['code'],additionalProperties:false,properties:{code:{type:'string',pattern:'^AV82\\.[A-Za-z0-9_-]{43}$'}}}},
  },async (r,reply)=>{
    const u=identify(r)!;
    const ok=store.transaction(()=>{
      const row=store.db.prepare('SELECT * FROM codes WHERE hash=? AND user_id=? AND used=0 AND issued<=? AND expires>?').get(digest(r.body.code),u.id,Date.now(),Date.now());
      if(!row)return false;
      const old=store.entitlement(u.id);
      if(old.active && 'expiresAt' in old && old.expiresAt!>=Number(row.expires)/1000)return false;
      store.db.prepare('UPDATE codes SET used=1 WHERE hash=?').run(digest(r.body.code));
      store.db.prepare('INSERT INTO entitlements VALUES(?,?,?,?,0) ON CONFLICT(user_id) DO UPDATE SET issued=excluded.issued,expires=excluded.expires,months=excluded.months,revoked=0').run(u.id,Number(row.issued),Number(row.expires),Number(row.months));return true;
    });
    return ok?{ok:true,result:store.entitlement(u.id)}:reply.code(422).send({error:'Invalid, expired, used or shorter-duration code'});
  });
  const artManifest = JSON.parse(readFileSync(resolve('art-manifest.json'), 'utf8')) as {items:Record<string,{name:string;sha256:string;width:number;height:number;bytes:number}>};
  app.get('/api/v1/art',{preHandler:auth},async()=>({items:artManifest.items}));
  app.get<{Params:{id:string}}>('/media/:id',{preHandler:auth},async(r,reply)=>{
    const item=Object.hasOwn(artManifest.items,r.params.id)?artManifest.items[r.params.id]:undefined;
    if(!item||!options.artDir)return reply.code(404).send({error:'Art not installed'});
    const path=resolve(options.artDir,item.name);
    // Only manifest-listed files, never a caller-supplied path.
    let bytes:Buffer;
    try{bytes=await readFile(path);}catch{return reply.code(404).send({error:'Art not installed'});}
    const {createHash}=await import('node:crypto');
    if(createHash('sha256').update(bytes).digest('hex')!==item.sha256)return reply.code(503).send({error:'Art integrity failed'});
    reply.header('Content-Disposition','attachment; filename="'+r.params.id+'-16k.webp"');
    return reply.type('image/webp').send(bytes);
  });
  app.get('/',async (_r,reply)=>reply.type('text/html').send(await readFile(resolve(options.webDir,'portal.html'),'utf8')));
  app.get('/portal.js',async (_r,reply)=>reply.type('application/javascript').send(await readFile(resolve(options.webDir,'portal.js'),'utf8')));
  app.get('/app',{preHandler:auth},async (_r,reply)=>reply.type('text/html').send(await readFile(resolve(options.webDir,'AtaVision-82.0.0.0-Offline.html'),'utf8')));
  app.get('/cloud82.js',{preHandler:auth},async (_r,reply)=>reply.type('application/javascript').send(await readFile(resolve(options.webDir,'cloud82.js'),'utf8')));
  app.addHook('onClose',()=>store.close());
}
