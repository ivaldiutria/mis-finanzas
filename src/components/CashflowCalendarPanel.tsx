import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  HandCoins,
  Plus,
  Repeat,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Transaction } from '../types/finance';
import { formatearMonto } from '../services/bcvApi';
import type { UnifiedUpcomingPaymentItem } from './UpcomingPaymentsView';

interface SimulatedCashflowIncome {
  id: string;
  date: string; // YYYY-MM-DD
  concept: string;
  amountUsd: number;
}

interface DayProjectionData {
  dateIso: string;
  dayNum: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  payments: UnifiedUpcomingPaymentItem[];
  overdueCarriedPayments: UnifiedUpcomingPaymentItem[];
  pendingIncomes: Transaction[];
  simulatedIncomes: SimulatedCashflowIncome[];
  totalOutUsd: number;
  overdueOutUsd: number;
  totalInUsd: number;
  startBalanceUsd: number | null;
  endBalanceUsd: number | null;
}

export interface CashflowCalendarPanelProps {
  todayStr: string;
  saldoRealDisponibleUsd: number;
  activeRate: number;
  locale: 'es-VE' | 'en-US';
  items: UnifiedUpcomingPaymentItem[];
  pendingIncomes: Transaction[];
  onTriggerPayItem: (item: UnifiedUpcomingPaymentItem) => void;
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_MON_FIRST = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function getDaysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function toIsoDate(year: number, monthIndex0: number, day: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addMonthsToKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y || 2026, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function addDaysIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function formatLongDateEs(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const mName = MONTH_NAMES_ES[(m || 1) - 1] || '';
  return `${d || 1} de ${mName} ${y || 2026}`;
}

export const CashflowCalendarPanel: React.FC<CashflowCalendarPanelProps> = ({
  todayStr,
  saldoRealDisponibleUsd,
  activeRate,
  locale,
  items,
  pendingIncomes,
  onTriggerPayItem,
}) => {
  const currentMonthKey = todayStr.slice(0, 7);
  const [viewedMonthKey, setViewedMonthKey] = useState<string>(currentMonthKey);
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayStr);
  const [includeOverdueBacklog, setIncludeOverdueBacklog] = useState<boolean>(true);

  // Simulador temporal de ingresos / quincena (no modifica los datos reales)
  const [showSimForm, setShowSimForm] = useState<boolean>(false);
  const [simDate, setSimDate] = useState<string>(() => {
    const day = Number(todayStr.slice(8, 10));
    if (day < 15) return `${currentMonthKey}-15`;
    const [y, m] = currentMonthKey.split('-').map(Number);
    const lastDay = getDaysInMonth(y || 2026, (m || 1) - 1);
    return toIsoDate(y || 2026, (m || 1) - 1, lastDay);
  });
  const [simConcept, setSimConcept] = useState<string>('Quincena estimada');
  const [simAmountStr, setSimAmountStr] = useState<string>('');
  const [simulatedIncomes, setSimulatedIncomes] = useState<SimulatedCashflowIncome[]>([]);

  const handleAddSimulatedIncome = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(simAmountStr.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;
    if (!simDate || !/^\d{4}-\d{2}-\d{2}$/.test(simDate)) return;

    setSimulatedIncomes((prev) => [
      ...prev,
      {
        id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: simDate,
        concept: simConcept.trim() || 'Ingreso simulado',
        amountUsd: Number(amt.toFixed(2)),
      },
    ]);
    setSimAmountStr('');
    setShowSimForm(false);
  };

  const viewedYear = Number(viewedMonthKey.slice(0, 4)) || 2026;
  const viewedMonthIdx0 = (Number(viewedMonthKey.slice(5, 7)) || 1) - 1;
  const viewedMonthLabel = `${MONTH_NAMES_ES[viewedMonthIdx0] || ''} ${viewedYear}`;
  const daysInViewedMonth = getDaysInMonth(viewedYear, viewedMonthIdx0);
  const viewedMonthEndIso = toIsoDate(viewedYear, viewedMonthIdx0, daysInViewedMonth);

  // Proyección continua día a día desde hoy hasta el final del mes visualizado
  const calendarAnalysis = useMemo(() => {
    const paymentsByDate = new Map<string, UnifiedUpcomingPaymentItem[]>();
    const overdueItems: UnifiedUpcomingPaymentItem[] = [];

    for (const item of items) {
      if (item.dueDate < todayStr) {
        overdueItems.push(item);
      }
      const arr = paymentsByDate.get(item.dueDate) || [];
      arr.push(item);
      paymentsByDate.set(item.dueDate, arr);
    }

    const pendingIncomesByDate = new Map<string, Transaction[]>();
    for (const inc of pendingIncomes) {
      const key = inc.date < todayStr ? todayStr : inc.date;
      const arr = pendingIncomesByDate.get(key) || [];
      arr.push(inc);
      pendingIncomesByDate.set(key, arr);
    }

    const simIncomesByDate = new Map<string, SimulatedCashflowIncome[]>();
    for (const sim of simulatedIncomes) {
      const arr = simIncomesByDate.get(sim.date) || [];
      arr.push(sim);
      simIncomesByDate.set(sim.date, arr);
    }

    const overdueBacklogUsd = overdueItems.reduce((acc, it) => acc + it.amountUsd, 0);

    // Proyectar saldo desde todayStr hasta max(viewedMonthEndIso, todayStr)
    const projectionEndIso =
      viewedMonthEndIso > todayStr ? viewedMonthEndIso : todayStr;
    const balanceByDay = new Map<
      string,
      { start: number; end: number; overdueAppliedUsd: number }
    >();

    let runningBalance = saldoRealDisponibleUsd;
    let cursor = todayStr;
    let safetyCounter = 0;

    while (cursor <= projectionEndIso && safetyCounter < 750) {
      safetyCounter += 1;
      const dayPayments = paymentsByDate.get(cursor) || [];
      const dayPendingIn = pendingIncomesByDate.get(cursor) || [];
      const daySimIn = simIncomesByDate.get(cursor) || [];

      const outUsd = dayPayments.reduce((acc, it) => acc + it.amountUsd, 0);
      const overdueAppliedUsd =
        cursor === todayStr && includeOverdueBacklog ? overdueBacklogUsd : 0;
      const inUsd =
        dayPendingIn.reduce((acc, t) => acc + (Number(t.amountUsd) || 0), 0) +
        daySimIn.reduce((acc, s) => acc + s.amountUsd, 0);

      const startBal = Number(runningBalance.toFixed(2));
      const endBal = Number((runningBalance + inUsd - outUsd - overdueAppliedUsd).toFixed(2));
      balanceByDay.set(cursor, {
        start: startBal,
        end: endBal,
        overdueAppliedUsd,
      });
      runningBalance = endBal;
      cursor = addDaysIso(cursor, 1);
    }

    // Construir datos diarios del mes visualizado (1..daysInViewedMonth)
    const monthDays: DayProjectionData[] = [];
    for (let d = 1; d <= daysInViewedMonth; d++) {
      const dateIso = toIsoDate(viewedYear, viewedMonthIdx0, d);
      const dayPayments = paymentsByDate.get(dateIso) || [];
      const dayPendingIn = pendingIncomesByDate.get(dateIso) || [];
      const daySimIn = simIncomesByDate.get(dateIso) || [];
      const balInfo = balanceByDay.get(dateIso);

      const overdueCarriedPayments =
        dateIso === todayStr && includeOverdueBacklog ? overdueItems : [];

      const totalOutUsd = dayPayments.reduce((acc, it) => acc + it.amountUsd, 0);
      const overdueOutUsd = overdueCarriedPayments.reduce(
        (acc, it) => acc + it.amountUsd,
        0
      );
      const totalInUsd =
        dayPendingIn.reduce((acc, t) => acc + (Number(t.amountUsd) || 0), 0) +
        daySimIn.reduce((acc, s) => acc + s.amountUsd, 0);

      monthDays.push({
        dateIso,
        dayNum: d,
        isCurrentMonth: true,
        isToday: dateIso === todayStr,
        isPast: dateIso < todayStr,
        payments: dayPayments,
        overdueCarriedPayments,
        pendingIncomes: dayPendingIn,
        simulatedIncomes: daySimIn,
        totalOutUsd: Number(totalOutUsd.toFixed(2)),
        overdueOutUsd: Number(overdueOutUsd.toFixed(2)),
        totalInUsd: Number(totalInUsd.toFixed(2)),
        startBalanceUsd: balInfo ? balInfo.start : null,
        endBalanceUsd: balInfo ? balInfo.end : null,
      });
    }

    // Resúmenes por quincena (1ra: 1–15, 2da: 16–fin de mes)
    let q1OutUsd = 0;
    let q1InUsd = 0;
    let q2OutUsd = 0;
    let q2InUsd = 0;
    let q1EndBalanceUsd: number | null = null;
    let q2EndBalanceUsd: number | null = null;
    let firstDeficitDay: DayProjectionData | null = null;
    let lowestBalanceDay: DayProjectionData | null = null;

    for (const day of monthDays) {
      if (day.dayNum <= 15) {
        q1OutUsd += day.totalOutUsd + day.overdueOutUsd;
        q1InUsd += day.totalInUsd;
        if (day.dayNum === 15 && day.endBalanceUsd !== null) {
          q1EndBalanceUsd = day.endBalanceUsd;
        }
      } else {
        q2OutUsd += day.totalOutUsd + day.overdueOutUsd;
        q2InUsd += day.totalInUsd;
        if (day.dayNum === daysInViewedMonth && day.endBalanceUsd !== null) {
          q2EndBalanceUsd = day.endBalanceUsd;
        }
      }

      if (day.endBalanceUsd !== null) {
        if (day.endBalanceUsd < -0.009 && !firstDeficitDay) {
          firstDeficitDay = day;
        }
        if (
          !lowestBalanceDay ||
          (lowestBalanceDay.endBalanceUsd !== null &&
            day.endBalanceUsd < lowestBalanceDay.endBalanceUsd)
        ) {
          lowestBalanceDay = day;
        }
      }
    }

    if (q1EndBalanceUsd === null) {
      const day15 = monthDays.find((d) => d.dayNum === 15);
      q1EndBalanceUsd = day15?.endBalanceUsd ?? null;
    }

    // Rellenar celdas vacías al inicio/fin para cuadrícula Lunes–Domingo
    const firstWeekdayJs = new Date(viewedYear, viewedMonthIdx0, 1).getDay(); // 0=Dom,1=Lun...
    const leadingEmptyCount = (firstWeekdayJs + 6) % 7;
    const totalCells = Math.ceil((leadingEmptyCount + daysInViewedMonth) / 7) * 7;
    const trailingEmptyCount = totalCells - (leadingEmptyCount + daysInViewedMonth);

    return {
      monthDays,
      leadingEmptyCount,
      trailingEmptyCount,
      overdueItems,
      overdueBacklogUsd,
      q1OutUsd: Number(q1OutUsd.toFixed(2)),
      q1InUsd: Number(q1InUsd.toFixed(2)),
      q1EndBalanceUsd,
      q2OutUsd: Number(q2OutUsd.toFixed(2)),
      q2InUsd: Number(q2InUsd.toFixed(2)),
      q2EndBalanceUsd,
      firstDeficitDay,
      lowestBalanceDay,
    };
  }, [
    items,
    pendingIncomes,
    simulatedIncomes,
    todayStr,
    saldoRealDisponibleUsd,
    includeOverdueBacklog,
    viewedMonthKey,
    viewedYear,
    viewedMonthIdx0,
    daysInViewedMonth,
    viewedMonthEndIso,
  ]);

  const activeSelectedDay = useMemo(() => {
    const found = calendarAnalysis.monthDays.find(
      (d) => d.dateIso === selectedDayIso
    );
    if (found) return found;
    if (viewedMonthKey === currentMonthKey) {
      return (
        calendarAnalysis.monthDays.find((d) => d.isToday) ||
        calendarAnalysis.monthDays[0]
      );
    }
    return calendarAnalysis.monthDays[0];
  }, [calendarAnalysis.monthDays, selectedDayIso, viewedMonthKey, currentMonthKey]);

  const handleChangeMonth = (delta: number) => {
    const nextKey = addMonthsToKey(viewedMonthKey, delta);
    setViewedMonthKey(nextKey);
    if (nextKey === currentMonthKey) {
      setSelectedDayIso(todayStr);
    } else {
      setSelectedDayIso(`${nextKey}-01`);
    }
  };

  const renderSmallSourceIcon = (item: UnifiedUpcomingPaymentItem) => {
    switch (item.sourceType) {
      case 'installment':
        return <ShoppingBag className="w-3.5 h-3.5 text-fuchsia-600 dark:text-fuchsia-400" />;
      case 'app_credit':
        return <Smartphone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />;
      case 'subscription':
        return <Repeat className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
      case 'pending_expense':
        return <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
      case 'credit_card':
        return <CreditCard className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />;
      case 'debt_payable':
        return <HandCoins className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />;
    }
  };

  const daysWithActivityInMonth = useMemo(
    () =>
      calendarAnalysis.monthDays.filter(
        (d) =>
          d.payments.length > 0 ||
          d.overdueCarriedPayments.length > 0 ||
          d.pendingIncomes.length > 0 ||
          d.simulatedIncomes.length > 0 ||
          d.isToday
      ),
    [calendarAnalysis.monthDays]
  );

  return (
    <div className="space-y-4">
      {/* 1. Resumen de Quincenas y Alerta de Flujo del Mes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* 1ra Quincena */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              1ra Quincena (1 – 15)
            </span>
            {calendarAnalysis.q1EndBalanceUsd !== null && (
              <span
                className={`text-[11px] font-mono-tabular font-bold ${
                  calendarAnalysis.q1EndBalanceUsd >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                Cierre día 15: {formatearMonto(calendarAnalysis.q1EndBalanceUsd, 'USD', locale)}
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold font-mono-tabular text-[var(--text-primary)]">
              -{formatearMonto(calendarAnalysis.q1OutUsd, 'USD', locale)}
            </span>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              ≈ {formatearMonto(calendarAnalysis.q1OutUsd * activeRate, 'VES', locale)}
            </span>
          </div>
          {calendarAnalysis.q1InUsd > 0 && (
            <div className="text-[11px] font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              + Ingresos esperados: {formatearMonto(calendarAnalysis.q1InUsd, 'USD', locale)}
            </div>
          )}
        </div>

        {/* 2da Quincena */}
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              2da Quincena (16 – {daysInViewedMonth})
            </span>
            {calendarAnalysis.q2EndBalanceUsd !== null && (
              <span
                className={`text-[11px] font-mono-tabular font-bold ${
                  calendarAnalysis.q2EndBalanceUsd >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                Cierre mes: {formatearMonto(calendarAnalysis.q2EndBalanceUsd, 'USD', locale)}
              </span>
            )}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-lg font-extrabold font-mono-tabular text-[var(--text-primary)]">
              -{formatearMonto(calendarAnalysis.q2OutUsd, 'USD', locale)}
            </span>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              ≈ {formatearMonto(calendarAnalysis.q2OutUsd * activeRate, 'VES', locale)}
            </span>
          </div>
          {calendarAnalysis.q2InUsd > 0 && (
            <div className="text-[11px] font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              + Ingresos esperados: {formatearMonto(calendarAnalysis.q2InUsd, 'USD', locale)}
            </div>
          )}
        </div>

        {/* Diagnóstico del Flujo del Mes */}
        <div
          className={`rounded-2xl border p-4 space-y-1.5 ${
            calendarAnalysis.firstDeficitDay
              ? 'border-rose-500/45 bg-rose-500/8'
              : 'border-emerald-500/35 bg-emerald-500/8'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span
              className={`font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                calendarAnalysis.firstDeficitDay
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {calendarAnalysis.firstDeficitDay ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              <span>
                {calendarAnalysis.firstDeficitDay ? 'Día crítico detectado' : 'Flujo cubierto'}
              </span>
            </span>
            {calendarAnalysis.firstDeficitDay && (
              <button
                type="button"
                onClick={() => setSelectedDayIso(calendarAnalysis.firstDeficitDay!.dateIso)}
                className="text-[11px] font-bold text-rose-700 dark:text-rose-300 underline cursor-pointer"
              >
                Ir al día {calendarAnalysis.firstDeficitDay.dayNum}
              </button>
            )}
          </div>

          {calendarAnalysis.firstDeficitDay ? (
            <>
              <div className="text-sm font-extrabold font-mono-tabular text-rose-700 dark:text-rose-300">
                Saldo en rojo desde el {calendarAnalysis.firstDeficitDay.dayNum}/
                {viewedMonthKey.slice(5, 7)} (
                {formatearMonto(calendarAnalysis.firstDeficitDay.endBalanceUsd || 0, 'USD', locale)})
              </div>
              {calendarAnalysis.lowestBalanceDay &&
                calendarAnalysis.lowestBalanceDay.endBalanceUsd !== null && (
                  <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    Déficit máximo: falta{' '}
                    <strong className="text-rose-700 dark:text-rose-300">
                      {formatearMonto(
                        Math.abs(calendarAnalysis.lowestBalanceDay.endBalanceUsd),
                        'USD',
                        locale
                      )}
                    </strong>{' '}
                    para el día {calendarAnalysis.lowestBalanceDay.dayNum}.
                  </p>
                )}
            </>
          ) : (
            <>
              <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                Tu saldo cubre {viewedMonthLabel} sin caer en negativo
              </div>
              {calendarAnalysis.lowestBalanceDay &&
                calendarAnalysis.lowestBalanceDay.endBalanceUsd !== null && (
                  <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    Colchón mínimo del mes:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatearMonto(
                        calendarAnalysis.lowestBalanceDay.endBalanceUsd,
                        'USD',
                        locale
                      )}
                    </strong>{' '}
                    (día {calendarAnalysis.lowestBalanceDay.dayNum})
                  </p>
                )}
            </>
          )}
        </div>
      </div>

      {/* 2. Barra de Navegación del Mes + Simulador de Ingreso / Quincena */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleChangeMonth(-1)}
              className="p-2 rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-[155px] text-center">
              <span className="text-sm sm:text-base font-bold text-[var(--text-primary)] capitalize">
                {viewedMonthLabel}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleChangeMonth(1)}
              className="p-2 rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {viewedMonthKey !== currentMonthKey && (
              <button
                type="button"
                onClick={() => {
                  setViewedMonthKey(currentMonthKey);
                  setSelectedDayIso(todayStr);
                }}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--pink-primary)] hover:bg-[var(--pink-light)] cursor-pointer"
              >
                Hoy
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {calendarAnalysis.overdueItems.length > 0 && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeOverdueBacklog}
                  onChange={(e) => setIncludeOverdueBacklog(e.target.checked)}
                  className="rounded accent-[var(--pink-primary)]"
                />
                <span>
                  Restar vencidos previos ({formatearMonto(calendarAnalysis.overdueBacklogUsd, 'USD', locale)}) hoy
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={() => setShowSimForm((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                showSimForm || simulatedIncomes.length > 0
                  ? 'border-emerald-500/50 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--border-input)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-emerald-500/50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Simular quincena / ingreso
                {simulatedIncomes.length > 0 ? ` (${simulatedIncomes.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Formulario inline del simulador de ingresos */}
        {showSimForm && (
          <form
            onSubmit={handleAddSimulatedIncome}
            className="pt-3 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Fecha esperada
              </label>
              <input
                type="date"
                value={simDate}
                onChange={(e) => setSimDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Concepto (simulación)
              </label>
              <input
                type="text"
                value={simConcept}
                onChange={(e) => setSimConcept(e.target.value)}
                placeholder="Ej. Quincena 15, Pago cliente..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                Monto estimado ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={simAmountStr}
                onChange={(e) => setSimAmountStr(e.target.value)}
                placeholder="Ej. 300.00"
                required
                className="w-full px-3 py-2 text-xs font-mono-tabular font-bold rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] text-emerald-700 dark:text-emerald-400"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Probar</span>
              </button>
            </div>
          </form>
        )}

        {/* Chips de simulaciones activas */}
        {simulatedIncomes.length > 0 && (
          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-semibold text-[var(--text-secondary)]">
              Simulando:
            </span>
            {simulatedIncomes.map((sim) => (
              <span
                key={sim.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 font-medium"
              >
                <span>
                  {sim.date.slice(8, 10)}/{sim.date.slice(5, 7)} · {sim.concept}:{' '}
                  <strong className="font-mono-tabular">
                    +{formatearMonto(sim.amountUsd, 'USD', locale)}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSimulatedIncomes((prev) => prev.filter((x) => x.id !== sim.id))
                  }
                  className="hover:text-rose-500 cursor-pointer"
                  title="Quitar simulación"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 3. Cuadrícula del Calendario (Desktop) + Inspector de Día */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Calendario Mensual */}
        <div className="xl:col-span-8 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
            {WEEKDAYS_MON_FIRST.map((wd) => (
              <div
                key={wd}
                className="py-2.5 px-1 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border-hairline)]">
            {Array.from({ length: calendarAnalysis.leadingEmptyCount }).map((_, idx) => (
              <div
                key={`lead_${idx}`}
                className="min-h-[76px] sm:min-h-[96px] bg-[var(--surface-subtle)]/35"
              />
            ))}

            {calendarAnalysis.monthDays.map((day) => {
              const isSelected = activeSelectedDay?.dateIso === day.dateIso;
              const hasPayments =
                day.payments.length > 0 || day.overdueCarriedPayments.length > 0;
              const hasIncomes =
                day.pendingIncomes.length > 0 || day.simulatedIncomes.length > 0;
              const totalDayOut = day.totalOutUsd + day.overdueOutUsd;
              const isDeficit =
                day.endBalanceUsd !== null && day.endBalanceUsd < -0.009;
              const isQuincenaMark = day.dayNum === 15 || day.dayNum === daysInViewedMonth;

              return (
                <button
                  key={day.dateIso}
                  type="button"
                  onClick={() => setSelectedDayIso(day.dateIso)}
                  className={`min-h-[78px] sm:min-h-[98px] p-1.5 sm:p-2 text-left flex flex-col justify-between transition cursor-pointer relative ${
                    isSelected
                      ? 'bg-[var(--pink-light)]/55 ring-2 ring-inset ring-[var(--pink-primary)]'
                      : isDeficit
                        ? 'bg-rose-500/[0.08] hover:bg-rose-500/[0.13]'
                        : day.isToday
                          ? 'bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11]'
                          : day.isPast
                            ? 'bg-[var(--surface-subtle)]/25 opacity-80 hover:opacity-100'
                            : 'bg-[var(--surface)] hover:bg-[var(--surface-subtle)]/70'
                  }`}
                >
                  {/* Número del día + indicadores */}
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-xs font-mono-tabular font-bold ${
                        day.isToday
                          ? 'bg-[var(--pink-primary)] text-white'
                          : isSelected
                            ? 'text-[var(--pink-primary)]'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    <div className="flex items-center gap-1">
                      {isQuincenaMark && (
                        <span className="hidden sm:inline-block px-1 py-0.5 rounded text-[9px] font-bold bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                          Q{day.dayNum === 15 ? '1' : '2'}
                        </span>
                      )}
                      {hasPayments && (
                        <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                          {day.payments.length + day.overdueCarriedPayments.length}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Montos del día */}
                  <div className="space-y-0.5 my-1">
                    {hasIncomes && (
                      <div className="text-[10px] font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400 truncate">
                        +{formatearMonto(day.totalInUsd, 'USD', locale)}
                      </div>
                    )}
                    {hasPayments && (
                      <div className="text-[10px] font-mono-tabular font-bold text-rose-700 dark:text-rose-400 truncate">
                        -{formatearMonto(totalDayOut, 'USD', locale)}
                      </div>
                    )}
                  </div>

                  {/* Saldo proyectado al cierre del día */}
                  {day.endBalanceUsd !== null ? (
                    <div
                      className={`text-[10px] font-mono-tabular font-bold truncate pt-0.5 border-t border-[var(--border-hairline)]/60 ${
                        isDeficit
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatearMonto(day.endBalanceUsd, 'USD', locale)}
                    </div>
                  ) : (
                    <div className="text-[9px] text-[var(--text-secondary)]/60 pt-0.5">
                      Pasado
                    </div>
                  )}
                </button>
              );
            })}

            {Array.from({ length: calendarAnalysis.trailingEmptyCount }).map((_, idx) => (
              <div
                key={`trail_${idx}`}
                className="min-h-[76px] sm:min-h-[96px] bg-[var(--surface-subtle)]/35"
              />
            ))}
          </div>
        </div>

        {/* Panel Lateral: Detalle del Día Seleccionado + Navegación rápida */}
        <div className="xl:col-span-4 space-y-4">
          {activeSelectedDay && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] overflow-hidden">
              <div className="p-4 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--pink-primary)]">
                      {activeSelectedDay.isToday
                        ? 'Hoy · '
                        : activeSelectedDay.isPast
                          ? 'Día pasado · '
                          : ''}
                      {activeSelectedDay.dayNum <= 15 ? '1ra Quincena' : '2da Quincena'}
                    </span>
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {formatLongDateEs(activeSelectedDay.dateIso)}
                    </h3>
                  </div>
                  <Calendar className="w-5 h-5 text-[var(--text-secondary)]" />
                </div>

                {activeSelectedDay.endBalanceUsd !== null ? (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />
                        Saldo al iniciar el día:
                      </span>
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {formatearMonto(activeSelectedDay.startBalanceUsd || 0, 'USD', locale)}
                      </span>
                    </div>
                    {activeSelectedDay.totalInUsd > 0 && (
                      <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="w-3.5 h-3.5" />
                          Ingresos del día:
                        </span>
                        <span className="font-mono-tabular font-bold">
                          +{formatearMonto(activeSelectedDay.totalInUsd, 'USD', locale)}
                        </span>
                      </div>
                    )}
                    {(activeSelectedDay.totalOutUsd > 0 ||
                      activeSelectedDay.overdueOutUsd > 0) && (
                      <div className="flex items-center justify-between text-rose-700 dark:text-rose-400">
                        <span className="inline-flex items-center gap-1">
                          <TrendingDown className="w-3.5 h-3.5" />
                          Pagos que vencen:
                        </span>
                        <span className="font-mono-tabular font-bold">
                          -
                          {formatearMonto(
                            activeSelectedDay.totalOutUsd + activeSelectedDay.overdueOutUsd,
                            'USD',
                            locale
                          )}
                        </span>
                      </div>
                    )}
                    <div className="pt-1.5 border-t border-[var(--border-hairline)] flex items-center justify-between">
                      <span className="font-bold text-[var(--text-primary)]">
                        Saldo proyectado cierre:
                      </span>
                      <div className="text-right">
                        <span
                          className={`font-mono-tabular font-extrabold text-sm block ${
                            activeSelectedDay.endBalanceUsd < -0.009
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {formatearMonto(activeSelectedDay.endBalanceUsd, 'USD', locale)}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                          ≈{' '}
                          {formatearMonto(
                            activeSelectedDay.endBalanceUsd * activeRate,
                            'VES',
                            locale
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Día anterior a hoy. Si tiene pagos sin cancelar, figuran como vencidos pendientes.
                  </p>
                )}
              </div>

              <div className="p-4 space-y-3 max-h-[460px] overflow-y-auto">
                {/* Ingresos pendientes o simulados de este día */}
                {(activeSelectedDay.pendingIncomes.length > 0 ||
                  activeSelectedDay.simulatedIncomes.length > 0) && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                      Entradas esperadas
                    </span>
                    {activeSelectedDay.pendingIncomes.map((inc) => (
                      <div
                        key={inc.id}
                        className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] truncate">
                            {inc.description}
                          </div>
                          <span className="text-[10px] text-[var(--text-secondary)]">
                            Ingreso pendiente registrado
                          </span>
                        </div>
                        <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          +{formatearMonto(inc.amountUsd, 'USD', locale)}
                        </span>
                      </div>
                    ))}
                    {activeSelectedDay.simulatedIncomes.map((sim) => (
                      <div
                        key={sim.id}
                        className="rounded-xl border border-dashed border-emerald-500/45 bg-emerald-500/8 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] truncate">
                            {sim.concept}
                          </div>
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400">
                            Simulación temporal
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                            +{formatearMonto(sim.amountUsd, 'USD', locale)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSimulatedIncomes((prev) =>
                                prev.filter((x) => x.id !== sim.id)
                              )
                            }
                            className="p-1 text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pagos propios de este día */}
                {activeSelectedDay.payments.length > 0 ? (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                      Compromisos del día ({activeSelectedDay.payments.length})
                    </span>
                    {activeSelectedDay.payments.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="mt-0.5 shrink-0">
                              {renderSmallSourceIcon(item)}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {item.sourceBadgeLabel}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-mono-tabular font-extrabold text-[var(--text-primary)]">
                              {formatearMonto(item.amountUsd, 'USD', locale)}
                            </div>
                            <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                              ≈ {formatearMonto(item.amountUsd * activeRate, 'VES', locale)}
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => onTriggerPayItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[var(--pink-primary)] text-white hover:opacity-95 cursor-pointer"
                          >
                            <span>
                              {item.sourceType === 'pending_expense' && item.linkedMarketList
                                ? 'Ir a Mercado'
                                : item.sourceType === 'credit_card'
                                  ? 'Pagar tarjeta'
                                  : item.sourceType === 'debt_payable'
                                    ? 'Gestionar'
                                    : 'Pagar / Abonar'}
                            </span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  activeSelectedDay.overdueCarriedPayments.length === 0 &&
                  activeSelectedDay.pendingIncomes.length === 0 &&
                  activeSelectedDay.simulatedIncomes.length === 0 && (
                    <div className="py-6 text-center space-y-1">
                      <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto" />
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Día despejado sin vencimientos
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        No hay cuotas ni pagos programados para esta fecha.
                      </p>
                    </div>
                  )
                )}

                {/* Vencidos previos incluidos en el cálculo de Hoy */}
                {activeSelectedDay.overdueCarriedPayments.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 block">
                      Vencidos de días previos ({activeSelectedDay.overdueCarriedPayments.length})
                    </span>
                    {activeSelectedDay.overdueCarriedPayments.map((item) => (
                      <div
                        key={`ov_${item.id}`}
                        className="rounded-xl border border-rose-500/35 bg-rose-500/6 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[var(--text-primary)] truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] text-rose-700 dark:text-rose-300">
                            Vencía {item.dueDate} · {item.sourceBadgeLabel}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-tabular font-bold text-rose-700 dark:text-rose-300">
                            {formatearMonto(item.amountUsd, 'USD', locale)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onTriggerPayItem(item)}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                          >
                            Pagar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Lista compacta de días con movimiento en el mes (ideal también en móvil) */}
          {daysWithActivityInMonth.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] p-4 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                Fechas clave en {MONTH_NAMES_ES[viewedMonthIdx0]}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {daysWithActivityInMonth.map((d) => {
                  const isSel = activeSelectedDay?.dateIso === d.dateIso;
                  const isDef = d.endBalanceUsd !== null && d.endBalanceUsd < -0.009;
                  return (
                    <button
                      key={`jump_${d.dateIso}`}
                      type="button"
                      onClick={() => setSelectedDayIso(d.dateIso)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-semibold border transition cursor-pointer ${
                        isSel
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : isDef
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/40'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]'
                      }`}
                    >
                      {d.dayNum}/{viewedMonthKey.slice(5, 7)}
                      {d.isToday ? ' (Hoy)' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
