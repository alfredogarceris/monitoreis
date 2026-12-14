import crypto from 'node:crypto';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function randomId(bytes = 12): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function normalizeIp(ip: string | undefined): string {
  if (!ip) return '';
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
}

export function isLoopbackIp(ip: string | undefined): boolean {
  const value = normalizeIp(ip);
  return value === '127.0.0.1' || value === '::1' || value === 'localhost';
}

export function isPrivateIp(ip: string | undefined): boolean {
  const value = normalizeIp(ip);
  if (!value) return false;
  if (value === '::1' || value === 'localhost') return true;

  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value);
  if (!match) {
    const lower = value.toLowerCase();
    return (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    );
  }

  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

function isRfc1918(address: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\./.exec(address);
  if (!match) return false;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function lanScore(address: string): number {
  if (address.startsWith('192.168.')) return 0;
  if (address.startsWith('10.')) return 1;
  return 2;
}

function windowsDefaultRouteAddress(): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const script = [
      "$r = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1",
      "if ($r) { (Get-NetIPAddress -InterfaceIndex $r.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1).IPAddress }",
    ].join('; ');
    const output = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { encoding: 'utf8', timeout: 5000, windowsHide: true },
    ).trim();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(output)) return output;
  } catch {
    // Sin acceso a PowerShell: se usa la heurística por interfaces.
  }
  return null;
}

let cachedLanAddress: string | null = null;

export function lanAddress(): string {
  if (cachedLanAddress) return cachedLanAddress;

  const routed = windowsDefaultRouteAddress();
  if (routed) {
    cachedLanAddress = routed;
    return routed;
  }

  const interfaces = os.networkInterfaces();
  const candidates: string[] = [];
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) candidates.push(entry.address);
    }
  }
  const preferred = candidates.filter(isRfc1918).sort((a, b) => lanScore(a) - lanScore(b));
  cachedLanAddress = preferred[0] ?? candidates[0] ?? '127.0.0.1';
  return cachedLanAddress;
}
