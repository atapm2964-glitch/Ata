import { buildApp } from './app.js';
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const app = await buildApp();
// Keep request logging off: API bodies and user identifiers must not enter logs.
await app.listen({ port, host: '0.0.0.0' });
let closing = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await app.close();
  });
}
