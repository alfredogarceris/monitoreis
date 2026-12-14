import test from 'node:test';
import assert from 'node:assert/strict';
import { isLoopbackIp, isPrivateIp, lanAddress, sha256Hex, timingSafeEqualString } from '../util.js';
import { AlertEngine } from '../alerts.js';
import { PairingManager } from '../pairing.js';
import { DEFAULT_ALERT_SETTINGS } from '../types.js';
import type { MetricSample } from '../types.js';

function sampleWith(overrides: Partial<MetricSample> = {}): MetricSample {
  return {
    t: Date.now(),
    cpu: { load: 10, tempC: 45, speedGhz: 3.2, cores: [10, 12], coresCount: 2 },
    mem: {
      total: 16 * 1024 ** 3,
      used: 8 * 1024 ** 3,
      active: 8 * 1024 ** 3,
      available: 8 * 1024 ** 3,
      percent: 50,
      swapPercent: null,
    },
    gpus: [],
    disks: [],
    net: [],
    fans: null,
    voltages: null,
    fps: null,
    powerW: null,
    uptimeSec: 1000,
    processes: 120,
    battery: null,
    unsupported: ['fans', 'voltages', 'fps', 'powerW'],
    ...overrides,
  };
}

test('clasificación de direcciones privadas y loopback', () => {
  assert.equal(isLoopbackIp('127.0.0.1'), true);
  assert.equal(isLoopbackIp('::1'), true);
  assert.equal(isLoopbackIp('192.168.1.5'), false);

  assert.equal(isPrivateIp('192.168.1.10'), true);
  assert.equal(isPrivateIp('10.2.3.4'), true);
  assert.equal(isPrivateIp('172.16.0.9'), true);
  assert.equal(isPrivateIp('172.31.255.1'), true);
  assert.equal(isPrivateIp('172.32.0.1'), false);
  assert.equal(isPrivateIp('8.8.8.8'), false);
  assert.equal(isPrivateIp('100.96.32.3'), false);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('fd12:3456::1'), true);
});

test('hash y comparación en tiempo constante', () => {
  const hash = sha256Hex('monitoreis');
  assert.equal(hash.length, 64);
  assert.equal(timingSafeEqualString('abc', 'abc'), true);
  assert.equal(timingSafeEqualString('abc', 'abd'), false);
  assert.equal(timingSafeEqualString('abc', 'abcd'), false);
});

test('lanAddress devuelve una dirección utilizable', () => {
  const address = lanAddress();
  assert.equal(typeof address, 'string');
  assert.ok(address.length >= 7);
});

test('el emparejamiento verifica token y PIN, y rota credenciales', () => {
  const pairing = new PairingManager();
  assert.equal(pairing.verifyToken(pairing.token), true);
  assert.equal(pairing.verifyPin(pairing.pin), true);
  assert.equal(pairing.verifyPin('000000'), pairing.pin === '000000');

  const previousToken = pairing.token;
  pairing.rotate();
  assert.equal(pairing.verifyToken(previousToken), false);
  assert.equal(pairing.verifyToken(pairing.token), true);
  assert.equal(pairing.verifyPin(pairing.pin), true);
});

test('alertas: CPU alta genera alerta crítica y no se duplica', () => {
  const engine = new AlertEngine();
  const sample = sampleWith({
    cpu: { load: 96, tempC: 60, speedGhz: 4.1, cores: [96], coresCount: 1 },
  });

  const first = engine.evaluate(sample, DEFAULT_ALERT_SETTINGS);
  assert.equal(first.active.length, 1);
  assert.equal(first.active[0]?.key, 'cpu');
  assert.equal(first.active[0]?.level, 'critical');
  assert.equal(first.fresh.length, 1);

  const second = engine.evaluate(sample, DEFAULT_ALERT_SETTINGS);
  assert.equal(second.active.length, 1);
  assert.equal(second.fresh.length, 0);
});

test('alertas: umbrales normales no generan eventos', () => {
  const engine = new AlertEngine();
  const evaluation = engine.evaluate(sampleWith(), DEFAULT_ALERT_SETTINGS);
  assert.equal(evaluation.active.length, 0);
  assert.equal(evaluation.fresh.length, 0);
});

test('alertas: disco y temperatura usan sus umbrales', () => {
  const engine = new AlertEngine();
  const sample = sampleWith({
    cpu: { load: 5, tempC: 92, speedGhz: 3, cores: [], coresCount: 0 },
    disks: [
      {
        fs: '/dev/sda1',
        mount: 'C:',
        type: 'NTFS',
        size: 500,
        used: 492,
        percent: 98.4,
      },
    ],
  });

  const evaluation = engine.evaluate(sample, DEFAULT_ALERT_SETTINGS);
  const keys = evaluation.active.map((alert) => alert.key).sort();
  assert.deepEqual(keys, ['disk:C:', 'temp']);
});
