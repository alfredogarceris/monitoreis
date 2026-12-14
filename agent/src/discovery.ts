import { Bonjour } from 'bonjour-service';
import { AGENT_VERSION } from './config.js';

export interface DiscoveryHandle {
  stop: () => void;
}

export function advertiseService(port: number, fingerprint: string, deviceName: string): DiscoveryHandle {
  const bonjour = new Bonjour();
  bonjour.publish({
    name: `Monitoreis-${deviceName}`.slice(0, 60),
    type: 'monitoreis',
    port,
    txt: {
      path: '/',
      tls: '1',
      version: AGENT_VERSION,
      fingerprint,
    },
  });

  return {
    stop: () => {
      try {
        bonjour.destroy();
      } catch {
        // El anuncio mDNS es best-effort.
      }
    },
  };
}
