import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Edit3,
  FilterX,
  FolderKanban,
  History,
  Landmark,
  Layers,
  Plus,
  ReceiptText,
  Search,
  Share,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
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
  onOpenCategories?: () => void;
  onOpenMovements?: () => void;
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

const FULL_MONTHS_ES: Record<string, string> = {
  '01': 'Enero',
  '02': 'Febrero',
  '03': 'Marzo',
  '04': 'Abril',
  '05': 'Mayo',
  '06': 'Junio',
  '07': 'Julio',
  '08': 'Agosto',
  '09': 'Septiembre',
  '10': 'Octubre',
  '11': 'Noviembre',
  '12': 'Diciembre',
};

function formatLedgerDate(isoDate: string): string {
  const parts = (isoDate || '').split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const mIdx = Number(m) - 1;
  const monthLabel = SHORT_MONTHS_ES[mIdx] || m;
  return `${d} ${monthLabel} ${y}`;
}

function isP2PTransaction(t: Transaction): boolean {
  const pm = (t.paymentMethod || '').toLowerCase();
  const desc = (t.description || '').toLowerCase();
  const src = (t.source || '').toLowerCase();
  return (
    pm.includes('p2p') ||
    desc.includes('[cambio p2p') ||
    desc.includes('cambio p2p') ||
    src.includes('p2p')
  );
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
  onOpenCategories,
  onOpenMovements,
}) => {
  const [visibleCount, setVisibleCount] = useState(25);
  const [filterItemizedOnly, setFilterItemizedOnly] = useState(false);
  const [filterP2pOnly, setFilterP2pOnly] = useState(false);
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

  const activeTypePill: 'all' | 'expense' | 'income' | 'p2p' = filterP2pOnly
    ? 'p2p'
    : filterType;

  const handleSelectTypePill = (next: 'all' | 'expense' | 'income' | 'p2p') => {
    if (next === 'p2p') {
      setFilterP2pOnly(true);
      setFilterType('all');
    } else {
      setFilterP2pOnly(false);
      setFilterType(next);
    }
  };

  const extraFiltersCount = useMemo(() => {
    let count = 0;
    if (filterMonth !== 'all') count += 1;
    if (filterYear !== 'all') count += 1;
    if (filterCurrency !== 'all') count += 1;
    if (mode === 'expenses' && filterExpenseKind !== 'all') count += 1;
    if (mode !== 'incomes' && filterItemizedOnly) count += 1;
    if (sortBy !== 'date_desc') count += 1;
    return count;
  }, [
    filterMonth,
    filterYear,
    filterCurrency,
    mode,
    filterExpenseKind,
    filterItemizedOnly,
    sortBy,
  ]);

  const hasAnyFilter =
    Boolean(searchQuery.trim()) ||
    filterCategory !== 'all' ||
    filterStatus !== 'all' ||
    filterWallets.length > 0 ||
    filterP2pOnly ||
    (mode === 'movements' && filterType !== 'all') ||
    extraFiltersCount > 0;

  const handleClearFilters = () => {
    setSearchQuery('');
    setFilterMonth('all');
    setFilterYear('all');
    setFilterCategory('all');
    setFilterCurrency('all');
    setFilterType('all');
    setFilterP2pOnly(false);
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
        if (mode === 'movements') {
          if (filterP2pOnly) {
            if (!isP2PTransaction(t)) return false;
          } else if (filterType !== 'all' && t.type !== filterType) {
            return false;
          }
        }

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
    filterP2pOnly,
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
        : 'Historial cronológico unificado con filtros por tipo, estado, cuenta y moneda.';

  const periodFooterLabel = useMemo(() => {
    const parts: string[] = [];
    if (filterMonth !== 'all' && FULL_MONTHS_ES[filterMonth]) {
      parts.push(FULL_MONTHS_ES[filterMonth]);
    }
    if (filterYear !== 'all') {
      parts.push(filterYear);
    }
    return parts.length > 0 ? ` de ${parts.join(' ')}` : '';
  }, [filterMonth, filterYear]);

  const formatSignedUsd = (amount: number) => {
    const prefix =
      mode === 'movements'
        ? amount > 0
          ? '+'
          : ''
        : mode === 'incomes' && amount > 0
          ? '+'
          : '';
    return `${prefix}${displayMonto(amount, 'USD', locale)}`;
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. PAGE HEADER + 2-TAB SWITCHER + ACTION PILLS */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          {/* 2-Tab Pill Switcher (Todos los Movimientos & Categorías) */}
          {onOpenCategories && (
            <div
              role="tablist"
              aria-label="Vistas de Movimientos"
              className="inline-flex items-center gap-1 p-1 bg-[var(--surface)] rounded-full border border-[var(--border-hairline)] w-fit"
            >
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => onOpenMovements?.()}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold bg-[var(--pink-primary)] text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>Todos los Movimientos</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={onOpenCategories}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                <span>Categorías</span>
              </button>
            </div>
          )}

          <div className="space-y-1">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
              {sectionTitle}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              {sectionSubtitle}
            </p>
          </div>
        </div>

        {/* Right Action Pills */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode !== 'incomes' && onOpenImportSharedModal && (
            <button
              type="button"
              onClick={onOpenImportSharedModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Importar archivo .json con gastos compartidos de Finanzas en Pareja"
            >
              <Share className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
              <span>Importar compartidos</span>
            </button>
          )}
          {mode !== 'incomes' && onAddItemizedPurchase && (
            <button
              type="button"
              onClick={onAddItemizedPurchase}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Registrar una compra pagada detallando cada producto (ej. Farmatodo, supermercado)"
            >
              <ReceiptText className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
              <span>Compra detallada</span>
            </button>
          )}
          {mode !== 'expenses' && (
            <button
              type="button"
              onClick={() => onAdd('income')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--income-color)] text-white hover:opacity-90 text-xs font-semibold transition-opacity shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Registrar ingreso</span>
            </button>
          )}
          {mode !== 'incomes' && (
            <button
              type="button"
              onClick={() => onAdd('expense')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Registrar gasto</span>
            </button>
          )}
        </div>
      </section>

      {/* 2. 3-COLUMN SUMMARY STRIP (Real, Pendiente, Proyectado) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        <article className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between gap-3 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--text-secondary)]">
              {mode === 'movements'
                ? 'Saldo real (Completados)'
                : 'Total completado (Saldo real)'}
            </span>
            <CheckCircle2
              className="w-4 h-4 text-[var(--income-color)] shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-col gap-1">
            <p
              className={`text-2xl sm:text-[28px] font-bold font-mono-tabular leading-tight ${
                mode === 'incomes'
                  ? 'text-[var(--income-color)]'
                  : mode === 'expenses'
                    ? 'text-[var(--expense-color)]'
                    : totalCompletedFilteredUsd >= 0
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
              }`}
            >
              {formatSignedUsd(totalCompletedFilteredUsd)}
            </p>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              En USD: {displayMonto(completedBreakdown.soloUsd, 'USD', locale)} · En
              Bs: {displayMonto(completedBreakdown.soloVesNominal, 'VES', locale)}
            </span>
          </div>
        </article>

        <article className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between gap-3 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--text-secondary)]">
              En estado Pendiente
            </span>
            <Clock
              className="w-4 h-4 text-[var(--pink-primary)] shrink-0"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-2xl sm:text-[28px] font-bold font-mono-tabular text-[var(--text-primary)] leading-tight">
              {formatSignedUsd(totalPendingFilteredUsd)}
            </p>
            <span className="text-xs text-[var(--text-secondary)]">
              {pendingItemsCount === 0
                ? 'Sin movimientos pendientes en esta selección'
                : `${pendingItemsCount} ${pendingItemsCount === 1 ? 'registro pendiente' : 'registros pendientes'} (no afectan el saldo actual)`}
            </span>
          </div>
        </article>

        <article className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-6 flex flex-col justify-between gap-3 h-full">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--text-secondary)]">
              {mode === 'movements' ? 'Balance proyectado' : 'Total proyectado'}
            </span>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              {filtered.length} reg.
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-2xl sm:text-[28px] font-bold font-mono-tabular text-[var(--text-primary)] leading-tight">
              {formatSignedUsd(totalProjectedFilteredUsd)}
            </p>
            <span className="text-xs text-[var(--text-secondary)]">
              Toca el estado de cualquier fila para alternar
            </span>
          </div>
        </article>
      </section>

      {/* 3. FILTER & SEARCH BAR + FULL-WIDTH MOVEMENTS LEDGER CARD */}
      <section className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
        {/* Filter Controls */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left Segmented Filter Pills */}
            <div className="flex flex-wrap items-center gap-2.5">
              {mode === 'movements' && (
                <div
                  role="group"
                  aria-label="Filtrar por tipo de movimiento"
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-[var(--surface-subtle)] rounded-full border border-[var(--border-hairline)]"
                >
                  {(
                    [
                      { id: 'all', label: 'Todos' },
                      { id: 'expense', label: 'Gastos' },
                      { id: 'income', label: 'Ingresos' },
                      { id: 'p2p', label: 'Cambios P2P' },
                    ] as const
                  ).map((item) => {
                    const isActive = activeTypePill === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleSelectTypePill(item.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isActive
                            ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Status Filter Pills */}
              <div
                role="group"
                aria-label="Filtrar por estado"
                className="inline-flex items-center gap-1 p-1 bg-[var(--surface-subtle)] rounded-full border border-[var(--border-hairline)]"
              >
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'completed', label: 'Completados' },
                    { id: 'pending', label: 'Pendientes' },
                  ] as const
                ).map((st) => {
                  const isActive = filterStatus === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setFilterStatus(st.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Search + Account Dropdown + Category Select + More Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar comercio o nota..."
                  aria-label="Buscar movimientos"
                  className="w-56 sm:w-64 pl-9 pr-8 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-full cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Selector de billeteras estilo pill */}
              <div className="relative" ref={walletDropdownRef}>
                <button
                  type="button"
                  onClick={() => setWalletDropdownOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    filterWallets.length > 0
                      ? 'bg-[var(--pink-light)]/60 border-[var(--pink-primary)] text-[var(--text-primary)] font-semibold'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                  title="Seleccionar una o varias cuentas/billeteras"
                >
                  <Landmark className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                  <span className="max-w-[140px] truncate">
                    {filterWallets.length === 0
                      ? 'Todas las billeteras'
                      : filterWallets.length === 1
                        ? wallets.find((w) => w.id === filterWallets[0])?.name ||
                          '1 billetera'
                        : `${filterWallets.length} billeteras`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 transition-transform ${
                      walletDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {walletDropdownOpen && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 z-40 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-xl overflow-hidden">
                    <div className="p-3 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] space-y-2">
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
                            className="text-[var(--pink-primary)] hover:underline font-semibold cursor-pointer"
                          >
                            Ver todas
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFilterWallets([])}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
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
                          className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          Solo propias
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilterWallets(wallets.map((w) => w.id))}
                          className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        >
                          Marcar todas
                        </button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto divide-y divide-[var(--border-divider)] p-1.5">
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
                            className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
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

              {/* Selector de categoría estilo pill */}
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                aria-label="Filtrar por categoría"
                className="rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-xs font-medium px-3.5 py-1.5 focus:outline-none focus:border-[var(--pink-primary)] cursor-pointer"
              >
                <option value="all">Todas las categorías</option>
                {relevantCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {/* Botón de filtros adicionales (Mes, Año, Moneda, Orden) */}
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showAdvancedFilters || extraFiltersCount > 0
                    ? 'bg-[var(--pink-light)]/50 border-[var(--pink-primary)] text-[var(--text-primary)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                <span>Período y más</span>
                {extraFiltersCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 text-[10px] font-mono-tabular font-bold rounded-full bg-[var(--pink-primary)] text-white leading-none">
                    {extraFiltersCount}
                  </span>
                )}
              </button>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-3 py-1.5 text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-subtle)] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {/* Panel desplegable de filtros de período, moneda y orden */}
          {showAdvancedFilters && (
            <div className="pt-3 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  aria-label="Filtrar por mes"
                  className="rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-xs font-medium px-3.5 py-1.5 focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  <option value="all">Todos los meses</option>
                  {Object.entries(FULL_MONTHS_ES).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  aria-label="Filtrar por año"
                  className="rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-xs font-mono-tabular font-medium px-3.5 py-1.5 focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  <option value="all">Todos los años</option>
                  {yearsAvailable.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>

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
                  aria-label="Ordenar movimientos"
                  className="rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-xs font-medium px-3.5 py-1.5 focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  <option value="date_desc">Más recientes primero</option>
                  <option value="date_asc">Más antiguos primero</option>
                  <option value="amount_desc">Mayor importe (USD)</option>
                  <option value="amount_asc">Menor importe (USD)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                  {(['all', 'USD', 'VES'] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setFilterCurrency(cur)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        filterCurrency === cur
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {cur === 'all' ? 'Todas' : cur === 'USD' ? 'USD' : 'Bs (VES)'}
                    </button>
                  ))}
                </div>

                {mode === 'expenses' && (
                  <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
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
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          filterExpenseKind === k.id
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      filterItemizedOnly
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Con desglose</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Wallet Filter Chips */}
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
                    className="inline-flex items-center gap-1 pl-3 pr-1.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  >
                    <span>{w.name}</span>
                    <button
                      type="button"
                      onClick={() => toggleWalletSelection(w.id)}
                      className="p-0.5 rounded-full hover:bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--expense-color)] cursor-pointer"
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

        {/* Movements Data Table / Empty State */}
        {filtered.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-center">
            <FilterX
              className="w-10 h-10 text-[var(--text-secondary)]/60"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No hay movimientos con estos filtros
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Prueba limpiando la búsqueda o cambiando la cuenta seleccionada.
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-2 px-4 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Full-Width Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)]">
                    <th className="pb-3 pr-4 whitespace-nowrap w-[1%]">Fecha</th>
                    <th className="pb-3 pr-4 w-full">Detalle y cuenta</th>
                    <th className="pb-3 pr-4 whitespace-nowrap w-[1%]">Estado</th>
                    <th className="pb-3 pr-4 text-right whitespace-nowrap w-[1%]">
                      Monto
                    </th>
                    <th className="pb-3 text-right whitespace-nowrap w-[1%]">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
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
                        className="hover:bg-[var(--surface-subtle)]/70 transition-colors align-middle"
                      >
                        <td className="py-4 pr-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="text-sm text-[var(--text-primary)] tabular-nums">
                              {formatLedgerDate(txn.date)}
                            </span>
                            <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                              {timeInfo.timeFormatted}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 pr-4">
                          <div className="flex flex-col gap-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--text-primary)]">
                                {txn.description}
                              </span>
                              {hasItemized && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpandTxn(txn.id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] hover:opacity-90 transition-opacity cursor-pointer"
                                  title="Ver u ocultar los artículos de esta compra"
                                >
                                  <ShoppingBag className="w-3 h-3" />
                                  <span>
                                    {txn.storeName || 'Compra detallada'}
                                    {totalItemsCount > 0
                                      ? ` · ${totalItemsCount} art.`
                                      : ''}
                                  </span>
                                  <span className="underline ml-0.5">
                                    {expandedTxnIds[txn.id] ? 'Ocultar' : 'Ver'}
                                  </span>
                                </button>
                              )}
                            </div>

                            <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              {txn.alreadyPaidExternally ? (
                                <>
                                  <span className="font-medium text-[var(--pink-primary)]">
                                    Sin afectar billetera
                                  </span>
                                  <span aria-hidden="true">·</span>
                                </>
                              ) : wallet ? (
                                <>
                                  <span>{wallet.name}</span>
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
                              <div className="mt-1.5">
                                {!expandedTxnIds[txn.id] ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpandTxn(txn.id)}
                                    className="text-left text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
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
                                  <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2 mt-1">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)] border-b border-[var(--border-divider)] pb-1.5">
                                      <span>
                                        Desglose
                                        {txn.storeName ? ` en ${txn.storeName}` : ''} (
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
                                          {item.unitPrice != null &&
                                            item.unitPrice > 0 && (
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
                          </div>
                        </td>

                        <td className="py-4 pr-4 whitespace-nowrap">
                          {txn.alreadyPaidExternally ? (
                            <button
                              type="button"
                              onClick={() => onEdit(txn)}
                              title="Registro anterior (sin afectar saldo de billeteras). Haz clic para editar."
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                              <span>
                                {txn.type === 'income'
                                  ? 'Recibido antes'
                                  : 'Pagado antes'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(txn)}
                              title="Haz clic para cambiar entre Completado y Pendiente"
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                                isCompleted
                                  ? 'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/25 hover:opacity-85'
                                  : 'bg-[var(--surface-subtle)] text-[var(--warning-color)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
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

                        <td className="py-4 pr-4 text-right whitespace-nowrap">
                          <div className="flex flex-col items-end">
                            <span
                              className={`text-[15px] font-semibold font-mono-tabular ${
                                txn.type === 'income'
                                  ? 'text-[var(--income-color)]'
                                  : 'text-[var(--expense-color)]'
                              }`}
                            >
                              {txn.type === 'income' ? '+' : '-'}
                              {displayMonto(txn.amountUsd, 'USD', locale)}
                            </span>
                            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                              {txn.currency === 'VES'
                                ? `${displayMonto(txn.amount, 'VES', locale)}${
                                    txn.exchangeRate
                                      ? ` · ${txn.exchangeRateSource === 'bcv' ? 'BCV' : 'Tasa'} ${formatearTasa(txn.exchangeRate, locale)}`
                                      : ''
                                  }`
                                : `≈ ${displayMonto(txn.amountUsd * rateForRow, 'VES', locale)}`}
                            </span>
                          </div>
                        </td>

                        <td className="py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                            <button
                              type="button"
                              onClick={() => onEdit(txn)}
                              className="p-1.5 rounded-lg hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                              title="Editar movimiento"
                              aria-label="Editar movimiento"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicate(txn)}
                              className="p-1.5 rounded-lg hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                              title="Duplicar movimiento"
                              aria-label="Duplicar movimiento"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(txn)}
                              className="p-1.5 rounded-lg hover:text-[var(--expense-color)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                              title="Eliminar movimiento"
                              aria-label="Eliminar movimiento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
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
                  <div key={txn.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                          {formatLedgerDate(txn.date)} · {timeInfo.timeFormatted}
                        </div>
                        <div className="text-sm font-semibold text-[var(--text-primary)] break-words">
                          {txn.description}
                        </div>
                      </div>
                      <div className="text-right font-mono-tabular shrink-0">
                        <div
                          className={`text-sm font-bold ${
                            txn.type === 'income'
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

                    <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      {txn.alreadyPaidExternally ? (
                        <>
                          <span className="font-medium text-[var(--pink-primary)]">
                            Sin afectar billetera
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : wallet ? (
                        <>
                          <span>{wallet.name}</span>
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
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)]"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]"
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
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                            isCompleted
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/25'
                              : 'bg-[var(--surface-subtle)] text-[var(--warning-color)] border border-[var(--border-hairline)]'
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

                      <div className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                        <button
                          type="button"
                          onClick={() => onEdit(txn)}
                          className="p-1.5 hover:text-[var(--text-primary)] rounded-lg"
                          aria-label="Editar movimiento"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicate(txn)}
                          className="p-1.5 hover:text-[var(--text-primary)] rounded-lg"
                          aria-label="Duplicar movimiento"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(txn)}
                          className="p-1.5 hover:text-[var(--expense-color)] rounded-lg"
                          aria-label="Eliminar movimiento"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Pagination Summary */}
            <footer className="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                Mostrando {Math.min(visibleCount, filtered.length)} de{' '}
                {filtered.length}{' '}
                {filtered.length === 1 ? 'movimiento' : 'movimientos'}
                {periodFooterLabel}
              </span>
              {filtered.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                  className="px-4 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  Cargar más anteriores ({filtered.length - visibleCount} restantes)
                </button>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
};
