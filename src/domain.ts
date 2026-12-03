const DAY_MS = 86_400_000;
const SAO_PAULO = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', hourCycle: 'h23'
});

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / DAY_MS;
}

export function civilDate(now: Date, rolloverHour: number): string {
  const parts = Object.fromEntries(SAO_PAULO.formatToParts(now).map(({ type, value }) => [type, value]));
  const date = [parts.year, parts.month, parts.day].join('-');
  return Number(parts.hour) < rolloverHour ? addDays(date, -1) : date;
}

export function weekStart(day: string): string {
  const weekday = new Date(day).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function weeklyCapacity(minutes: number[]): number {
  if (minutes.length !== 7 || minutes.some(value => !Number.isInteger(value) || value < 0 || value > 1440)) {
    throw new RangeError('Informe de 0 a 1.440 minutos para cada dia.');
  }
  return minutes.reduce((total, value) => total + value, 0);
}

type Forecast = {
  target: number;
  done: number;
  created: string;
  due: string;
  today: string;
  observations: number;
};

export function goalForecast({ target, done, created, due, today, observations }: Forecast) {
  const remaining = Math.max(0, target - done);
  const daysLeft = daysBetween(today, due);
  const observedDays = Math.min(28, daysBetween(created, today));
  const hasHistory = observedDays >= 7 && observations > 0;
  return {
    percent: Math.round((Math.min(done, target) / target) * 100),
    required: remaining === 0 ? 0 : daysLeft >= 0 ? round(remaining * 7 / Math.max(1, daysLeft)) : null,
    weeklyRate: hasHistory ? round(observations * 7 / observedDays) : null,
    projected: remaining && hasHistory ? addDays(today, Math.ceil(remaining * observedDays / observations)) : null,
    overdue: remaining > 0 && daysLeft < 0
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function studyStreak(dates: string[], today: string) {
  const studied = [...new Set(dates.filter(day => day <= today))].sort();
  if (!studied.length) return { current: 0, best: 0 };
  const end = studied.includes(today) ? today : addDays(today, -1);
  const days = new Set(studied);
  let current = 0;
  let best = 0;
  let usedGrace = false;
  for (let day = studied[0]; day <= end; day = addDays(day, 1)) {
    if (day === weekStart(day)) usedGrace = false;
    if (days.has(day)) {
      current++;
      best = Math.max(best, current);
    } else if (usedGrace) {
      current = 0;
    } else if (current) {
      usedGrace = true;
    }
  }
  return { current, best };
}
