import {
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskRecurrence,
} from '../types/finance';
import { obtenerFechaLocalIso } from './calculations';

export type TaskUrgencyStatus =
  | 'completed'
  | 'overdue'
  | 'today'
  | 'upcoming'
  | 'nodate';

export const TASK_CATEGORY_META: Record<
  TaskCategory,
  { label: string }
> = {
  hogar: { label: 'Hogar' },
  personal: { label: 'Personal' },
  tramites: { label: 'Trámites' },
  trabajo: { label: 'Trabajo' },
  compras: { label: 'Compras' },
  salud: { label: 'Salud' },
  otro: { label: 'Otro' },
};

export const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; weight: number }
> = {
  high: { label: 'Alta', weight: 3 },
  medium: { label: 'Media', weight: 2 },
  low: { label: 'Baja', weight: 1 },
};

export const TASK_RECURRENCE_META: Record<
  TaskRecurrence,
  { label: string; shortLabel: string }
> = {
  none: { label: 'Sin repetición', shortLabel: '' },
  daily: { label: 'Todos los días', shortLabel: 'Diaria' },
  weekly: { label: 'Cada semana', shortLabel: 'Semanal' },
  biweekly: { label: 'Cada 15 días', shortLabel: 'Quincenal' },
  monthly: { label: 'Cada mes', shortLabel: 'Mensual' },
  custom_days: { label: 'Cada X días', shortLabel: 'Personalizada' },
};

