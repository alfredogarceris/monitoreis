import type { AlertItem, AlertSettings, MetricSample } from './types.js';

export interface AlertEvaluation {
  active: AlertItem[];
  fresh: AlertItem[];
}

export class AlertEngine {
  private activeMap = new Map<string, AlertItem>();
  private announced = new Map<string, number>();

  active(): AlertItem[] {
    return [...this.activeMap.values()].sort((a, b) => b.since - a.since);
  }

  evaluate(sample: MetricSample, settings: AlertSettings, now = Date.now()): AlertEvaluation {
    const desired = new Map<string, AlertItem>();

    const push = (
      key: string,
      value: number,
      threshold: number,
      title: string,
      detail: string,
    ): void => {
      desired.set(key, {
        key,
        level: value >= threshold + 5 ? 'critical' : 'warn',
        title,
        detail,
        since: now,
      });
    };

    if (sample.cpu.load >= settings.cpuPct) {
      push('cpu', sample.cpu.load, settings.cpuPct, 'CPU al límite', `Carga del ${Math.round(sample.cpu.load)}%`);
    }

    if (sample.mem.percent >= settings.memPct) {
      push('mem', sample.mem.percent, settings.memPct, 'Memoria al límite', `${Math.round(sample.mem.percent)}% en uso`);
    }

    if (sample.cpu.tempC !== null && sample.cpu.tempC >= settings.tempC) {
      push('temp', sample.cpu.tempC, settings.tempC, 'Temperatura alta', `CPU a ${Math.round(sample.cpu.tempC)} °C`);
    }

    for (const disk of sample.disks) {
      if (disk.percent >= settings.diskPct) {
        desired.set(`disk:${disk.mount}`, {
          key: `disk:${disk.mount}`,
          level: disk.percent >= 99 ? 'critical' : 'warn',
          title: 'Disco casi lleno',
          detail: `${disk.mount} al ${Math.round(disk.percent)}%`,
          since: now,
        });
      }
    }

    const fresh: AlertItem[] = [];
    for (const [key, item] of desired) {
      const previous = this.activeMap.get(key);
      if (previous) {
        item.since = previous.since;
        continue;
      }
      const announcedAt = this.announced.get(key) ?? 0;
      if (now - announcedAt >= 5 * 60_000) {
        fresh.push(item);
        this.announced.set(key, now);
      }
    }

    this.activeMap = desired;
    return { active: this.active(), fresh };
  }
}
