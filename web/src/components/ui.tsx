import { useMemo } from 'react';
import type { ReactNode } from 'react';
import {
  Calculator,
  FileText,
  FolderOpen,
  Lock,
  Moon,
  Pause,
  Play,
  Power,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export function Ring({
  value,
  label,
  detail,
  color,
}: {
  value: number | null;
  label: string;
  detail?: string;
  color: string;
}) {
  const clamped = value === null ? 0 : Math.max(0, Math.min(100, value));
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="gauge">
      <div className="ring-shell">
        <svg viewBox="0 0 120 120" className="ring" aria-hidden="true">
          <circle cx="60" cy="60" r={radius} className="ring-track" />
          <circle
            cx="60"
            cy="60"
            r={radius}
            className="ring-progress"
            style={{
              stroke: color,
              strokeDasharray: circumference,
              strokeDashoffset: value === null ? circumference : offset,
            }}
          />
        </svg>
        <div className="ring-center">
          <strong>
            {value === null ? 'N/D' : Math.round(clamped)}
            {value !== null && <span>%</span>}
          </strong>
          <small>{label}</small>
        </div>
      </div>
      {detail && <em>{detail}</em>}
    </div>
  );
}

export function Spark({
  data,
  color,
  max,
}: {
  data: number[];
  color: string;
  max?: number;
}) {
  const width = 260;
  const height = 54;

  const points = useMemo(() => {
    if (data.length === 0) return '';
    const ceiling = Math.max(max ?? 0, ...data, 1);
    const step = data.length > 1 ? width / (data.length - 1) : width;
    return data
      .map((value, index) => {
        const x = index * step;
        const y = height - (Math.max(0, value) / ceiling) * (height - 6) - 3;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [data, max]);

  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {points && (
        <>
          <polygon
            points={`0,${height} ${points} ${width},${height}`}
            fill={`url(#spark-${color.replace('#', '')})`}
            opacity="0.7"
          />
          <polyline
            points={points}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </>
      )}
    </svg>
  );
}

export function Bar({ value, color }: { value: number; color: string }) {
  const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className="bar" aria-hidden="true">
      <span style={{ width: `${width}%`, background: color }} />
    </div>
  );
}

const ICONS: Record<string, LucideIcon> = {
  play: Play,
  pause: Pause,
  next: SkipForward,
  prev: SkipBack,
  volume: Volume2,
  volumeLow: Volume2,
  mute: VolumeX,
  lock: Lock,
  moon: Moon,
  rotate: RotateCcw,
  power: Power,
  file: FileText,
  folder: FolderOpen,
  calculator: Calculator,
};

export function ActionIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Power;
  return <Icon size={size} strokeWidth={1.8} />;
}

export function Card({
  eyebrow,
  title,
  aside,
  children,
  className = '',
}: {
  eyebrow?: string;
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`.trim()}>
      {(eyebrow || title || aside) && (
        <header className="card-head">
          <div>
            {eyebrow && <span className="eyebrow">{eyebrow}</span>}
            {title && <h2>{title}</h2>}
          </div>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export function Chip({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'good' | 'warn' | 'bad';
}) {
  return <span className={`chip ${tone}`}>{children}</span>;
}
