import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  History,
  Landmark,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Category,
  CurrencyCode,
  Transaction,
  TransactionStatus,
  TransactionType,
  WalletAccount,
} from '../types/finance';
import { formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import {
  compararTransaccionesPorFechaYHoraProceso,
  compararTransaccionesRecientesPrimero,
  esTransaccionCompletada,
  obtenerInfoHoraProcesoTransaccion,
} from '../utils/calculations';

export interface TransactionsModuleViewProps {
  mode: 'incomes' | 'expenses' | 'movements';
  transactions: Transaction[];
  categories: Category[];
  wallets: WalletAccount[];
  effectiveConversionRate: number | null;
  locale: 'es-VE' | 'en-US';
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  filterMonth: string;
  setFilterMonth: (v: string) => void;
  filterYear: string;
  setFilterYear: (v: string) => void;
  filterCategory: string;
  setFilterCategory: (v: string) => void;
  filterCurrency: 'all' | CurrencyCode;
  setFilterCurrency: (v: 'all' | CurrencyCode) => void;
  filterType: 'all' | TransactionType;
  setFilterType: (v: 'all' | TransactionType) => void;
  filterStatus: 'all' | TransactionStatus;
  setFilterStatus: (v: 'all' | TransactionStatus) => void;
  filterWallets: string[];
  setFilterWallets: React.Dispatch<React.SetStateAction<string[]>>;
  filterExpenseKind: 'all' | 'fixed' | 'variable' | 'recurring';
  setFilterExpenseKind: (v: 'all' | 'fixed' | 'variable' | 'recurring') => void;
  sortBy: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
  setSortBy: (
    v: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
  ) => void;
  onAdd: (type: TransactionType) => void;
  onAddItemizedPurchase?: () => void;
  onEdit: (txn: Transaction) => void;
  onToggleStatus: (txn: Transaction) => void;
  onDuplicate: (txn: Transaction) => void;
  onDelete: (txn: Transaction) => void;
  onOpenImportSharedModal?: () => void;
}

const SHORT_MONTHS_ES = [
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

function formatLedgerDate(isoDate: string): string {
  const parts = (isoDate || '').split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = Number(m) - 1;
  const monthLabel = SHORT_MONTHS_ES[mIdx] || m;
  return `${d} ${monthLabel} ${y}`;
}

export const TransactionsModuleView: React.FC<TransactionsModuleViewProps> = ({
  mode,
  transactions,
  categories,
  wallets,
  effectiveConversionRate,
  locale,
  searchQuery,
  setSearchQuery,
  filterMonth,
  setFilterMonth,
  filterYear,
  setFilterYear,
  filterCategory,
  setFilterCategory,
  filterCurrency,
  setFilterCurrency,
  filterType,
  setFilterType,
  filterStatus,
  setFilterStatus,
  filterWallets,
  setFilterWallets,
  filterExpenseKind,
  setFilterExpenseKind,
  sortBy,
  setSortBy,
  onAdd,
  onAddItemizedPurchase,
  onEdit,
  onToggleStatus,
  onDuplicate,
  onDelete,
  onOpenImportSharedModal,
}) => {
  const [visibleCount, setVisibleCount] = useState(25);
  const [filterItemizedOnly, setFilterItemizedOnly] = useState(false);
  const [expandedTxnIds, setExpandedTxnIds] = useState<Record<string, boolean>>({});
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const walletDropdownRef = useRef<HTMLDivElement | null>(null);
  const activeRate = effectiveConversionRate || 450;
  const { displayMonto } = usePrivacyMode();

  useEffect(() => {
    if (!walletDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        walletDropdownRef.current &&
        !walletDropdownRef.current.contains(e.target as Node)
      ) {
        setWalletDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [walletDropdownOpen]);

  const toggleWalletSelection = (walletId: string) => {
    setFilterWallets((prev) =>
      prev.includes(walletId)
        ? prev.filter((id) => id !== walletId)
        : [...prev, walletId]
    );
  };

  const toggleExpandTxn = (id: string) => {
    setExpandedTxnIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const yearsAvailable = useMemo(() => {
    const set = new Set<string>([String(new Date().getFullYear())]);
    transactions.forEach((t) => {
      if (t.date && t.date.length >= 4) set.add(t.date.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const advancedFiltersCount = useMemo(() => {
    let count = 0;
    if (filterCategory !== 'all') count += 1;
    if (filterYear !== 'all') count += 1;
    if (filterCurrency !== 'all') count += 1;
    if (mode === 'movements' && filterType !== 'all') count += 1;
    if (mode === 'expenses' && filterExpenseKind !== 'all') count += 1;
    if (mode !== 'incomes' && filterItemizedOnly) count += 1;
    if (sortBy !== 'date_desc') count += 1;
    return count;
  }, [
    filterCategory,
    filterYear,
    filterCurrency,
    mode,
    filterType,
    filterExpenseKind,
    filterItemizedOnly,
    sortBy,
  ]);

  const hasAnyFilter =
    Boolean(searchQuery.trim()) ||
    filterMonth !== 'all' ||
    filterStatus !== 'all' ||
    filterWallets.length > 0 ||
    advancedFiltersCount > 0;

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterMonth('all');
    setFilterYear('all');
    setFilterCategory('all');
    setFilterCurrency('all');
    setFilterType('all');
    setFilterStatus('all');
    setFilterWallets([]);
    setFilterExpenseKind('all');
    setFilterItemizedOnly(false);
    setSortBy('date_desc');
  };

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => {
        if (mode === 'incomes' && t.type !== 'income') return false;
        if (mode === 'expenses' && t.type !== 'expense') return false;
        if (mode === 'movements' && filterType !== 'all' && t.type !== filterType)
          return false;

        if (filterItemizedOnly) {
          const hasItems =
            Array.isArray(t.purchasedItems) && t.purchasedItems.length > 0;
          if (!hasItems && !t.storeName) return false;
        }

        const txnStatus: TransactionStatus = esTransaccionCompletada(t)
          ? 'completed'
          : 'pending';
        if (filterStatus !== 'all' && txnStatus !== filterStatus) return false;

        if (
          filterWallets.length > 0 &&
          (!t.walletId || !filterWallets.includes(t.walletId))
        )
          return false;

        if (filterYear !== 'all' && t.date.slice(0, 4) !== filterYear) return false;
        if (filterMonth !== 'all' && t.date.slice(5, 7) !== filterMonth)
          return false;
        if (filterCategory !== 'all' && t.categoryId !== filterCategory)
          return false;
        if (filterCurrency !== 'all' && t.currency !== filterCurrency)
          return false;

        if (mode === 'expenses' && filterExpenseKind !== 'all') {
          if (filterExpenseKind === 'recurring' && !t.isRecurring) return false;
          if (filterExpenseKind === 'fixed' && t.expenseType !== 'fixed')
            return false;
          if (filterExpenseKind === 'variable' && t.expenseType !== 'variable')
            return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchDesc = t.description.toLowerCase().includes(q);
          const matchNotes = (t.notes || '').toLowerCase().includes(q);
          const matchSource = (t.source || '').toLowerCase().includes(q);
          const matchStore = (t.storeName || '').toLowerCase().includes(q);
          const matchItems = Array.isArray(t.purchasedItems)
            ? t.purchasedItems.some((it) => it.name.toLowerCase().includes(q))
            : false;
          if (!matchDesc && !matchNotes && !matchSource && !matchStore && !matchItems)
            return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'date_desc') return compararTransaccionesRecientesPrimero(a, b);
        if (sortBy === 'date_asc') return compararTransaccionesPorFechaYHoraProceso(a, b);
        if (sortBy === 'amount_desc') return b.amountUsd - a.amountUsd;
        return a.amountUsd - b.amountUsd;
      });
  }, [
    transactions,
    mode,
    filterType,
    filterStatus,
    filterWallets,
    filterYear,
    filterMonth,
    filterCategory,
    filterCurrency,
    filterExpenseKind,
    filterItemizedOnly,
    searchQuery,
    sortBy,
  ]);

  const totalCompletedFilteredUsd = useMemo(
    () =>
      filtered
        .filter((t) => esTransaccionCompletada(t))
        .reduce(
          (acc, t) =>
            acc +
            (t.type === 'income'
              ? t.amountUsd
              : mode === 'movements'
                ? -t.amountUsd
                : t.amountUsd),
          0
        ),
    [filtered, mode]
  );

  const completedBreakdown = useMemo(() => {
    let soloUsd = 0;
    let soloVesNominal = 0;
    let soloVesEquivUsd = 0;
    for (const t of filtered) {
      if (!esTransaccionCompletada(t)) continue;
      const sign = t.type === 'income' ? 1 : mode === 'movements' ? -1 : 1;
      if (t.currency === 'VES') {
        soloVesNominal += sign * t.amount;
        soloVesEquivUsd += sign * t.amountUsd;
      } else {
        soloUsd += sign * t.amountUsd;
      }
    }
    return { soloUsd, soloVesNominal, soloVesEquivUsd };
  }, [filtered, mode]);

  const pendingItemsCount = useMemo(
    () => filtered.filter((t) => !esTransaccionCompletada(t)).length,
    [filtered]
  );

  const totalPendingFilteredUsd = useMemo(
    () =>
      filtered
        .filter((t) => !esTransaccionCompletada(t))
        .reduce(
          (acc, t) =>
            acc +
            (t.type === 'income'
              ? t.amountUsd
              : mode === 'movements'
                ? -t.amountUsd
                : t.amountUsd),
          0
        ),
    [filtered, mode]
  );

  const totalProjectedFilteredUsd =
    totalCompletedFilteredUsd + totalPendingFilteredUsd;

  const relevantCategories = useMemo(
    () =>
      categories.filter((c) => {
        if (mode === 'incomes') return c.type === 'income';
        if (mode === 'expenses') return c.type === 'expense';
        return c.type === 'income' || c.type === 'expense';
      }),
    [categories, mode]
  );

  const sectionTitle =
    mode === 'incomes'
      ? 'Mis ingresos personales'
      : mode === 'expenses'
        ? 'Mis gastos personales'
        : 'Todos mis movimientos';

  const sectionSubtitle =
    mode === 'incomes'
      ? 'Ingresos completados en saldo real y pendientes por cobrar.'
      : mode === 'expenses'
        ? 'Control de gastos por billetera conservando la tasa histórica de cada operación.'
        : 'Historial cronológico unificado con filtros por cuenta, estado y moneda.';

  return (
    <div className="space-y-5">
      {/* 1. CABECERA LIMPIA Y ACCIONES */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight">
            {sectionTitle}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {sectionSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode !== 'incomes' && onOpenImportSharedModal && (
            <button
              type="button"
              onClick={onOpenImportSharedModal}
              className="px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] border border-[var(--border-hairline)] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Importar archivo .json con gastos compartidos de Finanzas en Pareja"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--lavender-accent)]" />
              <span>Importar compartidos</span>
            </button>
          )}
          {mode !== 'incomes' && onAddItemizedPurchase && (
            <button
              type="button"
              onClick={onAddItemizedPurchase}
              className="px-3.5 py-2 text-xs font-medium text-[var(--pink-primary)] bg-[var(--surface)] hover:bg-[var(--pink-light)]/50 border border-[var(--pink-primary)]/40 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Registrar una compra pagada detallando cada producto (ej. Farmatodo, supermercado)"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Compra detallada</span>
            </button>
          )}
          {mode !== 'expenses' && (
            <button
              type="button"
              onClick={() => onAdd('income')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[var(--income-color)] hover:opacity-90 rounded-xl transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar ingreso</span>
            </button>
          )}
          {mode !== 'incomes' && (
            <button
              type="button"
              onClick={() => onAdd('expense')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar gasto</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. DISTRIBUCIÓN ASIMÉTRICA 12 COLUMNAS (4/8 EN PANTALLAS ANCHAS) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Panel lateral de resumen KPIs (3 columnas en tablet/laptop, rail fijo en xl+) */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1 gap-4">
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="font-medium">
              {mode === 'movements'
                ? 'Saldo real (Completados)'
                : 'Total completado (Saldo real)'}
            </span>
            <CheckCircle2 className="w-4 h-4 text-[var(--income-color)]" />
          </div>
          <div>
            <div
              className={`text-2xl font-bold font-mono-tabular ${
                mode === 'incomes'
                  ? 'text-[var(--income-color)]'
                  : mode === 'expenses'
                    ? 'text-[var(--expense-color)]'
                    : totalCompletedFilteredUsd >= 0
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
              }`}
            >
              {displayMonto(totalCompletedFilteredUsd, 'USD', locale)}
            </div>
            <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
              ≈ {displayMonto(totalCompletedFilteredUsd * activeRate, 'VES', locale)}
            </div>
          </div>
          <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] font-mono-tabular space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[var(--text-secondary)]">En USD:</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {displayMonto(completedBreakdown.soloUsd, 'USD', locale)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-[var(--text-secondary)]">En Bs:</span>
              <span className="font-semibold text-[var(--text-primary)]">
                {displayMonto(completedBreakdown.soloVesNominal, 'VES', locale)}{' '}
                <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                  (≈ {displayMonto(completedBreakdown.soloVesEquivUsd, 'USD', locale)})
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="font-medium">En estado Pendiente</span>
            <Clock className="w-4 h-4 text-[var(--lavender-accent)]" />
          </div>
          <div>
            <div className="text-2xl font-bold font-mono-tabular text-[var(--lavender-accent)]">
              {displayMonto(totalPendingFilteredUsd, 'USD', locale)}
            </div>
            <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
              ≈ {displayMonto(totalPendingFilteredUsd * activeRate, 'VES', locale)}
            </div>
          </div>
          <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)]">
            {pendingItemsCount === 0
              ? 'Sin movimientos pendientes en esta selección.'
              : `${pendingItemsCount} ${pendingItemsCount === 1 ? 'registro pendiente' : 'registros pendientes'} (no afectan el saldo actual)`}
          </div>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="font-medium">
              {mode === 'movements'
                ? 'Balance proyectado de selección'
                : 'Total proyectado'}
            </span>
            <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
              {filtered.length} reg.
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
              {displayMonto(totalProjectedFilteredUsd, 'USD', locale)}
            </div>
            <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
              ≈ {displayMonto(totalProjectedFilteredUsd * activeRate, 'VES', locale)}
            </div>
          </div>
          <div className="pt-2.5 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)]">
            Toca el estado de cualquier fila para alternar entre Completado y Pendiente.
          </div>
        </div>
        </aside>

        {/* Columna derecha 8 cols: Filtros + Tabla completa */}
        <div className="xl:col-span-8 space-y-4 min-w-0">
          {/* 3. BARRA DE BÚSQUEDA Y FILTROS COMPACTA + PANEL AVANZADO DESPLEGABLE */}
          <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          {/* Búsqueda instantánea */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar descripción, comercio, artículo o nota..."
              className="w-full pl-9 pr-8 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-2 p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Control segmentado rápido de Estado */}
          <div
            role="group"
            aria-label="Filtrar por estado"
            className="inline-flex items-center p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0"
          >
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'completed', label: 'Completados' },
                { id: 'pending', label: 'Pendientes' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFilterStatus(st.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  filterStatus === st.id
                    ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Selector de billeteras */}
          <div className="relative shrink-0 lg:w-52" ref={walletDropdownRef}>
            <button
              type="button"
              onClick={() => setWalletDropdownOpen((prev) => !prev)}
              className={`w-full px-3 py-2 text-xs border rounded-xl flex items-center justify-between gap-2 transition-colors ${
                filterWallets.length > 0
                  ? 'bg-[var(--pink-light)]/60 border-[var(--pink-primary)] text-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-primary)]'
              }`}
              title="Seleccionar una o varias cuentas/billeteras"
            >
              <span className="truncate flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                <span className="truncate">
                  {filterWallets.length === 0
                    ? 'Todas las billeteras'
                    : filterWallets.length === 1
                      ? wallets.find((w) => w.id === filterWallets[0])?.name ||
                        '1 billetera'
                      : `${filterWallets.length} billeteras`}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 transition-transform ${
                  walletDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {walletDropdownOpen && (
              <div className="absolute left-0 right-0 sm:right-auto sm:w-72 mt-1.5 z-40 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-xl overflow-hidden">
                <div className="p-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-[var(--text-primary)]">
                      Filtrar cuentas (
                      {filterWallets.length === 0
                        ? 'Todas'
                        : `${filterWallets.length}/${wallets.length}`}
                      )
                    </span>
                    {filterWallets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFilterWallets([])}
                        className="text-[var(--pink-primary)] hover:underline font-semibold"
                      >
                        Ver todas
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFilterWallets([])}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-colors ${
                        filterWallets.length === 0
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFilterWallets(
                          wallets
                            .filter((w) => !w.isThirdPartyExpenseAccount)
                            .map((w) => w.id)
                        )
                      }
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors"
                      title="Seleccionar solo cuentas propias"
                    >
                      Solo propias
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterWallets(wallets.map((w) => w.id))}
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors"
                      title="Marcar todas para desmarcar las que quieras excluir"
                    >
                      Marcar todas
                    </button>
                  </div>
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-hairline)] p-1">
                  {wallets.map((w) => {
                    const isChecked =
                      filterWallets.length === 0
                        ? false
                        : filterWallets.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWalletSelection(w.id)}
                        className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                          isChecked
                            ? 'bg-[var(--pink-light)]/50 text-[var(--text-primary)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              isChecked
                                ? 'bg-[var(--pink-primary)] border-[var(--pink-primary)] text-white'
                                : 'border-[var(--border-input)] bg-[var(--surface)]'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="truncate">{w.name}</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {w.isThirdPartyExpenseAccount && (
                            <span className="text-[10px] text-[var(--warning-color)] font-medium">
                              Tercero
                            </span>
                          )}
                          <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                            {w.currency}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Selector de mes */}
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            aria-label="Filtrar por mes"
            className="px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl shrink-0"
          >
            <option value="all">Todos los meses</option>
            <option value="01">Enero</option>
            <option value="02">Febrero</option>
            <option value="03">Marzo</option>
            <option value="04">Abril</option>
            <option value="05">Mayo</option>
            <option value="06">Junio</option>
            <option value="07">Julio</option>
            <option value="08">Agosto</option>
            <option value="09">Septiembre</option>
            <option value="10">Octubre</option>
            <option value="11">Noviembre</option>
            <option value="12">Diciembre</option>
          </select>

          {/* Botón desplegable de filtros avanzados + Limpiar */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              className={`px-3 py-2 text-xs font-medium border rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                showAdvancedFilters || advancedFiltersCount > 0
                  ? 'bg-[var(--pink-light)]/50 border-[var(--pink-primary)] text-[var(--text-primary)]'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
              <span>Filtros</span>
              {advancedFiltersCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-mono-tabular font-bold rounded-md bg-[var(--pink-primary)] text-white leading-none">
                  {advancedFiltersCount}
                </span>
              )}
            </button>

            {hasAnyFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-xl transition-colors whitespace-nowrap shrink-0"
                title="Restablecer todos los filtros"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* Panel desplegable de filtros avanzados */}
        {showAdvancedFilters && (
          <div className="pt-3 border-t border-[var(--border-divider)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Categoría
                </label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                >
                  <option value="all">Todas las categorías</option>
                  {relevantCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Año
                </label>
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-mono-tabular"
                >
                  <option value="all">Todos los años</option>
                  {yearsAvailable.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Ordenar por
                </label>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'date_desc'
                        | 'date_asc'
                        | 'amount_desc'
                        | 'amount_asc'
                    )
                  }
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                >
                  <option value="date_desc">Más recientes primero</option>
                  <option value="date_asc">Más antiguos primero</option>
                  <option value="amount_desc">Mayor importe (USD)</option>
                  <option value="amount_asc">Menor importe (USD)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Moneda:
                </span>
                {(['all', 'USD', 'VES'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setFilterCurrency(cur)}
                    className={`px-2.5 py-1 text-xs rounded-lg transition-colors whitespace-nowrap ${
                      filterCurrency === cur
                        ? 'bg-[var(--pink-primary)] text-white font-medium'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {cur === 'all' ? 'Todas' : cur === 'USD' ? 'USD' : 'Bs (VES)'}
                  </button>
                ))}
              </div>

              {mode === 'movements' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Tipo:
                  </span>
                  {(['all', 'income', 'expense'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setFilterType(tp)}
                      className={`px-2.5 py-1 text-xs rounded-lg transition-colors whitespace-nowrap ${
                        filterType === tp
                          ? 'bg-[var(--lavender-accent)] text-white font-medium'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tp === 'all'
                        ? 'Todos'
                        : tp === 'income'
                          ? 'Ingresos'
                          : 'Gastos'}
                    </button>
                  ))}
                </div>
              )}

              {mode === 'expenses' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Clasificación:
                  </span>
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'fixed', label: 'Fijos' },
                      { id: 'variable', label: 'Variables' },
                      { id: 'recurring', label: 'Recurrentes' },
                    ] as const
                  ).map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setFilterExpenseKind(k.id)}
                      className={`px-2.5 py-1 text-xs rounded-lg transition-colors whitespace-nowrap ${
                        filterExpenseKind === k.id
                          ? 'bg-[var(--rose-gold)] text-white font-medium'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}

              {mode !== 'incomes' && (
                <button
                  type="button"
                  onClick={() => setFilterItemizedOnly((prev) => !prev)}
                  className={`px-2.5 py-1 text-xs rounded-lg transition-colors inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
                    filterItemizedOnly
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Con desglose de compra</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Chips removibles de cuentas seleccionadas */}
        {filterWallets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-divider)]">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
              Cuentas activas:
            </span>
            {filterWallets.map((wId) => {
              const w = wallets.find((item) => item.id === wId);
              if (!w) return null;
              return (
                <span
                  key={w.id}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-lg text-[11px] font-medium bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                >
                  <span>{w.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleWalletSelection(w.id)}
                    className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                    title={`Quitar ${w.name}`}
                    aria-label={`Quitar filtro de ${w.name}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. LISTADO / LIBRO DE MOVIMIENTOS */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No se encontraron movimientos con los filtros actuales.
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Ajusta la búsqueda, cambia de mes o registra una nueva operación.
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-1 px-3.5 py-1.5 text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--pink-light)]/50 rounded-xl transition-colors"
              >
                Restablecer filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Vista Escritorio: Tabla limpia de 5 columnas */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    <th className="py-3 px-4 whitespace-nowrap w-[1%]">Fecha y Hora</th>
                    <th className="py-3 px-4 w-full">Detalle y cuenta</th>
                    <th className="py-3 px-4 whitespace-nowrap w-[1%]">Estado</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap w-[1%]">Monto</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap w-[1%]">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)] text-xs">
                  {filtered.slice(0, visibleCount).map((txn) => {
                    const cat = categories.find((c) => c.id === txn.categoryId);
                    const wallet = wallets.find((w) => w.id === txn.walletId);
                    const isCompleted = esTransaccionCompletada(txn);
                    const rateForRow = txn.exchangeRate || activeRate;
                    const timeInfo = obtenerInfoHoraProcesoTransaccion(txn, locale);
                    const hasItemized = Boolean(
                      txn.storeName ||
                        (txn.purchasedItems && txn.purchasedItems.length > 0)
                    );
                    const totalItemsCount = (txn.purchasedItems || []).reduce(
                      (acc, it) => acc + (it.quantity || 1),
                      0
                    );

                    return (
                      <tr
                        key={txn.id}
                        className="hover:bg-[var(--surface-subtle)]/60 transition-colors align-top"
                      >
                        <td className="py-3.5 px-4 font-mono-tabular whitespace-nowrap">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {formatLedgerDate(txn.date)}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {timeInfo.timeFormatted}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {txn.description}
                            </span>
                            {hasItemized && (
                              <button
                                type="button"
                                onClick={() => toggleExpandTxn(txn.id)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/30 hover:opacity-90 transition-opacity"
                                title="Ver u ocultar los artículos de esta compra"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                <span>
                                  {txn.storeName || 'Compra detallada'}
                                  {totalItemsCount > 0 ? ` · ${totalItemsCount} art.` : ''}
                                </span>
                                <span className="underline ml-0.5">
                                  {expandedTxnIds[txn.id] ? 'Ocultar' : 'Ver'}
                                </span>
                              </button>
                            )}
                          </div>

                          <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                            {txn.alreadyPaidExternally ? (
                              <>
                                <span className="font-medium text-[var(--pink-primary)]">
                                  Sin afectar billetera
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            ) : wallet ? (
                              <>
                                <span className="font-medium text-[var(--text-primary)]">
                                  {wallet.name}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            ) : null}
                            <span>{cat?.name || 'General'}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {txn.type === 'income' ? 'Ingreso' : 'Gasto'}
                              {txn.expenseType
                                ? txn.expenseType === 'fixed'
                                  ? ' fijo'
                                  : ' variable'
                                : ''}
                            </span>
                            {txn.isRecurring && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--lavender-accent)] font-medium">
                                  Recurrente
                                </span>
                              </>
                            )}
                            {txn.source && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{txn.source}</span>
                              </>
                            )}
                            {txn.paymentMethod && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{txn.paymentMethod}</span>
                              </>
                            )}
                          </div>

                          {/* Desglose de artículos comprados */}
                          {txn.purchasedItems && txn.purchasedItems.length > 0 && (
                            <div className="mt-2">
                              {!expandedTxnIds[txn.id] ? (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandTxn(txn.id)}
                                  className="text-left text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                                >
                                  {txn.purchasedItems
                                    .slice(0, 3)
                                    .map((it) => `${it.quantity}x ${it.name}`)
                                    .join(' · ')}
                                  {txn.purchasedItems.length > 3 && (
                                    <span className="text-[var(--pink-primary)] font-semibold ml-1.5">
                                      +{txn.purchasedItems.length - 3} más
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
                                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-divider)] pb-1.5">
                                    <span>
                                      Desglose{txn.storeName ? ` en ${txn.storeName}` : ''} (
                                      {txn.purchasedItems.length} productos)
                                    </span>
                                    <span className="font-mono-tabular text-[var(--text-primary)]">
                                      {displayMonto(txn.amount, txn.currency, locale)}
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
                                    {txn.purchasedItems.map((item) => (
                                      <div
                                        key={item.id}
                                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[11px]"
                                      >
                                        <span className="text-[var(--text-primary)] truncate">
                                          <strong className="text-[var(--pink-primary)] font-mono-tabular mr-1.5">
                                            {item.quantity}x
                                          </strong>
                                          {item.name}
                                        </span>
                                        {item.unitPrice != null && item.unitPrice > 0 && (
                                          <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)] shrink-0">
                                            {displayMonto(
                                              item.unitPrice * item.quantity,
                                              txn.currency,
                                              locale
                                            )}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {txn.alreadyPaidExternally ? (
                            <button
                              type="button"
                              onClick={() => onEdit(txn)}
                              title="Registro anterior (sin afectar saldo de billeteras). Haz clic para editar."
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors"
                            >
                              <History className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                              <span>
                                {txn.type === 'income' ? 'Recibido antes' : 'Pagado antes'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(txn)}
                              title="Haz clic para cambiar entre Completado y Pendiente"
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-opacity hover:opacity-85 ${
                                isCompleted
                                  ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                                  : 'bg-[var(--lavender-soft)] text-[var(--lavender-text)]'
                              }`}
                            >
                              {isCompleted ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Completado</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Pendiente</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono-tabular whitespace-nowrap">
                          <div
                            className={`text-sm font-bold ${
                              !isCompleted
                                ? 'text-[var(--text-secondary)]'
                                : txn.type === 'income'
                                  ? 'text-[var(--income-color)]'
                                  : 'text-[var(--expense-color)]'
                            }`}
                          >
                            {txn.type === 'income' ? '+' : '-'}
                            {displayMonto(txn.amountUsd, 'USD', locale)}
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {txn.currency === 'VES'
                              ? `${displayMonto(txn.amount, 'VES', locale)}${
                                  txn.exchangeRate
                                    ? ` · ${txn.exchangeRateSource === 'bcv' ? 'BCV' : 'Tasa'} ${formatearTasa(txn.exchangeRate, locale)}`
                                    : ''
                                }`
                              : `≈ ${displayMonto(txn.amountUsd * rateForRow, 'VES', locale)}`}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEdit(txn)}
                              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
                              title="Editar registro"
                              aria-label="Editar registro"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicate(txn)}
                              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--lavender-accent)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
                              title="Duplicar registro"
                              aria-label="Duplicar registro"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(txn)}
                              className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-subtle)] rounded-lg transition-colors"
                              title="Eliminar registro"
                              aria-label="Eliminar registro"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Vista Móvil: Tarjetas compactas y legibles sin desbordamiento */}
            <div className="md:hidden divide-y divide-[var(--border-divider)]">
              {filtered.slice(0, visibleCount).map((txn) => {
                const cat = categories.find((c) => c.id === txn.categoryId);
                const wallet = wallets.find((w) => w.id === txn.walletId);
                const isCompleted = esTransaccionCompletada(txn);
                const rateForRow = txn.exchangeRate || activeRate;
                const timeInfo = obtenerInfoHoraProcesoTransaccion(txn, locale);
                const hasItemized = Boolean(
                  txn.storeName ||
                    (txn.purchasedItems && txn.purchasedItems.length > 0)
                );

                return (
                  <div key={txn.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                          {formatLedgerDate(txn.date)} · {timeInfo.timeFormatted}
                        </div>
                        <div className="text-sm font-semibold text-[var(--text-primary)] break-words">
                          {txn.description}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <div
                          className={`text-sm font-bold ${
                            !isCompleted
                              ? 'text-[var(--text-secondary)]'
                              : txn.type === 'income'
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--expense-color)]'
                          }`}
                        >
                          {txn.type === 'income' ? '+' : '-'}
                          {displayMonto(txn.amountUsd, 'USD', locale)}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {txn.currency === 'VES'
                            ? displayMonto(txn.amount, 'VES', locale)
                            : `≈ ${displayMonto(txn.amountUsd * rateForRow, 'VES', locale)}`}
                        </div>
                      </div>
                    </div>

                    <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      {txn.alreadyPaidExternally ? (
                        <>
                          <span className="font-medium text-[var(--pink-primary)]">
                            Sin afectar billetera
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : wallet ? (
                        <>
                          <span className="font-medium text-[var(--text-primary)]">
                            {wallet.name}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : null}
                      <span>{cat?.name || 'General'}</span>
                      {txn.paymentMethod && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{txn.paymentMethod}</span>
                        </>
                      )}
                    </div>

                    {hasItemized && (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleExpandTxn(txn.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/30"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          <span>
                            {txn.storeName || 'Compra detallada'}
                            {txn.purchasedItems && txn.purchasedItems.length > 0
                              ? ` · ${txn.purchasedItems.length} prod.`
                              : ''}
                          </span>
                          <span className="underline ml-0.5">
                            {expandedTxnIds[txn.id] ? 'Ocultar' : 'Ver'}
                          </span>
                        </button>

                        {expandedTxnIds[txn.id] &&
                          txn.purchasedItems &&
                          txn.purchasedItems.length > 0 && (
                            <div className="mt-2 p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1">
                              {txn.purchasedItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="text-[var(--text-primary)] truncate">
                                    <strong className="text-[var(--pink-primary)] font-mono-tabular mr-1">
                                      {item.quantity}x
                                    </strong>
                                    {item.name}
                                  </span>
                                  {item.unitPrice != null && item.unitPrice > 0 && (
                                    <span className="font-mono-tabular text-[10px] text-[var(--text-secondary)] shrink-0">
                                      {displayMonto(
                                        item.unitPrice * item.quantity,
                                        txn.currency,
                                        locale
                                      )}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      {txn.alreadyPaidExternally ? (
                        <button
                          type="button"
                          onClick={() => onEdit(txn)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
                        >
                          <History className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                          <span>
                            {txn.type === 'income' ? 'Recibido antes' : 'Pagado antes'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(txn)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                            isCompleted
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                              : 'bg-[var(--lavender-soft)] text-[var(--lavender-text)]'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Completado</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pendiente</span>
                            </>
                          )}
                        </button>
                      )}

                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(txn)}
                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
                          aria-label="Editar registro"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(txn)}
                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--lavender-accent)] rounded-lg"
                          aria-label="Duplicar registro"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(txn)}
                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)] rounded-lg"
                          aria-label="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pie de paginación */}
            <div className="px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-mono-tabular">
                Mostrando {Math.min(visibleCount, filtered.length)} de {filtered.length}{' '}
                {filtered.length === 1 ? 'movimiento' : 'movimientos'}
              </span>
              {filtered.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                  className="font-semibold text-[var(--pink-primary)] hover:underline"
                >
                  Mostrar 25 más ({filtered.length - visibleCount} restantes)
                </button>
              )}
            </div>
          </>
        )}
          </div>
        </div>
      </div>
    </div>
  );
};
