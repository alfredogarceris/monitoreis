import crypto from 'node:crypto';
import { randomToken, timingSafeEqualString } from './util.js';

export class PairingManager {
  private tokenValue = randomToken(18);
  private pinValue = this.generatePin();

  get token(): string {
    return this.tokenValue;
  }

  get pin(): string {
    return this.pinValue;
  }

  rotate(): void {
    this.tokenValue = randomToken(18);
    this.pinValue = this.generatePin();
  }

  verifyToken(candidate: string): boolean {
    return timingSafeEqualString(candidate, this.tokenValue);
  }

  verifyPin(candidate: string): boolean {
    return timingSafeEqualString(candidate, this.pinValue);
  }

  private generatePin(): string {
    return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  }
}
