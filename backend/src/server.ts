import { buildApp } from './app.js';
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const { Store } = await import('./store.js');
const { mkdirSync } = await import('node:fs');
const { resolve } = await import('node:path');
const dataDir = resolve(process.env.DATA_DIR ?? '../private/server-data');
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
const origin = process.env.PUBLIC_ORIGIN;
if (process.env.NODE_ENV === 'production' && (!origin || !origin.startsWith('https://'))) {
  throw new Error('Production requires HTTPS PUBLIC_ORIGIN');
}
if (origin && new URL(origin).origin !== origin) throw new Error('PUBLIC_ORIGIN must be an origin, not a path');
const app = await buildApp({ cloud: {
  store: new Store(resolve(dataDir, 'atavision.sqlite')),
  webDir: resolve(process.env.WEB_DIR ?? '../web'),
  artDir: resolve(process.env.ART_DIR ?? '../private/server-art'),
  secureCookies: process.env.NODE_ENV === 'production', publicOrigin: origin,
  registration: process.env.ALLOW_REGISTRATION === 'true',
} });
// Keep request logging off: API bodies and user identifiers must not enter logs.
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });
let closing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await app.close();
  });
}
