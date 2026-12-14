import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { WebSocket, WebSocketServer } from 'ws';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { z } from 'zod';
import { actionCatalog, getAction } from './actions.js';
import { AlertEngine } from './alerts.js';
import { AuditLog } from './audit.js';
import {
  AGENT_VERSION,
  AUDIT_FILE,
  HISTORY_SIZE,
  HOST,
  METRICS_INTERVAL_MS,
  PORT,
  PUBLIC_HOST,
  WEB_DIST,
} from './config.js';
import { MetricsCollector } from './metrics.js';
import type { PairingManager } from './pairing.js';
import type { StateStore } from './store.js';
import type { AuditEntry, DeviceRecord, MetricSample, PairingInfo } from './types.js';
import { formatFingerprint } from './tls.js';
import type { TlsMaterial } from './tls.js';
import {
  isLoopbackIp,
  isPrivateIp,
  lanAddress,
  normalizeIp,
  randomId,
  randomToken,
  sha256Hex,
} from './util.js';

export interface StartOptions {
  store: StateStore;
  pairing: PairingManager;
  tls: TlsMaterial;
}

export interface ServerHandle {
  port: number;
  close: () => Promise<void>;
}

function isAllowedOrigin(origin: string, host: string | undefined): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true;
    return Boolean(host) && parsed.host === host;
  } catch {
    return false;
  }
}

