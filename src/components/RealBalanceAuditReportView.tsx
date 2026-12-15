import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Filter,
  Landmark,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { AppDataSchema, CurrencyCode, Transaction } from '../types/finance';
import {
  esTransaccionCompletada,
  obtenerFechaEfectivaContableTransaccion,
  ResumenBilleteraItem,
} from '../utils/calculations';
import { formatearMonto } from '../services/bcvApi';

interface AuditPrefs {
  selectedWalletIds: string[];
  excludedIds: string[];
  markedAsExchangeIds: string[];
  unmarkedExchangeIds: string[];
  autoDetectExchanges: boolean;
  includeBankFeesInExpenses: boolean;
}

const AUDIT_PREFS_STORAGE_KEY = 'mis_finanzas_audit_report_prefs_v1';

const DEFAULT_PREFS: AuditPrefs = {
  selectedWalletIds: [],
  excludedIds: [],
  markedAsExchangeIds: [],
  unmarkedExchangeIds: [],
  autoDetectExchanges: true,
  includeBankFeesInExpenses: true,
};

function loadAuditPrefs(): AuditPrefs {
  try {
    const raw = localStorage.getItem(AUDIT_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      selectedWalletIds: Array.isArray(parsed.selectedWalletIds)
        ? parsed.selectedWalletIds
        : [],
      excludedIds: Array.isArray(parsed.excludedIds) ? parsed.excludedIds : [],
      markedAsExchangeIds: Array.isArray(parsed.markedAsExchangeIds)
        ? parsed.markedAsExchangeIds
        : [],
      unmarkedExchangeIds: Array.isArray(parsed.unmarkedExchangeIds)
        ? parsed.unmarkedExchangeIds
        : [],
      autoDetectExchanges:
        typeof parsed.autoDetectExchanges === 'boolean'
          ? parsed.autoDetectExchanges
          : true,
      includeBankFeesInExpenses:
        typeof parsed.includeBankFeesInExpenses === 'boolean'
          ? parsed.includeBankFeesInExpenses
          : true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

type AuditClassification =
  | 'real_income'
  | 'real_expense'
  | 'exchange_out'
  | 'exchange_in'
  | 'transfer_internal';

type LedgerFilterKind =
  | 'all'
  | 'real_only'
  | 'real_income'
  | 'real_expense'
  | 'exchanges'
  | 'excluded';

interface AuditLedgerRow {
  id: string;
  sourceKind: 'transaction' | 'wallet_transfer';
  date: string;
  description: string;
  subtitle: string;
  walletId: string;
  walletName: string;
  secondaryWalletId?: string;
  secondaryWalletName?: string;
  categoryName: string;
  currency: CurrencyCode;
  nominalAmount: number;
  amountUsd: number;
  vesEquiv: number;
  direction: 'in' | 'out';
  classification: AuditClassification;
  autoDetectedExchange: boolean;
  autoExchangeReason?: string;
  manuallyMarkedExchange: boolean;
  isExcluded: boolean;
  isBankFee: boolean;
  rawTxn?: Transaction;
}

interface RealBalanceAuditReportViewProps {
  appData: AppDataSchema;
  resumenBilleteras: ResumenBilleteraItem[];
  effectiveRate: number;
  dateRangeStart: string;
  setDateRangeStart: (v: string) => void;
  dateRangeEnd: string;
  setDateRangeEnd: (v: string) => void;
  locale: 'es-VE' | 'en-US';
}

export const RealBalanceAuditReportView: React.FC<
  RealBalanceAuditReportViewProps
> = ({
  appData,
  resumenBilleteras,
  effectiveRate,
  dateRangeStart,
  setDateRangeStart,
  dateRangeEnd,
  setDateRangeEnd,
  locale,
}) => {
  const [prefs, setPrefs] = useState<AuditPrefs>(() => loadAuditPrefs());
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<LedgerFilterKind>('all');
  const [showAllWalletBalances, setShowAllWalletBalances] = useState(true);
  const walletDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(AUDIT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota error
    }
  }, [prefs]);

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (
        walletDropdownRef.current &&
        !walletDropdownRef.current.contains(ev.target as Node)
      ) {
        setWalletDropdownOpen(false);
      }
    };
    if (walletDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [walletDropdownOpen]);

  const activeRate = effectiveRate > 0 ? effectiveRate : 1;
  const wallets = appData.wallets || [];
  const walletMap = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );
  const categoryMap = useMemo(
    () => new Map((appData.categories || []).map((c) => [c.id, c])),
    [appData.categories]
  );

  // Clean selectedWalletIds against existing wallets
  const validSelectedWalletIds = useMemo(() => {
    const existingIds = new Set(wallets.map((w) => w.id));
    return prefs.selectedWalletIds.filter((id) => existingIds.has(id));
  }, [prefs.selectedWalletIds, wallets]);

  // When empty -> all own wallets by default? Let's make empty mean ALL wallets,
  // matching the multi-wallet filter in Movimientos, while providing 1-click "Solo propias".
  const selectedWalletSet = useMemo(() => {
    if (validSelectedWalletIds.length === 0) {
      return new Set(wallets.map((w) => w.id));
    }
    return new Set(validSelectedWalletIds);
  }, [validSelectedWalletIds, wallets]);

  const excludedSet = useMemo(
    () => new Set(prefs.excludedIds),
    [prefs.excludedIds]
  );
  const markedExchangeSet = useMemo(
    () => new Set(prefs.markedAsExchangeIds),
    [prefs.markedAsExchangeIds]
  );
  const unmarkedExchangeSet = useMemo(
    () => new Set(prefs.unmarkedExchangeIds),
    [prefs.unmarkedExchangeIds]
  );

  // Map P2P operation metadata to transaction IDs
  const p2pTxnInfoMap = useMemo(() => {
    const map = new Map<
      string,
      { label: string; contact: string; rateDesc?: string }
    >();
    for (const op of appData.p2pOperations || []) {
      const label =
        op.operationType === 'loan'
          ? 'Préstamo P2P (Neutro)'
          : 'Cambio de moneda P2P';
      if (op.outflowTransactionId) {
        map.set(op.outflowTransactionId, {
          label,
          contact: op.contactName,
          rateDesc: op.rateDescription,
        });
      }
      if (op.inflowTransactionId) {
        map.set(op.inflowTransactionId, {
          label,
          contact: op.contactName,
          rateDesc: op.rateDescription,
        });
      }
    }
    return map;
  }, [appData.p2pOperations]);

  const toggleWalletSelection = (walletId: string) => {
    setPrefs((prev) => {
      const current = prev.selectedWalletIds.filter((id) => walletMap.has(id));
      const exists = current.includes(walletId);
      const next = exists
        ? current.filter((id) => id !== walletId)
        : [...current, walletId];
      return { ...prev, selectedWalletIds: next };
    });
  };

  const toggleExcludeRow = (rowId: string) => {
    setPrefs((prev) => {
      const exists = prev.excludedIds.includes(rowId);
      return {
        ...prev,
        excludedIds: exists
          ? prev.excludedIds.filter((id) => id !== rowId)
          : [...prev.excludedIds, rowId],
      };
    });
  };

  const toggleMarkAsExchange = (row: AuditLedgerRow) => {
    if (row.sourceKind !== 'transaction') return;
    setPrefs((prev) => {
      if (row.autoDetectedExchange) {
        const isUnmarked = prev.unmarkedExchangeIds.includes(row.id);
        return {
          ...prev,
          unmarkedExchangeIds: isUnmarked
            ? prev.unmarkedExchangeIds.filter((id) => id !== row.id)
            : [...prev.unmarkedExchangeIds, row.id],
        };
      }
      const isMarked = prev.markedAsExchangeIds.includes(row.id);
      return {
        ...prev,
        markedAsExchangeIds: isMarked
          ? prev.markedAsExchangeIds.filter((id) => id !== row.id)
          : [...prev.markedAsExchangeIds, row.id],
      };
    });
  };

  // Selected wallet summaries (actual real balances)
  const selectedWalletSummaries = useMemo(() => {
    return resumenBilleteras.filter((item) =>
      selectedWalletSet.has(item.wallet.id)
    );
  }, [resumenBilleteras, selectedWalletSet]);

  const selectedBalancesSummary = useMemo(() => {
    let totalRealUsd = 0;
    let totalRealVesEquiv = 0;
    let ownUsd = 0;
    let ownVesNominal = 0;
    let initialTotalUsd = 0;

    for (const item of selectedWalletSummaries) {
      const isThirdParty =
        Boolean(item.wallet.isThirdPartyExpenseAccount) ||
        Boolean(item.wallet.isPassThroughAccount);
      const isVes = item.wallet.currency === 'VES';

      if (!isThirdParty) {
        totalRealUsd += item.saldoActualUsd;
        totalRealVesEquiv += item.saldoActualVes;
        if (isVes) {
          ownVesNominal += item.saldoActualVes;
        } else {
          ownUsd += item.saldoActualUsd;
        }
        initialTotalUsd += isVes
          ? activeRate > 0
            ? item.initialBalanceNominal / activeRate
            : 0
          : item.initialBalanceNominal;
      }
    }

    return {
      totalRealUsd,
      totalRealVesEquiv,
      ownUsd,
      ownVesNominal,
      initialTotalUsd,
    };
  }, [selectedWalletSummaries, activeRate]);

  // Build full unified audit ledger for selected wallets & date range
  const ledgerRows = useMemo<AuditLedgerRow[]>(() => {
    const rows: AuditLedgerRow[] = [];

    // 1. Transactions touching selected wallets
    for (const txn of appData.transactions) {
      if (txn.alreadyPaidExternally) continue;
      if (!esTransaccionCompletada(txn)) continue;

      const belongsToSelected =
        txn.walletId && selectedWalletSet.has(txn.walletId);
      if (!belongsToSelected) continue;

      const effectiveDate = obtenerFechaEfectivaContableTransaccion(
        txn,
        appData
      );
      if (dateRangeStart && effectiveDate < dateRangeStart) continue;
      if (dateRangeEnd && effectiveDate > dateRangeEnd) continue;

      const wallet = txn.walletId ? walletMap.get(txn.walletId) : undefined;
      const cat = categoryMap.get(txn.categoryId);

      // Compute both USD at effective rate / original USD and VES
      const isVes = txn.currency === 'VES';
      const txnRate =
        txn.exchangeRate && txn.exchangeRate > 0 ? txn.exchangeRate : activeRate;
      const vesEquiv = isVes
        ? txn.amount
        : Number((txn.amountUsd * txnRate).toFixed(2));
      // For VES transactions, use both original USD equivalent recorded and active rate awareness:
      // Actually in the app transactions store `amountUsd`. Keeping `txn.amountUsd` aligns with transaction history,
      // while VES balance uses activeRate.
      const amountUsd = Number.isFinite(txn.amountUsd) ? txn.amountUsd : 0;

      // Detect auto exchange / pass-through / internal non-operational flows
      const p2pInfo = p2pTxnInfoMap.get(txn.id);
      const isLegacyP2p =
        txn.paymentMethod === 'P2P Exchange' ||
        txn.id.startsWith('txn-out-p2p') ||
        txn.id.startsWith('txn-in-p2p') ||
        txn.description.startsWith('[Cambio P2P');
      const isPassThrough = Boolean(txn.isPassThroughThirdParty);
      const isAllowance = Boolean(txn.isThirdPartyAllowance);
      const isBankFee = Boolean(txn.parentTransactionId);

      let autoDetectedExchange = false;
      let autoExchangeReason: string | undefined;

      if (p2pInfo) {
        autoDetectedExchange = true;
        autoExchangeReason = p2pInfo.rateDesc
          ? `${p2pInfo.label} · ${p2pInfo.contact} (${p2pInfo.rateDesc})`
          : `${p2pInfo.label} · ${p2pInfo.contact}`;
      } else if (isLegacyP2p) {
        autoDetectedExchange = true;
        autoExchangeReason = 'Operación Cambio P2P';
      } else if (isPassThrough) {
        autoDetectedExchange = true;
        autoExchangeReason = 'Traspaso cuenta puente / tercero';
      }

      const manuallyMarkedExchange = markedExchangeSet.has(txn.id);
      const manuallyUnmarked = unmarkedExchangeSet.has(txn.id);

      const treatAsExchange =
        manuallyMarkedExchange ||
        (prefs.autoDetectExchanges &&
          autoDetectedExchange &&
          !manuallyUnmarked);

      let classification: AuditClassification;
      if (treatAsExchange) {
        classification = txn.type === 'income' ? 'exchange_in' : 'exchange_out';
      } else {
        classification =
          txn.type === 'income' ? 'real_income' : 'real_expense';
      }

      const subtitleParts: string[] = [];
      if (isBankFee) subtitleParts.push('Comisión bancaria');
      if (isAllowance) subtitleParts.push('Asignación tercero/familiar');
      if (txn.paymentMethod && txn.paymentMethod !== 'P2P Exchange') {
        subtitleParts.push(txn.paymentMethod);
      }
      if (txn.source) subtitleParts.push(txn.source);
      if (autoExchangeReason && treatAsExchange) {
        subtitleParts.push(autoExchangeReason);
      } else if (manuallyMarkedExchange) {
        subtitleParts.push('Marcado manual como cambio/traspaso');
      }

      rows.push({
        id: txn.id,
        sourceKind: 'transaction',
        date: effectiveDate,
        description: txn.description,
        subtitle: subtitleParts.join(' · '),
        walletId: txn.walletId || '',
        walletName: wallet?.name || 'Sin billetera',
        categoryName: cat?.name || 'Sin categoría',
        currency: txn.currency,
        nominalAmount: txn.amount,
        amountUsd,
        vesEquiv,
        direction: txn.type === 'income' ? 'in' : 'out',
        classification,
        autoDetectedExchange,
        autoExchangeReason,
        manuallyMarkedExchange,
        isExcluded: excludedSet.has(txn.id),
        isBankFee,
        rawTxn: txn,
      });
    }

    // 2. WalletTransfers (Conversor P2P / Traspasos entre billeteras)
    for (const tr of appData.walletTransfers || []) {
      const trDate = (tr.date || '').slice(0, 10);
      if (dateRangeStart && trDate < dateRangeStart) continue;
      if (dateRangeEnd && trDate > dateRangeEnd) continue;

      const srcSelected = selectedWalletSet.has(tr.sourceWalletId);
      const dstSelected = selectedWalletSet.has(tr.destinationWalletId);
      if (!srcSelected && !dstSelected) continue;

      const srcWallet = walletMap.get(tr.sourceWalletId);
      const dstWallet = walletMap.get(tr.destinationWalletId);
      const rateUsed = tr.exchangeRate > 0 ? tr.exchangeRate : activeRate;

      const srcIsVes = (srcWallet?.currency || tr.sourceCurrency) === 'VES';
      const dstIsVes =
        (dstWallet?.currency || tr.destinationCurrency) === 'VES';
      const effectiveUsdRate =
        srcIsVes && dstIsVes && rateUsed <= 1.05 ? activeRate : rateUsed;

      // Create leg rows for the selected wallet(s) so the user sees both sides clearly
      if (srcSelected) {
        const rowId = `wt-out-${tr.id}`;
        const outUsd = srcIsVes
          ? effectiveUsdRate > 0
            ? tr.amountOut / effectiveUsdRate
            : 0
          : tr.amountOut;
        const outVes = srcIsVes
          ? tr.amountOut
          : !srcIsVes && !dstIsVes && rateUsed <= 1.05
            ? tr.amountOut * activeRate
            : tr.amountOut * rateUsed;

        rows.push({
          id: rowId,
          sourceKind: 'wallet_transfer',
          date: trDate,
          description: `Traspaso a ${dstWallet?.name || 'otra cuenta'}`,
          subtitle: `Conversor / Traspaso entre cuentas · Recibido: ${formatearMonto(
            tr.amountIn,
            dstWallet?.currency || tr.destinationCurrency,
            locale
          )}`,
          walletId: tr.sourceWalletId,
          walletName: srcWallet?.name || 'Origen',
          secondaryWalletId: tr.destinationWalletId,
          secondaryWalletName: dstWallet?.name || 'Destino',
          categoryName: 'Cambio / Traspaso',
          currency: srcWallet?.currency || tr.sourceCurrency,
          nominalAmount: tr.amountOut,
          amountUsd: outUsd,
          vesEquiv: outVes,
          direction: 'out',
          classification:
            srcSelected && dstSelected && !srcIsVes && !dstIsVes
              ? 'transfer_internal'
              : 'exchange_out',
          autoDetectedExchange: true,
          autoExchangeReason: 'Transferencia entre billeteras',
          manuallyMarkedExchange: false,
          isExcluded: excludedSet.has(rowId),
          isBankFee: false,
        });
      }

      if (dstSelected) {
        const rowId = `wt-in-${tr.id}`;
        const inUsd = dstIsVes
          ? effectiveUsdRate > 0
            ? tr.amountIn / effectiveUsdRate
            : 0
          : tr.amountIn;
        const inVes = dstIsVes
          ? tr.amountIn
          : !srcIsVes && !dstIsVes && rateUsed <= 1.05
            ? tr.amountIn * activeRate
            : tr.amountIn * rateUsed;

        rows.push({
          id: rowId,
          sourceKind: 'wallet_transfer',
          date: trDate,
          description: `Recibido desde ${srcWallet?.name || 'otra cuenta'}`,
          subtitle: `Conversor / Traspaso entre cuentas · Enviado: ${formatearMonto(
            tr.amountOut,
            srcWallet?.currency || tr.sourceCurrency,
            locale
          )}`,
          walletId: tr.destinationWalletId,
          walletName: dstWallet?.name || 'Destino',
          secondaryWalletId: tr.sourceWalletId,
          secondaryWalletName: srcWallet?.name || 'Origen',
          categoryName: 'Cambio / Traspaso',
          currency: dstWallet?.currency || tr.destinationCurrency,
          nominalAmount: tr.amountIn,
          amountUsd: inUsd,
          vesEquiv: inVes,
          direction: 'in',
          classification:
            srcSelected && dstSelected && !srcIsVes && !dstIsVes
              ? 'transfer_internal'
              : 'exchange_in',
          autoDetectedExchange: true,
          autoExchangeReason: 'Transferencia entre billeteras',
          manuallyMarkedExchange: false,
          isExcluded: excludedSet.has(rowId),
          isBankFee: false,
        });
      }
    }

    return rows.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return a.id.localeCompare(b.id);
    });
  }, [
    appData,
    selectedWalletSet,
    dateRangeStart,
    dateRangeEnd,
    walletMap,
    categoryMap,
    activeRate,
    p2pTxnInfoMap,
    markedExchangeSet,
    unmarkedExchangeSet,
    prefs.autoDetectExchanges,
    excludedSet,
    locale,
  ]);

  // Aggregate real audit metrics (respecting exclusions & fee preference)
  const auditMetrics = useMemo(() => {
    let realIncomesUsd = 0;
    let realIncomesCount = 0;
    let realExpensesUsd = 0;
    let realExpensesCount = 0;
    let bankFeesUsd = 0;
    let bankFeesCount = 0;
    let exchangesOutUsd = 0;
    let exchangesInUsd = 0;
    let exchangesCount = 0;
    let excludedCount = 0;
    let excludedIncomesUsd = 0;
    let excludedExpensesUsd = 0;

    // Also compute exact active-rate equivalent for selected wallets for transparent reconciliation
    for (const row of ledgerRows) {
      if (row.isExcluded) {
        excludedCount += 1;
        if (row.direction === 'in') excludedIncomesUsd += row.amountUsd;
        else excludedExpensesUsd += row.amountUsd;
        continue;
      }

      if (row.isBankFee && !prefs.includeBankFeesInExpenses) {
        bankFeesUsd += row.amountUsd;
        bankFeesCount += 1;
        continue;
      }

      if (row.classification === 'real_income') {
        realIncomesUsd += row.amountUsd;
        realIncomesCount += 1;
      } else if (row.classification === 'real_expense') {
        realExpensesUsd += row.amountUsd;
        realExpensesCount += 1;
        if (row.isBankFee) {
          bankFeesUsd += row.amountUsd;
          bankFeesCount += 1;
        }
      } else {
        exchangesCount += 1;
        if (row.direction === 'out') {
          exchangesOutUsd += row.amountUsd;
        } else {
          exchangesInUsd += row.amountUsd;
        }
      }
    }

    const netRealFlowUsd = realIncomesUsd - realExpensesUsd;
    const exchangeDifferentialUsd = exchangesInUsd - exchangesOutUsd;
    const totalNetFlowWithExchangesUsd =
      netRealFlowUsd + exchangeDifferentialUsd;

    return {
      realIncomesUsd,
      realIncomesCount,
      realExpensesUsd,
      realExpensesCount,
      bankFeesUsd,
      bankFeesCount,
      exchangesOutUsd,
      exchangesInUsd,
      exchangesCount,
      exchangeDifferentialUsd,
      netRealFlowUsd,
      totalNetFlowWithExchangesUsd,
      excludedCount,
      excludedIncomesUsd,
      excludedExpensesUsd,
    };
  }, [ledgerRows, prefs.includeBankFeesInExpenses]);

  // Visible filtered ledger rows
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerRows.filter((row) => {
      if (kindFilter === 'excluded') {
        if (!row.isExcluded) return false;
      } else if (kindFilter === 'real_only') {
        if (
          row.isExcluded ||
          (row.classification !== 'real_income' &&
            row.classification !== 'real_expense')
        ) {
          return false;
        }
      } else if (kindFilter === 'real_income') {
        if (row.isExcluded || row.classification !== 'real_income')
          return false;
      } else if (kindFilter === 'real_expense') {
        if (row.isExcluded || row.classification !== 'real_expense')
          return false;
      } else if (kindFilter === 'exchanges') {
        if (
          row.isExcluded ||
          row.classification === 'real_income' ||
          row.classification === 'real_expense'
        ) {
          return false;
        }
      }

      if (q) {
        const hay =
          `${row.description} ${row.subtitle} ${row.walletName} ${row.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ledgerRows, kindFilter, searchQuery]);

  // Calculate savings movements for selected wallets inside range for the reconciliation card
  const savingsNetSelectedUsd = useMemo(() => {
    let net = 0;
    for (const sav of appData.savings || []) {
      if (sav.walletId && !selectedWalletSet.has(sav.walletId)) continue;
      if (!sav.walletId && validSelectedWalletIds.length > 0) continue;
      const d = (sav.date || '').slice(0, 10);
      if (dateRangeStart && d < dateRangeStart) continue;
      if (dateRangeEnd && d > dateRangeEnd) continue;
      if (sav.type === 'deposit') net -= sav.amountUsd;
      else if (sav.type === 'withdrawal') net += sav.amountUsd;
    }
    for (const mov of appData.romanceFund?.movements || []) {
      if (mov.walletId && !selectedWalletSet.has(mov.walletId)) continue;
      if (!mov.walletId && validSelectedWalletIds.length > 0) continue;
      const d = (mov.date || '').slice(0, 10);
      if (dateRangeStart && d < dateRangeStart) continue;
      if (dateRangeEnd && d > dateRangeEnd) continue;
      if (mov.type === 'allocate') net -= mov.amountUsd;
      else if (mov.type === 'spend' || mov.type === 'return') net += mov.amountUsd;
    }
    return net;
  }, [
    appData.savings,
    appData.romanceFund,
    selectedWalletSet,
    validSelectedWalletIds.length,
    dateRangeStart,
    dateRangeEnd,
  ]);

  const hasDateRange = Boolean(dateRangeStart || dateRangeEnd);

  return (
    <div className="space-y-6">
      {/* Barra de filtros multi-cuenta, fechas y opciones de cálculo */}
      <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Scale className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
              <span>Auditoría de Saldos Reales y Flujo Neto</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Combina cuentas específicas, separa cambios de moneda (ej. venta de
              USD a Bs) y excluye movimientos puntuales del cálculo sin alterar
              tu historial.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {auditMetrics.excludedCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setPrefs((prev) => ({ ...prev, excludedIds: [] }))
                }
                className="px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg hover:bg-amber-500/20 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  Restaurar excluidos ({auditMetrics.excludedCount})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDateRangeStart('');
                setDateRangeEnd('');
                setSearchQuery('');
                setKindFilter('all');
              }}
              className="px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Limpiar filtros
            </button>
          </div>
        </div>

        {/* Controles principales */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          {/* Selector Multi-Billetera */}
          <div className="relative" ref={walletDropdownRef}>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Cuentas / Billeteras a auditar
            </label>
            <button
              type="button"
              onClick={() => setWalletDropdownOpen((prev) => !prev)}
              className={`w-full px-3 py-2 text-xs border rounded-xl flex items-center justify-between gap-2 transition-colors ${
                validSelectedWalletIds.length > 0
                  ? 'bg-[var(--pink-light)]/50 border-[var(--pink-primary)] text-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-input)] text-[var(--text-primary)]'
              }`}
            >
              <span className="truncate flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                <span className="truncate">
                  {validSelectedWalletIds.length === 0
                    ? `Todas las cuentas (${wallets.length})`
                    : validSelectedWalletIds.length === 1
                      ? walletMap.get(validSelectedWalletIds[0])?.name ||
                        '1 cuenta'
                      : `${validSelectedWalletIds.length} cuentas seleccionadas`}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 transition-transform ${
                  walletDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {walletDropdownOpen && (
              <div className="absolute left-0 right-0 sm:right-auto sm:w-80 mt-1.5 z-40 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-xl shadow-xl overflow-hidden">
                <div className="p-2.5 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Cuentas ({selectedWalletSet.size}/{wallets.length})
                    </span>
                    {validSelectedWalletIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPrefs((prev) => ({
                            ...prev,
                            selectedWalletIds: [],
                          }))
                        }
                        className="text-[var(--pink-primary)] hover:underline font-medium"
                      >
                        Ver todas
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPrefs((prev) => ({
                          ...prev,
                          selectedWalletIds: [],
                        }))
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        validSelectedWalletIds.length === 0
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Todas
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPrefs((prev) => ({
                          ...prev,
                          selectedWalletIds: wallets
                            .filter(
                              (w) =>
                                !w.isThirdPartyExpenseAccount &&
                                !w.isPassThroughAccount
                            )
                            .map((w) => w.id),
                        }))
                      }
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                    >
                      Solo propias
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPrefs((prev) => ({
                          ...prev,
                          selectedWalletIds: wallets.map((w) => w.id),
                        }))
                      }
                      className="px-2 py-1 rounded-md text-[11px] font-medium bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap"
                    >
                      Marcar todas
                    </button>
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto divide-y divide-[var(--border-hairline)] p-1">
                  {resumenBilleteras.map((item) => {
                    const w = item.wallet;
                    const isChecked =
                      validSelectedWalletIds.length === 0
                        ? false
                        : validSelectedWalletIds.includes(w.id);
                    const isThirdParty =
                      Boolean(w.isThirdPartyExpenseAccount) ||
                      Boolean(w.isPassThroughAccount);
                    const displayBal =
                      w.currency === 'VES'
                        ? formatearMonto(item.saldoActualVes, 'VES', locale)
                        : formatearMonto(
                            item.saldoActualUsd,
                            w.currency,
                            locale
                          );
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWalletSelection(w.id)}
                        className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                          isChecked
                            ? 'bg-[var(--pink-light)]/40 text-[var(--text-primary)] font-medium'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                              isChecked
                                ? 'bg-[var(--pink-primary)] border-[var(--pink-primary)] text-white'
                                : 'border-[var(--border-input)] bg-[var(--surface)]'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="truncate">
                            {w.name}
                            {isThirdParty ? ' · Tercero' : ''}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono-tabular shrink-0 text-[var(--text-primary)]">
                          {displayBal}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Desde fecha
            </label>
            <input
              type="date"
              value={dateRangeStart}
              onChange={(e) => setDateRangeStart(e.target.value)}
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
              onChange={(e) => setDateRangeEnd(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-mono-tabular"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
              Buscar movimiento
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Descripción, cuenta o categoría..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
          </div>
        </div>

        {/* Toggles inteligentes de contabilidad */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 border-t border-[var(--border-hairline)] text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={prefs.autoDetectExchanges}
              onChange={(e) =>
                setPrefs((prev) => ({
                  ...prev,
                  autoDetectExchanges: e.target.checked,
                }))
              }
              className="rounded border-[var(--border-input)] accent-[var(--pink-primary)]"
            />
            <span>
              Separar automáticamente cambios de moneda (P2P / Traspasos) de
              ingresos y gastos reales
            </span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={prefs.includeBankFeesInExpenses}
              onChange={(e) =>
                setPrefs((prev) => ({
                  ...prev,
                  includeBankFeesInExpenses: e.target.checked,
                }))
              }
              className="rounded border-[var(--border-input)] accent-[var(--pink-primary)]"
            />
            <span>Incluir comisiones bancarias en Gastos Reales</span>
          </label>
        </div>
      </div>

      {/* Franja unificada de 4 KPIs con divisores 1px hairline */}
      <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)] overflow-hidden">
        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            Saldo Real Actual (Cuentas seleccionadas)
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
            {formatearMonto(
              selectedBalancesSummary.totalRealUsd,
              'USD',
              locale
            )}
          </div>
          <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] mt-1">
            ≈{' '}
            {formatearMonto(
              selectedBalancesSummary.totalRealVesEquiv,
              'VES',
              locale
            )}{' '}
            · {selectedWalletSummaries.length}{' '}
            {selectedWalletSummaries.length === 1 ? 'cuenta' : 'cuentas'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            Ingresos Reales Netos
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--income-color)] mt-1">
            +{formatearMonto(auditMetrics.realIncomesUsd, 'USD', locale)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-1 font-mono-tabular">
            {auditMetrics.realIncomesCount} movs · Sin P2P ni cambios
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            Gastos Reales Netos
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--expense-color)] mt-1">
            -{formatearMonto(auditMetrics.realExpensesUsd, 'USD', locale)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-1 font-mono-tabular">
            {auditMetrics.realExpensesCount} movs
            {!prefs.includeBankFeesInExpenses &&
            auditMetrics.bankFeesCount > 0
              ? ` · ${formatearMonto(auditMetrics.bankFeesUsd, 'USD', locale)} comisiones aparte`
              : ''}
          </div>
        </div>

        <div className="p-5">
          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
            Flujo Neto Operativo Real
          </div>
          <div
            className={`text-xl font-bold font-mono-tabular mt-1 ${
              auditMetrics.netRealFlowUsd >= 0
                ? 'text-[var(--income-color)]'
                : 'text-[var(--expense-color)]'
            }`}
          >
            {auditMetrics.netRealFlowUsd >= 0 ? '+' : ''}
            {formatearMonto(auditMetrics.netRealFlowUsd, 'USD', locale)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-1 font-mono-tabular">
            Cambios/Traspasos ({auditMetrics.exchangesCount}):{' '}
            {auditMetrics.exchangeDifferentialUsd >= 0 ? '+' : ''}
            {formatearMonto(
              auditMetrics.exchangeDifferentialUsd,
              'USD',
              locale
            )}
          </div>
        </div>
      </div>

      {/* Desglose paralelo: Saldos Reales por Billetera + Cuadre Contable */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Desglose de saldos por cada cuenta seleccionada */}
        <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 bg-[var(--surface-subtle)]">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Saldo real por cuenta seleccionada
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Efectivo y bancos activos en el filtro actual
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllWalletBalances((prev) => !prev)}
              className="text-xs font-medium text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0"
            >
              {showAllWalletBalances ? 'Ocultar detalle' : 'Ver cuentas'}
            </button>
          </div>

          {showAllWalletBalances && (
            <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
              {selectedWalletSummaries.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                  No hay cuentas seleccionadas.
                </div>
              ) : (
                selectedWalletSummaries.map((item) => {
                  const isVes = item.wallet.currency === 'VES';
                  const isThirdParty =
                    Boolean(item.wallet.isThirdPartyExpenseAccount) ||
                    Boolean(item.wallet.isPassThroughAccount);
                  return (
                    <div
                      key={item.wallet.id}
                      className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-[var(--surface-subtle)]/60"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)] truncate">
                          {item.wallet.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {item.wallet.currency}
                          {item.wallet.banco ? ` · ${item.wallet.banco}` : ''}
                          {isThirdParty
                            ? ' · Cuenta tercero (no suma al patrimonio propio)'
                            : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono-tabular">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {isVes
                            ? formatearMonto(item.saldoActualVes, 'VES', locale)
                            : formatearMonto(
                                item.saldoActualUsd,
                                item.wallet.currency,
                                locale
                              )}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {isVes
                            ? `≈ ${formatearMonto(item.saldoActualUsd, 'USD', locale)}`
                            : `≈ ${formatearMonto(item.saldoActualVes, 'VES', locale)}`}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Cuadre Real de Flujos y Cambios */}
        <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Cuadre real de ingresos, cambios y saldos
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {hasDateRange
                ? 'Flujo neto del rango de fechas filtrado (sin duplicar ventas de divisas)'
                : 'Conciliación completa de entradas, salidas y movimientos neutros'}
            </p>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            <div className="px-5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-[var(--text-secondary)]">
                Saldo inicial cuentas propias seleccionadas
              </span>
              <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                {formatearMonto(
                  selectedBalancesSummary.initialTotalUsd,
                  'USD',
                  locale
                )}
              </span>
            </div>

            <div className="px-5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-[var(--text-secondary)]">
                + Ingresos Reales (Operativos)
              </span>
              <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                +{formatearMonto(auditMetrics.realIncomesUsd, 'USD', locale)}
              </span>
            </div>

            <div className="px-5 py-2.5 flex items-center justify-between gap-4">
              <span className="text-[var(--text-secondary)]">
                − Gastos Reales (Operativos)
              </span>
              <span className="font-mono-tabular font-semibold text-[var(--expense-color)]">
                -{formatearMonto(auditMetrics.realExpensesUsd, 'USD', locale)}
              </span>
            </div>

            <div className="px-5 py-2.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-[var(--text-secondary)]">
                  Cambios de moneda y traspasos (Neutros)
                </span>
                <div className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                  Entradas cambio: +
                  {formatearMonto(auditMetrics.exchangesInUsd, 'USD', locale)} ·
                  Salidas cambio: −
                  {formatearMonto(auditMetrics.exchangesOutUsd, 'USD', locale)}
                </div>
              </div>
              <span
                className={`font-mono-tabular font-medium shrink-0 ${
                  auditMetrics.exchangeDifferentialUsd >= 0
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {auditMetrics.exchangeDifferentialUsd >= 0 ? '+' : ''}
                {formatearMonto(
                  auditMetrics.exchangeDifferentialUsd,
                  'USD',
                  locale
                )}
              </span>
            </div>

            {Math.abs(savingsNetSelectedUsd) > 0.009 && (
              <div className="px-5 py-2.5 flex items-center justify-between gap-4">
                <span className="text-[var(--text-secondary)]">
                  ± Movimientos hacia/desde Ahorro y Reservas
                </span>
                <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                  {savingsNetSelectedUsd >= 0 ? '+' : ''}
                  {formatearMonto(savingsNetSelectedUsd, 'USD', locale)}
                </span>
              </div>
            )}

            {auditMetrics.excludedCount > 0 && (
              <div className="px-5 py-2.5 flex items-center justify-between gap-4 bg-amber-500/5">
                <span className="text-amber-700 dark:text-amber-300">
                  Excluidos manualmente del cálculo ({auditMetrics.excludedCount}{' '}
                  movs)
                </span>
                <span className="font-mono-tabular text-[11px] text-amber-700 dark:text-amber-300">
                  +{formatearMonto(auditMetrics.excludedIncomesUsd, 'USD', locale)}{' '}
                  / −
                  {formatearMonto(auditMetrics.excludedExpensesUsd, 'USD', locale)}
                </span>
              </div>
            )}

            <div className="px-5 py-3 flex items-center justify-between gap-4 bg-[var(--surface-subtle)] font-semibold">
              <span className="text-[var(--text-primary)]">
                Saldo Real Total Actual en Cuentas
              </span>
              <span className="font-mono-tabular text-sm text-[var(--text-primary)]">
                {formatearMonto(
                  selectedBalancesSummary.totalRealUsd,
                  'USD',
                  locale
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de Movimientos Auditables con Exclusión y Etiquetado de Cambio en 1 clic */}
      <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--surface-subtle)]">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[var(--pink-primary)]" />
              <span>Detalle de movimientos del reporte</span>
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Usa <strong>Excluir</strong> para sacar un movimiento del cálculo
              de totales o <strong>Es cambio</strong> si fue una venta/compra de
              divisas para no inflar tus ingresos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `Todos (${ledgerRows.length - auditMetrics.excludedCount})`],
                ['real_income', `Ingresos reales (${auditMetrics.realIncomesCount})`],
                ['real_expense', `Gastos reales (${auditMetrics.realExpensesCount})`],
                ['exchanges', `Cambios / Traspasos (${auditMetrics.exchangesCount})`],
                ['excluded', `Excluidos (${auditMetrics.excludedCount})`],
              ] as [LedgerFilterKind, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setKindFilter(key)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  kindFilter === key
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visibleRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Filter className="w-6 h-6 text-[var(--text-secondary)] mx-auto opacity-60" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              No hay movimientos que coincidan con este filtro
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              Prueba ampliando el rango de fechas, seleccionando más cuentas o
              cambiando la pestaña de clasificación.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 text-[11px] font-medium text-[var(--text-secondary)]">
                  <th className="py-2.5 px-4 whitespace-nowrap">Fecha</th>
                  <th className="py-2.5 px-4">Movimiento y cuenta</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Clasificación</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    Monto origen
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    Equiv. USD
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    Controles de cálculo
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-xs">
                {visibleRows.map((row) => {
                  const isExchange =
                    row.classification === 'exchange_in' ||
                    row.classification === 'exchange_out' ||
                    row.classification === 'transfer_internal';

                  let classLabel = '';
                  let classTone = '';
                  if (row.isExcluded) {
                    classLabel = 'Excluido del reporte';
                    classTone = 'text-amber-600 dark:text-amber-400';
                  } else if (row.classification === 'real_income') {
                    classLabel = 'Ingreso real';
                    classTone = 'text-[var(--income-color)] font-medium';
                  } else if (row.classification === 'real_expense') {
                    classLabel = 'Gasto real';
                    classTone = 'text-[var(--expense-color)] font-medium';
                  } else if (row.classification === 'transfer_internal') {
                    classLabel = 'Traspaso neutro';
                    classTone = 'text-sky-600 dark:text-sky-400 font-medium';
                  } else if (row.classification === 'exchange_in') {
                    classLabel = 'Cambio · Entrada';
                    classTone = 'text-sky-600 dark:text-sky-400 font-medium';
                  } else {
                    classLabel = 'Cambio · Salida';
                    classTone = 'text-sky-600 dark:text-sky-400 font-medium';
                  }

                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors ${
                        row.isExcluded
                          ? 'bg-[var(--surface-subtle)]/40 opacity-55'
                          : isExchange
                            ? 'bg-sky-500/[0.03] hover:bg-sky-500/[0.06]'
                            : 'hover:bg-[var(--surface-subtle)]/60'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono-tabular text-[11px] text-[var(--text-secondary)] whitespace-nowrap align-top">
                        {row.date}
                      </td>

                      <td className="py-2.5 px-4 align-top min-w-[220px]">
                        <div
                          className={`font-medium text-[var(--text-primary)] ${
                            row.isExcluded ? 'line-through' : ''
                          }`}
                        >
                          {row.description}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {row.walletName} · {row.categoryName}
                          {row.subtitle ? ` · ${row.subtitle}` : ''}
                        </div>
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap align-top">
                        <span className={`text-[11px] ${classTone}`}>
                          {classLabel}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right font-mono-tabular whitespace-nowrap align-top text-[var(--text-secondary)]">
                        {row.direction === 'in' ? '+' : '−'}
                        {formatearMonto(
                          row.nominalAmount,
                          row.currency,
                          locale
                        )}
                      </td>

                      <td
                        className={`py-2.5 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap align-top ${
                          row.isExcluded
                            ? 'line-through text-[var(--text-secondary)]'
                            : isExchange
                              ? 'text-sky-600 dark:text-sky-400'
                              : row.direction === 'in'
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--expense-color)]'
                        }`}
                      >
                        {row.direction === 'in' ? '+' : '−'}
                        {formatearMonto(row.amountUsd, 'USD', locale)}
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap align-top">
                        <div className="inline-flex items-center gap-1.5">
                          {row.sourceKind === 'transaction' && (
                            <button
                              type="button"
                              onClick={() => toggleMarkAsExchange(row)}
                              title={
                                isExchange
                                  ? 'Tratar como ingreso o gasto real operativo'
                                  : 'Marcar como cambio de moneda o traspaso para no inflar ingresos/gastos reales'
                              }
                              className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                                isExchange
                                  ? 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300'
                                  : 'bg-[var(--surface)] border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span>{isExchange ? 'Es cambio' : 'Cambio'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleExcludeRow(row.id)}
                            title={
                              row.isExcluded
                                ? 'Volver a incluir este movimiento en los totales del reporte'
                                : 'Excluir este movimiento del cálculo de totales del reporte'
                            }
                            className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                              row.isExcluded
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[var(--surface)] border-[var(--border-input)] text-[var(--text-secondary)] hover:text-amber-600 hover:border-amber-500/40'
                            }`}
                          >
                            {row.isExcluded ? (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Incluir</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Excluir</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
