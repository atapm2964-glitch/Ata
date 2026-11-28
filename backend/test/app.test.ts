import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { compute, models } from '../src/physics.js';

test('capabilities disclose unavailable services and API does not enable CORS', async t => {
  const app = await buildApp(); t.after(() => app.close());
  const res = await app.inject({ method: 'GET', url: '/api/v1/capabilities', headers: { origin: 'https://evil.invalid' } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().educationOffline, true);
  for (const flag of ['accounts', 'sync', 'onlineLicensing']) assert.equal(res.json()[flag], false);
  assert.equal(res.headers['access-control-allow-origin'], undefined);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(Object.keys(res.json().models).length, 8);
});

test('all eight models have independent known-answer fixtures', () => {
  const cases = [
    [models.density, { mass: 10, volume: 2 }, 5],
    [models.pressure, { force: 12, area: 3 }, 4],
    [models.kineticEnergy, { mass: 2, speed: 3 }, 9],
    [models.heat, { mass: 2, specificHeat: 4200, deltaTemperature: -5 }, -42000],
    [models.ohmsLaw, { voltage: -12, resistance: 4 }, -3],
    [models.displacement, { initialVelocity: 3, acceleration: -2, time: 4 }, -4],
    [models.waveSpeed, { frequency: 50, wavelength: 2 }, 100],
    [models.halfLife, { initialPopulation: 800, time: 12, halfLife: 4 }, 100],
  ] as const;
  for (const [model, inputs, expected] of cases) assert.equal(compute(model, inputs).value, expected);
});

test('API accepts documented SI input and rejects malformed or ambiguous requests', async t => {
  const app = await buildApp(); t.after(() => app.close());
  const request = (payload: unknown) => app.inject({ method: 'POST', url: '/api/v1/physics/evaluate', payload: payload as object });
  const res = await request({ model: 'density', inputs: { mass: 10, volume: 2 } });
  assert.equal(res.statusCode, 200); assert.equal(res.json().value, 5); assert.equal(res.json().unit, 'kg/m^3');
  for (const payload of [
    { model: 'unknown', inputs: { x: 1 } },
    { model: 'density', inputs: { mass: '10', volume: 2 } },
    { model: 'density', inputs: { mass: 10, volume: 2 }, extra: true },
    { model: 'density', inputs: null },
  ]) assert.equal((await request(payload)).statusCode, 400);
  for (const inputs of [{ mass: 1, volume: 0 }, { mass: -1, volume: 2 }, { mass: 1 }, { mass: 1, volume: 1, extra: 1 }]) {
    assert.equal((await request({ model: 'density', inputs })).statusCode, 422);
  }
  const malformed = await app.inject({ method: 'POST', url: '/api/v1/physics/evaluate', headers: { 'content-type': 'application/json' }, payload: '{bad' });
  assert.equal(malformed.statusCode, 400); assert.equal(malformed.json().stack, undefined);
});

test('reject oversized bodies; rate limit does not trust X-Forwarded-For', async t => {
  const app = await buildApp({ rateLimitMax: 2 }); t.after(() => app.close());
  await app.inject('/api/v1/health'); await app.inject('/api/v1/health');
  const limited = await app.inject({ url: '/api/v1/health', headers: { 'x-forwarded-for': '1.2.3.4' } });
  assert.equal(limited.statusCode, 429);
  const other = await buildApp(); t.after(() => other.close());
  const large = await other.inject({ method: 'POST', url: '/api/v1/physics/evaluate', headers: { 'content-type': 'application/json' }, payload: JSON.stringify({ pad: 'x'.repeat(9000) }) });
  assert.equal(large.statusCode, 413);
});

test('non-finite, unit mistakes and edge domains are not silently accepted', () => {
  for (const volume of [0, -1, NaN, Infinity, 1e13]) assert.throws(() => compute(models.density, { mass: 1, volume }), RangeError);
  assert.equal(compute(models.halfLife, { initialPopulation: 100, time: 0, halfLife: 4 }).value, 100);
  assert.equal(compute(models.kineticEnergy, { mass: 1, speed: 0 }).value, 0);
});
