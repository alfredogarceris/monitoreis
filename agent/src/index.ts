import 'dotenv/config';
import QRCode from 'qrcode';
import { DATA_DIR, PUBLIC_HOST, STATE_FILE, ensureDataDirs } from './config.js';
import type { DiscoveryHandle } from './discovery.js';
import { advertiseService } from './discovery.js';
import { PairingManager } from './pairing.js';
import { startServer } from './server.js';
import { StateStore } from './store.js';
import { formatFingerprint, loadOrCreateTls } from './tls.js';
import { lanAddress } from './util.js';

async function main(): Promise<void> {
  ensureDataDirs();
  const store = new StateStore(STATE_FILE);
  store.load();

  const pairing = new PairingManager();
  const tls = await loadOrCreateTls();
  const server = await startServer({ store, pairing, tls });

  let discovery: DiscoveryHandle | null = null;
  try {
    discovery = advertiseService(server.port, tls.fingerprint, store.deviceName);
  } catch (error) {
    console.warn('[monitoreis] mDNS no disponible:', error instanceof Error ? error.message : error);
  }

  const displayHost = PUBLIC_HOST || lanAddress();
  const lanUrl = `https://${displayHost}:${server.port}/`;
  const localUrl = `https://127.0.0.1:${server.port}/`;
  const pairUrl = `${lanUrl}?pair=${encodeURIComponent(pairing.token)}&fp=${tls.fingerprint}`;

  console.log('');
  console.log('  MONITOREIS · estación de comando');
  console.log('  ─────────────────────────────────────────────');
  console.log(`  PC         : ${store.deviceName}`);
  console.log(`  Panel PC   : ${localUrl}`);
  console.log(`  Panel LAN  : ${lanUrl}`);
  console.log(`  Datos      : ${DATA_DIR}`);
  console.log(`  Huella TLS : ${formatFingerprint(tls.fingerprint)}`);
  console.log(`  mDNS       : ${discovery ? '_monitoreis._tcp' : 'no disponible'}`);
  console.log('');
  console.log(`  PIN de emparejamiento / acciones críticas: ${pairing.pin}`);
  console.log(`  URL de emparejamiento: ${pairUrl}`);
  console.log('  Escanea el QR desde el móvil en la misma red local.');
  console.log('');

  const qr = await QRCode.toString(pairUrl, { type: 'terminal', small: true });
  console.log(qr);

  console.log('  El PIN y el QR rotan en cada reinicio del agente.');
  console.log('  Acepta el certificado autofirmado una sola vez en el navegador.');
  console.log('');

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`\n[monitoreis] cerrando (${signal})...`);
    discovery?.stop();
    await server.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void main().catch((error: unknown) => {
  console.error('[monitoreis] error fatal:', error);
  process.exit(1);
});
