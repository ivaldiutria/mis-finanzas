import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Scale,
} from 'lucide-react';
import { AppDataSchema, Transaction } from '../types/finance';
import {
  DEFAULT_APP_TIMEZONE,
  normalizarCategoriaGastoComision,
  obtenerFechaLocalIso,
  obtenerInfoHoraProcesoTransaccion,
} from '../utils/calculations';
import { StorageService } from '../utils/storage';
import {
  formatearMonto,
  formatearPorcentaje,
  formatearTasa,
} from '../services/bcvApi';

interface MonthlyReportPdfViewProps {
  appData: AppDataSchema;
  selectedMonth: string;
  onChangeMonth?: (monthKey: string) => void;
  locale: 'es-VE' | 'en-US';
}

const MAX_COLLAPSED_CATEGORIES = 6;

const MONTH_SHORT_LABELS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const MONTH_SHORT_LABELS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const MonthlyReportPdfView: React.FC<MonthlyReportPdfViewProps> = ({
  appData,
  selectedMonth,
  onChangeMonth,
  locale,
}) => {
  const [reportMonth, setReportMonth] = useState<string>(selectedMonth);
  const [includeMovementsAnnex, setIncludeMovementsAnnex] =
    useState<boolean>(true);
  const [customStatementNote, setCustomStatementNote] = useState<string>('');
  const [showAllCategories, setShowAllCategories] = useState<boolean>(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState<boolean>(false);
  const monthPickerContainerRef = useRef<HTMLDivElement>(null);

  const activeMonth = onChangeMonth ? selectedMonth : reportMonth;

  const activeYear = useMemo(() => {
    const parsed = Number(activeMonth.slice(0, 4));
    return Number.isFinite(parsed) && parsed > 1900
      ? parsed
      : Number(obtenerFechaLocalIso().slice(0, 4));
  }, [activeMonth]);

  const [pickerYear, setPickerYear] = useState<number>(activeYear);

  useEffect(() => {
    if (monthPickerOpen) {
      setPickerYear(activeYear);
    }
  }, [monthPickerOpen, activeYear]);

  useEffect(() => {
    if (!monthPickerOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        monthPickerContainerRef.current &&
        !monthPickerContainerRef.current.contains(event.target as Node)
      ) {
        setMonthPickerOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMonthPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [monthPickerOpen]);

  const monthsWithActivity = useMemo(() => {
    const set = new Set<string>();
    for (const txn of appData.transactions || []) {
      if (txn.date && txn.date.length >= 7) {
        set.add(txn.date.slice(0, 7));
      }
    }
    for (const tr of appData.walletTransfers || []) {
      if (tr.date && tr.date.length >= 7) {
        set.add(tr.date.slice(0, 7));
      }
    }
    return set;
  }, [appData.transactions, appData.walletTransfers]);

  const handleMonthChange = (val: string) => {
    if (!val) return;
    setReportMonth(val);
    if (onChangeMonth) {
      onChangeMonth(val);
    }
    setMonthPickerOpen(false);
  };

  const report = useMemo(
    () => StorageService.getMonthlyStatementReport(activeMonth, appData),
    [activeMonth, appData]
  );

  const handleGeneratePdf = () => {
    window.print();
  };

  const getWalletName = (id?: string) =>
    (appData.wallets || []).find((w) => w.id === id)?.name || 'General';

  const getCategoryName = (id: string, txn?: Transaction) => {
    const effectiveId =
      txn && (txn.type === 'expense' || txn.isThirdPartyAllowance)
        ? normalizarCategoriaGastoComision(id, appData.categories, txn)
        : id;
    return (
      appData.categories.find((c) => c.id === effectiveId)?.name ||
      (effectiveId === 'cat_exp_bank_fees' ? 'Comisiones Bancarias' : 'General')
    );
  };

  const formattedIssueDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(locale === 'en-US' ? 'en-US' : 'es-VE', {
        timeZone: DEFAULT_APP_TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());
    } catch {
      return obtenerFechaLocalIso();
    }
  }, [locale]);

  const totalExpenseOps = useMemo(
    () => report.gastosPorCategoria.reduce((acc, c) => acc + c.count, 0),
    [report.gastosPorCategoria]
  );

  const displayedCategories = useMemo(() => {
    const all = report.gastosPorCategoria;
    if (showAllCategories || all.length <= MAX_COLLAPSED_CATEGORIES + 1) {
      return all;
    }
    const top = all.slice(0, MAX_COLLAPSED_CATEGORIES - 1);
    const rest = all.slice(MAX_COLLAPSED_CATEGORIES - 1);
    const restAmountUsd = rest.reduce((acc, item) => acc + item.amountUsd, 0);
    const restCount = rest.reduce((acc, item) => acc + item.count, 0);
    const restPercentage = rest.reduce((acc, item) => acc + item.percentage, 0);
    const previewNames = rest
      .slice(0, 2)
      .map((item) => item.categoryName)
      .join(', ');

    return [
      ...top,
      {
        categoryId: '__others_grouped__',
        categoryName:
          rest.length > 2
            ? `${previewNames} y otros`
            : `${previewNames || 'Otras categorías'}`,
        color: 'var(--text-secondary)',
        count: restCount,
        amountUsd: restAmountUsd,
        percentage: restPercentage,
      },
    ];
  }, [report.gastosPorCategoria, showAllCategories]);

  const hasExtraCategories =
    report.gastosPorCategoria.length > MAX_COLLAPSED_CATEGORIES + 1;

  const balancePositive = report.resumenMes.balanceNetoMensualUsd >= 0;
  const ratioHigh = report.resumenMes.porcentajeGastosSobreIngresos > 100;

  return (
    <div className="space-y-6">
      {/* Control Bar: Title, Month Picker, Detail Toggle & PDF Export (Hidden on print) */}
      <section className="no-print flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
              Estado de Cuenta Mensual (Generador PDF)
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Selecciona el mes para consultar tu resumen ejecutivo y presiona{' '}
              <strong className="font-semibold text-[var(--text-primary)]">
                «Generar PDF»
              </strong>{' '}
              para exportar en formato A4 / Carta.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Selector de mes estilo pill con menú desplegable interactivo */}
            <div ref={monthPickerContainerRef} className="relative">
              <button
                type="button"
                aria-expanded={monthPickerOpen}
                aria-haspopup="dialog"
                onClick={() => setMonthPickerOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                <span className="capitalize">Mes: {report.monthLabel}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[var(--text-secondary)] shrink-0 transition-transform duration-150 ${
                    monthPickerOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {monthPickerOpen && (
                <div
                  role="dialog"
                  aria-label="Seleccionar mes y año"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] shadow-xl p-4 z-40 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
                    <button
                      type="button"
                      aria-label="Año anterior"
                      onClick={() => setPickerYear((y) => y - 1)}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-bold font-mono-tabular text-[var(--text-primary)]">
                      {pickerYear}
                    </span>
                    <button
                      type="button"
                      aria-label="Año siguiente"
                      onClick={() => setPickerYear((y) => y + 1)}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(locale === 'en-US'
                      ? MONTH_SHORT_LABELS_EN
                      : MONTH_SHORT_LABELS_ES
                    ).map((label, idx) => {
                      const monthKey = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
                      const isSelected = monthKey === activeMonth;
                      const hasActivity = monthsWithActivity.has(monthKey);
                      return (
                        <button
                          key={monthKey}
                          type="button"
                          onClick={() => handleMonthChange(monthKey)}
                          className={`relative py-2 px-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                              : hasActivity
                                ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span>{label}</span>
                          {hasActivity && !isSelected && (
                            <span
                              className="block mx-auto mt-0.5 w-1 h-1 rounded-full bg-[var(--pink-primary)]"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Meses con movimientos marcados
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleMonthChange(obtenerFechaLocalIso().slice(0, 7))
                      }
                      className="text-xs font-semibold text-[var(--pink-primary)] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Mes actual
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Toggle para incluir detalle de movimientos */}
            <label className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] transition-colors text-xs font-semibold text-[var(--text-primary)] cursor-pointer select-none whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={includeMovementsAnnex}
                onChange={(e) => setIncludeMovementsAnnex(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[var(--pink-primary)] cursor-pointer"
              />
              <span>Incluir detalle de movimientos</span>
            </label>

            {/* Botón Primario: Generar PDF */}
            <button
              type="button"
              onClick={handleGeneratePdf}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Generar PDF</span>
            </button>
          </div>
        </div>

        {/* Nota o subtítulo opcional del reporte */}
        <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl px-5 py-3 flex flex-wrap items-center gap-3">
          <label
            htmlFor="report-subtitle"
            className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
          >
            Nota o subtítulo del reporte (opcional):
          </label>
          <input
            id="report-subtitle"
            type="text"
            value={customStatementNote}
            onChange={(e) => setCustomStatementNote(e.target.value)}
            placeholder={`Ej. Cierre contable personal — ${report.monthLabel}`}
            className="flex-1 min-w-[240px] rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
          />
        </div>
      </section>

      {/* ====================================================================
       * HOJA DE ESTADO DE CUENTA (Optimizada para @media print A4 / Carta)
       * ==================================================================== */}
      <article className="printable-report-sheet bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-6 sm:p-8 flex flex-col gap-7">
        {/* Cabecera Editorial del Estado de Cuenta */}
        <header className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)] print-border-strong">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold tracking-wider uppercase text-[var(--pink-primary)] print-text-muted">
              Estado de cuenta financiero · Reporte mensual
            </span>
            <h2 className="text-3xl sm:text-[42px] font-bold tracking-tight text-[var(--text-primary)] print-text-strong capitalize leading-[1.12]">
              {report.monthLabel}
            </h2>
            <p className="text-sm text-[var(--text-secondary)] print-text-muted">
              Titular:{' '}
              <strong className="font-semibold text-[var(--text-primary)] print-text-strong">
                {report.userName}
              </strong>
              {customStatementNote.trim() ? (
                <span> · {customStatementNote.trim()}</span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-1 text-xs text-[var(--text-secondary)] print-text-muted">
            <span>
              Fecha de emisión:{' '}
              <strong className="font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong">
                {formattedIssueDate}
              </strong>
            </span>
            <span>
              Tasa de referencia:{' '}
              <strong className="font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong">
                1 USD = {formatearTasa(report.activeRate, locale)} Bs
              </strong>
            </span>
            <span>
              Período evaluado:{' '}
              <strong className="font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong">
                {report.monthKey}
              </strong>
            </span>
          </div>
        </header>

        {/* 1. Resumen Ejecutivo del Mes */}
        <section className="print-avoid-break flex flex-col gap-3.5">
          <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] print-text-strong">
            1. Resumen ejecutivo del mes ({report.monthLabel})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 print-grid-3">
            {/* Ingresos */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-5 print-card flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] print-text-muted">
                  Total Ingresos del Mes
                </span>
                <ArrowDownLeft
                  className="w-4 h-4 text-[var(--income-color)] no-print shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-2xl sm:text-[26px] font-bold font-mono-tabular text-[var(--income-color)] print-text-strong leading-tight">
                  +{formatearMonto(report.resumenMes.ingresosMesUsd, 'USD', locale)}
                </span>
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)] print-text-muted">
                  ≈{' '}
                  {formatearMonto(
                    report.resumenMes.ingresosMesUsd * report.activeRate,
                    'VES',
                    locale
                  )}
                </span>
              </div>
              <div className="flex flex-col gap-1.5 pt-3 border-t border-[var(--border-hairline)] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    USD directo
                  </span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)] print-text-strong">
                    {formatearMonto(
                      report.resumenMes.ingresosMesSoloUsd,
                      'USD',
                      locale
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    Bs recibidos
                  </span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)] print-text-strong">
                    {formatearMonto(
                      report.resumenMes.ingresosMesVesOriginal,
                      'VES',
                      locale
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Egresos */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-5 print-card flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] print-text-muted">
                  Total Egresos del Mes
                </span>
                <ArrowUpRight
                  className="w-4 h-4 text-[var(--expense-color)] no-print shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-2xl sm:text-[26px] font-bold font-mono-tabular text-[var(--expense-color)] print-text-strong leading-tight">
                  -{formatearMonto(report.resumenMes.gastosMesUsd, 'USD', locale)}
                </span>
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)] print-text-muted">
                  ≈{' '}
                  {formatearMonto(
                    report.resumenMes.gastosMesUsd * report.activeRate,
                    'VES',
                    locale
                  )}
                </span>
              </div>
              <div className="flex flex-col gap-1.5 pt-3 border-t border-[var(--border-hairline)] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    USD directo
                  </span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)] print-text-strong">
                    {formatearMonto(
                      report.resumenMes.gastosMesSoloUsd,
                      'USD',
                      locale
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    Bs pagados
                  </span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)] print-text-strong">
                    {formatearMonto(
                      report.resumenMes.gastosMesVesOriginal,
                      'VES',
                      locale
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Balance Neto */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-5 print-card flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)] print-text-muted">
                  Balance Neto Mensual
                </span>
                <Scale
                  className="w-4 h-4 text-[var(--pink-primary)] no-print shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div className="flex flex-col gap-0.5">
                <span
                  className={`text-2xl sm:text-[26px] font-bold font-mono-tabular print-text-strong leading-tight ${
                    balancePositive
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
                  }`}
                >
                  {balancePositive ? '+' : ''}
                  {formatearMonto(
                    report.resumenMes.balanceNetoMensualUsd,
                    'USD',
                    locale
                  )}
                </span>
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)] print-text-muted">
                  ≈ {balancePositive ? '+' : ''}
                  {formatearMonto(
                    report.resumenMes.balanceNetoMensualUsd * report.activeRate,
                    'VES',
                    locale
                  )}
                </span>
              </div>
              <div className="flex flex-col gap-1.5 pt-3 border-t border-[var(--border-hairline)] text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    Relación Egresos / Ingresos
                  </span>
                  <span
                    className={`font-mono-tabular font-semibold print-text-strong ${
                      ratioHigh
                        ? 'text-[var(--expense-color)]'
                        : 'text-[var(--income-color)]'
                    }`}
                  >
                    {formatearPorcentaje(
                      report.resumenMes.porcentajeGastosSobreIngresos,
                      1,
                      locale
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)] print-text-muted">
                    Movimientos del mes
                  </span>
                  <span className="font-mono-tabular font-medium text-[var(--text-primary)] print-text-strong">
                    {report.monthTransactions.length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2 & 3 Side-by-Side (5 / 7 Bento): Gastos por Categoría + Saldo Real de Wallets */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* 2. Gastos por Categoría (5 cols) */}
          <div className="xl:col-span-5 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-5 print-card print-avoid-break flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] print-text-strong">
                2. Gastos por categoría
              </h3>
              <span className="text-xs font-mono-tabular font-semibold text-[var(--expense-color)] print-text-strong">
                {formatearMonto(report.resumenMes.gastosMesUsd, 'USD', locale)}
              </span>
            </div>

            {report.gastosPorCategoria.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-secondary)] print-text-muted">
                No se registraron egresos completados en {report.monthLabel}.
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-3">
                  {displayedCategories.map((cat) => {
                    const barWidth = Math.min(
                      100,
                      Math.max(2, Number(cat.percentage) || 0)
                    );
                    return (
                      <div key={cat.categoryId} className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-[var(--text-primary)] print-text-strong truncate">
                              {cat.categoryName}{' '}
                              <span className="font-normal text-[var(--text-secondary)] print-text-muted">
                                ({cat.count} {cat.count === 1 ? 'op' : 'ops'})
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-xs font-mono-tabular text-[var(--text-secondary)] print-text-muted">
                              {formatearPorcentaje(cat.percentage, 1, locale)}
                            </span>
                            <span className="text-xs font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong min-w-[68px] text-right">
                              {formatearMonto(cat.amountUsd, 'USD', locale)}
                            </span>
                          </div>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${barWidth}%`,
                              backgroundColor: cat.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasExtraCategories && (
                  <button
                    type="button"
                    onClick={() => setShowAllCategories((prev) => !prev)}
                    className="no-print self-start text-xs font-semibold text-[var(--pink-primary)] hover:underline cursor-pointer"
                  >
                    {showAllCategories
                      ? 'Agrupar categorías menores'
                      : `Ver las ${report.gastosPorCategoria.length} categorías`}
                  </button>
                )}

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
                  <span className="text-xs font-semibold text-[var(--text-primary)] print-text-strong">
                    Total Egresos ({totalExpenseOps}{' '}
                    {totalExpenseOps === 1 ? 'op' : 'ops'})
                  </span>
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)] print-text-muted">
                    {formatearMonto(
                      report.resumenMes.gastosMesUsd * report.activeRate,
                      'VES',
                      locale
                    )}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* 3. Saldo Real Actual de Todas las Wallets (7 cols) */}
          <div className="xl:col-span-7 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-5 print-card print-avoid-break flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] print-text-strong">
                3. Saldo real actual de todas las wallets
              </h3>
              <span className="text-xs font-mono-tabular font-semibold text-[var(--income-color)] print-text-strong">
                Patrimonio:{' '}
                {formatearMonto(report.totalConsolidadoUsd, 'USD', locale)} (≈{' '}
                {formatearMonto(report.totalConsolidadoVesEquiv, 'VES', locale)})
              </span>
            </div>

            {report.billeterasActivas.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-secondary)] print-text-muted">
                No hay billeteras activas registradas.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)] print-table-header">
                      <th className="py-2 pr-3 w-full">Billetera / Cuenta</th>
                      <th className="py-2 px-3 w-[1%] whitespace-nowrap">
                        Moneda
                      </th>
                      <th className="py-2 px-3 w-[1%] whitespace-nowrap text-right">
                        Saldo Nativo
                      </th>
                      <th className="py-2 pl-3 w-[1%] whitespace-nowrap text-right">
                        Equiv. USD
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)]">
                    {report.billeterasActivas.map((wb) => {
                      const isVes = wb.wallet.currency === 'VES';
                      const isMonthlyThirdParty = Boolean(
                        wb.wallet.isThirdPartyExpenseAccount ||
                          wb.wallet.isPassThroughAccount
                      );
                      const nativeBalance = isMonthlyThirdParty
                        ? isVes
                          ? wb.pasadoMesVes
                          : wb.pasadoMesUsd
                        : isVes
                          ? wb.saldoActualVes
                          : wb.saldoActualUsd;
                      const usdBalance = isMonthlyThirdParty
                        ? wb.pasadoMesUsd
                        : wb.saldoActualUsd;

                      const subDetail = wb.wallet.isThirdPartyExpenseAccount
                        ? `Solo mes (${wb.pasadoMesCount} ${wb.pasadoMesCount === 1 ? 'envío' : 'envíos'})${wb.wallet.beneficiaryName ? ` · ${wb.wallet.beneficiaryName}` : ''}`
                        : wb.wallet.isPassThroughAccount
                          ? 'Puente terceros · Solo mes'
                          : wb.wallet.banco &&
                              wb.wallet.banco.toLowerCase() !==
                                wb.wallet.name.toLowerCase()
                            ? wb.wallet.banco
                            : null;

                      return (
                        <tr key={wb.wallet.id} className="print-table-row">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: wb.wallet.color }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <span className="text-xs font-semibold text-[var(--text-primary)] print-text-strong">
                                  {wb.wallet.name}
                                </span>
                                {subDetail && (
                                  <span className="ml-1.5 text-[11px] text-[var(--text-secondary)] print-text-muted">
                                    · {subDetail}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-mono-tabular text-xs text-[var(--text-secondary)] print-text-muted">
                            {wb.wallet.currency}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-right font-mono-tabular text-xs font-medium text-[var(--text-primary)] print-text-strong">
                            {formatearMonto(
                              nativeBalance,
                              isVes ? 'VES' : 'USD',
                              locale
                            )}
                          </td>
                          <td className="py-2.5 pl-3 whitespace-nowrap text-right font-mono-tabular text-xs font-semibold text-[var(--text-primary)] print-text-strong">
                            {formatearMonto(usdBalance, 'USD', locale)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <span className="text-xs text-[var(--text-secondary)] print-text-muted">
                Totales por moneda:{' '}
                <strong className="font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong">
                  USD{' '}
                  {formatearMonto(
                    report.resumenSoloUsd.saldoActualUsd,
                    'USD',
                    locale
                  )}
                </strong>{' '}
                ·{' '}
                <strong className="font-mono-tabular font-semibold text-[var(--text-primary)] print-text-strong">
                  VES{' '}
                  {formatearMonto(
                    report.resumenSoloVes.saldoActualVes,
                    'VES',
                    locale
                  )}
                </strong>
              </span>
              <span className="text-sm font-mono-tabular font-bold text-[var(--income-color)] print-text-strong">
                {formatearMonto(report.totalConsolidadoUsd, 'USD', locale)}
              </span>
            </div>
          </div>
        </section>

        {/* 4. Conversiones y Transferencias entre Wallets */}
        {report.monthWalletTransfers.length > 0 && (
          <section className="print-avoid-break flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] print-text-strong">
                4. Conversiones y transferencias entre wallets (
                {report.monthLabel})
              </h3>
              <span className="text-xs text-[var(--text-secondary)] print-text-muted">
                Operaciones neutras (no suman a Ingresos ni Egresos)
              </span>
            </div>

            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl overflow-x-auto print-table-wrapper">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)] print-table-header">
                    <th className="py-3 px-4 w-[1%] whitespace-nowrap">
                      Fecha y Hora
                    </th>
                    <th className="py-3 px-4">Wallet Origen (Débito)</th>
                    <th className="py-3 px-4 w-[1%] whitespace-nowrap text-right">
                      Tasa
                    </th>
                    <th className="py-3 px-4">Wallet Destino (Crédito)</th>
                    <th className="py-3 px-4 w-full">Nota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
                  {report.monthWalletTransfers.map((tr) => {
                    const trTime = obtenerInfoHoraProcesoTransaccion(tr, locale);
                    return (
                      <tr key={tr.id} className="print-table-row">
                        <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-xs text-[var(--text-secondary)] print-text-muted">
                          {tr.date} · {trTime.timeFormatted}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-[var(--text-primary)] print-text-strong">
                          {getWalletName(tr.sourceWalletId)}:{' '}
                          <span className="font-mono-tabular">
                            -
                            {formatearMonto(
                              tr.amountOut,
                              tr.sourceCurrency === 'VES' ? 'VES' : 'USD',
                              locale
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right font-mono-tabular text-xs text-[var(--text-secondary)] print-text-muted">
                          {formatearTasa(tr.exchangeRate, locale)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs font-medium text-[var(--income-color)] print-text-strong">
                          {getWalletName(tr.destinationWalletId)}:{' '}
                          <span className="font-mono-tabular">
                            +
                            {formatearMonto(
                              tr.amountIn,
                              tr.destinationCurrency === 'VES' ? 'VES' : 'USD',
                              locale
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] print-text-muted">
                          {tr.notes || 'Conversión P2P entre cuentas propias'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* 5. Detalle de Movimientos Registrados */}
        {includeMovementsAnnex && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wider uppercase text-[var(--text-secondary)] print-text-strong">
                {report.monthWalletTransfers.length > 0 ? '5.' : '4.'} Detalle de
                movimientos registrados ({report.monthLabel})
              </h3>
              <span className="text-xs text-[var(--text-secondary)] print-text-muted">
                Ordenados del más reciente al más antiguo
              </span>
            </div>

            {report.monthTransactions.length === 0 ? (
              <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)] print-card print-text-muted">
                No se registraron movimientos completados en {report.monthLabel}.
              </div>
            ) : (
              <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl overflow-x-auto print-table-wrapper">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)] print-table-header">
                      <th className="py-3 px-4 w-[1%] whitespace-nowrap">
                        Fecha y Hora
                      </th>
                      <th className="py-3 px-4 w-full">Descripción</th>
                      <th className="py-3 px-4 w-[1%] whitespace-nowrap">
                        Categoría
                      </th>
                      <th className="py-3 px-4 w-[1%] whitespace-nowrap">
                        Wallet
                      </th>
                      <th className="py-3 px-4 w-[1%] whitespace-nowrap text-right">
                        Monto Original
                      </th>
                      <th className="py-3 px-4 w-[1%] whitespace-nowrap text-right">
                        Equiv. USD
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)]">
                    {report.monthTransactions.map((txn) => {
                      const procInfo = obtenerInfoHoraProcesoTransaccion(
                        txn,
                        locale
                      );
                      return (
                        <tr key={txn.id} className="print-table-row">
                          <td className="py-3 px-4 whitespace-nowrap font-mono-tabular text-xs text-[var(--text-secondary)] print-text-muted">
                            {txn.date} ·{' '}
                            {procInfo.hasExplicitTime
                              ? procInfo.timeFormatted
                              : '--:--'}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[var(--text-primary)] print-text-strong">
                            {txn.description}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs text-[var(--text-secondary)] print-text-muted">
                            {getCategoryName(txn.categoryId, txn)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-xs text-[var(--text-secondary)] print-text-muted">
                            {getWalletName(txn.walletId)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-right font-mono-tabular text-xs text-[var(--text-primary)] print-text-strong">
                            {formatearMonto(
                              txn.amount,
                              txn.currency === 'VES' ? 'VES' : 'USD',
                              locale
                            )}
                          </td>
                          <td
                            className={`py-3 px-4 whitespace-nowrap text-right font-mono-tabular text-xs font-semibold print-text-strong ${
                              txn.type === 'income'
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--expense-color)]'
                            }`}
                          >
                            {txn.type === 'income' ? '+' : '-'}
                            {formatearMonto(txn.amountUsd, 'USD', locale)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Pie de página del Estado de Cuenta */}
        <footer className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] print-text-muted">
          <span>
            Estado de Cuenta generado por {report.userName} · Moneda base USD
          </span>
          <span>
            Las transferencias internas entre Wallets propias no se contabilizan
            como ingresos ni egresos.
          </span>
        </footer>
      </article>
    </div>
  );
};
