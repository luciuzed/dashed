export function dayId(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function monthWeeks(month: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const firstWeekday = new Date(year, index, 1).getDay();
  const lastDay = new Date(year, index + 1, 0).getDate();

  return Array.from({ length: Math.ceil((firstWeekday + lastDay) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - firstWeekday + 1;
      return day >= 1 && day <= lastDay ? new Date(year, index, day) : null;
    }),
  );
}
