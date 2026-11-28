#!/usr/bin/env node
// Local-only launcher. Never deploys, opens firewall ports or handles credentials.
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
export const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
export function localDataDir(platform=process.platform,env=process.env,home=homedir()) {
 return platform==='win32'?join(env.LOCALAPPDATA||join(home,'AppData','Local'),'AtaVision','Server82'):
 platform==='darwin'?join(home,'Library','Application Support','AtaVision','Server82'):
 join(env.XDG_DATA_HOME||join(home,'.local','share'),'AtaVision','Server82');
}
export function config(args,env=process.env) {
 const [command='start',...rest]=args;let port=3000,dataDir=localDataDir(process.platform,env),registration=false;const positional=[];
 if(!['setup','start','backup'].includes(command))throw Error('Usage: local82.mjs setup | start [--register] [--port 3000] [--data-dir PATH] | backup DEST.sqlite [--data-dir PATH]');
 for(let i=0;i<rest.length;i++) {
  const a=rest[i];
  if(a==='--register')registration=true;
  else if(a==='--port'||a==='--data-dir') {
   const value=rest[++i];if(!value||value.startsWith('--'))throw Error('Missing value for '+a);
   if(a==='--port'){if(!/^\d+$/.test(value))throw Error('Invalid port');port=Number(value);}else dataDir=resolve(value);
  }else if(a.startsWith('--'))throw Error('Unknown option: '+a);else positional.push(a);
 }
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Port must be 1024..65535');
 if((command==='backup'&&positional.length!==1)||(command!=='backup'&&positional.length))throw Error('Unexpected or missing destination');
 if(registration&&command!=='start')throw Error('--register is only for start');
 return {command,port,dataDir:resolve(dataDir),registration,destination:positional[0]?resolve(positional[0]):undefined};
}
export async function snapshot(dataDir,destination) {
 const {DatabaseSync,backup}=await import('node:sqlite');
 const source=join(dataDir,'atavision.sqlite');
 if(!existsSync(source))throw Error('No local database to back up');
 // Reserve the destination atomically; never overwrite an existing private backup.
 const {open,unlink}=await import('node:fs/promises');
 const reservation=await open(destination,'wx',0o600);await reservation.close();
 let db;
 try {
  db=new DatabaseSync(source,{readOnly:true});
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('Source database integrity failed');
  await backup(db,destination);
  const check=new DatabaseSync(destination,{readOnly:true});
  try {if(check.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('Backup integrity failed');}finally{check.close();}
 } catch(error) {await unlink(destination).catch(()=>{});throw error;}finally{db?.close();}
}
async function run(command,args,options={}) {
 return new Promise((accept,reject)=>{
  const child=spawn(command,args,{cwd:join(root,'backend'),stdio:'inherit',...options});
  child.once('error',reject);child.once('exit',(code,signal)=>code===0||signal==='SIGTERM'||signal==='SIGINT'?accept():reject(Error('Command failed with exit '+code)));
  const stop=()=>child.kill('SIGTERM');process.once('SIGINT',stop);process.once('SIGTERM',stop);
  child.once('exit',()=>{process.removeListener('SIGINT',stop);process.removeListener('SIGTERM',stop);});
 });
}
export async function main(args=process.argv.slice(2)) {
 const [major,minor]=process.versions.node.split('.').map(Number);
 if(major<22||(major===22&&minor<22))throw Error('Install Node.js 22.22+ with npm first');
 const c=config(args);
 if(c.command==='setup') {
  // npm.cmd requires cmd.exe on Windows. These are fixed commands, never user input.
  const npm=async args=>process.platform==='win32'?run(process.env.ComSpec||'cmd.exe',['/d','/s','/c','npm '+args.join(' ')]):run('npm',args);
  await npm(['ci']);await npm(['run','build']);console.log('Setup complete. Start with --register to create your first account.');return;
 }
 if(c.command==='backup'){await snapshot(c.dataDir,c.destination);console.log('Private database snapshot saved. Keep it offline and protected.');return;}
 if(!existsSync(join(root,'backend/dist/src/server.js'))||!existsSync(join(root,'backend/node_modules/fastify')))throw Error('Run setup first: node scripts/local82.mjs setup');
 mkdirSync(c.dataDir,{recursive:true,mode:0o700});
 const installedArt=existsSync(join(root,'art/export-16k'))?join(root,'art'):join(root,'private/server-art');
 console.log('AtaVision 82 LOCAL: http://localhost:'+c.port+'/');
 console.log('Local computer only. Registration: '+(c.registration?'enabled (restart without --register after onboarding)':'disabled'));
 console.log('Data directory: '+c.dataDir+'\nStop with Ctrl+C. No public deployment.');
 await run(process.execPath,['dist/src/server.js'],{env:{...process.env,NODE_ENV:'development',HOST:'127.0.0.1',PORT:String(c.port),PUBLIC_ORIGIN:'http://localhost:'+c.port,ALLOW_REGISTRATION:String(c.registration),DATA_DIR:c.dataDir,WEB_DIR:join(root,'web'),ART_DIR:installedArt}});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