export function getTaskRecurrenceLabel(task: Pick<TaskItem, 'recurrence' | 'recurrenceIntervalDays'>): string {
  if (task.recurrence === 'none') return '';
  if (task.recurrence === 'custom_days') {
    const days = task.recurrenceIntervalDays && task.recurrenceIntervalDays > 0
      ? task.recurrenceIntervalDays
      : 7;
    return `Cada ${days} día${days === 1 ? '' : 's'}`;
  }
  return TASK_RECURRENCE_META[task.recurrence].label;
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? isoDate
    : obtenerFechaLocalIso();
  const [y, m, d] = safeIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const safeIso = /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? isoDate
    : obtenerFechaLocalIso();
  const [y, m, d] = safeIso.split('-').map(Number);
  const targetYearMonth = new Date(Date.UTC(y, m - 1 + months, 1));
  const targetYear = targetYearMonth.getUTCFullYear();
  const targetMonth = targetYearMonth.getUTCMonth();
  const lastDayOfMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfMonth);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(
    clampedDay
  ).padStart(2, '0')}`;
}

export function getNextMondayIso(todayIso: string = obtenerFechaLocalIso()): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ...
  const daysUntilMonday = day === 0 ? 1 : 8 - day;
  return addDaysToIsoDate(todayIso, daysUntilMonday);
}

export function getDaysDiffFromToday(
  isoDate: string,
  todayIso: string = obtenerFechaLocalIso()
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 0;
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [dy, dm, dd] = isoDate.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const dueUtc = Date.UTC(dy, dm - 1, dd);
  return Math.round((dueUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getTaskUrgency(
  task: TaskItem,
  todayIso: string = obtenerFechaLocalIso()
): TaskUrgencyStatus {
  if (task.completed) return 'completed';
  if (!task.dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)) {
    return 'nodate';
  }
  const diff = getDaysDiffFromToday(task.dueDate, todayIso);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  return 'upcoming';
}

export function formatShortSpanishDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const weekdays = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  return `${weekdays[dt.getDay()]} ${d} ${months[m - 1]}`;
}

export function formatTaskDueLabel(
  dueDate: string | null,
  dueTime?: string,
  todayIso: string = obtenerFechaLocalIso()
): string {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return 'Sin fecha';
  }
  const diff = getDaysDiffFromToday(dueDate, todayIso);
  const timeSuffix = dueTime ? ` · ${dueTime}` : '';
  if (diff < 0) {
    const abs = Math.abs(diff);
    return `Atrasada ${abs} día${abs === 1 ? '' : 's'} (${formatShortSpanishDate(dueDate)})${timeSuffix}`;
  }
  if (diff === 0) return `Hoy${timeSuffix}`;
  if (diff === 1) return `Mañana${timeSuffix}`;
  if (diff <= 7) {
    return `${formatShortSpanishDate(dueDate)} (en ${diff} días)${timeSuffix}`;
  }
  return `${formatShortSpanishDate(dueDate)}${timeSuffix}`;
}

/**
 * Calcula la próxima fecha de vencimiento para una tarea recurrente,
 * garantizando que siempre avance hacia una fecha posterior a hoy.
 */
export function calculateNextRecurrenceDate(
  task: TaskItem,
  todayIso: string = obtenerFechaLocalIso()
): string {
  const baseDate =
    task.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)
      ? task.dueDate
      : todayIso;

  const advanceOnce = (iso: string): string => {
    switch (task.recurrence) {
      case 'daily':
        return addDaysToIsoDate(iso, 1);
      case 'weekly':
        return addDaysToIsoDate(iso, 7);
      case 'biweekly':
        return addDaysToIsoDate(iso, 15);
      case 'monthly':
        return addMonthsToIsoDate(iso, 1);
      case 'custom_days': {
        const interval =
          task.recurrenceIntervalDays && task.recurrenceIntervalDays >= 1
            ? Math.round(task.recurrenceIntervalDays)
            : 7;
        return addDaysToIsoDate(iso, interval);
      }
      default:
        return iso;
    }
  };

  let next = advanceOnce(baseDate);
  let guard = 0;
  while (getDaysDiffFromToday(next, todayIso) <= 0 && guard < 400) {
    next = advanceOnce(next);
    guard += 1;
  }
  return next;
}

/**
 * Marca una tarea como completada (o la reabre si ya estaba completada).
 * Si tiene repetición automática activa y se está completando, se reprograma
 * automáticamente a la siguiente fecha y reinicia su checklist interno.
 */
export function toggleCompleteTask(
  task: TaskItem,
  todayIso: string = obtenerFechaLocalIso()
): {
  updatedTask: TaskItem;
  wasRescheduled: boolean;
  nextDueDate: string | null;
} {
  const nowIso = new Date().toISOString();

  if (task.completed) {
    return {
      updatedTask: {
        ...task,
        completed: false,
        completedAt: null,
        updatedAt: nowIso,
      },
      wasRescheduled: false,
      nextDueDate: task.dueDate,
    };
  }

  if (task.recurrence !== 'none') {
    const nextDue = calculateNextRecurrenceDate(task, todayIso);
    return {
      updatedTask: {
        ...task,
        dueDate: nextDue,
        completed: false,
        completedAt: nowIso,
        subtasks: task.subtasks.map((s) => ({ ...s, completed: false })),
        updatedAt: nowIso,
      },
      wasRescheduled: true,
      nextDueDate: nextDue,
    };
  }

  return {
    updatedTask: {
      ...task,
      completed: true,
      completedAt: nowIso,
      updatedAt: nowIso,
    },
    wasRescheduled: false,
    nextDueDate: task.dueDate,
  };
}

/**
 * Pospone una tarea N días. Si la tarea estaba atrasada o sin fecha,
 * suma los días a partir de hoy para que realmente quede en el futuro.
 */
export function postponeTaskByDays(
  task: TaskItem,
  days: number,
  todayIso: string = obtenerFechaLocalIso()
): TaskItem {
  const nowIso = new Date().toISOString();
  const baseDate =
    task.dueDate && getDaysDiffFromToday(task.dueDate, todayIso) >= 0
      ? task.dueDate
      : todayIso;
  const nextDue = addDaysToIsoDate(baseDate, days);
  return {
    ...task,
    dueDate: nextDue,
    notifyEnabled: task.dueDate ? task.notifyEnabled : true,
    updatedAt: nowIso,
  };
}

export function rescheduleTaskToDate(
  task: TaskItem,
  targetIsoDate: string
): TaskItem {
  return {
    ...task,
    dueDate: targetIsoDate,
    notifyEnabled: task.dueDate ? task.notifyEnabled : true,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Ordenamiento inteligente:
 * 1. Activas antes que completadas
 * 2. Atrasadas -> Hoy -> Próximas (por fecha y hora ascendente) -> Sin fecha
 * 3. Desempate por prioridad (Alta > Media > Baja) y fecha de creación
 */
export function sortTasksSmart(
  tasks: TaskItem[],
  todayIso: string = obtenerFechaLocalIso()
): TaskItem[] {
  const bucketRank: Record<TaskUrgencyStatus, number> = {
    overdue: 0,
    today: 1,
    upcoming: 2,
    nodate: 3,
    completed: 4,
  };

  return [...tasks].sort((a, b) => {
    const urgA = getTaskUrgency(a, todayIso);
    const urgB = getTaskUrgency(b, todayIso);

    if (bucketRank[urgA] !== bucketRank[urgB]) {
      return bucketRank[urgA] - bucketRank[urgB];
    }

    if (urgA === 'completed' && urgB === 'completed') {
      return (b.completedAt || b.updatedAt).localeCompare(
        a.completedAt || a.updatedAt
      );
    }

    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate);
    }

    if (a.dueTime && b.dueTime && a.dueTime !== b.dueTime) {
      return a.dueTime.localeCompare(b.dueTime);
    }
    if (a.dueTime && !b.dueTime) return -1;
    if (!a.dueTime && b.dueTime) return 1;

    const prioDiff =
      TASK_PRIORITY_META[b.priority].weight -
      TASK_PRIORITY_META[a.priority].weight;
    if (prioDiff !== 0) return prioDiff;

    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function getTasksDueTodayOrOverdue(
  tasks: TaskItem[],
  todayIso: string = obtenerFechaLocalIso()
): TaskItem[] {
  return sortTasksSmart(
    tasks.filter((t) => {
      if (t.completed || !t.dueDate) return false;
      return getDaysDiffFromToday(t.dueDate, todayIso) <= 0;
    }),
    todayIso
  );
}
