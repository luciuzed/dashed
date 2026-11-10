import { useState } from 'preact/hooks';
import { dayId, monthWeeks } from './calendar';
import { useCurrentTime } from './clock';
import { Icon } from './icons';

const showMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
const shortWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const weekdays = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 7 + index));

export function CalendarPanel() {
  const now = useCurrentTime();
  const [viewedMonth, setViewedMonth] = useState<Date | null>(null);
  const month = viewedMonth ?? now;
  const today = dayId(now);
  const monthTitle = showMonth.format(month);

  function moveMonth(step: number) {
    const active = viewedMonth ?? now;
    const next = new Date(active.getFullYear(), active.getMonth() + step, 1);
    const isCurrent = next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth();
    setViewedMonth(isCurrent ? null : next);
  }

  return <div class="calendar-body">
    <div class="calendar-month-bar">
      <h3 aria-live="polite">{monthTitle}</h3>
      <div class="calendar-month-navigation">
        <button class="icon-button quiet" aria-label="Previous month" title="Previous month" onClick={() => moveMonth(-1)}>
          <Icon name="left" size={16} />
        </button>
        <button class="icon-button quiet" aria-label="Next month" title="Next month" onClick={() => moveMonth(1)}>
          <Icon name="right" size={16} />
        </button>
      </div>
    </div>
    <table class="calendar-month" aria-label={monthTitle}>
      <thead><tr>
        {weekdays.map((date, weekday) => <th key={weekday} scope="col" abbr={longWeekday.format(date)}>
          {shortWeekday.format(date)}
        </th>)}
      </tr></thead>
      <tbody>
        {monthWeeks(month).map((week, row) => <tr key={row}>
          {week.map((date, weekday) => {
            if (!date) return <td key={weekday} />;
            const id = dayId(date);
            return <td key={weekday}>
              <time dateTime={id} aria-current={id === today ? 'date' : undefined}>
                {date.getDate()}
              </time>
            </td>;
          })}
        </tr>)}
      </tbody>
    </table>
  </div>;
}
