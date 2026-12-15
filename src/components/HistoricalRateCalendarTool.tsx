import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarX2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { RateHistoryEntry } from '../types/finance';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import {
  formatearFechaDisplayDesdeIso,
  normalizarFechaHistorica,
  normalizarTasaHistorica,
} from '../utils/historicalRatesImporter';
import { obtenerFechaLocalIso } from '../utils/calculations';

export interface HistoricalRateCalendarToolProps {
  rateHistory: RateHistoryEntry[];
  activeRate: number | null;
  locale: 'es-VE' | 'en-US';
  onSaveRateForDate?: (
    isoDate: string,
    rate: number,
    source?: 'bcv' | 'manual'
  ) => void;
  onDeleteRateForDate?: (isoDate: string) => void;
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

const WEEKDAY_LABELS_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const HistoricalRateCalendarTool: React.FC<
  HistoricalRateCalendarToolProps
> = ({
  rateHistory,
  activeRate,
  locale,
  onSaveRateForDate,
  onDeleteRateForDate,
}) => {
  const todayIso = useMemo(() => obtenerFechaLocalIso(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  const [viewYear, setViewYear] = useState<number>(() =>
    Number(todayIso.slice(0, 4))
  );
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(
    () => Number(todayIso.slice(5, 7)) - 1
  );

  // Mini conversor opcional con la tasa del día seleccionado
  const [quickUsdStr, setQuickUsdStr] = useState<string>('100');

  // Formulario para registrar tasa en un día sin registro
  const [addingRateOpen, setAddingRateOpen] = useState<boolean>(false);
  const [newRateStr, setNewRateStr] = useState<string>('');
  const [newRateSource, setNewRateSource] = useState<'bcv' | 'manual'>(
    'manual'
  );

  // Formulario para editar o eliminar una tasa ya existente
  const [editingRateOpen, setEditingRateOpen] = useState<boolean>(false);
  const [editRateStr, setEditRateStr] = useState<string>('');
  const [editRateSource, setEditRateSource] = useState<'bcv' | 'manual'>(
    'bcv'
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [formErrorMsg, setFormErrorMsg] = useState<string | null>(null);

  const [justSavedMsg, setJustSavedMsg] = useState<string | null>(null);

  // Indexar estrictamente por fecha exacta YYYY-MM-DD (sin inventar ni arrastrar fechas previas)
  const rateByIsoDate = useMemo(() => {
    const map = new Map<string, RateHistoryEntry>();
    for (const entry of rateHistory) {
      const rateVal = normalizarTasaHistorica(entry.rate);
      if (!rateVal || rateVal <= 0) continue;
      const iso =
        normalizarFechaHistorica(entry.fetchedAt) ||
        normalizarFechaHistorica(entry.apiDate);
      if (!iso) continue;

      const existing = map.get(iso);
      // Si hubiera más de uno para el mismo día, priorizar BCV o el registro más reciente
      if (!existing || (existing.source !== 'bcv' && entry.source === 'bcv')) {
        map.set(iso, {
          ...entry,
          rate: rateVal,
        });
      }
    }
    return map;
  }, [rateHistory]);

  const selectedEntry = rateByIsoDate.get(selectedDate) || null;

  // Estadísticas del mes visible en el calendario
  const monthPrefix = `${viewYear}-${String(viewMonthIndex + 1).padStart(2, '0')}`;
  const daysInMonth = useMemo(
    () => new Date(viewYear, viewMonthIndex + 1, 0).getDate(),
    [viewYear, viewMonthIndex]
  );

  // Offset Lunes=0 ... Domingo=6
  const startOffset = useMemo(() => {
    const jsDay = new Date(viewYear, viewMonthIndex, 1).getDay(); // 0=Dom..6=Sab
    return (jsDay + 6) % 7;
  }, [viewYear, viewMonthIndex]);

  const monthStats = useMemo(() => {
    const rates: number[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const entry = rateByIsoDate.get(iso);
      if (entry && entry.rate > 0) {
        rates.push(entry.rate);
      }
    }
    if (rates.length === 0) {
      return { count: 0, min: null, max: null, avg: null };
    }
    const min = Math.min(...rates);
    const max = Math.max(...rates);
    const avg = rates.reduce((a, b) => a + b, 0) / rates.length;
    return { count: rates.length, min, max, avg };
  }, [daysInMonth, monthPrefix, rateByIsoDate]);

  const calendarCells = useMemo(() => {
    const cells: Array<{
      day: number | null;
      iso: string | null;
      entry: RateHistoryEntry | null;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, iso: null, entry: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      cells.push({
        day,
        iso,
        entry: rateByIsoDate.get(iso) || null,
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null, entry: null });
    }
    return cells;
  }, [startOffset, daysInMonth, monthPrefix, rateByIsoDate]);

  const goToPrevMonth = () => {
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  };

  const handleSelectDate = (iso: string) => {
    setSelectedDate(iso);
    setAddingRateOpen(false);
    setEditingRateOpen(false);
    setConfirmDeleteOpen(false);
    setFormErrorMsg(null);
    setJustSavedMsg(null);
    const y = Number(iso.slice(0, 4));
    const mIdx = Number(iso.slice(5, 7)) - 1;
    if (Number.isFinite(y) && Number.isFinite(mIdx) && mIdx >= 0 && mIdx <= 11) {
      setViewYear(y);
      setViewMonthIndex(mIdx);
    }
  };

  const parsedQuickUsd = Number(quickUsdStr.replace(',', '.'));
  const validQuickUsd = Number.isFinite(parsedQuickUsd) && parsedQuickUsd > 0;

  const diffVsActive = useMemo(() => {
    if (!selectedEntry || !activeRate || activeRate <= 0) return null;
    const diff = activeRate - selectedEntry.rate;
    const pct = (diff / selectedEntry.rate) * 100;
    return { diff, pct };
  }, [selectedEntry, activeRate]);

  const showFeedbackMessage = (msg: string) => {
    setJustSavedMsg(msg);
    setTimeout(() => setJustSavedMsg(null), 3500);
  };

  const handleSaveManualRate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveRateForDate) return;
    const parsed = normalizarTasaHistorica(newRateStr);
    if (!parsed || parsed <= 0) {
      setFormErrorMsg('Ingresa un monto de tasa válido mayor a 0.');
      return;
    }
    setFormErrorMsg(null);
    onSaveRateForDate(selectedDate, parsed, newRateSource);
    setAddingRateOpen(false);
    setNewRateStr('');
    showFeedbackMessage(
      `Tasa ${formatearTasa(parsed, locale)} Bs guardada para el ${formatearFechaDisplayDesdeIso(selectedDate)}.`
    );
  };

  const handleOpenEditExisting = () => {
    if (!selectedEntry) return;
    setEditRateStr(selectedEntry.rate.toFixed(2));
    setEditRateSource(selectedEntry.source === 'bcv' ? 'bcv' : 'manual');
    setConfirmDeleteOpen(false);
    setFormErrorMsg(null);
    setEditingRateOpen(true);
  };

  const handleSaveEditedRate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveRateForDate) return;
    const parsed = normalizarTasaHistorica(editRateStr);
    if (!parsed || parsed <= 0) {
      setFormErrorMsg('Ingresa un monto de tasa válido mayor a 0.');
      return;
    }
    setFormErrorMsg(null);
    onSaveRateForDate(selectedDate, parsed, editRateSource);
    setEditingRateOpen(false);
    showFeedbackMessage(
      `Tasa actualizada a ${formatearTasa(parsed, locale)} Bs para el ${formatearFechaDisplayDesdeIso(selectedDate)}.`
    );
  };

