import fs from 'node:fs';
import path from 'node:path';
import { defaultState } from './types.js';
import type { AgentState, DeviceRecord, PublicDevice } from './types.js';

export class StateStore {
  private state: AgentState = defaultState();
  private lastPersist = 0;

  constructor(private readonly file: string) {}

  load(): void {
    if (!fs.existsSync(this.file)) {
      this.persist();
      return;
    }
    const raw = JSON.parse(fs.readFileSync(this.file, 'utf8')) as Partial<AgentState>;
    const base = defaultState();
    this.state = {
      ...base,
      ...raw,
      devices: Array.isArray(raw.devices) ? raw.devices : [],
      settings: { ...base.settings, ...(raw.settings ?? {}) },
    };
    this.persist();
  }

  get snapshot(): AgentState {
    return this.state;
  }

  get deviceName(): string {
    return this.state.deviceName;
  }

  get settings() {
    return this.state.settings;
  }

  devices(): DeviceRecord[] {
    return this.state.devices;
  }

  publicDevices(): PublicDevice[] {
    return this.state.devices.map((device) => ({
      id: device.id,
      name: device.name,
      createdAt: device.createdAt,
      lastSeen: device.lastSeen,
      revoked: device.revoked,
    }));
  }

  findActiveByTokenHash(hash: string): DeviceRecord | null {
    const found = this.state.devices.find((device) => device.tokenHash === hash && !device.revoked);
    return found ?? null;
  }

  addDevice(device: DeviceRecord): void {
    this.state.devices.push(device);
    this.persist(true);
  }

  revokeDevice(id: string): boolean {
    const device = this.state.devices.find((entry) => entry.id === id);
    if (!device || device.revoked) return false;
    device.revoked = true;
    this.persist(true);
    return true;
  }

  touchDevice(id: string): void {
    const device = this.state.devices.find((entry) => entry.id === id);
    if (!device) return;
    const now = Date.now();
    if (device.lastSeen && now - device.lastSeen < 60_000) return;
    device.lastSeen = now;
    this.persist();
  }

  private persist(force = false): void {
    const now = Date.now();
    if (!force && now - this.lastPersist < 60_000) return;
    this.lastPersist = now;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }
}
