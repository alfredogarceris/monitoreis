import os from 'node:os';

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

export interface AgentState {
  version: 1;
  deviceName: string;
  createdAt: number;
  devices: DeviceRecord[];
  settings: AlertSettings;
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  cpuPct: 90,
  memPct: 92,
  diskPct: 95,
  tempC: 85,
};

export function defaultState(): AgentState {
  return {
    version: 1,
    deviceName: os.hostname() || 'Mi PC',
    createdAt: Date.now(),
    devices: [],
    settings: { ...DEFAULT_ALERT_SETTINGS },
  };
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

export interface BatteryInfo {
  percent: number;
  charging: boolean;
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
  battery: BatteryInfo | null;
  unsupported: string[];
}

export interface SystemInfo {
  hostname: string;
  os: string;
  distro: string;
  release: string;
  arch: string;
  cpu: { manufacturer: string; brand: string; cores: number; physicalCores: number; speedGhz: number | null };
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
