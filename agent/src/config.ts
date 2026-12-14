import fs from 'node:fs';
import path from 'node:path';

export const AGENT_VERSION = '0.1.0';
export const REPO_ROOT = path.resolve(process.cwd());
export const DATA_DIR = process.env.MONITOREIS_DATA
  ? path.resolve(process.env.MONITOREIS_DATA)
  : path.join(REPO_ROOT, 'data');
export const CERT_DIR = path.join(DATA_DIR, 'certs');
export const STATE_FILE = path.join(DATA_DIR, 'state.json');
export const AUDIT_FILE = path.join(DATA_DIR, 'audit.log');
export const WEB_DIST = path.resolve(REPO_ROOT, '..', 'web', 'dist');

export const PORT = Number(process.env.MONITOREIS_PORT ?? 7443);
export const HOST = process.env.MONITOREIS_HOST ?? '0.0.0.0';
export const PUBLIC_HOST = process.env.MONITOREIS_PUBLIC_HOST ?? '';
export const METRICS_INTERVAL_MS = Math.max(
  1000,
  Number(process.env.MONITOREIS_METRICS_MS ?? 2000),
);
export const HISTORY_SIZE = 180;

export function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(CERT_DIR, { recursive: true });
}
