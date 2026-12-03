import plan from '../public/study-plan.json' with { type: 'json' };

const weeksById = new Map(plan.weeks.map(week => [week.id, week]));
export const ESTIMATED_WEEK_MINUTES = 5 * plan.dailyMinutes.min;

export function planWeek(id: unknown) {
  if (typeof id !== 'string') throw new RangeError('Informe a semana do plano.');
  const week = weeksById.get(id);
  if (!week) throw new RangeError('Semana do plano indisponível.');
  return week;
}
