import { useEffect, useState } from 'preact/hooks';

export function useCurrentTime() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const instant = new Date();
      setNow(instant);
      timer = setTimeout(tick, 60_000 - (instant.getTime() % 60_000) + 20);
    };
    tick();
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}

export function Clock() {
  const now = useCurrentTime();
  const parts = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const digits = parts.filter(part => part.type !== 'dayPeriod').map(part => part.value).join('').trim();
  const period = parts.find(part => part.type === 'dayPeriod')?.value;
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(now);
  return <div class="clock-body">
    <div class="clock-values">
      <time class="clock-digits" dateTime={now.toISOString()}>{digits}</time>
      {period && <span class="clock-period">{period}</span>}
    </div>
    <div class="clock-date">{date}</div>
  </div>;
}
