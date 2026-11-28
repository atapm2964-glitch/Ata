import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { cloudRoutes, type CloudOptions } from './cloud.js';
import { compute, models, type ModelName } from './physics.js';

export async function buildApp(options: { rateLimitMax?: number; logger?: boolean; cloud?: CloudOptions } = {}) {
  // No trustProxy: do not allow clients to spoof forwarding headers to bypass limits.
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 8192,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, useDefaults: false } } });
  await app.register(rateLimit, { max: options.rateLimitMax ?? 60, timeWindow: '1 minute' });
  app.addHook('onSend', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Content-Security-Policy', reply.getHeader('content-type')?.toString().includes('text/html')
      ? "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; frame-src 'self' blob: about:; font-src data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
      : "default-src 'none'; frame-ancestors 'none'");
    reply.header('Referrer-Policy', 'no-referrer');
  });
  // No CORS wildcard and no authenticated/user-data endpoints in this milestone.
  app.get('/api/v1/health', async () => ({ status: 'ok', version: '82.0.0.0', release: 'development' }));
  app.get('/api/v1/capabilities', async () => ({
    educationOffline: !options.cloud, accounts: !!options.cloud, sync: !!options.cloud, onlineLicensing: !!options.cloud,
    models: Object.fromEntries(Object.entries(models).map(([name, model]) => [name, {
      inputs: model.inputs, unit: model.unit, assumptions: model.assumptions,
    }])),
  }));
  app.post<{ Body: { model: ModelName; inputs: Record<string, number> } }>('/api/v1/physics/evaluate', {
    schema: {
      body: { type: 'object', additionalProperties: false, required: ['model', 'inputs'], properties: {
        model: { type: 'string', enum: Object.keys(models) },
        inputs: { type: 'object', minProperties: 1, maxProperties: 8,
          additionalProperties: { type: 'number' } },
      } },
    },
  }, async (request, reply) => {
    try { return compute(models[request.body.model], request.body.inputs); }
    catch (error) {
      if (error instanceof RangeError) return reply.code(422).send({ error: error.message });
      throw error;
    }
  });
  if (options.cloud) await cloudRoutes(app, options.cloud);
  app.setErrorHandler((error, _request, reply) => {
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined;
    const code = typeof status === 'number' && status >= 400 && status < 500 ? status : 500;
    // Never echo request bodies, stack traces, secrets or database errors.
    reply.code(code).send({ error: code === 429 ? 'Rate limit exceeded' : code < 500 ? 'Invalid request' : 'Internal server error' });
  });
  return app;
}
