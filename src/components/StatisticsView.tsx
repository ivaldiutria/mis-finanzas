import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  CreditCard,
  Landmark,
  Layers,
  Printer,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { AppDataSchema, CurrencyCode } from '../types/finance';
import { formatearPorcentaje } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import {
  calcularAnaliticaEstadisticas,
  formatearNombreMes,
  obtenerFechaEfectivaContableTransaccion,
  obtenerFechaLocalIso,
  obtenerSerieMensual,
  ResumenBilleteraItem,
} from '../utils/calculations';
import { RealBalanceAuditReportView } from './RealBalanceAuditReportView';

export interface StatisticsModuleViewProps {
  appData: AppDataSchema;
  resumenBilleteras: ResumenBilleteraItem[];
  effectiveRate: number;
  selectedMonth: string;
  dateRangeStart: string;
  setDateRangeStart: (v: string) => void;
  dateRangeEnd: string;
  setDateRangeEnd: (v: string) => void;
  locale: 'es-VE' | 'en-US';
  onOpenMonthlyReport?: () => void;
}

type PeriodPresetId =
  | 'this_month'
  | 'prev_month'
  | 'last_3m'
  | 'last_6m'
  | 'this_year'
  | 'all'
  | 'custom';

function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [yStr, mStr] = (monthKey || '').split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, '0')}-01`,
    end: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

function shiftMonth(monthKey: string, delta: number): string {
  const [yStr, mStr] = (monthKey || '').split('-');
  const y = Number(yStr) || new Date().getFullYear();
  const m = Number(mStr) || 1;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const StatisticsModuleView: React.FC<StatisticsModuleViewProps> = ({
  appData,
  resumenBilleteras,
  effectiveRate,
  selectedMonth,
  dateRangeStart,
  setDateRangeStart,
  dateRangeEnd,
  setDateRangeEnd,
  locale,
  onOpenMonthlyReport,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'real_audit'>('overview');
  const [statCategory, setStatCategory] = useState('all');
  const [statCurrency, setStatCurrency] = useState<'all' | CurrencyCode>('all');
  const [showCustomFilters, setShowCustomFilters] = useState(false);

  // Estado interactivo de exploración en las secciones analíticas
  const [drilldownCategoryId, setDrilldownCategoryId] = useState<string | null>(
    null
  );
  const [breakdownTab, setBreakdownTab] = useState<'concepts' | 'products'>(
    'concepts'
  );
  const [cashflowMonths, setCashflowMonths] = useState<6 | 12>(6);
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [hoveredWeekdayIdx, setHoveredWeekdayIdx] = useState<number | null>(null);
  const { isPrivacyMode, displayMonto } = usePrivacyMode();

  const presetBounds = useMemo(() => {
    const thisMonth = getMonthBounds(selectedMonth);
    const prevMonth = getMonthBounds(shiftMonth(selectedMonth, -1));
    const last3Start = getMonthBounds(shiftMonth(selectedMonth, -2)).start;
    const last6Start = getMonthBounds(shiftMonth(selectedMonth, -5)).start;
    const yearPrefix = selectedMonth.slice(0, 4);
    const todayIso = obtenerFechaLocalIso();
    const yearEnd =
      yearPrefix === todayIso.slice(0, 4) ? todayIso : `${yearPrefix}-12-31`;

    return {
      this_month: thisMonth,
      prev_month: prevMonth,
      last_3m: { start: last3Start, end: thisMonth.end },
      last_6m: { start: last6Start, end: thisMonth.end },
      this_year: { start: `${yearPrefix}-01-01`, end: yearEnd },
      all: { start: '', end: '' },
    };
  }, [selectedMonth]);

  const activePreset: PeriodPresetId = useMemo(() => {
    if (!dateRangeStart && !dateRangeEnd) return 'all';
    const match = (b: { start: string; end: string }) =>
      dateRangeStart === b.start && dateRangeEnd === b.end;
    if (match(presetBounds.this_month)) return 'this_month';
    if (match(presetBounds.prev_month)) return 'prev_month';
    if (match(presetBounds.last_3m)) return 'last_3m';
    if (match(presetBounds.last_6m)) return 'last_6m';
    if (match(presetBounds.this_year)) return 'this_year';
    return 'custom';
  }, [dateRangeStart, dateRangeEnd, presetBounds]);

  const applyPreset = (id: Exclude<PeriodPresetId, 'custom'>) => {
    const b = presetBounds[id];
    setDateRangeStart(b.start);
    setDateRangeEnd(b.end);
    setDrilldownCategoryId(null);
  };

  const analytics = useMemo(
    () =>
      calcularAnaliticaEstadisticas(appData, {
        dateRangeStart,
        dateRangeEnd,
        categoryId: statCategory,
        currency: statCurrency,
        baseMonthKey: selectedMonth,
      }),
    [appData, dateRangeStart, dateRangeEnd, statCategory, statCurrency, selectedMonth]
  );

  // Drilldown opcional dentro de "Destinos y Fugas Frecuentes"
  const drilldownAnalytics = useMemo(() => {
    if (!drilldownCategoryId) return null;
    return calcularAnaliticaEstadisticas(appData, {
      dateRangeStart,
      dateRangeEnd,
      categoryId: drilldownCategoryId,
      currency: statCurrency,
      baseMonthKey: selectedMonth,
    });
  }, [
    drilldownCategoryId,
    appData,
    dateRangeStart,
    dateRangeEnd,
    statCurrency,
    selectedMonth,
  ]);

  const activeConceptsList = drilldownAnalytics
    ? drilldownAnalytics.topMerchants
    : analytics.topMerchants;
  const activeProductsList = drilldownAnalytics
    ? drilldownAnalytics.topPurchasedItems
    : analytics.topPurchasedItems;

  const selectedDrilldownCatInfo = useMemo(
    () =>
      drilldownCategoryId
        ? analytics.categoriesBreakdown.find(
            (c) => c.categoryId === drilldownCategoryId
          ) || null
        : null,
    [drilldownCategoryId, analytics.categoriesBreakdown]
  );

  const serieMensual = useMemo(
    () => obtenerSerieMensual(appData, selectedMonth, cashflowMonths),
    [appData, selectedMonth, cashflowMonths]
  );

  const cashflowMaxVal = useMemo(
    () =>
      Math.max(
        100,
        ...serieMensual.map((s) => Math.max(s.ingresosUsd, s.gastosUsd))
      ),
    [serieMensual]
  );

  const peakWeekday = useMemo(
    () =>
      analytics.weekdayProfile.find((w) => w.isPeak && w.totalUsd > 0) || null,
    [analytics.weekdayProfile]
  );

  const maxWeekdayVal = useMemo(
    () =>
      Math.max(1, ...analytics.weekdayProfile.map((w) => w.totalUsd)),
    [analytics.weekdayProfile]
  );

  const upcomingMaxVal = useMemo(
    () =>
      Math.max(1, ...analytics.upcomingMonths.map((m) => m.totalUsd)),
    [analytics.upcomingMonths]
  );

  const upcomingTrendSummary = useMemo(() => {
    const [m0, , m2] = analytics.upcomingMonths;
    if (!m0 || !m2 || (m0.totalUsd === 0 && m2.totalUsd === 0)) return null;
    const diff = m2.totalUsd - m0.totalUsd;
    if (Math.abs(diff) < 1) return 'Carga comprometida estable en los próximos 3 meses.';
    return diff < 0
      ? `Alivio progresivo: para ${m2.label} tus compromisos bajan ${displayMonto(Math.abs(diff), 'USD', locale)}.`
      : `Atención: en ${m2.label} tus compromisos suben ${displayMonto(diff, 'USD', locale)} respecto a ${m0.label}.`;
  }, [analytics.upcomingMonths, locale, displayMonto]);

  const hasExtraFiltersActive =
    statCategory !== 'all' || statCurrency !== 'all' || activePreset === 'custom';

  const inspectedMonth =
    hoveredMonthIdx !== null && serieMensual[hoveredMonthIdx]
      ? serieMensual[hoveredMonthIdx]
      : serieMensual[serieMensual.length - 1] || null;

  const periodDescription = useMemo(() => {
    if (activePreset === 'this_month') return formatearNombreMes(selectedMonth);
    if (activePreset === 'prev_month')
      return formatearNombreMes(shiftMonth(selectedMonth, -1));
    if (activePreset === 'last_3m') return 'Últimos 3 meses';
    if (activePreset === 'last_6m') return 'Últimos 6 meses';
    if (activePreset === 'this_year') return `Año ${selectedMonth.slice(0, 4)}`;
    if (activePreset === 'all') return 'Todo el historial registrado';
    return `${dateRangeStart || 'Inicio'} → ${dateRangeEnd || 'Hoy'}`;
  }, [activePreset, selectedMonth, dateRangeStart, dateRangeEnd]);

  // Últimos 5 gastos dentro de la categoría seleccionada (para inspección instantánea)
  const drilldownRecentTxns = useMemo(() => {
    if (!drilldownCategoryId || !drilldownAnalytics) return [];
    return drilldownAnalytics.filteredExpenseTxns.slice(0, 5);
  }, [drilldownCategoryId, drilldownAnalytics]);

  return (
    <div className="space-y-6">
      {/* 1. CABECERA Y SELECTOR DE MODO */}
      <div className="bg-[var(--surface-subtle)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight">
              Estadísticas e inteligencia financiera
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Descubre en qué se va tu dinero, tus hábitos por día y tus compromisos futuros en USD.
            </p>
          </div>
          {onOpenMonthlyReport && (
            <button
              type="button"
              onClick={onOpenMonthlyReport}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Estado de Cuenta Mensual (PDF)</span>
            </button>
          )}
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'overview'
                ? 'bg-[var(--pink-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Diagnóstico de Gastos y Flujo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('real_audit')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'real_audit'
                ? 'bg-[var(--pink-primary)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Saldos Reales y Flujo Neto
          </button>
        </div>
      </div>

      {activeTab === 'real_audit' ? (
        <RealBalanceAuditReportView
          appData={appData}
          resumenBilleteras={resumenBilleteras}
          effectiveRate={effectiveRate}
          dateRangeStart={dateRangeStart}
          setDateRangeStart={setDateRangeStart}
          dateRangeEnd={dateRangeEnd}
          setDateRangeEnd={setDateRangeEnd}
          locale={locale}
        />
      ) : (
        <>
          {/* 2. BARRA RÁPIDA DE PERÍODO + FILTROS DESPLEGABLES */}
          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--border-hairline)] space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'this_month', label: 'Este mes' },
                    { id: 'prev_month', label: 'Mes pasado' },
                    { id: 'last_3m', label: '3 meses' },
                    { id: 'last_6m', label: '6 meses' },
                    { id: 'this_year', label: 'Año actual' },
                    { id: 'all', label: 'Todo' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activePreset === p.id
                        ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="text-xs text-[var(--text-secondary)] mr-1">
                  Analizando:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {periodDescription}
                  </strong>
                </span>

                <button
                  type="button"
                  onClick={() => setShowCustomFilters((prev) => !prev)}
                  className={`px-3 py-1.5 text-xs font-medium border rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showCustomFilters || hasExtraFiltersActive
                      ? 'bg-[var(--pink-light)]/50 border-[var(--pink-primary)] text-[var(--text-primary)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                  <span>Personalizar</span>
                </button>

                {(hasExtraFiltersActive || activePreset !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setDateRangeStart('');
                      setDateRangeEnd('');
                      setStatCategory('all');
                      setStatCurrency('all');
                      setDrilldownCategoryId(null);
                    }}
                    className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-xl transition-colors"
                    title="Restablecer filtros a todo el historial"
                    aria-label="Restablecer filtros"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {showCustomFilters && (
              <div className="pt-3 border-t border-[var(--border-divider)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Desde fecha
                  </label>
                  <input
                    type="date"
                    value={dateRangeStart}
                    onChange={(e) => {
                      setDateRangeStart(e.target.value);
                      setDrilldownCategoryId(null);
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Hasta fecha
                  </label>
                  <input
                    type="date"
                    value={dateRangeEnd}
                    onChange={(e) => {
                      setDateRangeEnd(e.target.value);
                      setDrilldownCategoryId(null);
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Categoría
                  </label>
                  <select
                    value={statCategory}
                    onChange={(e) => {
                      setStatCategory(e.target.value);
                      setDrilldownCategoryId(null);
                    }}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  >
                    <option value="all">Todas las categorías</option>
                    {appData.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Moneda de pago
                  </label>
                  <select
                    value={statCurrency}
                    onChange={(e) =>
                      setStatCurrency(e.target.value as 'all' | CurrencyCode)
                    }
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  >
                    <option value="all">USD + Bs (VES)</option>
                    <option value="USD">Solo USD / USDT</option>
                    <option value="VES">Solo Bolívares (VES)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 3. INDICADORES CLAVE ACCIONABLES (4 tarjetas de elevación única) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Tarjeta 1: Tasa de Retención / Ahorro Real */}
            <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Tasa de ahorro del período
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    analytics.balanceNetoUsd >= 0
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
                  }`}
                >
                  {analytics.balanceNetoUsd >= 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {analytics.savingsRatePct === null
                      ? 'Sin ingresos'
                      : analytics.savingsRatePct >= 20
                        ? 'Saludable'
                        : analytics.savingsRatePct >= 0
                          ? 'Ajustado'
                          : 'Déficit'}
                  </span>
                </span>
              </div>
              <div>
                <div
                  className={`text-2xl font-bold font-mono-tabular ${
                    analytics.balanceNetoUsd >= 0
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
                  }`}
                >
                  {analytics.savingsRatePct !== null
                    ? formatearPorcentaje(analytics.savingsRatePct, 1, locale)
                    : displayMonto(analytics.balanceNetoUsd, 'USD', locale)}
                </div>
                <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                  Balance neto:{' '}
                  <strong className="text-[var(--text-primary)]">
                    {analytics.balanceNetoUsd >= 0 ? '+' : ''}
                    {displayMonto(analytics.balanceNetoUsd, 'USD', locale)}
                  </strong>
                </div>
              </div>
              <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)]">
                {analytics.savingsRatePct !== null
                  ? analytics.savingsRatePct >= 0
                    ? `Retuviste ${displayMonto(Math.max(0, analytics.savingsRatePct), 'USD', locale)} de cada 100 USD ingresados.`
                    : `Gastaste ${displayMonto(Math.abs(analytics.balanceNetoUsd), 'USD', locale)} más de lo que ingresó.`
                  : 'Registra ingresos en este período para medir tu retención.'}
              </div>
            </div>

            {/* Tarjeta 2: Estructura de Gastos (Fijos vs Variables) */}
            <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Fijos vs. Variables
                </span>
                <Layers className="w-4 h-4 text-[var(--lavender-accent)]" />
              </div>
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
                    {formatearPorcentaje(analytics.fixedExpensesPct, 0, locale)}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    en fijos / recurrentes
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden flex">
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, analytics.fixedExpensesPct))}%`,
                    }}
                    className="h-full bg-[var(--lavender-accent)]"
                  />
                  <div
                    style={{
                      width: `${Math.max(0, 100 - analytics.fixedExpensesPct)}%`,
                    }}
                    className="h-full bg-[var(--pink-primary)]/70"
                  />
                </div>
              </div>
              <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] font-mono-tabular flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span>
                  Fijos: <strong className="text-[var(--text-primary)]">{displayMonto(analytics.fixedExpensesUsd, 'USD', locale)}</strong>
                </span>
                <span>
                  Var.: <strong className="text-[var(--text-primary)]">{displayMonto(analytics.variableExpensesUsd, 'USD', locale)}</strong>
                </span>
              </div>
            </div>

            {/* Tarjeta 3: Ritmo Diario y Ticket Promedio */}
            <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Ritmo de gasto
                </span>
                {analytics.expensesDeltaPct !== null ? (
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono-tabular font-semibold ${
                      analytics.expensesDeltaPct <= 0
                        ? 'text-[var(--income-color)]'
                        : 'text-[var(--expense-color)]'
                    }`}
                  >
                    {analytics.expensesDeltaPct <= 0 ? (
                      <ArrowDown className="w-3 h-3" />
                    ) : (
                      <ArrowUp className="w-3 h-3" />
                    )}
                    {analytics.expensesDeltaPct > 0 ? '+' : ''}
                    {formatearPorcentaje(analytics.expensesDeltaPct, 1, locale)}
                  </span>
                ) : (
                  <Calendar className="w-4 h-4 text-[var(--pink-primary)]" />
                )}
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
                    {displayMonto(analytics.gastoPromedioDiarioUsd, 'USD', locale)}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">/ día</span>
                </div>
                <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                  Total gastos: -{displayMonto(analytics.totalGastosUsd, 'USD', locale)}
                </div>
              </div>
              <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] font-mono-tabular flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span>{analytics.expenseCount} egresos</span>
                <span>
                  Ticket prom.: <strong className="text-[var(--text-primary)]">{displayMonto(analytics.avgExpenseTicketUsd, 'USD', locale)}</strong>
                </span>
              </div>
            </div>

            {/* Tarjeta 4: Moneda de Pago & Comisiones Bancarias */}
            <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Pagos en Bs vs. Divisas
                </span>
                <Wallet className="w-4 h-4 text-[var(--rose-gold)]" />
              </div>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
                    {formatearPorcentaje(analytics.vesSpentPct, 0, locale)}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    pagado en Bs
                  </span>
                </div>
                <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                  Bs equiv: {displayMonto(analytics.vesSpentEquivUsd, 'USD', locale)} · Divisas: {displayMonto(analytics.usdSpentUsd, 'USD', locale)}
                </div>
              </div>
              <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] font-mono-tabular flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span>Comisiones bancarias:</span>
                <strong
                  className={
                    analytics.bankFeesUsd > 0
                      ? 'text-[var(--warning-color)]'
                      : 'text-[var(--text-primary)]'
                  }
                >
                  {displayMonto(analytics.bankFeesUsd, 'USD', locale)} ({analytics.bankFeesCount})
                </strong>
              </div>
            </div>
          </div>

          {/* 4. SECCIÓN A: ¿EN QUÉ SE VA TU DINERO? (CATEGORÍAS CON DRILLDOWN + COMERCIOS Y PRODUCTOS) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Izquierda (6 cols): Ranking interactivo por categoría */}
            <div className="lg:col-span-6 bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    ¿En qué categorías gastas más?
                  </h2>
                  {drilldownCategoryId && (
                    <button
                      type="button"
                      onClick={() => setDrilldownCategoryId(null)}
                      className="text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Ver todas</span>
                    </button>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Toca cualquier categoría para ver sus comercios frecuentes y últimos movimientos al lado.
                </p>
              </div>

              {analytics.categoriesBreakdown.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                  Sin gastos completados en el período seleccionado.
                </div>
              ) : (
                <div className="space-y-2.5 flex-1">
                  {analytics.categoriesBreakdown.slice(0, 8).map((cat) => {
                    const isSelected = drilldownCategoryId === cat.categoryId;
                    return (
                      <button
                        key={cat.categoryId}
                        type="button"
                        onClick={() =>
                          setDrilldownCategoryId((prev) =>
                            prev === cat.categoryId ? null : cat.categoryId
                          )
                        }
                        className={`w-full text-left p-2.5 rounded-xl border transition-colors ${
                          isSelected
                            ? 'bg-[var(--pink-light)]/50 border-[var(--pink-primary)]'
                            : 'bg-transparent border-transparent hover:bg-[var(--surface-subtle)] hover:border-[var(--border-hairline)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-[var(--text-primary)] truncate">
                              {cat.categoryName}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] font-mono-tabular shrink-0">
                              · {cat.count} mov.
                            </span>
                          </div>
                          <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                            {cat.deltaPct !== null && (
                              <span
                                className={`text-[10px] font-semibold ${
                                  cat.deltaPct <= 0
                                    ? 'text-[var(--income-color)]'
                                    : 'text-[var(--expense-color)]'
                                }`}
                              >
                                {cat.deltaPct > 0 ? '+' : ''}
                                {formatearPorcentaje(cat.deltaPct, 0, locale)}
                              </span>
                            )}
                            <span className="font-bold text-[var(--text-primary)]">
                              {displayMonto(cat.amountUsd, 'USD', locale)}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] w-11 text-right">
                              {formatearPorcentaje(cat.percentage, 1, locale)}
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 w-full h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div
                            style={{
                              width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                              backgroundColor: cat.color || 'var(--pink-primary)',
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {analytics.categoriesBreakdown.length > 8 && (
                <div className="pt-2 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)] font-mono-tabular flex items-center justify-between">
                  <span>
                    +{analytics.categoriesBreakdown.length - 8} categorías menores
                  </span>
                  <span>
                    {displayMonto(
                      analytics.categoriesBreakdown
                        .slice(8)
                        .reduce((acc, c) => acc + c.amountUsd, 0),
                      'USD',
                      locale
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Derecha (6 cols): Destinos y Fugas Frecuentes + Productos comprados */}
            <div className="lg:col-span-6 bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
                    {selectedDrilldownCatInfo
                      ? `Detalle: ${selectedDrilldownCatInfo.categoryName}`
                      : 'Destinos repetidos y productos'}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selectedDrilldownCatInfo
                      ? `${selectedDrilldownCatInfo.count} compras · Ticket prom. ${displayMonto(selectedDrilldownCatInfo.avgTicketUsd, 'USD', locale)}`
                      : 'Gastos agrupados por comercio o concepto para detectar fugas.'}
                  </p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setBreakdownTab('concepts')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      breakdownTab === 'concepts'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Conceptos
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdownTab('products')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
                      breakdownTab === 'products'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ShoppingBag className="w-3 h-3" />
                    <span>Productos ({activeProductsList.length})</span>
                  </button>
                </div>
              </div>

              {breakdownTab === 'concepts' ? (
                activeConceptsList.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--text-secondary)]">
                    No hay conceptos registrados para mostrar.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-divider)] flex-1">
                    {activeConceptsList.slice(0, 7).map((item) => (
                      <div
                        key={item.key}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-semibold text-[var(--text-primary)] truncate">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5 flex-wrap">
                            <span>{item.categoryName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {item.count} {item.count === 1 ? 'vez' : 'veces'}
                            </span>
                            {item.count > 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  Prom. {displayMonto(item.avgTicketUsd, 'USD', locale)}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="font-bold text-[var(--text-primary)]">
                            {displayMonto(item.totalUsd, 'USD', locale)}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            {formatearPorcentaje(item.percentage, 1, locale)} del gasto
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : activeProductsList.length === 0 ? (
                <div className="py-12 text-center space-y-1.5 px-4">
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    Sin artículos detallados en este período.
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Cuando uses «Compra detallada» al registrar gastos en supermercados o farmacias, aquí verás qué productos compras más seguido y cuánto sumas en ellos.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-divider)] flex-1">
                  {activeProductsList.slice(0, 7).map((prod) => (
                    <div
                      key={prod.key}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                          {prod.totalQty} uds · {prod.purchaseCount}{' '}
                          {prod.purchaseCount === 1 ? 'compra' : 'compras'}
                          {prod.lastStore ? ` · ${prod.lastStore}` : ''}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular font-bold text-[var(--text-primary)] shrink-0">
                        {prod.totalUsd > 0
                          ? displayMonto(prod.totalUsd, 'USD', locale)
                          : `${prod.totalQty}x`}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Si hay una categoría seleccionada en drilldown, mostramos últimos movimientos abajo con línea divisoria */}
              {drilldownRecentTxns.length > 0 && breakdownTab === 'concepts' && (
                <div className="pt-3 border-t border-[var(--border-divider)] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    Últimos registros en {selectedDrilldownCatInfo?.categoryName}
                  </div>
                  <div className="space-y-1">
                    {drilldownRecentTxns.slice(0, 3).map((txn) => (
                      <div
                        key={txn.id}
                        className="flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="text-[var(--text-secondary)] truncate">
                          <span className="font-mono-tabular mr-1.5">
                            {obtenerFechaEfectivaContableTransaccion(txn, appData)}
                          </span>
                          {txn.description}
                        </span>
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)] shrink-0">
                          {displayMonto(txn.amountUsd, 'USD', locale)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 5. SECCIÓN B: FLUJO MENSUAL COMPARATIVO + COMPROMISOS PRÓXIMOS 3 MESES */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Izquierda (7 cols): Flujo de Caja Mensual Interactivo */}
            <div className="lg:col-span-7 bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Flujo de caja mensual
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Entradas vs. salidas reales en USD. Toca un mes para ver el detalle.
                  </p>
                </div>

                <div className="inline-flex p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0 self-start sm:self-auto">
                  {([6, 12] as const).map((mCount) => (
                    <button
                      key={mCount}
                      type="button"
                      onClick={() => {
                        setCashflowMonths(mCount);
                        setHoveredMonthIdx(null);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        cashflowMonths === mCount
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {mCount} meses
                    </button>
                  ))}
                </div>
              </div>

              {/* Franja de inspección del mes enfocado */}
              {inspectedMonth && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular">
                  <span className="font-sans font-semibold text-[var(--text-primary)]">
                    {formatearNombreMes(inspectedMonth.monthKey)}
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[var(--income-color)]">
                      +{displayMonto(inspectedMonth.ingresosUsd, 'USD', locale)}
                    </span>
                    <span className="text-[var(--expense-color)]">
                      -{displayMonto(inspectedMonth.gastosUsd, 'USD', locale)}
                    </span>
                    <span
                      className={`font-bold ${
                        inspectedMonth.balanceUsd >= 0
                          ? 'text-[var(--income-color)]'
                          : 'text-[var(--expense-color)]'
                      }`}
                    >
                      Neto: {inspectedMonth.balanceUsd >= 0 ? '+' : ''}
                      {displayMonto(inspectedMonth.balanceUsd, 'USD', locale)}
                    </span>
                    {inspectedMonth.ingresosUsd > 0 && (
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        (Ahorro:{' '}
                        {formatearPorcentaje(
                          (inspectedMonth.balanceUsd / inspectedMonth.ingresosUsd) * 100,
                          0,
                          locale
                        )}
                        )
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Barras comparativas mensuales */}
              <div className="pt-2">
                <div className="h-[190px] flex items-end gap-2 sm:gap-3 border-b border-[var(--border-hairline)] pb-2">
                  {serieMensual.map((item, idx) => {
                    const incH = Math.max(
                      item.ingresosUsd > 0 ? 4 : 0,
                      (item.ingresosUsd / cashflowMaxVal) * 170
                    );
                    const expH = Math.max(
                      item.gastosUsd > 0 ? 4 : 0,
                      (item.gastosUsd / cashflowMaxVal) * 170
                    );
                    const isFocused =
                      hoveredMonthIdx === idx ||
                      (hoveredMonthIdx === null && idx === serieMensual.length - 1);

                    return (
                      <button
                        key={item.monthKey}
                        type="button"
                        onMouseEnter={() => setHoveredMonthIdx(idx)}
                        onClick={() => setHoveredMonthIdx(idx)}
                        className={`flex-1 h-full flex items-end justify-center gap-1 rounded-t-lg px-0.5 transition-colors ${
                          isFocused
                            ? 'bg-[var(--surface-subtle)]/80'
                            : 'hover:bg-[var(--surface-subtle)]/40'
                        }`}
                        title={`${item.label}: Ingresos ${displayMonto(item.ingresosUsd, 'USD', locale)} | Gastos ${displayMonto(item.gastosUsd, 'USD', locale)}`}
                      >
                        <div
                          style={{ height: `${incH}px` }}
                          className={`w-2.5 sm:w-4 rounded-t bg-[var(--income-color)] transition-opacity ${
                            isFocused ? 'opacity-100' : 'opacity-75'
                          }`}
                        />
                        <div
                          style={{ height: `${expH}px` }}
                          className={`w-2.5 sm:w-4 rounded-t bg-[var(--pink-primary)] transition-opacity ${
                            isFocused ? 'opacity-100' : 'opacity-75'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 sm:gap-3 pt-2">
                  {serieMensual.map((item, idx) => (
                    <div
                      key={item.monthKey}
                      className={`flex-1 text-center text-[10px] sm:text-[11px] font-mono-tabular truncate ${
                        hoveredMonthIdx === idx ||
                        (hoveredMonthIdx === null && idx === serieMensual.length - 1)
                          ? 'font-bold text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.label}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                <span>
                  Prom. mensual:{' '}
                  <strong className="font-mono-tabular text-[var(--income-color)]">
                    +{displayMonto(analytics.promedioMensualIngresosUsd, 'USD', locale)}
                  </strong>{' '}
                  /{' '}
                  <strong className="font-mono-tabular text-[var(--expense-color)]">
                    -{displayMonto(analytics.promedioMensualGastosUsd, 'USD', locale)}
                  </strong>
                </span>
                {analytics.mejorMesKey && (
                  <span>
                    Mejor balance:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatearNombreMes(analytics.mejorMesKey)}
                    </strong>{' '}
                    <span className="font-mono-tabular">
                      ({displayMonto(analytics.mejorMesBalanceUsd, 'USD', locale)})
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Derecha (5 cols): Carga Comprometida Próximos 3 Meses */}
            <div className="lg:col-span-5 bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Compromisos próximos 3 meses
                  </h2>
                  <CreditCard className="w-4 h-4 text-[var(--pink-primary)]" />
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Cuotas BNPL, créditos de apps, suscripciones activas y egresos pendientes.
                </p>
              </div>

              <div className="space-y-4 flex-1">
                {analytics.upcomingMonths.map((um) => {
                  const total = um.totalUsd;
                  const barScale = (v: number) =>
                    upcomingMaxVal > 0 ? (v / upcomingMaxVal) * 100 : 0;

                  return (
                    <div key={um.monthKey} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {um.label}
                          <span className="text-[11px] font-normal text-[var(--text-secondary)] ml-1.5">
                            · {um.itemsCount} {um.itemsCount === 1 ? 'pago' : 'pagos'}
                          </span>
                        </span>
                        <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                          {displayMonto(total, 'USD', locale)}
                        </span>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden flex">
                        {um.bnplUsd > 0 && (
                          <div
                            style={{ width: `${barScale(um.bnplUsd)}%` }}
                            className="h-full bg-[var(--pink-primary)]"
                            title={`Cuotas BNPL: ${displayMonto(um.bnplUsd, 'USD', locale)}`}
                          />
                        )}
                        {um.appCreditsUsd > 0 && (
                          <div
                            style={{ width: `${barScale(um.appCreditsUsd)}%` }}
                            className="h-full bg-[var(--lavender-accent)]"
                            title={`Apps de crédito: ${displayMonto(um.appCreditsUsd, 'USD', locale)}`}
                          />
                        )}
                        {um.subscriptionsUsd > 0 && (
                          <div
                            style={{ width: `${barScale(um.subscriptionsUsd)}%` }}
                            className="h-full bg-[var(--rose-gold)]"
                            title={`Suscripciones: ${displayMonto(um.subscriptionsUsd, 'USD', locale)}`}
                          />
                        )}
                        {um.pendingExpensesUsd > 0 && (
                          <div
                            style={{ width: `${barScale(um.pendingExpensesUsd)}%` }}
                            className="h-full bg-[var(--warning-color)]"
                            title={`Pendientes directos: ${displayMonto(um.pendingExpensesUsd, 'USD', locale)}`}
                          />
                        )}
                      </div>

                      {total > 0 && (
                        <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)] flex flex-wrap gap-x-2.5 gap-y-0.5">
                          {um.bnplUsd > 0 && (
                            <span>BNPL {displayMonto(um.bnplUsd, 'USD', locale)}</span>
                          )}
                          {um.appCreditsUsd > 0 && (
                            <span>Apps {displayMonto(um.appCreditsUsd, 'USD', locale)}</span>
                          )}
                          {um.subscriptionsUsd > 0 && (
                            <span>Susc. {displayMonto(um.subscriptionsUsd, 'USD', locale)}</span>
                          )}
                          {um.pendingExpensesUsd > 0 && (
                            <span>Pend. {displayMonto(um.pendingExpensesUsd, 'USD', locale)}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--income-color)] shrink-0" />
                <span>
                  {upcomingTrendSummary ||
                    'No tienes cuotas ni suscripciones activas proyectadas para los próximos 3 meses.'}
                </span>
              </div>
            </div>
          </div>

          {/* 6. SECCIÓN C: HÁBITOS POR DÍA DE SEMANA + BILLETERAS MÁS USADAS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {/* Izquierda: Días de la semana donde gastas más */}
            <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Ritmo de gasto por día de la semana
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {peakWeekday
                    ? `Tu pico de gasto cae los ${peakWeekday.fullLabel} (${formatearPorcentaje(peakWeekday.percentage, 1, locale)} del total · ${peakWeekday.txCount} compras).`
                    : 'Identifica qué días de la semana concentran más salidas de dinero.'}
                </p>
              </div>

              {analytics.totalGastosUsd <= 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
                  Sin gastos registrados en este rango para calcular el ritmo semanal.
                </div>
              ) : (
                <>
                  <div className="h-[155px] flex items-end gap-2 sm:gap-3 pt-4 pb-2 border-b border-[var(--border-hairline)]">
                    {analytics.weekdayProfile.map((wd, idx) => {
                      const barH = Math.max(
                        wd.totalUsd > 0 ? 6 : 2,
                        (wd.totalUsd / maxWeekdayVal) * 125
                      );
                      const isActive = hoveredWeekdayIdx === idx || wd.isPeak;
                      return (
                        <button
                          key={wd.dayOrder}
                          type="button"
                          onMouseEnter={() => setHoveredWeekdayIdx(idx)}
                          onMouseLeave={() => setHoveredWeekdayIdx(null)}
                          onClick={() => setHoveredWeekdayIdx(idx)}
                          className="flex-1 h-full flex flex-col items-center justify-end gap-1 group"
                          title={`${wd.fullLabel}: ${displayMonto(wd.totalUsd, 'USD', locale)} (${wd.txCount} mov.)`}
                        >
                          <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                            {isPrivacyMode
                              ? '••••'
                              : wd.totalUsd > 0
                                ? `$${Math.round(wd.totalUsd)}`
                                : '$0'}
                          </span>
                          <div
                            style={{ height: `${barH}px` }}
                            className={`w-full max-w-[38px] rounded-t-lg transition-colors ${
                              wd.isPeak
                                ? 'bg-[var(--pink-primary)]'
                                : isActive
                                  ? 'bg-[var(--lavender-accent)]'
                                  : 'bg-[var(--pink-soft)]/70 group-hover:bg-[var(--pink-primary)]/70'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3">
                    {analytics.weekdayProfile.map((wd) => (
                      <div key={wd.dayOrder} className="flex-1 text-center space-y-0.5">
                        <div
                          className={`text-xs font-medium ${
                            wd.isPeak
                              ? 'text-[var(--pink-primary)] font-bold'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {wd.shortLabel}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                          {wd.txCount}x
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Derecha: ¿Desde qué cuentas sale tu dinero? */}
            <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    ¿Desde qué cuentas sale tu dinero?
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Uso real de tus billeteras en el período analizado.
                  </p>
                </div>
                <Landmark className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
              </div>

              {analytics.walletSpendBreakdown.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
                  Sin egresos por cuenta en este período.
                </div>
              ) : (
                <div className="space-y-3 flex-1">
                  {analytics.walletSpendBreakdown.slice(0, 6).map((w) => (
                    <div key={w.walletId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {w.walletName}
                          </span>
                          <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] shrink-0">
                            · {w.currency} · {w.txCount}x
                            {w.isThirdParty ? ' · Tercero' : ''}
                          </span>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0">
                          <span className="font-bold text-[var(--text-primary)]">
                            {displayMonto(w.amountUsd, 'USD', locale)}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] ml-1.5">
                            ({formatearPorcentaje(w.percentage, 0, locale)})
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(2, w.percentage))}%`,
                          }}
                          className="h-full rounded-full bg-[var(--pink-primary)]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {analytics.walletSpendBreakdown.length > 6 && (
                <div className="pt-2 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)]">
                  Mostrando las 6 cuentas con mayor movimiento ({analytics.walletSpendBreakdown.length} en total).
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
