import { execFile, spawn } from 'node:child_process';

export interface ActionOutcome {
  ok: boolean;
  detail: string;
}

export interface ActionSummary {
  id: string;
  label: string;
  group: 'power' | 'media' | 'apps';
  critical: boolean;
  icon: string;
}

export interface ActionDefinition extends ActionSummary {
  run: () => Promise<ActionOutcome>;
}

function runProcess(executable: string, args: string[]): Promise<ActionOutcome> {
  return new Promise((resolve) => {
    execFile(
      executable,
      args,
      { windowsHide: true, timeout: 15_000 },
      (error, stdout, stderr) => {
        if (error) {
          resolve({ ok: false, detail: (stderr || error.message).trim().slice(0, 400) });
          return;
        }
        resolve({ ok: true, detail: (stdout || stderr || 'Ejecutado').trim().slice(0, 400) });
      },
    );
  });
}

function sendVirtualKey(code: number): Promise<ActionOutcome> {
  const script = `$w = New-Object -ComObject WScript.Shell; $w.SendKeys([char]${code})`;
  return runProcess('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-WindowStyle',
    'Hidden',
    '-Command',
    script,
  ]);
}

function launchDetached(executable: string, label: string): Promise<ActionOutcome> {
  return new Promise((resolve) => {
    try {
      const child = spawn(executable, [], { detached: true, stdio: 'ignore', windowsHide: false });
      child.once('error', (error) => resolve({ ok: false, detail: error.message }));
      child.once('spawn', () => {
        child.unref();
        resolve({ ok: true, detail: `${label} lanzado` });
      });
    } catch (error) {
      resolve({ ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  });
}

const DEFINITIONS: ActionDefinition[] = [
  {
    id: 'power.lock',
    label: 'Bloquear',
    group: 'power',
    critical: false,
    icon: 'lock',
    run: () => runProcess('rundll32.exe', ['user32.dll,LockWorkStation']),
  },
  {
    id: 'power.sleep',
    label: 'Suspender',
    group: 'power',
    critical: true,
    icon: 'moon',
    run: () => runProcess('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']),
  },
  {
    id: 'power.restart',
    label: 'Reiniciar',
    group: 'power',
    critical: true,
    icon: 'rotate',
    run: () =>
      runProcess('shutdown.exe', ['/r', '/t', '4', '/c', 'Monitoreis: reinicio remoto autorizado']),
  },
  {
    id: 'power.shutdown',
    label: 'Apagar',
    group: 'power',
    critical: true,
    icon: 'power',
    run: () =>
      runProcess('shutdown.exe', ['/s', '/t', '4', '/c', 'Monitoreis: apagado remoto autorizado']),
  },
  {
    id: 'media.playPause',
    label: 'Play / Pausa',
    group: 'media',
    critical: false,
    icon: 'play',
    run: () => sendVirtualKey(179),
  },
  {
    id: 'media.next',
    label: 'Siguiente',
    group: 'media',
    critical: false,
    icon: 'next',
    run: () => sendVirtualKey(176),
  },
  {
    id: 'media.prev',
    label: 'Anterior',
    group: 'media',
    critical: false,
    icon: 'prev',
    run: () => sendVirtualKey(177),
  },
  {
    id: 'media.volumeUp',
    label: 'Subir volumen',
    group: 'media',
    critical: false,
    icon: 'volume',
    run: () => sendVirtualKey(175),
  },
  {
    id: 'media.volumeDown',
    label: 'Bajar volumen',
    group: 'media',
    critical: false,
    icon: 'volumeLow',
    run: () => sendVirtualKey(174),
  },
  {
    id: 'media.mute',
    label: 'Silenciar',
    group: 'media',
    critical: false,
    icon: 'mute',
    run: () => sendVirtualKey(173),
  },
  {
    id: 'app.notepad',
    label: 'Bloc de notas',
    group: 'apps',
    critical: false,
    icon: 'file',
    run: () => launchDetached('notepad.exe', 'Bloc de notas'),
  },
  {
    id: 'app.explorer',
    label: 'Explorador',
    group: 'apps',
    critical: false,
    icon: 'folder',
    run: () => launchDetached('explorer.exe', 'Explorador'),
  },
  {
    id: 'app.calc',
    label: 'Calculadora',
    group: 'apps',
    critical: false,
    icon: 'calculator',
    run: () => launchDetached('calc.exe', 'Calculadora'),
  },
];

const INDEX = new Map(DEFINITIONS.map((definition) => [definition.id, definition]));

export function actionCatalog(): ActionSummary[] {
  return DEFINITIONS.map(({ run: _run, ...summary }) => summary);
}

export function getAction(id: string): ActionDefinition | null {
  return INDEX.get(id) ?? null;
}
