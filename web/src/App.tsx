import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Gauge,
  KeyRound,
  LogOut,
  QrCode,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  ApiError,
  apiActions,
  apiAudit,
  apiDevices,
  apiMetrics,
  apiPair,
  apiPairingInfo,
  apiPing,
  apiRevokeDevice,
  apiRevokeSelf,
  apiRotatePairing,
  apiRunAction,
  connectRealtime,
  getStoredToken,
  storeToken,
} from './lib/api';
import type {
  ActionSummary,
  AlertItem,
  AlertSettings,
  AuditEntry,
  MetricSample,
  PairingInfo,
  PingResponse,
  PublicDevice,
  SystemInfo,
} from './lib/api';
import {
  formatBytes,
  formatClock,
  formatDate,
  formatRate,
  formatTimestamp,
  formatUptime,
  percentLabel,
  speedLabel,
  tempLabel,
} from './lib/format';
import { ActionIcon, Bar, Card, Chip, Ring, Spark } from './components/ui';
import QRCode from 'qrcode';

type View = 'panel' | 'deck' | 'audit' | 'settings';
type Connection = 'connecting' | 'open' | 'closed';

export default function App() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [ping, setPing] = useState<PingResponse | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    apiPing()
      .then((value) => {
        if (alive) setPing(value);
      })
      .catch((error: unknown) => {
        if (alive) {
          setBootError(error instanceof Error ? error.message : 'No se pudo contactar al agente');
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has('pair') || url.searchParams.has('fp')) {
      url.searchParams.delete('pair');
      url.searchParams.delete('fp');
      window.history.replaceState(
        {},
        '',
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [token]);

  if (!token) {
    return (
      <PairScreen
        ping={ping}
        bootError={bootError}
        onPaired={(value) => {
          storeToken(value);
          setToken(value);
        }}
      />
    );
  }

  return (
    <Dashboard
      onExit={() => {
        storeToken(null);
        setToken(null);
      }}
    />
  );
}

function PairScreen({
  ping,
  bootError,
  onPaired,
}: {
  ping: PingResponse | null;
  bootError: string | null;
  onPaired: (token: string) => void;
}) {
  const initialToken = useMemo(
    () => new URLSearchParams(window.location.search).get('pair') ?? '',
    [],
  );
  const [token, setTokenValue] = useState(initialToken);
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<PairingInfo | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [devices, setDevices] = useState<PublicDevice[]>([]);
  const [copied, setCopied] = useState(false);
  const admin = ping?.localhost === true;

  const renderQr = useCallback(async (url: string) => {
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1,
      width: 300,
      color: { dark: '#021018', light: '#e8fdff' },
    });
    setQr(dataUrl);
  }, []);

  const refreshAdmin = useCallback(async () => {
    if (!admin) return;
    try {
      const next = await apiPairingInfo();
      setInfo(next);
      setDevices((await apiDevices()).devices);
      await renderQr(next.url);
    } catch {
      // El panel local no está disponible; el formulario de emparejamiento sigue operativo.
    }
  }, [admin, renderQr]);

  useEffect(() => {
    void refreshAdmin();
  }, [refreshAdmin]);

  const rotate = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await apiRotatePairing();
      setInfo(next);
      await renderQr(next.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo rotar el emparejamiento');
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError('No se pudo copiar la URL');
    }
  };

  const revoke = async (id: string) => {
    try {
      await apiRevokeDevice(id);
      await refreshAdmin();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo revocar');
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await apiPair({
        token: token.trim(),
        pin: pin.trim(),
        name: name.trim() || 'Móvil',
      });
      onPaired(result.token);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo emparejar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="pair-shell">
      <section className="pair-hero">
        <span className="brand-mark" aria-hidden="true" />
        <span className="eyebrow">Estación de comando</span>
        <h1>MONITOREIS</h1>
        <p className="lead">
          Tu PC bajo control desde el móvil. Métricas reales, acciones autorizadas y auditoría
          local. Sin nube y sin abrir puertos a Internet.
        </p>
        <ul className="hero-points">
          <li>
            <ShieldCheck size={16} /> TLS local + PIN de emparejamiento
          </li>
          <li>
            <Wifi size={16} /> Solo red local
          </li>
          <li>
            <Activity size={16} /> Telemetría en tiempo real
          </li>
        </ul>
        <div className="hero-status">
          <span className={`status-dot ${ping ? 'online' : 'offline'}`} />
          {ping ? `Agente ${ping.name} · v${ping.version}` : bootError ?? 'Buscando agente…'}
        </div>
      </section>

      <section className="pair-card card">
        <header className="card-head">
          <div>
            <span className="eyebrow">Emparejamiento</span>
            <h2>Vincular dispositivo</h2>
          </div>
          <KeyRound size={22} />
        </header>
        <form onSubmit={submit} className="stack">
          <label className="field">
            <span>Token del QR</span>
            <input
              value={token}
              onChange={(event) => setTokenValue(event.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Se completa al escanear el QR"
              required
            />
          </label>
          <label className="field">
            <span>Nombre del dispositivo</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Mi móvil"
              maxLength={60}
            />
          </label>
          <label className="field">
            <span>PIN mostrado en el PC</span>
            <input
              value={pin}
              onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              pattern="[0-9]{6}"
              className="pin-input"
              placeholder="000000"
              required
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary wide" type="submit" disabled={busy}>
            {busy ? 'Conectando…' : 'Emparejar y entrar'} <ChevronRight size={18} />
          </button>
        </form>
        <p className="hint">
          El token y el PIN aparecen en la consola del PC y rotan en cada reinicio del agente.
        </p>
      </section>

      {admin && (
        <section className="admin card">
          <header className="card-head">
            <div>
              <span className="eyebrow">Este PC</span>
              <h2>Pairing QR</h2>
            </div>
            <QrCode size={22} />
          </header>
          <div className="admin-grid">
            <div className="qr-wrap">
              {qr ? <img src={qr} alt="QR de emparejamiento" /> : <div className="qr-placeholder">Generando QR…</div>}
            </div>
            <div className="admin-info">
              <div className="pin-block">
                <span>PIN</span>
                <strong>{info?.pin ?? '—'}</strong>
              </div>
              <code className="url-box">{info?.url ?? '—'}</code>
              <div className="row">
                <button className="btn ghost" type="button" onClick={copy}>
                  <Copy size={16} /> {copied ? 'Copiado' : 'Copiar URL'}
                </button>
                <button className="btn ghost" type="button" onClick={rotate} disabled={busy}>
                  <RefreshCw size={16} /> Rotar
                </button>
              </div>
              <p className="hint">
                Huella TLS: <code>{info?.fingerprint ?? '—'}</code>
              </p>
            </div>
          </div>
          <div className="device-list">
            <h3>Dispositivos</h3>
            {devices.length === 0 && <p className="hint">Aún no hay dispositivos emparejados.</p>}
            {devices.map((device) => (
              <div key={device.id} className="device-row">
                <div>
                  <strong>{device.name}</strong>
                  <span>
                    {device.revoked
                      ? 'revocado'
                      : device.lastSeen
                        ? `visto ${formatTimestamp(device.lastSeen)}`
                        : 'sin uso'}
                  </span>
                </div>
                {!device.revoked && (
                  <button
                    className="btn danger small"
                    type="button"
                    onClick={() => void revoke(device.id)}
                  >
                    <Trash2 size={14} /> Revocar
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function Dashboard({ onExit }: { onExit: () => void }) {
  const [view, setView] = useState<View>('panel');
  const [sample, setSample] = useState<MetricSample | null>(null);
  const [history, setHistory] = useState<MetricSample[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [actions, setActions] = useState<ActionSummary[]>([]);
  const [settings, setSettings] = useState<AlertSettings | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [clock, setClock] = useState(() => new Date());
  const [toast, setToast] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<ActionSummary | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [auditBusy, setAuditBusy] = useState(false);

  const fail = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        onExit();
        return;
      }
      setToast({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Error inesperado',
      });
    },
    [onExit],
  );

  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    apiMetrics()
      .then((payload) => {
        if (!alive) return;
        setSample(payload.sample);
        setHistory(payload.history);
        setAlerts(payload.alerts);
        setInfo(payload.info);
        setSettings(payload.settings);
      })
      .catch(fail);
    apiActions()
      .then((list) => {
        if (alive) setActions(list);
      })
      .catch(fail);
    return () => {
      alive = false;
    };
  }, [fail]);

  useEffect(() => {
    const disconnect = connectRealtime((message) => {
      if (message.type === 'hello') {
        setInfo(message.info);
        setHistory(message.history);
        setAlerts(message.alerts);
        setActions(message.actions);
        if (message.sample) setSample(message.sample);
      } else if (message.type === 'metrics') {
        setSample(message.sample);
        setAlerts(message.alerts);
        setHistory((previous) => [...previous, message.sample].slice(-180));
      } else if (message.type === 'alert') {
        setToast({
          kind: message.alert.level === 'critical' ? 'error' : 'ok',
          text: `${message.alert.title}: ${message.alert.detail}`,
        });
      }
    }, setConnection);
    return disconnect;
  }, []);

  useEffect(() => {
    if (connection === 'open') return;
    const id = window.setInterval(() => {
      apiMetrics()
        .then((payload) => {
          setSample(payload.sample);
          setHistory(payload.history);
          setAlerts(payload.alerts);
        })
        .catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(id);
  }, [connection]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadAudit = useCallback(async () => {
    setAuditBusy(true);
    try {
      const payload = await apiAudit(100);
      setAudit(payload.entries);
    } catch (error) {
      fail(error);
    } finally {
      setAuditBusy(false);
    }
  }, [fail]);

  useEffect(() => {
    if (view === 'audit') void loadAudit();
  }, [view, loadAudit]);

  const execute = useCallback(
    async (action: ActionSummary, pin?: string) => {
      try {
        const result = await apiRunAction(action.id, pin);
        setToast({ kind: result.ok ? 'ok' : 'error', text: `${action.label}: ${result.detail}` });
      } catch (error) {
        fail(error);
      }
    },
    [fail],
  );

  const trigger = (action: ActionSummary) => {
    if (action.critical) setPending(action);
    else void execute(action);
  };

  const clockLabel = useMemo(() => formatClock(clock), [clock]);
  const dateLabel = useMemo(() => formatDate(clock), [clock]);
  const cpuSeries = useMemo(() => history.map((item) => item.cpu.load), [history]);
  const memSeries = useMemo(() => history.map((item) => item.mem.percent), [history]);
  const rxSeries = useMemo(
    () => history.map((item) => item.net.reduce((total, net) => total + net.rxBps, 0)),
    [history],
  );
  const txSeries = useMemo(
    () => history.map((item) => item.net.reduce((total, net) => total + net.txBps, 0)),
    [history],
  );
  const maxDisk = useMemo(
    () => Math.max(0, ...(sample?.disks.map((disk) => disk.percent) ?? [0])),
    [sample],
  );

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small" aria-hidden="true" />
          <div>
            <strong>MONITOREIS</strong>
            <span>
              {info?.hostname || 'PC'} · {dateLabel}
            </span>
          </div>
        </div>
        <div className="topbar-right">
          <span className={`conn ${connection}`}>
            {connection === 'open' ? <Wifi size={14} /> : <WifiOff size={14} />}
            {connection === 'open' ? 'En vivo' : connection === 'connecting' ? 'Conectando' : 'Reintentando'}
          </span>
          <span className="clock">{clockLabel}</span>
        </div>
      </header>

      <main className="content">
        {view === 'panel' && (
          <PanelView
            sample={sample}
            cpuSeries={cpuSeries}
            memSeries={memSeries}
            rxSeries={rxSeries}
            txSeries={txSeries}
            maxDisk={maxDisk}
            alerts={alerts}
          />
        )}
        {view === 'deck' && <DeckView actions={actions} onTrigger={trigger} />}
        {view === 'audit' && (
          <AuditView entries={audit} loading={auditBusy} onRefresh={() => void loadAudit()} />
        )}
        {view === 'settings' && (
          <SettingsView info={info} settings={settings} onExit={onExit} />
        )}
      </main>

      <nav className="nav" aria-label="Secciones">
        <NavButton active={view === 'panel'} onClick={() => setView('panel')} icon={<Gauge size={20} />} label="Panel" />
        <NavButton active={view === 'deck'} onClick={() => setView('deck')} icon={<Zap size={20} />} label="Deck" />
        <NavButton active={view === 'audit'} onClick={() => setView('audit')} icon={<ShieldCheck size={20} />} label="Auditoría" />
        <NavButton active={view === 'settings'} onClick={() => setView('settings')} icon={<Server size={20} />} label="Ajustes" />
      </nav>

      {pending && (
        <PinModal
          action={pending}
          onCancel={() => setPending(null)}
          onConfirm={(pin) => {
            const action = pending;
            setPending(null);
            void execute(action, pin);
          }}
        />
      )}

      {toast && (
        <div className={`toast ${toast.kind}`} role="status">
          {toast.kind === 'ok' ? <Check size={16} /> : <AlertTriangle size={16} />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

function NavButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button type="button" className={`nav-item${active ? ' active' : ''}`} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function PanelView({
  sample,
  cpuSeries,
  memSeries,
  rxSeries,
  txSeries,
  maxDisk,
  alerts,
}: {
  sample: MetricSample | null;
  cpuSeries: number[];
  memSeries: number[];
  rxSeries: number[];
  txSeries: number[];
  maxDisk: number;
  alerts: AlertItem[];
}) {
  if (!sample) {
    return (
      <div className="card loading-card">
        <span className="spinner" />
        Esperando métricas del agente…
      </div>
    );
  }

  const gpu = sample.gpus[0] ?? null;
  const totalRx = sample.net.reduce((total, net) => total + net.rxBps, 0);
  const totalTx = sample.net.reduce((total, net) => total + net.txBps, 0);

  return (
    <div className="dash-grid">
      <Card
        className="d-overview"
        eyebrow="Telemetría"
        title="Carga del sistema"
        aside={
          <Chip tone={alerts.length > 0 ? 'warn' : 'good'}>
            {alerts.length > 0 ? `${alerts.length} alertas` : 'Estable'}
          </Chip>
        }
      >
        <div className="gauges">
          <Ring
            value={sample.cpu.load}
            label="CPU"
            detail={`${sample.cpu.coresCount} hilos · ${tempLabel(sample.cpu.tempC)}`}
            color="#38e8ff"
          />
          <Ring
            value={sample.mem.percent}
            label="RAM"
            detail={`${formatBytes(sample.mem.used)} / ${formatBytes(sample.mem.total)}`}
            color="#a78bfa"
          />
          <Ring
            value={gpu?.utilizationPct ?? null}
            label="GPU"
            detail={gpu ? `${gpu.model} · ${tempLabel(gpu.tempC)}` : 'Sin GPU detectada'}
            color="#9dff6a"
          />
          <Ring
            value={maxDisk}
            label="Disco"
            detail={`${sample.disks.length} volúmenes`}
            color="#ffc857"
          />
        </div>
        <div className="overview-stats">
          <div>
            <span>Encendido</span>
            <strong>{formatUptime(sample.uptimeSec)}</strong>
          </div>
          <div>
            <span>Procesos</span>
            <strong>{sample.processes}</strong>
          </div>
          <div>
            <span>Temperatura</span>
            <strong>{tempLabel(sample.cpu.tempC)}</strong>
          </div>
          <div>
            <span>Batería</span>
            <strong>{sample.battery ? `${Math.round(sample.battery.percent)}%` : 'N/D'}</strong>
          </div>
        </div>
      </Card>

      <Card
        className="d-cpu"
        eyebrow="Procesador"
          title="CPU"
          aside={<span className="mono">{speedLabel(sample.cpu.speedGhz)}</span>}
        >
          <div className="core-grid">
            {sample.cpu.cores.slice(0, 24).map((core, index) => (
              <div className="core" key={index}>
                <span style={{ height: `${Math.max(4, Math.min(100, core))}%` }} />
                <small>{index + 1}</small>
              </div>
            ))}
            {sample.cpu.cores.length === 0 && <p className="hint">Núcleos no disponibles.</p>}
          </div>
          <Spark data={cpuSeries} color="#38e8ff" max={100} />
          <div className="row spread">
            <span className="hint">Histórico de carga</span>
            <span className="mono">{tempLabel(sample.cpu.tempC)}</span>
          </div>
        </Card>

        <Card
          className="d-ram"
          eyebrow="Memoria"
          title="RAM"
          aside={<span className="mono">{percentLabel(sample.mem.percent)}</span>}
        >
          <div className="metrics">
            <div>
              <span>En uso</span>
              <strong>{formatBytes(sample.mem.used)}</strong>
            </div>
            <div>
              <span>Disponible</span>
              <strong>{formatBytes(sample.mem.available)}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{formatBytes(sample.mem.total)}</strong>
            </div>
            <div>
              <span>Swap</span>
              <strong>{percentLabel(sample.mem.swapPercent)}</strong>
            </div>
          </div>
          <Spark data={memSeries} color="#a78bfa" max={100} />
      </Card>

      <Card
        className="d-net"
        eyebrow="Red"
          title="Tráfico"
          aside={<span className="mono">{sample.net.length} interfaces</span>}
        >
          <div className="net-totals">
            <div>
              <span className="net-label">
                <ArrowDown size={14} /> Descarga
              </span>
              <strong className="mono cyan">{formatRate(totalRx)}</strong>
            </div>
            <div>
              <span className="net-label">
                <ArrowUp size={14} /> Subida
              </span>
              <strong className="mono pink">{formatRate(totalTx)}</strong>
            </div>
          </div>
          <Spark data={rxSeries} color="#38e8ff" />
          <Spark data={txSeries} color="#ff5fa2" />
          {sample.net.map((entry) => (
            <div className="net-row" key={entry.iface}>
              <span>{entry.iface}</span>
              <span className="mono">
                {formatRate(entry.rxBps)} ↓ · {formatRate(entry.txBps)} ↑
              </span>
            </div>
          ))}
          {sample.net.length === 0 && <p className="hint">Sin interfaces activas.</p>}
        </Card>

        <Card
          className="d-disk"
          eyebrow="Almacenamiento"
          title="Discos"
          aside={<span className="mono">{sample.disks.length}</span>}
        >
          {sample.disks.map((disk) => (
            <div className="disk-row" key={`${disk.fs}-${disk.mount}`}>
              <div className="row spread">
                <span>{disk.mount || disk.fs}</span>
                <span className="mono">{percentLabel(disk.percent)}</span>
              </div>
              <Bar value={disk.percent} color={disk.percent >= 90 ? '#ff5470' : '#ffc857'} />
              <small className="hint">
                {formatBytes(disk.used)} / {formatBytes(disk.size)} · {disk.type || disk.fs}
              </small>
            </div>
          ))}
          {sample.disks.length === 0 && <p className="hint">Sin volúmenes disponibles.</p>}
      </Card>

      <Card className="d-gpu" eyebrow="Gráficos" title="GPU" aside={<span className="mono">{sample.gpus.length}</span>}>
          {sample.gpus.map((item) => (
            <div key={item.model} className="gpu-row">
              <div>
                <strong>{item.model}</strong>
                <span className="hint">
                  {item.vendor} · {item.vramMb ? `${item.vramMb} MB` : 'VRAM N/D'}
                </span>
              </div>
              <div className="gpu-values">
                <span className="mono">{tempLabel(item.tempC)}</span>
                <span className="mono">{percentLabel(item.utilizationPct)}</span>
              </div>
            </div>
          ))}
          {sample.gpus.length === 0 && <p className="hint">No se detectó GPU dedicada.</p>}
        </Card>

      <Card className="d-alerts" eyebrow="Diagnóstico" title="Alertas">
        {alerts.length === 0 ? (
          <p className="hint">Sin anomalías activas. Los umbrales se evalúan en cada muestra.</p>
        ) : (
          <div className="alert-list">
            {alerts.map((alert) => (
              <div key={alert.key} className={`alert-row ${alert.level}`}>
                <AlertTriangle size={16} />
                <div>
                  <strong>{alert.title}</strong>
                  <span>{alert.detail}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="note">
          <AlertTriangle size={16} />
          <p>
            Fans, voltajes, FPS y consumo eléctrico requieren LibreHardwareMonitor/RTSS como
            proveedor local. El resto de métricas es real y se recoge con systeminformation.
          </p>
        </div>
      </Card>
    </div>
  );
}

function DeckView({
  actions,
  onTrigger,
}: {
  actions: ActionSummary[];
  onTrigger: (action: ActionSummary) => void;
}) {
  const groups: Array<{ key: ActionSummary['group']; label: string }> = [
    { key: 'power', label: 'Energía' },
    { key: 'media', label: 'Multimedia' },
    { key: 'apps', label: 'Aplicaciones' },
  ];

  return (
    <>
      <Card eyebrow="Stream Deck" title="Mandos rápidos" aside={<span className="hint">Pulsa para ejecutar</span>}>
        <p className="hint">
          Solo se ejecutan acciones preautorizadas. Las marcadas con PIN piden confirmación.
        </p>
      </Card>
      {groups.map((group) => {
        const list = actions.filter((action) => action.group === group.key);
        if (list.length === 0) return null;
        return (
          <Card key={group.key} eyebrow="Deck" title={group.label}>
            <div className="deck-grid">
              {list.map((action) => (
                <button
                  key={action.id}
                  className={`deck-btn ${group.key}${action.critical ? ' critical' : ''}`}
                  type="button"
                  onClick={() => onTrigger(action)}
                >
                  <span className="icon-box">
                    <ActionIcon name={action.icon} />
                  </span>
                  <span className="deck-label">{action.label}</span>
                  {action.critical && (
                    <span className="pin-badge">
                      <KeyRound size={11} /> PIN
                    </span>
                  )}
                </button>
              ))}
            </div>
          </Card>
        );
      })}
      {actions.length === 0 && (
        <Card>
          <p className="hint">Cargando acciones…</p>
        </Card>
      )}
    </>
  );
}

function AuditView({
  entries,
  loading,
  onRefresh,
}: {
  entries: AuditEntry[];
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <Card
      eyebrow="Seguridad"
      title="Registro de auditoría"
      aside={
        <button className="btn ghost small" type="button" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={14} /> {loading ? 'Leyendo' : 'Actualizar'}
        </button>
      }
    >
      <div className="audit-list">
        {entries.map((entry, index) => (
          <div className={`audit-row ${entry.ok ? 'ok' : 'bad'}`} key={`${entry.ts}-${index}`}>
            <span className="audit-dot" />
            <div className="audit-main">
              <div className="row spread">
                <strong>{entry.action}</strong>
                <span className="mono">{formatTimestamp(entry.ts)}</span>
              </div>
              <div className="audit-meta">
                <span>{entry.device}</span>
                <span>{entry.ip}</span>
                {entry.detail && <span>{entry.detail}</span>}
              </div>
            </div>
          </div>
        ))}
        {entries.length === 0 && <p className="hint">Sin eventos registrados todavía.</p>}
      </div>
    </Card>
  );
}

function SettingsView({
  info,
  settings,
  onExit,
}: {
  info: SystemInfo | null;
  settings: AlertSettings | null;
  onExit: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const revoke = async () => {
    if (!window.confirm('¿Revocar este dispositivo? Tendrás que emparejarlo de nuevo.')) return;
    setBusy(true);
    setError(null);
    try {
      await apiRevokeSelf();
      onExit();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo revocar');
      setBusy(false);
    }
  };

  return (
    <>
      <Card eyebrow="Sistema" title="Este PC">
        <div className="settings-grid">
          <InfoRow label="Equipo" value={info?.hostname ?? '—'} />
          <InfoRow
            label="SO"
            value={info ? `${info.distro} ${info.release} (${info.arch})` : '—'}
          />
          <InfoRow
            label="CPU"
            value={
              info
                ? `${info.cpu.brand} · ${info.cpu.physicalCores}C/${info.cpu.cores}T`
                : '—'
            }
          />
          <InfoRow label="GPU" value={info?.gpus.map((gpu) => gpu.model).join(' · ') || 'N/D'} />
          <InfoRow label="Memoria" value={info ? formatBytes(info.totalMem) : '—'} />
          <InfoRow
            label="Agente"
            value={info ? `v${info.agentVersion} · puerto ${info.port}` : '—'}
          />
        </div>
        <div className="fingerprint">
          <span>Huella TLS</span>
          <code>{info?.fingerprint ?? '—'}</code>
        </div>
      </Card>

      <Card eyebrow="Alertas" title="Umbrales">
        <div className="settings-grid">
          <InfoRow label="CPU" value={`${settings?.cpuPct ?? 90}%`} />
          <InfoRow label="RAM" value={`${settings?.memPct ?? 92}%`} />
          <InfoRow label="Disco" value={`${settings?.diskPct ?? 95}%`} />
          <InfoRow label="Temperatura" value={`${settings?.tempC ?? 85} °C`} />
        </div>
        <p className="hint">Las alertas se evalúan localmente y nunca se envían fuera del PC.</p>
      </Card>

      <Card eyebrow="Sesión" title="Seguridad">
        <p className="hint">
          El token de este dispositivo se guarda solo en este navegador. Al revocarlo, el agente
          deja de aceptar sus peticiones y su WebSocket.
        </p>
        {error && <p className="form-error">{error}</p>}
        <button className="btn danger" type="button" onClick={() => void revoke()} disabled={busy}>
          <LogOut size={16} /> {busy ? 'Revocando…' : 'Revocar este dispositivo'}
        </button>
      </Card>
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PinModal({
  action,
  onCancel,
  onConfirm,
}: {
  action: ActionSummary;
  onCancel: () => void;
  onConfirm: (pin: string) => void;
}) {
  const [pin, setPin] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pin.length !== 6) return;
    onConfirm(pin);
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={`Confirmar ${action.label}`}>
      <form className="modal card" onSubmit={submit}>
        <header className="card-head">
          <div>
            <span className="eyebrow">Confirmación</span>
            <h2>{action.label}</h2>
          </div>
          <AlertTriangle size={22} />
        </header>
        <p className="hint">Acción crítica. Introduce el PIN actual del PC para autorizarla.</p>
        <label className="field">
          <span>PIN</span>
          <input
            autoFocus
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            className="pin-input"
            placeholder="000000"
          />
        </label>
        <div className="row end">
          <button className="btn ghost" type="button" onClick={onCancel}>
            Cancelar
          </button>
          <button className="btn primary" type="submit" disabled={pin.length !== 6}>
            <ShieldCheck size={16} /> Autorizar
          </button>
        </div>
      </form>
    </div>
  );
}