function rejectUpgrade(socket: Duplex, status: string): void {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

export async function startServer(options: StartOptions): Promise<ServerHandle> {
  const { store, pairing, tls } = options;
  const audit = new AuditLog(AUDIT_FILE);
  const collector = new MetricsCollector(tls.fingerprint);
  const alertEngine = new AlertEngine();
  const info = await collector.buildInfo();

  let latest: MetricSample | null = null;
  const history: MetricSample[] = [];
  let collecting = false;
  let timer: NodeJS.Timeout | null = null;
  const clients = new Set<WebSocket>();

  const ipOf = (req: Request): string => normalizeIp(req.socket.remoteAddress);

  const writeAudit = (
    req: Request,
    device: string,
    action: string,
    ok: boolean,
    detail?: string,
  ): void => {
    const entry: AuditEntry = {
      ts: new Date().toISOString(),
      ip: ipOf(req),
      device,
      action,
      ok,
      detail,
    };
    audit.append(entry);
  };

  const broadcast = (payload: unknown): void => {
    const text = JSON.stringify(payload);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) client.send(text);
    }
  };

  const tick = async (): Promise<void> => {
    if (collecting) return;
    collecting = true;
    try {
      const sample = await collector.sample();
      latest = sample;
      history.push(sample);
      if (history.length > HISTORY_SIZE) history.shift();
      const evaluation = alertEngine.evaluate(sample, store.settings);
      broadcast({ type: 'metrics', sample, alerts: evaluation.active });
      for (const alert of evaluation.fresh) broadcast({ type: 'alert', alert });
    } catch (error) {
      console.error('[monitoreis] error recopilando métricas:', error);
    } finally {
      collecting = false;
    }
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", 'ws:', 'wss:'],
          fontSrc: ["'self'", 'data:'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: '32kb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!isPrivateIp(req.socket.remoteAddress)) {
      res.status(403).json({ error: 'Acceso restringido a la red local' });
      return;
    }
    next();
  });

  const localOnly = (req: Request, res: Response, next: NextFunction): void => {
    if (!isLoopbackIp(req.socket.remoteAddress)) {
      res.status(403).json({ error: 'Esta operación solo se permite desde el PC' });
      return;
    }
    next();
  };

  const auth = (req: Request, res: Response, next: NextFunction): void => {
    const header = req.header('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const device = token ? store.findActiveByTokenHash(sha256Hex(token)) : null;
    if (!device) {
      res.status(401).json({ error: 'No autorizado o dispositivo revocado' });
      return;
    }
    store.touchDevice(device.id);
    res.locals.device = device;
    next();
  };

  const pairLimiter = new RateLimiterMemory({ points: 5, duration: 300 });
  const actionLimiter = new RateLimiterMemory({ points: 40, duration: 60 });

  const consume = async (limiter: RateLimiterMemory, key: string): Promise<boolean> => {
    try {
      await limiter.consume(key);
      return true;
    } catch {
      return false;
    }
  };

  const pairingInfo = (): PairingInfo => {
    const lan = PUBLIC_HOST || lanAddress();
    return {
      token: pairing.token,
      pin: pairing.pin,
      url: `https://${lan}:${PORT}/?pair=${encodeURIComponent(pairing.token)}&fp=${tls.fingerprint}`,
      fingerprint: formatFingerprint(tls.fingerprint),
      deviceName: store.deviceName,
      hostname: info.hostname || store.deviceName,
    };
  };

  const pairSchema = z.object({
    token: z.string().min(8).max(200),
    pin: z.string().regex(/^\d{6}$/),
    name: z.string().trim().min(1).max(60),
  });

  app.get('/api/ping', (req: Request, res: Response) => {
    res.json({
      name: store.deviceName,
      version: AGENT_VERSION,
      paired: store.devices().some((device) => !device.revoked),
      localhost: isLoopbackIp(req.socket.remoteAddress),
    });
  });

  app.get('/api/pairing', localOnly, (_req: Request, res: Response) => {
    res.json(pairingInfo());
  });

  app.post('/api/pairing/rotate', localOnly, (req: Request, res: Response) => {
    pairing.rotate();
    writeAudit(req, 'PC', 'pairing.rotate', true);
    res.json(pairingInfo());
  });

  app.post('/api/pair', async (req: Request, res: Response) => {
    const ip = ipOf(req);
    if (!(await consume(pairLimiter, ip))) {
      res.status(429).json({ error: 'Demasiados intentos. Espera 5 minutos.' });
      return;
    }
    const parsed = pairSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de emparejamiento inválidos' });
      return;
    }
    const { token, pin, name } = parsed.data;
    if (!pairing.verifyToken(token) || !pairing.verifyPin(pin)) {
      writeAudit(req, name, 'pair', false, 'token o PIN incorrecto');
      res.status(401).json({ error: 'Token o PIN incorrecto' });
      return;
    }
    const deviceToken = randomToken(32);
    const record: DeviceRecord = {
      id: randomId(8),
      name,
      tokenHash: sha256Hex(deviceToken),
      createdAt: Date.now(),
      lastSeen: Date.now(),
      revoked: false,
    };
    store.addDevice(record);
    writeAudit(req, name, 'pair', true, record.id);
    res.json({
      token: deviceToken,
      device: { id: record.id, name: record.name, createdAt: record.createdAt },
    });
  });

  app.get('/api/me', auth, (_req: Request, res: Response) => {
    const device = res.locals.device as DeviceRecord;
    res.json({ id: device.id, name: device.name, createdAt: device.createdAt });
  });

  app.post('/api/devices/self/revoke', auth, (req: Request, res: Response) => {
    const device = res.locals.device as DeviceRecord;
    const revoked = store.revokeDevice(device.id);
    writeAudit(req, device.name, 'device.self-revoke', revoked);
    res.json({ ok: revoked });
  });

  app.get('/api/devices', localOnly, (_req: Request, res: Response) => {
    res.json({ devices: store.publicDevices() });
  });

  app.post('/api/devices/:id/revoke', localOnly, (req: Request, res: Response) => {
    const id = String(req.params.id);
    const revoked = store.revokeDevice(id);
    writeAudit(req, 'PC', `device.revoke:${id}`, revoked);
    res.status(revoked ? 200 : 404).json({ ok: revoked });
  });

  app.get('/api/info', auth, (_req: Request, res: Response) => {
    res.json({ info });
  });

  app.get('/api/metrics', auth, (_req: Request, res: Response) => {
    res.json({
      sample: latest,
      history,
      alerts: alertEngine.active(),
      info,
      intervalMs: METRICS_INTERVAL_MS,
      settings: store.settings,
    });
  });

  app.get('/api/actions', auth, (_req: Request, res: Response) => {
    res.json({ actions: actionCatalog() });
  });

  app.post('/api/actions/:id', auth, async (req: Request, res: Response) => {
    const device = res.locals.device as DeviceRecord;
    const id = String(req.params.id);
    const definition = getAction(id);
    if (!definition) {
      res.status(404).json({ error: 'Acción no permitida' });
      return;
    }
    if (!(await consume(actionLimiter, `${device.id}:${id}`))) {
      res.status(429).json({ error: 'Demasiadas acciones seguidas' });
      return;
    }
    if (definition.critical) {
      const pin = req.header('x-pin') ?? '';
      if (!pairing.verifyPin(pin)) {
        writeAudit(req, device.name, `action:${id}`, false, 'PIN incorrecto');
        res.status(403).json({ error: 'PIN incorrecto para acción crítica' });
        return;
      }
    }
    const outcome = await definition.run();
    writeAudit(req, device.name, `action:${id}`, outcome.ok, outcome.detail);
    res.status(outcome.ok ? 200 : 500).json(outcome);
  });

  app.get('/api/audit', auth, (req: Request, res: Response) => {
    const limit = Number(req.query.limit ?? 80);
    res.json({ entries: audit.tail(Number.isFinite(limit) ? limit : 80) });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
  });

  app.use(
    express.static(WEB_DIST, {
      index: 'index.html',
      setHeaders: (response, filePath) => {
        if (filePath.endsWith('.html')) {
          response.setHeader('Cache-Control', 'no-store');
          return;
        }
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      next();
      return;
    }
    const indexFile = path.join(WEB_DIST, 'index.html');
    if (fs.existsSync(indexFile)) {
      res.sendFile(indexFile);
      return;
    }
    res
      .status(503)
      .type('html')
      .send(
        '<!doctype html><meta charset="utf-8"><title>Monitoreis</title><body style="background:#05070d;color:#dbe7ff;font-family:system-ui;padding:40px"><h1>Monitoreis</h1><p>El panel web aún no está compilado. Ejecuta <code>npm run build</code> dentro de <code>web/</code>.</p><p>El agente está activo y el emparejamiento se muestra en la consola del PC.</p></body>',
      );
  });

  const server = https.createServer(
    { key: tls.key, cert: tls.cert, minVersion: 'TLSv1.2' },
    app,
  );
  server.requestTimeout = 30_000;
  server.headersTimeout = 20_000;
  server.keepAliveTimeout = 5_000;

  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on('upgrade', (request, socket: Duplex, head) => {
    try {
      const url = new URL(request.url ?? '/', 'https://monitoreis.local');
      if (url.pathname !== '/ws') {
        rejectUpgrade(socket, '404 Not Found');
        return;
      }
      const token = url.searchParams.get('token') ?? '';
      const device = token ? store.findActiveByTokenHash(sha256Hex(token)) : null;
      if (!device) {
        rejectUpgrade(socket, '401 Unauthorized');
        return;
      }
      const origin = request.headers.origin;
      if (origin && !isAllowedOrigin(origin, request.headers.host)) {
        rejectUpgrade(socket, '403 Forbidden');
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, device);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _request: import('node:http').IncomingMessage, device: DeviceRecord) => {
    clients.add(ws);
    store.touchDevice(device.id);
    ws.send(
      JSON.stringify({
        type: 'hello',
        info,
        sample: latest,
        history,
        alerts: alertEngine.active(),
        actions: actionCatalog(),
      }),
    );
    ws.on('close', () => clients.delete(ws));
    ws.on('error', () => clients.delete(ws));
    ws.on('message', (raw) => {
      if (raw.toString() === 'ping') ws.send(JSON.stringify({ type: 'pong', t: Date.now() }));
    });
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => reject(error);
    server.once('error', onError);
    server.listen(PORT, HOST, () => {
      server.off('error', onError);
      resolve();
    });
  });

  void tick();
  timer = setInterval(() => {
    void tick();
  }, METRICS_INTERVAL_MS);

  return {
    port: PORT,
    close: async () => {
      if (timer) clearInterval(timer);
      for (const client of clients) client.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
