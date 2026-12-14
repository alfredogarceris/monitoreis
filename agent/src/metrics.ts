import si from 'systeminformation';
import { AGENT_VERSION, PORT } from './config.js';
import type { DiskInfo, GpuInfo, MetricSample, NetInfo, SystemInfo } from './types.js';

async function attempt<T>(task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch {
    return null;
  }
}

interface RawGraphics {
  controllers?: Array<Record<string, unknown>>;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function toGpuList(raw: RawGraphics | null): GpuInfo[] {
  const controllers = raw?.controllers;
  if (!Array.isArray(controllers)) return [];
  return controllers.map((controller) => ({
    model: typeof controller.model === 'string' ? controller.model : 'GPU',
    vendor: typeof controller.vendor === 'string' ? controller.vendor : '',
    vramMb: numberOrNull(controller.vram),
    tempC: numberOrNull(controller.temperatureGpu),
    utilizationPct: numberOrNull(controller.utilizationGpu),
  }));
}

export class MetricsCollector {
  constructor(private readonly fingerprint: string) {}

  async buildInfo(): Promise<SystemInfo> {
    const [osInfo, cpu, graphics, mem] = await Promise.all([
      attempt(() => si.osInfo()),
      attempt(() => si.cpu()),
      attempt(() => si.graphics() as unknown as Promise<RawGraphics>),
      attempt(() => si.mem()),
    ]);

    return {
      hostname: osInfo?.hostname ?? '',
      os: osInfo?.platform ?? '',
      distro: osInfo?.distro ?? '',
      release: osInfo?.release ?? '',
      arch: osInfo?.arch ?? '',
      cpu: {
        manufacturer: cpu?.manufacturer ?? '',
        brand: cpu?.brand ?? '',
        cores: cpu?.cores ?? 0,
        physicalCores: cpu?.physicalCores ?? 0,
        speedGhz: cpu && cpu.speed > 0 ? cpu.speed : null,
      },
      gpus: toGpuList(graphics).map((gpu) => ({
        model: gpu.model,
        vendor: gpu.vendor,
        vramMb: gpu.vramMb,
      })),
      totalMem: mem?.total ?? 0,
      agentVersion: AGENT_VERSION,
      port: PORT,
      fingerprint: this.fingerprint,
    };
  }

  async sample(): Promise<MetricSample> {
    const [load, temperature, speed, mem, fsSize, netStats, processes, battery, graphics] =
      await Promise.all([
        attempt(() => si.currentLoad()),
        attempt(() => si.cpuTemperature()),
        attempt(() => si.cpuCurrentSpeed()),
        attempt(() => si.mem()),
        attempt(() => si.fsSize()),
        attempt(() => si.networkStats()),
        attempt(() => si.processes()),
        attempt(() => si.battery()),
        attempt(() => si.graphics() as unknown as Promise<RawGraphics>),
      ]);

    const cpuLoad = Math.max(0, Math.min(100, load?.currentLoad ?? 0));
    const cpuTemp = numberOrNull(temperature?.main);
    const avgSpeed = numberOrNull(speed?.avg);
    const cores = Array.isArray(load?.cpus)
      ? load.cpus.map((core) => Math.max(0, Math.min(100, core.load)))
      : [];

    const totalMem = mem?.total ?? 0;
    const availableMem = mem?.available ?? 0;
    const usedMem = mem?.used ?? 0;
    const memPercent =
      totalMem > 0
        ? availableMem > 0
          ? ((totalMem - availableMem) / totalMem) * 100
          : (usedMem / totalMem) * 100
        : 0;
    const swapPercent =
      mem && mem.swaptotal > 0 ? ((mem.swapused ?? 0) / mem.swaptotal) * 100 : null;

    const disks: DiskInfo[] = (fsSize ?? []).map((disk) => ({
      fs: disk.fs,
      mount: disk.mount,
      type: disk.type,
      size: disk.size,
      used: disk.used,
      percent: Math.max(0, Math.min(100, disk.use ?? 0)),
    }));

    const net: NetInfo[] = (netStats ?? [])
      .filter((entry) => entry.iface !== 'lo' && entry.operstate === 'up')
      .slice(0, 6)
      .map((entry) => ({
        iface: entry.iface,
        rxBps: Math.max(0, entry.rx_sec ?? 0),
        txBps: Math.max(0, entry.tx_sec ?? 0),
        rxTotal: Math.max(0, entry.rx_bytes ?? 0),
        txTotal: Math.max(0, entry.tx_bytes ?? 0),
      }));

    let uptimeSec = 0;
    try {
      uptimeSec = Math.max(0, si.time().uptime ?? 0);
    } catch {
      uptimeSec = 0;
    }

    return {
      t: Date.now(),
      cpu: {
        load: cpuLoad,
        tempC: cpuTemp,
        speedGhz: avgSpeed,
        cores,
        coresCount: cores.length,
      },
      mem: {
        total: totalMem,
        used: usedMem,
        active: mem?.active ?? 0,
        available: availableMem,
        percent: Math.max(0, Math.min(100, memPercent)),
        swapPercent,
      },
      gpus: toGpuList(graphics),
      disks,
      net,
      fans: null,
      voltages: null,
      fps: null,
      powerW: null,
      uptimeSec,
      processes: Math.max(0, processes?.all ?? 0),
      battery:
        battery?.hasBattery === true
          ? {
              percent: Math.max(0, Math.min(100, battery.percent ?? 0)),
              charging: battery.isCharging === true,
            }
          : null,
      unsupported: ['fans', 'voltages', 'fps', 'powerW'],
    };
  }
}
