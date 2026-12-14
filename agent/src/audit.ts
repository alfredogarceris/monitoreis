import fs from 'node:fs';
import path from 'node:path';
import type { AuditEntry } from './types.js';

const MAX_BYTES = 4 * 1024 * 1024;

export class AuditLog {
  constructor(private readonly file: string) {}

  append(entry: AuditEntry): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      this.rotateIfNeeded();
      fs.appendFileSync(this.file, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      // La auditoría nunca debe tumbar el agente.
    }
  }

  tail(limit: number): AuditEntry[] {
    try {
      if (!fs.existsSync(this.file)) return [];
      const lines = fs
        .readFileSync(this.file, 'utf8')
        .split('\n')
        .filter((line) => line.trim().length > 0);
      return lines
        .slice(-Math.min(Math.max(limit, 1), 500))
        .map((line) => JSON.parse(line) as AuditEntry)
        .reverse();
    } catch {
      return [];
    }
  }

  private rotateIfNeeded(): void {
    try {
      if (!fs.existsSync(this.file)) return;
      if (fs.statSync(this.file).size < MAX_BYTES) return;
      fs.renameSync(this.file, `${this.file}.1`);
    } catch {
      // Ignorar fallos de rotación.
    }
  }
}
