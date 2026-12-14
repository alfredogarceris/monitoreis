import fs from 'node:fs';
import path from 'node:path';
import { X509Certificate } from 'node:crypto';
import { generate } from 'selfsigned';
import { CERT_DIR } from './config.js';
import { lanAddress } from './util.js';

export interface TlsMaterial {
  key: string;
  cert: string;
  fingerprint: string;
}

function fingerprintOf(certPem: string): string {
  return new X509Certificate(certPem).fingerprint256.replace(/:/g, '').toLowerCase();
}

export function formatFingerprint(fingerprint: string): string {
  return fingerprint.toUpperCase().match(/.{1,2}/g)?.join(':') ?? fingerprint.toUpperCase();
}

export async function loadOrCreateTls(): Promise<TlsMaterial> {
  const keyFile = path.join(CERT_DIR, 'key.pem');
  const certFile = path.join(CERT_DIR, 'cert.pem');

  if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
    const key = fs.readFileSync(keyFile, 'utf8');
    const cert = fs.readFileSync(certFile, 'utf8');
    try {
      return { key, cert, fingerprint: fingerprintOf(cert) };
    } catch {
      fs.rmSync(keyFile, { force: true });
      fs.rmSync(certFile, { force: true });
    }
  }

  const lan = lanAddress();
  const pems = await generate([{ name: 'commonName', value: 'monitoreis.local' }], {
    notAfterDate: new Date(Date.now() + 825 * 24 * 60 * 60 * 1000),
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      {
        name: 'subjectAltName',
        altNames: [
          { type: 2, value: 'localhost' },
          { type: 2, value: 'monitoreis.local' },
          { type: 7, ip: lan },
          { type: 7, ip: '127.0.0.1' },
        ],
      },
    ],
  });

  fs.writeFileSync(keyFile, pems.private, { mode: 0o600 });
  fs.writeFileSync(certFile, pems.cert, { mode: 0o644 });

  return { key: pems.private, cert: pems.cert, fingerprint: fingerprintOf(pems.cert) };
}
