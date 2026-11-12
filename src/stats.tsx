import { useEffect, useState } from 'preact/hooks';
import { backend, native } from './backend';
import type { Stats } from './types';

function Metric({ label, load, detail }: { label: string; load?: number | null; detail?: string }) {
  let percent = null;
  if (load != null && Number.isFinite(load)) {
    percent = Math.round(Math.min(100, Math.max(0, load)));
  }

  return <li class="metric" title={detail}>
    <div class="metric-ring" aria-hidden="true">
      <svg viewBox="0 0 100 100" focusable="false">
        <circle class="metric-track" cx="50" cy="50" r="44" />
        {percent != null && percent > 0 && <circle class="metric-fill" cx="50" cy="50" r="44" pathLength="100"
          stroke-dasharray={`${percent} 100`} transform="rotate(-90 50 50)" />}
      </svg>
      <span class="metric-value">{percent ?? '—'}{percent != null && <small>%</small>}</span>
    </div>
    <span class="metric-label">{label}<span class="sr-only"> {percent == null ? 'unavailable' : `${percent}%`}</span></span>
    <span class={label === 'RAM' ? 'metric-detail numeric' : 'metric-detail'}>{detail}</span>
  </li>;
}

export function SystemStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let sampling = false;
    const sample = async () => {
      clearTimeout(timer);
      if (!native || document.hidden || sampling) return;
      sampling = true;
      try {
        const value = await backend.stats();
        if (live) setStats(value);
      } catch {
        if (live) setStats(null);
      } finally {
        sampling = false;
        if (live && !document.hidden) timer = setTimeout(sample, 2000);
      }
    };
    void sample();
    document.addEventListener('visibilitychange', sample);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', sample);
    };
  }, []);
  const memory = stats?.ramTotal ? {
    text: `${(stats.ramUsed / 2 ** 30).toFixed(1)} / ${(stats.ramTotal / 2 ** 30).toFixed(1)} GB`,
    load: stats.ramUsed / stats.ramTotal * 100,
  } : null;
  const [gpu1, gpu2] = stats?.gpus ?? [];
  return <div class="stats-body">
    <ul class="stats-grid plain-list" aria-label="Hardware utilization">
      <Metric label="CPU" load={stats?.cpu} />
      <Metric label="RAM" load={memory?.load} detail={memory?.text} />
      <Metric label="GPU1" load={gpu1?.load} detail={gpu1?.name ?? (stats ? 'No GPU detected' : undefined)} />
      <Metric label="GPU2" load={gpu2?.load} detail={gpu2?.name ?? (stats ? 'No second GPU detected' : undefined)} />
    </ul>
  </div>;
}
