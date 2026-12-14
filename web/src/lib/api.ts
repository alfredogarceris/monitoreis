export interface DeviceRecord {
  id: string;
  name: string;
  tokenHash: string;
  createdAt: number;
  lastSeen: number | null;
  revoked: boolean;
}

export interface AlertSettings {
  cpuPct: number;
  memPct: number;
  diskPct: number;
  tempC: number;
}

export interface GpuInfo {
  model: string;
  vendor: string;
  vramMb: number | null;
  tempC: number | null;
  utilizationPct: number | null;
}

export interface DiskInfo {
  fs: string;
  mount: string;
  type: string;
  size: number;
  used: number;
  percent: number;
}

export interface NetInfo {
  iface: string;
  rxBps: number;
  txBps: number;
  rxTotal: number;
  txTotal: number;
}

export interface MetricSample {
  t: number;
  cpu: {
    load: number;
    tempC: number | null;
    speedGhz: number | null;
    cores: number[];
    coresCount: number;
  };
  mem: {
    total: number;
    used: number;
    active: number;
    available: number;
    percent: number;
    swapPercent: number | null;
  };
  gpus: GpuInfo[];
  disks: DiskInfo[];
  net: NetInfo[];
  fans: number[] | null;
  voltages: Record<string, number> | null;
  fps: number | null;
  powerW: number | null;
  uptimeSec: number;
  processes: number;
  battery: { percent: number; charging: boolean } | null;
  unsupported: string[];
}

export interface SystemInfo {
  hostname: string;
  os: string;
  distro: string;
  release: string;
  arch: string;
  cpu: {
    manufacturer: string;
    brand: string;
    cores: number;
    physicalCores: number;
    speedGhz: number | null;
  };
  gpus: { model: string; vendor: string; vramMb: number | null }[];
  totalMem: number;
  agentVersion: string;
  port: number;
  fingerprint: string;
}

export interface AlertItem {
  key: string;
  level: 'warn' | 'critical';
  title: string;
  detail: string;
  since: number;
}

export interface AuditEntry {
  ts: string;
  ip: string;
  device: string;
  action: string;
  ok: boolean;
  detail?: string;
}

export interface ActionSummary {
  id: string;
  label: string;
  group: 'power' | 'media' | 'apps';
  critical: boolean;
  icon: string;
}

export interface PairingInfo {
  token: string;
  pin: string;
  url: string;
  fingerprint: string;
  deviceName: string;
  hostname: string;
}

export interface PublicDevice {
  id: string;
  name: string;
  createdAt: number;
  lastSeen: number | null;
  revoked: boolean;
}

export interface PingResponse {
  name: string;
  version: string;
  paired: boolean;
  localhost: boolean;
}

export interface MetricsPayload {
  sample: MetricSample | null;
  history: MetricSample[];
  alerts: AlertItem[];
  info: SystemInfo;
  intervalMs: number;
  settings: AlertSettings;
}

export type ServerMessage =
  | {
      type: 'hello';
      info: SystemInfo;
      sample: MetricSample | null;
      history: MetricSample[];
      alerts: AlertItem[];
      actions: ActionSummary[];
    }
  | { type: 'metrics'; sample: MetricSample; alerts: AlertItem[] }
  | { type: 'alert'; alert: AlertItem }
  | { type: 'pong'; t: number };

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

const TOKEN_KEY = 'monitoreis.token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function storeToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Almacenamiento no disponible: el token vive solo en memoria de la sesión.
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set('content-type', 'application/json');
  const token = getStoredToken();
  if (token) headers.set('authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError('Sin conexión con el agente. Revisa la red o el certificado.', 0);
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `Error HTTP ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export function apiPing(): Promise<PingResponse> {
  return request<PingResponse>('/api/ping');
}

export function apiPairingInfo(): Promise<PairingInfo> {
  return request<PairingInfo>('/api/pairing');
}

export function apiRotatePairing(): Promise<PairingInfo> {
  return request<PairingInfo>('/api/pairing/rotate', { method: 'POST' });
}

export function apiPair(input: { token: string; pin: string; name: string }): Promise<{
  token: string;
  device: { id: string; name: string; createdAt: number };
}> {
  return request('/api/pair', { method: 'POST', body: JSON.stringify(input) });
}

export function apiMetrics(): Promise<MetricsPayload> {
  return request<MetricsPayload>('/api/metrics');
}

export function apiActions(): Promise<ActionSummary[]> {
  return request<{ actions: ActionSummary[] }>('/api/actions').then((payload) => payload.actions);
}

export interface ActionResult {
  ok: boolean;
  detail: string;
}

export function apiRunAction(id: string, pin?: string): Promise<ActionResult> {
  const headers: Record<string, string> = {};
  if (pin) headers['x-pin'] = pin;
  return request<ActionResult>(`/api/actions/${encodeURIComponent(id)}`, {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
}

export function apiAudit(limit = 80): Promise<{ entries: AuditEntry[] }> {
  return request<{ entries: AuditEntry[] }>(`/api/audit?limit=${limit}`);
}

export function apiDevices(): Promise<{ devices: PublicDevice[] }> {
  return request<{ devices: PublicDevice[] }>('/api/devices');
}

export function apiRevokeDevice(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/api/devices/${encodeURIComponent(id)}/revoke`, {
    method: 'POST',
  });
}

export function apiRevokeSelf(): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/api/devices/self/revoke', { method: 'POST' });
}

export function connectRealtime(
  onMessage: (message: ServerMessage) => void,
  onStatus: (status: 'connecting' | 'open' | 'closed') => void,
): () => void {
  const token = getStoredToken();
  if (!token) return () => undefined;

  let socket: WebSocket | null = null;
  let stopped = false;
  let attempt = 0;
  let retryTimer: number | null = null;

  const open = (): void => {
    if (stopped) return;
    onStatus('connecting');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    socket = new WebSocket(
      `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`,
    );

    socket.onopen = () => {
      attempt = 0;
      onStatus('open');
    };

    socket.onmessage = (event) => {
      try {
        onMessage(JSON.parse(String(event.data)) as ServerMessage);
      } catch {
        // Mensaje inválido: ignorar.
      }
    };

    socket.onerror = () => {
      socket?.close();
    };

    socket.onclose = () => {
      onStatus('closed');
      if (stopped) return;
      attempt += 1;
      const delay = Math.min(15_000, 1_000 * 2 ** Math.min(attempt, 4));
      retryTimer = window.setTimeout(open, delay);
    };
  };

  open();

  return () => {
    stopped = true;
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    socket?.close();
  };
}
