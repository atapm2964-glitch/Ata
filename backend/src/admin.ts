/** Local server-owner CLI. No HTTP admin endpoint and no private key in client. */
import { resolve } from 'node:path';
import { Store, calendarExpiry, digest, token } from './store.js';
const [command,username,plan]=process.argv.slice(2);
const store=new Store(resolve(process.env.DATA_DIR??'../private/server-data','atavision.sqlite'));
try{
 const user=store.user(username??'');
 if(!user)throw Error('Account not found');
 if(command==='issue'){
  const months=Number(plan);if(![1,3,6,12].includes(months))throw Error('Plan must be 1, 3, 6 or 12 months');
  const code='AV82.'+token(),issued=Date.now();
  store.db.prepare('INSERT INTO codes(hash,user_id,issued,expires,months) VALUES(?,?,?,?,?)').run(digest(code),user.id,issued,calendarExpiry(issued,months),months);
  // Printed once, deliberately only to the private owner's terminal, never API logs.
  process.stdout.write(code+'\n');
 }else if(command==='revoke'){
  store.transaction(()=>{
   store.db.prepare('UPDATE entitlements SET revoked=1 WHERE user_id=?').run(user.id);
   store.db.prepare('UPDATE codes SET used=1 WHERE user_id=?').run(user.id);
   store.db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
  });
  process.stdout.write('Revoked subscription, unused codes and sessions.\n');
 }else throw Error('Usage: admin.js issue USERNAME MONTHS | revoke USERNAME');
}finally{store.close();}