  const handleConfirmDeleteRate = () => {
    if (!onDeleteRateForDate) return;
    onDeleteRateForDate(selectedDate);
    setConfirmDeleteOpen(false);
    setEditingRateOpen(false);
    setFormErrorMsg(null);
    showFeedbackMessage(
      `Tasa eliminada para el ${formatearFechaDisplayDesdeIso(selectedDate)}.`
    );
  };

  return (
    <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </span>
            <h3 className="text-xl font-bold font-editorial text-[var(--text-primary)]">
              Calendario de Tasas por Fecha
            </h3>
            <span className="px-2.5 py-0.5 text-[11px] font-mono-tabular font-semibold rounded-md bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
              {rateByIsoDate.size} días registrados
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
            Toca cualquier día del calendario o elige una fecha para consultar la tasa exacta registrada ese día. Si ese día no guardaste tasa, se indicará que no hay registro.
          </p>
        </div>

        {/* Selector rápido de fecha exacta + botón Hoy */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) handleSelectDate(e.target.value);
            }}
            className="px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
          />
          <button
            type="button"
            onClick={() => handleSelectDate(todayIso)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
          >
            Ir a hoy
          </button>
        </div>
      </div>

      {/* Cuerpo principal: Calendario a la izquierda + Detalle del día a la derecha */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Calendario mensual */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
          {/* Controles de Mes y Año */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={goToPrevMonth}
              aria-label="Mes anterior"
              className="p-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2">
              <select
                value={viewMonthIndex}
                onChange={(e) => setViewMonthIndex(Number(e.target.value))}
                className="px-2.5 py-1.5 text-sm font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              >
                {MONTH_NAMES_ES.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName}
                  </option>
                ))}
              </select>

              <input
                type="number"
                min={2020}
                max={2035}
                value={viewYear}
                onChange={(e) => {
                  const y = Number(e.target.value);
                  if (Number.isFinite(y) && y >= 2000 && y <= 2100) {
                    setViewYear(y);
                  }
                }}
                className="w-20 px-2.5 py-1.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-center focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <button
              type="button"
              onClick={goToNextMonth}
              aria-label="Mes siguiente"
              className="p-2 rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Encabezado de días de la semana */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_LABELS_ES.map((w) => (
              <div
                key={w}
                className="py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                {w}
              </div>
            ))}
          </div>

          {/* Celdas del mes */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="h-14 sm:h-16 rounded-xl bg-transparent"
                  />
                );
              }

              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayIso;
              const hasRate = Boolean(cell.entry);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDate(cell.iso!)}
                  className={`h-14 sm:h-16 p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                    isSelected
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                      : hasRate
                        ? 'bg-[var(--surface)] hover:border-[var(--pink-primary)]/60 border-[var(--border-hairline)] text-[var(--text-primary)]'
                        : 'bg-[var(--surface)]/45 hover:bg-[var(--surface)] border-[var(--border-hairline)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono-tabular font-bold ${
                        isToday && !isSelected
                          ? 'text-[var(--pink-primary)] underline underline-offset-2'
                          : ''
                      }`}
                    >
                      {cell.day}
                    </span>
                    {hasRate && (
                      <span
                        className={`text-[9px] font-semibold uppercase ${
                          isSelected
                            ? 'text-white/85'
                            : 'text-[var(--income-color)]'
                        }`}
                      >
                        Bs
                      </span>
                    )}
                  </div>

                  <div className="w-full truncate">
                    {hasRate && cell.entry ? (
                      <span
                        className={`text-[10px] sm:text-[11px] font-mono-tabular font-semibold block truncate ${
                          isSelected
                            ? 'text-white'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {formatearTasa(cell.entry.rate, locale)}
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] block ${
                          isSelected
                            ? 'text-white/70'
                            : 'text-[var(--text-secondary)]/50'
                        }`}
                      >
                        —
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Resumen rápido del mes visible */}
          <div className="pt-3 border-t border-[var(--border-divider)] grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Días con tasa
              </span>
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {monthStats.count} / {daysInMonth}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Mínima del mes
              </span>
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {monthStats.min !== null
                  ? `${formatearTasa(monthStats.min, locale)} Bs`
                  : '—'}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Máxima del mes
              </span>
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {monthStats.max !== null
                  ? `${formatearTasa(monthStats.max, locale)} Bs`
                  : '—'}
              </strong>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Promedio del mes
              </span>
              <strong className="font-mono-tabular text-[var(--pink-primary)]">
                {monthStats.avg !== null
                  ? `${formatearTasa(monthStats.avg, locale)} Bs`
                  : '—'}
              </strong>
            </div>
          </div>
        </div>

        {/* Panel derecho: Resultado exacto para la fecha seleccionada */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[var(--surface-subtle)] border-2 border-[var(--border-input)] space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-divider)]">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                Fecha seleccionada
              </span>
              <div className="text-lg font-bold font-mono-tabular text-[var(--text-primary)] mt-0.5">
                {formatearFechaDisplayDesdeIso(selectedDate)}
                {selectedDate === todayIso && (
                  <span className="ml-2 px-2 py-0.5 rounded-md text-[10px] font-sans font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)]">
                    Hoy
                  </span>
                )}
              </div>
            </div>
          </div>

          {justSavedMsg && (
            <div className="p-3 rounded-xl bg-[var(--income-bg)] border border-[var(--income-border)] text-xs font-medium text-[var(--income-color)] flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{justSavedMsg}</span>
            </div>
          )}

          {selectedEntry ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                    Tasa de cambio registrada ese día
                  </span>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-[var(--text-primary)] mt-1">
                    {formatearTasa(selectedEntry.rate, locale)}{' '}
                    <span className="text-base font-bold text-[var(--income-color)]">
                      Bs / $
                    </span>
                  </div>
                </div>

                {(onSaveRateForDate || onDeleteRateForDate) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onSaveRateForDate && !editingRateOpen && (
                      <button
                        type="button"
                        onClick={handleOpenEditExisting}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                        <span>Editar</span>
                      </button>
                    )}
                    {onDeleteRateForDate && !confirmDeleteOpen && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRateOpen(false);
                          setFormErrorMsg(null);
                          setConfirmDeleteOpen(true);
                        }}
                        aria-label="Eliminar tasa de este día"
                        title="Eliminar tasa de este día"
                        className="inline-flex items-center justify-center p-1.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--expense-bg)] text-[var(--text-secondary)] hover:text-[var(--expense-color)] border border-[var(--border-hairline)] hover:border-[var(--expense-border)] transition-colors shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Formulario inline para corregir la tasa registrada ese día */}
              {onSaveRateForDate && editingRateOpen && (
                <form
                  onSubmit={handleSaveEditedRate}
                  className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--pink-primary)]/45 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Corregir tasa del{' '}
                      {formatearFechaDisplayDesdeIso(selectedDate)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRateOpen(false);
                        setFormErrorMsg(null);
                      }}
                      aria-label="Cerrar edición"
                      className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Nuevo valor (Bs / $):
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={editRateStr}
                      onChange={(e) => {
                        setEditRateStr(e.target.value);
                        if (formErrorMsg) setFormErrorMsg(null);
                      }}
                      placeholder="Ej. 440.50"
                      autoFocus
                      className="w-full px-3 py-2 text-sm font-mono-tabular font-bold rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Origen del registro:
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditRateSource('bcv')}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                          editRateSource === 'bcv'
                            ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        BCV Oficial
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditRateSource('manual')}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                          editRateSource === 'manual'
                            ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Tasa Manual
                      </button>
                    </div>
                  </div>

                  {formErrorMsg && (
                    <p className="text-[11px] font-medium text-[var(--expense-color)]">
                      {formErrorMsg}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRateOpen(false);
                        setFormErrorMsg(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap shrink-0"
                    >
                      Guardar cambios
                    </button>
                  </div>
                </form>
              )}

              {/* Confirmación inline para eliminar tasa */}
              {onDeleteRateForDate && confirmDeleteOpen && (
                <div className="p-3.5 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--expense-color)]">
                    ¿Eliminar la tasa registrada del{' '}
                    <span className="font-mono-tabular">
                      {formatearFechaDisplayDesdeIso(selectedDate)}
                    </span>
                    ?
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Este día quedará marcado como sin tasa registrada hasta que guardes una nueva.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDeleteRate}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[var(--expense-color)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                    >
                      Confirmar eliminación
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                  <span className="text-[10px] text-[var(--text-secondary)] block">
                    Origen
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    {selectedEntry.source === 'bcv'
                      ? 'BCV Oficial'
                      : 'Tasa Manual'}
                  </strong>
                </div>

                <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                  <span className="text-[10px] text-[var(--text-secondary)] block">
                    Hora de registro
                  </span>
                  <strong className="font-mono-tabular text-[var(--text-primary)] inline-flex items-center gap-1">
                    <Clock className="w-3 h-3 text-[var(--text-secondary)]" />
                    <span>{selectedEntry.apiTime || '—'}</span>
                  </strong>
                </div>
              </div>

              {diffVsActive && activeRate && (
                <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">
                      Comparado con la tasa actual (
                      {formatearTasa(activeRate, locale)} Bs):
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono-tabular font-bold ${
                        diffVsActive.diff >= 0
                          ? 'text-[var(--expense-color)]'
                          : 'text-[var(--income-color)]'
                      }`}
                    >
                      {diffVsActive.diff >= 0 ? (
                        <TrendingUp className="w-3.5 h-3.5" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {diffVsActive.diff >= 0 ? '+' : ''}
                        {formatearTasa(diffVsActive.diff, locale)} Bs (
                        {diffVsActive.pct >= 0 ? '+' : ''}
                        {diffVsActive.pct.toFixed(2)}%)
                      </span>
                    </span>
                  </div>
                </div>
              )}

              {/* Conversión rápida con la tasa de ese día */}
              <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-2">
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Simular monto en $ a la tasa de ese día:
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative w-32 shrink-0">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-secondary)]">
                      $
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={quickUsdStr}
                      onChange={(e) => setQuickUsdStr(e.target.value)}
                      className="w-full pl-7 pr-2.5 py-1.5 text-xs font-mono-tabular font-bold rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                  <span className="text-xs text-[var(--text-secondary)]">=</span>
                  <strong className="font-mono-tabular text-sm text-[var(--pink-primary)] truncate">
                    {validQuickUsd
                      ? formatearMonto(
                          parsedQuickUsd * selectedEntry.rate,
                          'VES',
                          locale
                        )
                      : '—'}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
                <CalendarX2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  No hay tasa registrada para este día
                </div>
                <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                  No se guardó ninguna tasa BCV ni manual para el{' '}
                  <strong className="font-mono-tabular">
                    {formatearFechaDisplayDesdeIso(selectedDate)}
                  </strong>
                  .
                </p>
              </div>

              {onSaveRateForDate && !addingRateOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setFormErrorMsg(null);
                    setAddingRateOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                  <span>Registrar tasa para este día</span>
                </button>
              )}

              {onSaveRateForDate && addingRateOpen && (
                <form
                  onSubmit={handleSaveManualRate}
                  className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-left space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-[11px] font-semibold text-[var(--text-primary)]">
                      Ingresar tasa del{' '}
                      {formatearFechaDisplayDesdeIso(selectedDate)} (Bs / $):
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingRateOpen(false);
                        setFormErrorMsg(null);
                      }}
                      aria-label="Cerrar formulario"
                      className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    inputMode="decimal"
                    value={newRateStr}
                    onChange={(e) => {
                      setNewRateStr(e.target.value);
                      if (formErrorMsg) setFormErrorMsg(null);
                    }}
                    placeholder="Ej. 440.50"
                    autoFocus
                    className="w-full px-3 py-2 text-xs font-mono-tabular font-bold rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNewRateSource('bcv')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                        newRateSource === 'bcv'
                          ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      BCV Oficial
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRateSource('manual')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                        newRateSource === 'manual'
                          ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Tasa Manual
                    </button>
                  </div>

                  {formErrorMsg && (
                    <p className="text-[11px] font-medium text-[var(--expense-color)]">
                      {formErrorMsg}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingRateOpen(false);
                        setFormErrorMsg(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap shrink-0"
                    >
                      Guardar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
