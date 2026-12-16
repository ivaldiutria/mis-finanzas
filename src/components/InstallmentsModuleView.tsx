import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Landmark,
  Pencil,
  Percent,
  Plus,
  PlusCircle,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  CreditInstallment,
  CreditLineLimit,
  CreditPurchase,
  CurrencyCode,
  ExchangeRateSource,
  InstallmentFrequency,
  MonthlyFinancialSummary,
  RateHistoryEntry,
  Transaction,
  WalletAccount,
} from '../types/finance';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { obtenerFechaLocalIso } from '../utils/calculations';
import { obtenerTasaPorFecha } from '../utils/historicalRatesImporter';
import {
  calcularResumenComprasACuotas,
  crearCompraACuotas,
  eliminarAbonoCuotaCompraEnAppData,
  eliminarCompraCreditoEnAppData,
  generarCronogramaCuotas,
  obtenerEstadoAbonosCuotaCompra,
  PayInstallmentInput,
  registrarPagoCuotaEnAppData,
  revertirPagoCuotaEnAppData,
} from '../utils/installmentsController';
import {
  buildScopedLineStats,
  findMatchingCreditLimit,
  getLimitDisplayName,
  normalizePlatformKey,
} from './CreditLimitPanel';

interface PayInstallmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchase: CreditPurchase | null;
  installment: CreditInstallment | null;
  wallets: WalletAccount[];
  officialRate: number | null;
  defaultManualRate: number | null;
  preferManualByDefault?: boolean;
  rateHistory?: RateHistoryEntry[];
  existingTransactions?: Transaction[];
  locale?: string;
  onConfirmPay: (
    purchaseId: string,
    installmentId: string,
    payment: PayInstallmentInput
  ) => void;
}

/**
 * MODAL DE PAGO O ABONO DE CUOTA:
 * Permite:
 * 1) Pagar la cuota completa (o el saldo restante) o hacer un ABONO PARCIAL.
 * 2) Marcar tanto la cuota completa como el abono parcial como "Ya se pagó antes"
 *    (sin descontar dinero de las billeteras) o debitarlo ahora de una billetera en USD o Bs.
 */
export const PayInstallmentModal: React.FC<PayInstallmentModalProps> = ({
  isOpen,
  onClose,
  purchase,
  installment,
  wallets,
  officialRate,
  defaultManualRate,
  preferManualByDefault = false,
  rateHistory = [],
  existingTransactions = [],
  locale = 'es-VE',
  onConfirmPay,
}) => {
  const activeWallets = useMemo(
    () => wallets.filter((w) => w.active && !w.isThirdPartyExpenseAccount),
    [wallets]
  );

  const [paidDate, setPaidDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [paymentMode, setPaymentMode] = useState<
    '1_cuota' | '2_cuotas' | '3_cuotas' | 'all_cuotas' | 'custom_amount'
  >('1_cuota');
  const [customInputCurrency, setCustomInputCurrency] = useState<'USD' | 'VES'>(
    'USD'
  );
  const [abonoAmountStr, setAbonoAmountStr] = useState<string>('');
  const [walletId, setWalletId] = useState<string>(
    () => activeWallets[0]?.id || 'wallet-usd-digital'
  );
  const [currency, setCurrency] = useState<CurrencyCode>('VES');
  const [rateSource, setRateSource] = useState<ExchangeRateSource>(() =>
    preferManualByDefault && defaultManualRate ? 'manual' : 'bcv'
  );
  const [customRateStr, setCustomRateStr] = useState<string>(() =>
    defaultManualRate ? String(defaultManualRate) : officialRate ? String(officialRate) : ''
  );
  const [matchedDateRate, setMatchedDateRate] = useState<number | null>(null);
  const [dateRateHint, setDateRateHint] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [alreadyPaidExternally, setAlreadyPaidExternally] =
    useState<boolean>(false);
  const [interbankFeeType, setInterbankFeeType] = useState<
    'none' | 'pago_movil' | 'transferencia'
  >('none');
  const [transferFeeMode, setTransferFeeMode] = useState<'fixed_ves' | 'percent'>(
    'fixed_ves'
  );
  const [feeValueStr, setFeeValueStr] = useState<string>('0.3');
  const [manualVesStr, setManualVesStr] = useState<string>('');
  const [isManualVes, setIsManualVes] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const selectedWalletObj = useMemo(
    () => activeWallets.find((w) => w.id === walletId),
    [activeWallets, walletId]
  );

  const handlePaidDateChange = (nextDate: string) => {
    setPaidDate(nextDate);
    const lookup = obtenerTasaPorFecha(
      nextDate,
      rateHistory,
      officialRate || defaultManualRate,
      existingTransactions
    );
    if (lookup.rate && lookup.rate > 0) {
      const rounded = Number(lookup.rate.toFixed(2));
      setMatchedDateRate(rounded);
      setCustomRateStr(String(rounded));
      setDateRateHint(
        lookup.exactMatch || lookup.matchedDate
          ? `${lookup.sourceLabel}: ${rounded.toFixed(2)} Bs/$`
          : null
      );
    } else {
      setMatchedDateRate(null);
      setDateRateHint(null);
    }
  };

  useEffect(() => {
    if (isOpen && installment) {
      setPaidDate(obtenerFechaLocalIso());
      setMatchedDateRate(null);
      setDateRateHint(null);
      setPaymentMode('1_cuota');
      setCustomInputCurrency('USD');
      setAbonoAmountStr('');
      setAlreadyPaidExternally(false);
      setInterbankFeeType('none');
      setManualVesStr('');
      setIsManualVes(false);
      setNotes('');
      setError(null);
      const preferredW =
        activeWallets.find((w) => w.id === purchase?.initialPaymentWalletId) ||
        activeWallets.find((w) => w.currency === 'VES') ||
        activeWallets[0];
      if (preferredW) {
        setWalletId(preferredW.id);
        setCurrency(preferredW.currency);
      }
      if (officialRate && officialRate > 0 && !preferManualByDefault) {
        setRateSource('bcv');
        setCustomRateStr(String(officialRate));
      } else if (defaultManualRate && defaultManualRate > 0) {
        setCustomRateStr(String(defaultManualRate));
      }
    }
  }, [
    isOpen,
    installment?.id,
    purchase?.initialPaymentWalletId,
    activeWallets,
    officialRate,
    defaultManualRate,
    preferManualByDefault,
  ]);

  useEffect(() => {
    if (interbankFeeType === 'pago_movil') {
      const pmPct =
        selectedWalletObj?.comisionPagoMovil != null &&
        selectedWalletObj.comisionPagoMovil > 0
          ? selectedWalletObj.comisionPagoMovil
          : 0.3;
      setFeeValueStr(String(pmPct));
    } else if (interbankFeeType === 'transferencia') {
      const isBonus =
        Boolean(selectedWalletObj?.isBonusCard) ||
        (selectedWalletObj?.banco || '').toLowerCase().includes('todoticket') ||
        (selectedWalletObj?.name || '').toLowerCase().includes('todoticket');
      const mode =
        selectedWalletObj?.comisionTransferenciaTipo ||
        (isBonus ? 'percent' : 'fixed_ves');
      setTransferFeeMode(mode);
      const trVal =
        selectedWalletObj?.comisionTransferencia != null &&
        selectedWalletObj.comisionTransferencia > 0
          ? mode === 'fixed_ves' && selectedWalletObj.comisionTransferencia < 1
            ? 54
            : selectedWalletObj.comisionTransferencia
          : mode === 'percent'
            ? 1.5
            : 54;
      setFeeValueStr(String(trVal));
    }
  }, [interbankFeeType, selectedWalletObj]);

  if (!isOpen || !purchase || !installment) return null;

  const {
    paidUsd: prevPaidUsd,
    remainingUsd,
    hasPartialPayments,
  } = obtenerEstadoAbonosCuotaCompra(installment);

  // Lista ordenada de todas las cuotas pendientes comenzando por la seleccionada
  const orderedPendingInstallments = [
    installment,
    ...purchase.installments
      .filter((i) => i.status !== 'paid' && i.id !== installment.id)
      .sort((a, b) => a.number - b.number),
  ];

  const pendingInstallmentsWithBalances = orderedPendingInstallments
    .map((inst) => ({
      inst,
      state: obtenerEstadoAbonosCuotaCompra(inst),
    }))
    .filter((item) => item.state.remainingUsd > 0.001);

  const pendingCount = pendingInstallmentsWithBalances.length;
  const twoInstallmentsUsd =
    pendingCount >= 2
      ? Math.round(
          (pendingInstallmentsWithBalances[0].state.remainingUsd +
            pendingInstallmentsWithBalances[1].state.remainingUsd) *
            100
        ) / 100
      : remainingUsd;
  const threeInstallmentsUsd =
    pendingCount >= 3
      ? Math.round(
          (pendingInstallmentsWithBalances[0].state.remainingUsd +
            pendingInstallmentsWithBalances[1].state.remainingUsd +
            pendingInstallmentsWithBalances[2].state.remainingUsd) *
            100
        ) / 100
      : twoInstallmentsUsd;
  const totalPurchaseRemainingUsd =
    Math.round(
      pendingInstallmentsWithBalances.reduce(
        (acc, item) => acc + item.state.remainingUsd,
        0
      ) * 100
    ) / 100;

  const activeBcvOrDateRate = matchedDateRate || officialRate;
  const effectiveRate =
    currency === 'USD'
      ? null
      : rateSource === 'bcv' && activeBcvOrDateRate && activeBcvOrDateRate > 0
        ? activeBcvOrDateRate
        : Number(customRateStr.replace(',', '.')) || 0;

  const parsedCustomInput = Number(abonoAmountStr.replace(',', '.'));
  const parsedAbonoUsd =
    customInputCurrency === 'VES' &&
    effectiveRate &&
    effectiveRate > 0 &&
    Number.isFinite(parsedCustomInput)
      ? Math.round((parsedCustomInput / effectiveRate) * 100) / 100
      : parsedCustomInput;

  const effectivePayUsd =
    paymentMode === '1_cuota'
      ? remainingUsd
      : paymentMode === '2_cuotas'
        ? twoInstallmentsUsd
        : paymentMode === '3_cuotas'
          ? threeInstallmentsUsd
          : paymentMode === 'all_cuotas'
            ? totalPurchaseRemainingUsd
            : Number.isFinite(parsedAbonoUsd) && parsedAbonoUsd > 0
              ? Math.min(
                  totalPurchaseRemainingUsd,
                  Math.round(parsedAbonoUsd * 100) / 100
                )
              : 0;

  const remainingAfterThisPayUsd = Math.max(
    0,
    Math.round((totalPurchaseRemainingUsd - effectivePayUsd) * 100) / 100
  );

  // Simulación en tiempo real de cómo se distribuye este pago entre las cuotas pendientes
  const distributionPreview = (() => {
    const rows: {
      number: number;
      dueDate: string;
      allocatedUsd: number;
      completes: boolean;
      leftAfterUsd: number;
    }[] = [];
    let pool = effectivePayUsd;
    for (const item of pendingInstallmentsWithBalances) {
      if (pool <= 0.001) break;
      const slice = Math.round(Math.min(item.state.remainingUsd, pool) * 100) / 100;
      if (slice <= 0) continue;
      const completes = slice >= item.state.remainingUsd - 0.009;
      const effSlice = completes ? item.state.remainingUsd : slice;
      const leftAfter = completes
        ? 0
        : Math.max(
            0,
            Math.round((item.state.remainingUsd - effSlice) * 100) / 100
          );
      rows.push({
        number: item.inst.number,
        dueDate: item.inst.dueDate,
        allocatedUsd: effSlice,
        completes,
        leftAfterUsd: leftAfter,
      });
      pool = Math.max(0, Math.round((pool - effSlice) * 100) / 100);
    }
    return rows;
  })();

  const autoVesPreview =
    currency === 'VES' && effectiveRate && effectiveRate > 0 && effectivePayUsd > 0
      ? Number((effectivePayUsd * effectiveRate).toFixed(2))
      : 0;

  const parsedManualVes = Number(manualVesStr.replace(',', '.'));

  const amountVesPreview =
    currency === 'VES' && !alreadyPaidExternally
      ? paymentMode === 'custom_amount' &&
        customInputCurrency === 'VES' &&
        Number.isFinite(parsedCustomInput) &&
        parsedCustomInput > 0 &&
        parsedAbonoUsd <= totalPurchaseRemainingUsd + 0.05
        ? Number(parsedCustomInput.toFixed(2))
        : isManualVes
          ? Number.isFinite(parsedManualVes) && parsedManualVes > 0
            ? Number(parsedManualVes.toFixed(2))
            : 0
          : autoVesPreview
      : 0;

  const basePaymentNominal =
    currency === 'VES' ? amountVesPreview : effectivePayUsd;

  const parsedFeeInput = Math.max(0, Number(feeValueStr.replace(',', '.')) || 0);
  const rawFeeNominal =
    !alreadyPaidExternally &&
    interbankFeeType !== 'none' &&
    basePaymentNominal > 0
      ? interbankFeeType === 'pago_movil'
        ? (basePaymentNominal * parsedFeeInput) / 100
        : transferFeeMode === 'percent'
          ? (basePaymentNominal * parsedFeeInput) / 100
          : parsedFeeInput
      : 0;

  const calculatedFeeNominal =
    !alreadyPaidExternally &&
    interbankFeeType !== 'none' &&
    basePaymentNominal > 0
      ? currency === 'VES' && interbankFeeType === 'pago_movil'
        ? Number(Math.max(14, rawFeeNominal).toFixed(2))
        : Number(rawFeeNominal.toFixed(2))
      : 0;

  const totalToDebitNominal = Number(
    (basePaymentNominal + calculatedFeeNominal).toFixed(2)
  );

  const handleWalletChange = (newWalletId: string) => {
    setWalletId(newWalletId);
    const selectedW = activeWallets.find((w) => w.id === newWalletId);
    if (selectedW) {
      setCurrency(selectedW.currency);
      if (selectedW.currency === 'USD') {
        setInterbankFeeType('none');
        setCustomInputCurrency('USD');
        setIsManualVes(false);
        setManualVesStr('');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (paymentMode === 'custom_amount') {
      if (!Number.isFinite(parsedAbonoUsd) || parsedAbonoUsd <= 0) {
        setError('Ingresa un monto válido mayor a 0.');
        return;
      }
      if (parsedAbonoUsd > totalPurchaseRemainingUsd + 0.05) {
        setError(
          `El monto no puede superar la deuda total pendiente de esta compra (${formatearMonto(
            totalPurchaseRemainingUsd,
            'USD',
            locale
          )}).`
        );
        return;
      }
    }

    if (!alreadyPaidExternally) {
      if (!walletId) {
        setError('Selecciona una billetera para debitar el pago o abono.');
        return;
      }

      if (currency === 'VES' && (!effectiveRate || effectiveRate <= 0)) {
        setError(
          'Ingresa o actualiza una tasa de cambio válida (Bs/USD) para pagar en Bolívares.'
        );
        return;
      }

      if (
        currency === 'VES' &&
        isManualVes &&
        !(paymentMode === 'custom_amount' && customInputCurrency === 'VES') &&
        (!Number.isFinite(parsedManualVes) || parsedManualVes <= 0)
      ) {
        setError('Ingresa un monto válido en Bolívares mayor a 0.');
        return;
      }
    }

    const isPartialSingle =
      effectivePayUsd < remainingUsd - 0.009;

    onConfirmPay(purchase.id, installment.id, {
      paidDate,
      isPartialPayment: isPartialSingle,
      abonoAmountUsd: effectivePayUsd,
      walletId,
      currency: alreadyPaidExternally ? 'USD' : currency,
      exchangeRate:
        !alreadyPaidExternally && currency === 'VES' ? effectiveRate : null,
      exchangeRateSource:
        !alreadyPaidExternally && currency === 'VES' ? rateSource : 'none',
      nominalAmountOverride:
        !alreadyPaidExternally && currency === 'VES' && amountVesPreview > 0
          ? amountVesPreview
          : undefined,
      interbankFeeType: !alreadyPaidExternally ? interbankFeeType : 'none',
      interbankFeeAmount:
        !alreadyPaidExternally &&
        interbankFeeType !== 'none' &&
        calculatedFeeNominal > 0
          ? calculatedFeeNominal
          : 0,
      notes: notes.trim() || undefined,
      alreadyPaidExternally,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--pink-primary)]/15 text-[var(--pink-primary)] border border-[var(--pink-primary)]/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                Abonar o Pagar Cuota #{installment.number}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {purchase.concept} · {purchase.storeOrPlatform}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-2xl bg-[var(--expense-bg)] text-[var(--expense-color)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Selector rápido estilo Cashea: 1 cuota, 2 cuotas, Todas o Pagar otro monto */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                ¿Qué deseas pagar hoy?
              </span>
              <div className="inline-flex p-0.5 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setAlreadyPaidExternally(false)}
                  className={`py-1 px-2.5 text-[11px] font-bold rounded-lg transition-all ${
                    !alreadyPaidExternally
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Descontar hoy
                </button>
                <button
                  type="button"
                  onClick={() => setAlreadyPaidExternally(true)}
                  className={`py-1 px-2.5 text-[11px] font-bold rounded-lg transition-all ${
                    alreadyPaidExternally
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Ya pagada antes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPaymentMode('1_cuota');
                  setIsManualVes(false);
                  setManualVesStr('');
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  paymentMode === '1_cuota'
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                }`}
              >
                <div className="text-[11px] font-bold">
                  1 Cuota (#{installment.number})
                </div>
                <div className="text-xs font-mono-tabular font-extrabold mt-0.5">
                  {formatearMonto(remainingUsd, 'USD', locale)}
                </div>
              </button>

              {pendingCount >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode('2_cuotas');
                    setIsManualVes(false);
                    setManualVesStr('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    paymentMode === '2_cuotas'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-bold">2 Cuotas</div>
                  <div className="text-xs font-mono-tabular font-extrabold mt-0.5">
                    {formatearMonto(twoInstallmentsUsd, 'USD', locale)}
                  </div>
                </button>
              )}

              {pendingCount > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMode('all_cuotas');
                    setIsManualVes(false);
                    setManualVesStr('');
                  }}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    paymentMode === 'all_cuotas'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-bold">
                    Todas ({pendingCount})
                  </div>
                  <div className="text-xs font-mono-tabular font-extrabold mt-0.5">
                    {formatearMonto(totalPurchaseRemainingUsd, 'USD', locale)}
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPaymentMode('custom_amount');
                  setIsManualVes(false);
                  setManualVesStr('');
                  if (!abonoAmountStr) {
                    setCustomInputCurrency('USD');
                    setAbonoAmountStr(remainingUsd.toFixed(2));
                  }
                }}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  paymentMode === 'custom_amount'
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                }`}
              >
                <div className="text-[11px] font-bold">Otro monto</div>
                <div className="text-[11px] font-medium mt-0.5 opacity-90">
                  Abono o libre
                </div>
              </button>
            </div>
          </div>

          {/* 1. Fecha y Cuenta (Antes del monto para aplicar tasa de la fecha automáticamente) */}
          <div
            className={`grid grid-cols-1 ${
              alreadyPaidExternally ? '' : 'sm:grid-cols-2'
            } gap-3.5`}
          >
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                Fecha de pago *
              </label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => handlePaidDateChange(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
              {dateRateHint && (
                <p className="mt-1 text-[10px] font-semibold text-emerald-500">
                  ✓ {dateRateHint}
                </p>
              )}
            </div>

            {!alreadyPaidExternally && (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                  Cuenta de pago *
                </label>
                <select
                  value={walletId}
                  onChange={(e) => handleWalletChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.banco ? `(${w.banco})` : ''} · {w.currency}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 2. Tarjeta de Monto a Pagar, Moneda, Tasa y Desglose por Cuota */}
          <div className="p-4 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)] block">
                  {paymentMode === 'custom_amount'
                    ? 'Monto personalizado a cancelar'
                    : paymentMode === 'all_cuotas'
                      ? `Liquidación total (${pendingCount} cuotas)`
                      : paymentMode === '2_cuotas'
                        ? 'Pago de 2 cuotas en 1 movimiento'
                        : hasPartialPayments
                          ? 'Saldo pendiente de la cuota'
                          : 'Monto de la cuota'}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Deuda total restante en esta compra:{' '}
                  <strong className="font-mono-tabular text-[var(--text-primary)]">
                    {formatearMonto(totalPurchaseRemainingUsd, 'USD', locale)}
                  </strong>
                </span>
              </div>

              {!alreadyPaidExternally && (
                <div className="inline-flex p-0.5 bg-[var(--surface)] border border-[var(--border-input)] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setCurrency('VES')}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                      currency === 'VES'
                        ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Bolívares (Bs)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrency('USD');
                      setCustomInputCurrency('USD');
                      setInterbankFeeType('none');
                      setIsManualVes(false);
                      setManualVesStr('');
                    }}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                      currency === 'USD'
                        ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    USD ($)
                  </button>
                </div>
              )}
            </div>

            {paymentMode === 'custom_amount' ? (
              <div className="space-y-2">
                {currency === 'VES' && !alreadyPaidExternally && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      Escribir monto en:
                    </span>
                    <div className="inline-flex p-0.5 bg-[var(--surface)] rounded-lg border border-[var(--border-input)]">
                      <button
                        type="button"
                        onClick={() => {
                          if (customInputCurrency !== 'USD') {
                            setCustomInputCurrency('USD');
                            setAbonoAmountStr(effectivePayUsd.toFixed(2));
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          customInputCurrency === 'USD'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Dólares ($)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            customInputCurrency !== 'VES' &&
                            effectiveRate &&
                            effectiveRate > 0
                          ) {
                            setCustomInputCurrency('VES');
                            setAbonoAmountStr(
                              (effectivePayUsd * effectiveRate).toFixed(2)
                            );
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          customInputCurrency === 'VES'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Bolívares (Bs)
                      </button>
                    </div>
                  </div>
                )}

                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-base font-bold font-mono-tabular text-[var(--text-secondary)] select-none">
                    {customInputCurrency === 'VES' ? 'Bs' : '$'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={abonoAmountStr}
                    onChange={(e) => setAbonoAmountStr(e.target.value)}
                    placeholder={
                      customInputCurrency === 'VES' && effectiveRate
                        ? `Ej: ${(remainingUsd * effectiveRate).toFixed(2)}`
                        : `Ej: ${remainingUsd.toFixed(2)}`
                    }
                    className="w-full pl-11 pr-4 py-2.5 text-xl font-mono-tabular font-bold rounded-2xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                {/* Atajos rápidos dentro de Otro monto */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span>
                    Equivale a:{' '}
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {formatearMonto(effectivePayUsd, 'USD', locale)}
                    </strong>
                    {currency === 'VES' && amountVesPreview > 0
                      ? ` (${formatearMonto(amountVesPreview, 'VES', locale)})`
                      : ''}
                  </span>
                  <span>
                    Restará en compra:{' '}
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {formatearMonto(remainingAfterThisPayUsd, 'USD', locale)}
                    </strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-between">
                <span className="text-xl sm:text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
                  {formatearMonto(effectivePayUsd, 'USD', locale)}
                </span>
                {!alreadyPaidExternally && currency === 'VES' && amountVesPreview > 0 && (
                  <span className="text-sm font-bold font-mono-tabular text-[var(--pink-primary)]">
                    ≈ {formatearMonto(amountVesPreview, 'VES', locale)}
                  </span>
                )}
              </div>
            )}

            {/* Desglose de aplicación del pago en las cuotas (1 solo movimiento bancario) */}
            {distributionPreview.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[var(--text-primary)]">
                    Aplicación del pago ({distributionPreview.length}{' '}
                    {distributionPreview.length === 1 ? 'cuota' : 'cuotas'}):
                  </span>
                  {!alreadyPaidExternally && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      1 solo movimiento bancario
                    </span>
                  )}
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                  {distributionPreview.map((row) => (
                    <div
                      key={row.number}
                      className="flex items-center justify-between text-[11px] py-1 px-2 rounded-lg bg-[var(--surface-subtle)]"
                    >
                      <span className="font-medium text-[var(--text-primary)]">
                        Cuota #{row.number}{' '}
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          (Vence {row.dueDate})
                        </span>
                      </span>
                      <div className="flex items-center gap-2 font-mono-tabular">
                        <span className="font-bold text-[var(--text-primary)]">
                          {formatearMonto(row.allocatedUsd, 'USD', locale)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            row.completes
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {row.completes
                            ? 'Queda Pagada'
                            : `Abono (Resta ${formatearMonto(row.leftAfterUsd, 'USD', locale)})`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Barra de Tasa cuando se paga en Bolívares (VES) */}
            {!alreadyPaidExternally && currency === 'VES' && (
              <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span>Tasa ({paidDate}):</span>
                    <div className="inline-flex items-center gap-1 bg-[var(--surface)] p-0.5 rounded-lg border border-[var(--border-input)]">
                      <button
                        type="button"
                        onClick={() => setRateSource('bcv')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          rateSource === 'bcv'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        BCV {activeBcvOrDateRate ? `(${formatearTasa(activeBcvOrDateRate, locale)})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRateSource('manual')}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          rateSource === 'manual'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>

                  <span className="font-mono-tabular font-bold text-[var(--pink-primary)]">
                    {amountVesPreview > 0
                      ? formatearMonto(amountVesPreview, 'VES', locale)
                      : '—'}
                  </span>
                </div>

                {(rateSource === 'manual' || !activeBcvOrDateRate) && (
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      Tasa (Bs/$):
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={customRateStr}
                      onChange={(e) => setCustomRateStr(e.target.value)}
                      placeholder="Ej: 65.50"
                      className="w-full px-2.5 py-1 text-xs font-mono-tabular rounded-lg bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                    />
                  </div>
                )}

                {!(paymentMode === 'custom_amount' && customInputCurrency === 'VES') && (
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Monto exacto a pagar en Bs (editable dígito a dígito):
                      </label>
                      {isManualVes && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsManualVes(false);
                            setManualVesStr('');
                          }}
                          className="text-[10px] font-semibold text-[var(--pink-primary)] hover:underline"
                        >
                          Recalcular automático
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono-tabular text-[var(--text-secondary)] pointer-events-none">
                        Bs
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          isManualVes
                            ? manualVesStr
                            : autoVesPreview > 0
                              ? autoVesPreview.toFixed(2)
                              : ''
                        }
                        onChange={(e) => {
                          setIsManualVes(true);
                          setManualVesStr(e.target.value);
                        }}
                        placeholder="0.00"
                        className={`w-full pl-9 pr-3 py-1.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] ${
                          isManualVes
                            ? 'border-[var(--pink-primary)]'
                            : 'border-[var(--border-input)]'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Selector compacto de Comisión Bancaria */}
          {!alreadyPaidExternally && (
            <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                  <span>¿Aplica comisión bancaria?</span>
                </label>

                <div className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--surface)] rounded-xl border border-[var(--border-input)]">
                  <button
                    type="button"
                    onClick={() => setInterbankFeeType('none')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      interbankFeeType === 'none'
                        ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] shadow-xs font-bold'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Sin comisión
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterbankFeeType('pago_movil')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      interbankFeeType === 'pago_movil'
                        ? 'bg-[var(--pink-primary)] text-white shadow-xs font-bold'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    📲 Pago Móvil
                  </button>
                  <button
                    type="button"
                    onClick={() => setInterbankFeeType('transferencia')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      interbankFeeType === 'transferencia'
                        ? 'bg-[var(--pink-primary)] text-white shadow-xs font-bold'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    🏦 Transferencia
                  </button>
                </div>
              </div>

              {interbankFeeType !== 'none' && (
                <div className="pt-2.5 border-t border-[var(--border-divider)] space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs">
                      <span className="text-[10px] uppercase font-bold text-[var(--text-secondary)] block">
                        Cuenta origen
                      </span>
                      <span className="font-bold text-[var(--text-primary)] truncate block">
                        {selectedWalletObj?.name} {selectedWalletObj?.banco ? `(${selectedWalletObj.banco})` : ''}
                      </span>
                    </div>

                    {interbankFeeType === 'pago_movil' ? (
                      <div>
                        <label className="block text-[10px] font-medium text-[var(--text-secondary)] mb-1">
                          % Comisión Pago Móvil {currency === 'VES' ? '(Mín. 14 Bs)' : ''}
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={feeValueStr}
                            onChange={(e) => setFeeValueStr(e.target.value)}
                            className="w-full px-3 py-1.5 pr-8 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-secondary)]">
                            %
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-medium text-[var(--text-secondary)]">
                            Comisión Transferencia
                          </label>
                          <div className="inline-flex rounded-md bg-[var(--surface)] p-0.5 border border-[var(--border-input)] text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                setTransferFeeMode('fixed_ves');
                                if (Number(feeValueStr) < 5) setFeeValueStr('54');
                              }}
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                transferFeeMode === 'fixed_ves'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              Bs Fijos
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setTransferFeeMode('percent');
                                if (Number(feeValueStr) >= 10) setFeeValueStr('1.5');
                              }}
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                transferFeeMode === 'percent'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              %
                            </button>
                          </div>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={feeValueStr}
                            onChange={(e) => setFeeValueStr(e.target.value)}
                            className="w-full px-3 py-1.5 pr-9 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-secondary)]">
                            {transferFeeMode === 'percent' ? '%' : currency === 'VES' ? 'Bs' : '$'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                    <span className="text-[var(--expense-color)] font-sans font-medium flex items-center gap-1">
                      <Percent className="w-3.5 h-3.5" />
                      Comisión: +{formatearMonto(calculatedFeeNominal, currency, locale)}
                    </span>
                    <span className="font-bold text-[var(--text-primary)]">
                      Total:{' '}
                      <strong className="text-[var(--pink-primary)]">
                        {formatearMonto(totalToDebitNominal, currency, locale)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Nota o referencia (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Pago Móvil ref #8492"
              className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
            />
          </div>

          <div className="sticky bottom-0 bg-[var(--surface)] pt-3 pb-1 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2.5 z-10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] flex items-center gap-1.5 shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {distributionPreview.length > 1
                  ? `Pagar ${distributionPreview.length} Cuotas (${formatearMonto(effectivePayUsd, 'USD', locale)})`
                  : paymentMode === 'custom_amount' &&
                      effectivePayUsd < remainingUsd - 0.009
                    ? `Confirmar Abono (${formatearMonto(effectivePayUsd, 'USD', locale)})`
                    : `Confirmar Pago (${formatearMonto(effectivePayUsd, 'USD', locale)})`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface InstallmentsModuleViewProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  resumenMes: MonthlyFinancialSummary;
  officialRate: number | null;
  locale: string;
  showToast: (
    message: string,
    type?: 'success' | 'error' | 'info'
  ) => void;
  setConfirmDialog: React.Dispatch<
    React.SetStateAction<{
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void;
    } | null>
  >;
  autoOpenTrigger?: number;
}

export const InstallmentsModuleView: React.FC<InstallmentsModuleViewProps> = ({
  appData,
  setAppData,
  resumenMes,
  officialRate,
  locale,
  showToast,
  setConfirmDialog,
  autoOpenTrigger,
}) => {
  const creditPurchases = appData.creditPurchases || [];
  const activeWallets = useMemo(
    () =>
      (appData.wallets || []).filter(
        (w) => w.active && !w.isThirdPartyExpenseAccount
      ),
    [appData.wallets]
  );
  const expenseCategories = useMemo(
    () => appData.categories.filter((c) => c.type === 'expense' && c.active),
    [appData.categories]
  );

  // Estado del modal de nueva compra a cuotas
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);

  // Estado del modal de crear / editar app o línea de cupo
  const [showCreditLineModal, setShowCreditLineModal] = useState<boolean>(false);
  const [editingCreditLineId, setEditingCreditLineId] = useState<string | null>(
    null
  );
  const [linePlatformInput, setLinePlatformInput] = useState<string>('');
  const [lineNameInput, setLineNameInput] = useState<string>('');
  const [lineLimitUsdInput, setLineLimitUsdInput] = useState<string>('');
  const [lineDefaultInstallmentsInput, setLineDefaultInstallmentsInput] =
    useState<string>('');
  const [lineNotesInput, setLineNotesInput] = useState<string>('');

  useEffect(() => {
    if (autoOpenTrigger && autoOpenTrigger > 0) {
      setShowCreateForm(true);
    }
  }, [autoOpenTrigger]);

  const [concept, setConcept] = useState<string>('');
  const [storeOrPlatform, setStoreOrPlatform] = useState<string>('Cashea');
  const [selectedCreditLineId, setSelectedCreditLineId] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>(
    () => expenseCategories[0]?.id || 'cat-exp-shopping'
  );
  const [purchaseDate, setPurchaseDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [totalAmountStr, setTotalAmountStr] = useState<string>('');
  const [initialPctPreset, setInitialPctPreset] = useState<number | 'custom'>(
    40
  );
  const [initialPaymentStr, setInitialPaymentStr] = useState<string>('');
  const [initialNominalManualStr, setInitialNominalManualStr] =
    useState<string>('');
  const [isInitialNominalManual, setIsInitialNominalManual] =
    useState<boolean>(false);
  const [initialWalletId, setInitialWalletId] = useState<string>(
    () => activeWallets[0]?.id || 'wallet-usd-digital'
  );
  const [initialCurrency, setInitialCurrency] = useState<CurrencyCode>('USD');
  const [initialRateSource, setInitialRateSource] =
    useState<ExchangeRateSource>('bcv');
  const [initialCustomRateStr, setInitialCustomRateStr] = useState<string>(() =>
    appData.settings.defaultExchangeRate
      ? String(appData.settings.defaultExchangeRate)
      : officialRate
        ? String(officialRate)
        : ''
  );
  const [purchaseDateMatchedRate, setPurchaseDateMatchedRate] = useState<
    number | null
  >(null);
  const [purchaseDateRateHint, setPurchaseDateRateHint] = useState<
    string | null
  >(null);
  const [frequency, setFrequency] = useState<InstallmentFrequency>('biweekly');
  const [installmentsCount, setInstallmentsCount] = useState<number>(3);
  const [customDatesOverride, setCustomDatesOverride] = useState<
    Record<number, string>
  >({});
  const [customAmountsOverride, setCustomAmountsOverride] = useState<
    Record<number, string>
  >({});
  const [lastEditedQuota, setLastEditedQuota] = useState<{
    number: number;
    valueStr: string;
  } | null>(null);
  const [initialAlreadyPaidExternally, setInitialAlreadyPaidExternally] =
    useState<boolean>(false);
  const [initialFeeType, setInitialFeeType] = useState<
    'none' | 'pago_movil' | 'transferencia'
  >('none');
  const [initialTransferFeeMode, setInitialTransferFeeMode] = useState<
    'fixed_ves' | 'percent'
  >('fixed_ves');
  const [initialFeeValueStr, setInitialFeeValueStr] = useState<string>('0.3');
  const [prePaidInstallmentsMap, setPrePaidInstallmentsMap] = useState<
    Record<number, boolean>
  >({});
  const [notes, setNotes] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<
    'all' | 'active' | 'completed'
  >('all');
  const [showAllUpcoming, setShowAllUpcoming] = useState<boolean>(false);

  const selectedInitialWalletObj = useMemo(
    () => activeWallets.find((w) => w.id === initialWalletId),
    [activeWallets, initialWalletId]
  );

  useEffect(() => {
    if (initialFeeType === 'pago_movil') {
      const pmPct =
        selectedInitialWalletObj?.comisionPagoMovil != null &&
        selectedInitialWalletObj.comisionPagoMovil > 0
          ? selectedInitialWalletObj.comisionPagoMovil
          : 0.3;
      setInitialFeeValueStr(String(pmPct));
    } else if (initialFeeType === 'transferencia') {
      const isBonus =
        Boolean(selectedInitialWalletObj?.isBonusCard) ||
        (selectedInitialWalletObj?.banco || '')
          .toLowerCase()
          .includes('todoticket') ||
        (selectedInitialWalletObj?.name || '')
          .toLowerCase()
          .includes('todoticket');
      const mode =
        selectedInitialWalletObj?.comisionTransferenciaTipo ||
        (isBonus ? 'percent' : 'fixed_ves');
      setInitialTransferFeeMode(mode);
      const trVal =
        selectedInitialWalletObj?.comisionTransferencia != null &&
        selectedInitialWalletObj.comisionTransferencia > 0
          ? mode === 'fixed_ves' &&
            selectedInitialWalletObj.comisionTransferencia < 1
            ? 54
            : selectedInitialWalletObj.comisionTransferencia
          : mode === 'percent'
            ? 1.5
            : 54;
      setInitialFeeValueStr(String(trVal));
    }
  }, [initialFeeType, selectedInitialWalletObj]);

  // Estado para el modal de pago de cuota
  const { displayMonto } = usePrivacyMode();
  const [payingTarget, setPayingTarget] = useState<{
    purchase: CreditPurchase;
    installment: CreditInstallment;
  } | null>(null);

  // Cálculos en vivo del formulario
  const parsedTotalUsd = useMemo(() => {
    const val = Number(totalAmountStr.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : 0;
  }, [totalAmountStr]);

  const parsedInitialUsd = useMemo(() => {
    if (initialPctPreset !== 'custom') {
      return Number(((parsedTotalUsd * initialPctPreset) / 100).toFixed(2));
    }
    const val = Number(initialPaymentStr.replace(',', '.'));
    return Number.isFinite(val) && val >= 0
      ? Math.min(parsedTotalUsd > 0 ? parsedTotalUsd : val, Number(val.toFixed(2)))
      : 0;
  }, [initialPctPreset, initialPaymentStr, parsedTotalUsd]);

  const baseAutoSchedule = useMemo(
    () =>
      generarCronogramaCuotas(
        parsedTotalUsd,
        parsedInitialUsd,
        purchaseDate,
        frequency,
        installmentsCount
      ),
    [parsedTotalUsd, parsedInitialUsd, purchaseDate, frequency, installmentsCount]
  );

  // Cronograma editable: permite ajustar fecha, monto exacto USD y estado "ya pagada" de cada cuota
  const previewSchedule = useMemo(() => {
    return baseAutoSchedule.map((item) => {
      const overrideStr = customAmountsOverride[item.number];
      const parsedOverride =
        overrideStr !== undefined
          ? Number(overrideStr.replace(',', '.'))
          : NaN;
      const effectiveAmountUsd =
        overrideStr !== undefined &&
        overrideStr.trim() !== '' &&
        Number.isFinite(parsedOverride) &&
        parsedOverride >= 0
          ? Number(parsedOverride.toFixed(2))
          : item.amountUsd;

      return {
        ...item,
        autoAmountUsd: item.amountUsd,
        amountUsd: effectiveAmountUsd,
        isAmountEdited:
          overrideStr !== undefined &&
          overrideStr.trim() !== '' &&
          Number.isFinite(parsedOverride) &&
          Math.abs(effectiveAmountUsd - item.amountUsd) >= 0.005,
        dueDate: customDatesOverride[item.number] || item.dueDate,
        alreadyPaidExternally: Boolean(prePaidInstallmentsMap[item.number]),
      };
    });
  }, [
    baseAutoSchedule,
    customAmountsOverride,
    customDatesOverride,
    prePaidInstallmentsMap,
  ]);

  const scheduleFinancedUsd = useMemo(
    () =>
      Number(
        previewSchedule
          .reduce((acc, item) => acc + (Number(item.amountUsd) || 0), 0)
          .toFixed(2)
      ),
    [previewSchedule]
  );

  const scheduleTotalPlanUsd = useMemo(
    () => Number((parsedInitialUsd + scheduleFinancedUsd).toFixed(2)),
    [parsedInitialUsd, scheduleFinancedUsd]
  );

  const planDiffVsBaseUsd = useMemo(
    () => Number((scheduleTotalPlanUsd - parsedTotalUsd).toFixed(2)),
    [scheduleTotalPlanUsd, parsedTotalUsd]
  );

  const hasCustomAmounts = useMemo(
    () => previewSchedule.some((item) => item.isAmountEdited),
    [previewSchedule]
  );

  const effectiveInitialRate = useMemo(() => {
    if (initialCurrency === 'USD') return null;
    const targetBcvRate = purchaseDateMatchedRate || officialRate;
    if (initialRateSource === 'bcv' && targetBcvRate && targetBcvRate > 0) {
      return targetBcvRate;
    }
    const manual = Number(initialCustomRateStr.replace(',', '.'));
    return Number.isFinite(manual) && manual > 0 ? manual : null;
  }, [
    initialCurrency,
    initialRateSource,
    purchaseDateMatchedRate,
    officialRate,
    initialCustomRateStr,
  ]);

  const summary = useMemo(
    () => calcularResumenComprasACuotas(creditPurchases),
    [creditPurchases]
  );

  const { lineStats: scopedLineStats, unassignedGroups } = useMemo(
    () =>
      buildScopedLineStats({
        scope: 'installments',
        creditLineLimits: appData.creditLineLimits || [],
        creditPurchases,
      }),
    [appData.creditLineLimits, creditPurchases]
  );

  const scopedInstallmentLimits = useMemo(
    () =>
      (appData.creditLineLimits || []).filter(
        (lim) => lim.scope === 'installments'
      ),
    [appData.creditLineLimits]
  );

  const creditLineTotals = useMemo(() => {
    let totalLimit = 0;
    let totalUsed = 0;
    for (const c of scopedLineStats) {
      totalLimit += c.limit.limitUsd;
      totalUsed += c.usedUsd;
    }
    const totalAvailable = Number((totalLimit - totalUsed).toFixed(2));
    const availablePct =
      totalLimit > 0
        ? Math.max(0, Math.min(100, Math.round((totalAvailable / totalLimit) * 100)))
        : 0;
    const uniquePlatforms = Array.from(
      new Set(scopedLineStats.map((s) => s.limit.platformName.trim()).filter(Boolean))
    );
    const dominantPlatform =
      uniquePlatforms.length === 1 ? uniquePlatforms[0] : null;
    const firstNote = scopedLineStats.find((s) => s.limit.notes?.trim())?.limit.notes?.trim();
    const firstDefaultInst = scopedLineStats.find(
      (s) => s.limit.defaultInstallments && s.limit.defaultInstallments > 0
    )?.limit.defaultInstallments;
    const linesHeaderHint = [
      firstNote,
      firstDefaultInst ? `${firstDefaultInst} cuotas` : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      totalLimit: Number(totalLimit.toFixed(2)),
      totalUsed: Number(totalUsed.toFixed(2)),
      totalAvailable,
      availablePct,
      dominantPlatform,
      linesHeaderHint,
    };
  }, [scopedLineStats]);

  const QUICK_INSTALLMENT_LINE_PRESETS: Array<{
    label: string;
    platformName: string;
    lineName?: string;
    defaultInstallments?: number;
  }> = [
    {
      label: 'Cashea · Principal',
      platformName: 'Cashea',
      lineName: 'Principal',
      defaultInstallments: 3,
    },
    {
      label: 'Cashea · Cotidiana',
      platformName: 'Cashea',
      lineName: 'Cotidiana',
      defaultInstallments: 3,
    },
    { label: 'Krece', platformName: 'Krece', defaultInstallments: 4 },
    { label: 'Chollo', platformName: 'Chollo', defaultInstallments: 3 },
  ];

  const openEditCreditLineModal = (limit: CreditLineLimit) => {
    setEditingCreditLineId(limit.id);
    setLinePlatformInput(limit.platformName);
    setLineNameInput(limit.lineName || '');
    setLineLimitUsdInput(String(limit.limitUsd));
    setLineDefaultInstallmentsInput(
      limit.defaultInstallments ? String(limit.defaultInstallments) : ''
    );
    setLineNotesInput(limit.notes || '');
    setShowCreditLineModal(true);
  };

  const openNewCreditLineModal = (preset?: {
    platformName?: string;
    lineName?: string;
    defaultInstallments?: number;
  }) => {
    const pName = preset?.platformName?.trim() || '';
    const lName = preset?.lineName?.trim() || '';
    const existing = pName
      ? scopedInstallmentLimits.find(
          (lim) =>
            normalizePlatformKey(lim.platformName) ===
              normalizePlatformKey(pName) &&
            normalizePlatformKey(lim.lineName || '') ===
              normalizePlatformKey(lName)
        )
      : undefined;

    if (existing) {
      openEditCreditLineModal(existing);
      return;
    }

    setEditingCreditLineId(null);
    setLinePlatformInput(pName);
    setLineNameInput(lName);
    setLineLimitUsdInput('');
    setLineDefaultInstallmentsInput(
      preset?.defaultInstallments ? String(preset.defaultInstallments) : ''
    );
    setLineNotesInput('');
    setShowCreditLineModal(true);
  };

  const closeCreditLineModal = () => {
    setShowCreditLineModal(false);
    setEditingCreditLineId(null);
    setLinePlatformInput('');
    setLineNameInput('');
    setLineLimitUsdInput('');
    setLineDefaultInstallmentsInput('');
    setLineNotesInput('');
  };

  const handleSubmitCreditLine = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = linePlatformInput.trim();
    const parsedLimit = Number(lineLimitUsdInput.replace(',', '.'));
    if (!cleanName || !Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      showToast('Ingresa el nombre de la app y un cupo válido mayor a 0 USD.', 'error');
      return;
    }
    const parsedInst = Number(lineDefaultInstallmentsInput);
    handleSaveCreditLimit({
      id: editingCreditLineId || undefined,
      platformName: cleanName,
      lineName: lineNameInput.trim() || undefined,
      scope: 'installments',
      limitUsd: Number(parsedLimit.toFixed(2)),
      defaultInstallments:
        Number.isFinite(parsedInst) && parsedInst >= 1
          ? Math.min(48, Math.round(parsedInst))
          : undefined,
      notes: lineNotesInput.trim() || undefined,
    });
    closeCreditLineModal();
  };

  const handleSaveCreditLimit = (payload: {
    id?: string;
    platformName: string;
    lineName?: string;
    scope: 'installments' | 'app_credits';
    limitUsd: number;
    defaultInstallments?: number;
    defaultFrequencyDays?: number;
    notes?: string;
  }) => {
    const cleanPlatformKey = normalizePlatformKey(payload.platformName);
    const cleanLineKey = normalizePlatformKey(payload.lineName || '');
    const displayName = getLimitDisplayName(payload);
    const nowIso = new Date().toISOString();
    setAppData((prev) => {
      const existingList = prev.creditLineLimits || [];
      const matchIndex = existingList.findIndex(
        (lim) =>
          (payload.id && lim.id === payload.id) ||
          (lim.scope === payload.scope &&
            normalizePlatformKey(lim.platformName) === cleanPlatformKey &&
            normalizePlatformKey(lim.lineName || '') === cleanLineKey)
      );
      if (matchIndex >= 0) {
        const updated = [...existingList];
        updated[matchIndex] = {
          ...updated[matchIndex],
          platformName: payload.platformName,
          lineName: payload.lineName,
          limitUsd: payload.limitUsd,
          defaultInstallments: payload.defaultInstallments,
          defaultFrequencyDays: payload.defaultFrequencyDays,
          notes: payload.notes,
          updatedAt: nowIso,
        };
        return { ...prev, creditLineLimits: updated };
      }
      return {
        ...prev,
        creditLineLimits: [
          ...existingList,
          {
            id: `lim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            platformName: payload.platformName,
            lineName: payload.lineName,
            scope: payload.scope,
            limitUsd: payload.limitUsd,
            defaultInstallments: payload.defaultInstallments,
            defaultFrequencyDays: payload.defaultFrequencyDays,
            notes: payload.notes,
            updatedAt: nowIso,
          },
        ],
      };
    });
    showToast(
      `Línea "${displayName}" guardada con cupo de ${formatearMonto(payload.limitUsd, 'USD', locale)}.`,
      'success'
    );
  };

  const handleDeleteCreditLimit = (id: string, displayName: string) => {
    setAppData((prev) => ({
      ...prev,
      creditLineLimits: (prev.creditLineLimits || []).filter(
        (lim) => lim.id !== id
      ),
    }));
    if (selectedCreditLineId === id) {
      setSelectedCreditLineId('');
    }
    showToast(`Línea "${displayName}" eliminada.`, 'info');
  };

  const handleAssignLegacyPlatform = (
    rawPlatformName: string,
    targetLimit: CreditLineLimit
  ) => {
    const rawKey = normalizePlatformKey(rawPlatformName);
    const targetDisplay = getLimitDisplayName(targetLimit);
    setAppData((prev) => ({
      ...prev,
      creditPurchases: (prev.creditPurchases || []).map((cp) => {
        if (
          !cp.creditLineId &&
          normalizePlatformKey(cp.storeOrPlatform || '') === rawKey
        ) {
          return {
            ...cp,
            creditLineId: targetLimit.id,
            storeOrPlatform: targetDisplay,
          };
        }
        return cp;
      }),
    }));
    showToast(
      `Compras previas de "${rawPlatformName}" asignadas a ${targetDisplay}.`,
      'success'
    );
  };

  const handleSelectInitialPct = (pct: number | 'custom') => {
    if (pct === 'custom') {
      if (!initialPaymentStr && parsedTotalUsd > 0) {
        setInitialPaymentStr(parsedInitialUsd.toFixed(2));
      }
      setInitialPctPreset('custom');
      setCustomAmountsOverride({});
      setLastEditedQuota(null);
      return;
    }
    setInitialPctPreset(pct);
    setCustomAmountsOverride({});
    setLastEditedQuota(null);
    setIsInitialNominalManual(false);
    setInitialNominalManualStr('');
    if (parsedTotalUsd > 0) {
      setInitialPaymentStr(((parsedTotalUsd * pct) / 100).toFixed(2));
    }
  };

  const handleApplyAmountToAllQuotas = (valueStr: string) => {
    const parsed = Number(valueStr.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const formatted = parsed.toFixed(2);
    const next: Record<number, string> = {};
    for (const item of baseAutoSchedule) {
      next[item.number] = formatted;
    }
    setCustomAmountsOverride(next);
  };

  const handleResetCustomAmounts = () => {
    setCustomAmountsOverride({});
    setLastEditedQuota(null);
  };

  const parsedInitialNominalManual = useMemo(() => {
    const val = Number(initialNominalManualStr.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : 0;
  }, [initialNominalManualStr]);

  const autoInitialVesNominal = useMemo(() => {
    if (
      initialCurrency === 'VES' &&
      effectiveInitialRate &&
      effectiveInitialRate > 0 &&
      parsedInitialUsd > 0
    ) {
      return Number((parsedInitialUsd * effectiveInitialRate).toFixed(2));
    }
    return 0;
  }, [initialCurrency, effectiveInitialRate, parsedInitialUsd]);

  const initialBaseNominal = useMemo(() => {
    if (initialCurrency === 'VES') {
      if (isInitialNominalManual) {
        return parsedInitialNominalManual;
      }
      return autoInitialVesNominal;
    }
    return parsedInitialUsd;
  }, [
    initialCurrency,
    isInitialNominalManual,
    parsedInitialNominalManual,
    autoInitialVesNominal,
    parsedInitialUsd,
  ]);

  const calculatedInitialFeeNominal = useMemo(() => {
    if (
      initialAlreadyPaidExternally ||
      initialFeeType === 'none' ||
      initialBaseNominal <= 0
    ) {
      return 0;
    }
    const val = Math.max(0, Number(initialFeeValueStr.replace(',', '.')) || 0);
    if (initialFeeType === 'pago_movil') {
      const raw = (initialBaseNominal * val) / 100;
      return initialCurrency === 'VES'
        ? Number(Math.max(14, raw).toFixed(2))
        : Number(raw.toFixed(2));
    }
    const raw =
      initialTransferFeeMode === 'percent'
        ? (initialBaseNominal * val) / 100
        : val;
    return Number(raw.toFixed(2));
  }, [
    initialAlreadyPaidExternally,
    initialFeeType,
    initialBaseNominal,
    initialFeeValueStr,
    initialCurrency,
    initialTransferFeeMode,
  ]);

  const handleCreatePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!concept.trim()) {
      showToast('Ingresa el concepto o artículo de la compra.', 'error');
      return;
    }
    if (parsedTotalUsd <= 0) {
      showToast('El monto total debe ser mayor a 0 USD.', 'error');
      return;
    }
    if (scheduleFinancedUsd <= 0) {
      showToast(
        'El monto financiado en cuotas debe ser mayor a 0 USD.',
        'error'
      );
      return;
    }
    if (
      !initialAlreadyPaidExternally &&
      parsedInitialUsd > 0 &&
      initialCurrency === 'VES' &&
      (!effectiveInitialRate || effectiveInitialRate <= 0)
    ) {
      showToast(
        'Indica una tasa de cambio válida para registrar la inicial en Bolívares.',
        'error'
      );
      return;
    }

    if (
      !initialAlreadyPaidExternally &&
      initialCurrency === 'VES' &&
      isInitialNominalManual &&
      parsedInitialNominalManual <= 0 &&
      parsedInitialUsd > 0
    ) {
      showToast(
        'Ingresa un monto válido en Bolívares mayor a 0 para la inicial.',
        'error'
      );
      return;
    }

    const cleanSchedule = previewSchedule.map((item) => ({
      number: item.number,
      amountUsd: item.amountUsd,
      dueDate: item.dueDate,
      alreadyPaidExternally: item.alreadyPaidExternally,
    }));

    const { purchase, transactionsToCreate } = crearCompraACuotas({
      concept: concept.trim(),
      storeOrPlatform: storeOrPlatform.trim() || 'Tienda',
      creditLineId: selectedCreditLineId || undefined,
      categoryId,
      purchaseDate,
      totalAmountUsd: scheduleTotalPlanUsd,
      initialPaymentUsd: parsedInitialUsd,
      initialPaymentWalletId: initialWalletId,
      initialPaymentCurrency: initialAlreadyPaidExternally
        ? 'USD'
        : initialCurrency,
      initialPaymentExchangeRate: initialAlreadyPaidExternally
        ? null
        : effectiveInitialRate,
      initialPaymentExchangeRateSource:
        !initialAlreadyPaidExternally && initialCurrency === 'VES'
          ? initialRateSource
          : 'none',
      initialPaymentNominalOverride:
        !initialAlreadyPaidExternally &&
        initialCurrency === 'VES' &&
        initialBaseNominal > 0
          ? initialBaseNominal
          : undefined,
      initialInterbankFeeType: !initialAlreadyPaidExternally
        ? initialFeeType
        : 'none',
      initialInterbankFeeAmount:
        !initialAlreadyPaidExternally &&
        initialFeeType !== 'none' &&
        calculatedInitialFeeNominal > 0
          ? calculatedInitialFeeNominal
          : 0,
      initialAlreadyPaidExternally,
      frequency,
      installmentsCount,
      customSchedule: cleanSchedule,
      notes,
    });

    setAppData((prev) => ({
      ...prev,
      creditPurchases: [purchase, ...(prev.creditPurchases || [])],
      transactions: [...transactionsToCreate, ...prev.transactions],
    }));

    const prePaidCount = cleanSchedule.filter(
      (i) => i.alreadyPaidExternally
    ).length;

    // Limpiar formulario
    setConcept('');
    setTotalAmountStr('');
    setInitialPaymentStr('');
    setInitialNominalManualStr('');
    setIsInitialNominalManual(false);
    setCustomDatesOverride({});
    setCustomAmountsOverride({});
    setLastEditedQuota(null);
    setInitialAlreadyPaidExternally(false);
    setInitialFeeType('none');
    setPrePaidInstallmentsMap({});
    setNotes('');
    setShowCreateForm(false);

    if (initialAlreadyPaidExternally || prePaidCount > 0) {
      showToast(
        `Compra registrada por ${formatearMonto(scheduleTotalPlanUsd, 'USD', locale)}: los pagos marcados como «pagados antes» no afectaron tu balance actual.`,
        'success'
      );
    } else {
      showToast(
        `Compra registrada (${formatearMonto(scheduleTotalPlanUsd, 'USD', locale)}): inicial descontada del Saldo Real y ${installmentsCount} cuotas agregadas al Saldo Proyectado.`,
        'success'
      );
    }
  };

  const handleConfirmPayInstallment = (
    purchaseId: string,
    installmentId: string,
    payment: PayInstallmentInput
  ) => {
    setAppData((prev) =>
      registrarPagoCuotaEnAppData(prev, purchaseId, installmentId, payment)
    );
    if (payment.isPartialPayment) {
      showToast(
        payment.alreadyPaidExternally
          ? 'Abono parcial registrado como pagado anteriormente (sin descontar de tus billeteras).'
          : 'Abono parcial registrado y descontado de tu billetera seleccionada.',
        'success'
      );
    } else if (payment.alreadyPaidExternally) {
      showToast(
        'Cuota marcada como pagada anteriormente. No se descontó dinero de tus billeteras ni afectó tu balance general.',
        'success'
      );
    } else {
      showToast(
        'Cuota marcada como Pagada. Se registró el egreso real en tu billetera y se actualizó tu Saldo Real.',
        'success'
      );
    }
  };

  const handleDeletePartialPayment = (
    purchase: CreditPurchase,
    inst: CreditInstallment,
    partialId: string,
    amountUsd: number
  ) => {
    setConfirmDialog({
      title: `Eliminar abono de Cuota #${inst.number}`,
      message: `¿Deseas eliminar este abono de ${formatearMonto(
        amountUsd,
        'USD',
        locale
      )} en "${purchase.concept}"? Si fue descontado de una billetera, se revertirá el movimiento.`,
      confirmLabel: 'Sí, eliminar abono',
      danger: true,
      onConfirm: () => {
        setAppData((prev) =>
          eliminarAbonoCuotaCompraEnAppData(
            prev,
            purchase.id,
            inst.id,
            partialId
          )
        );
        setConfirmDialog(null);
        showToast('Abono parcial eliminado de la cuota.', 'info');
      },
    });
  };

  const handleQuickMarkPaidBefore = (
    purchase: CreditPurchase,
    inst: CreditInstallment
  ) => {
    const todayIso = obtenerFechaLocalIso();
    const effectivePaidDate =
      inst.dueDate && inst.dueDate <= todayIso ? inst.dueDate : todayIso;
    setAppData((prev) =>
      registrarPagoCuotaEnAppData(prev, purchase.id, inst.id, {
        paidDate: effectivePaidDate,
        walletId:
          purchase.initialPaymentWalletId ||
          activeWallets[0]?.id ||
          'wallet-usd-digital',
        currency: 'USD',
        exchangeRate: null,
        exchangeRateSource: 'none',
        alreadyPaidExternally: true,
      })
    );
    showToast(
      `Cuota #${inst.number} marcada como pagada antes (sin afectar tu balance general).`,
      'success'
    );
  };

  const handleRevertInstallment = (
    purchase: CreditPurchase,
    inst: CreditInstallment
  ) => {
    setConfirmDialog({
      title: `Revertir pago de Cuota #${inst.number}`,
      message: `¿Deseas volver a marcar la cuota #${inst.number} de "${purchase.concept}" como Pendiente? El monto dejará de restar en tu Saldo Real y volverá a restar únicamente en el Saldo Proyectado.`,
      confirmLabel: 'Sí, revertir a Pendiente',
      onConfirm: () => {
        setAppData((prev) =>
          revertirPagoCuotaEnAppData(prev, purchase.id, inst.id)
        );
        setConfirmDialog(null);
        showToast(
          'Cuota devuelta a estado Pendiente (Saldo Proyectado).',
          'info'
        );
      },
    });
  };

  const handleDeletePurchase = (purchase: CreditPurchase) => {
    setConfirmDialog({
      title: 'Eliminar compra a cuotas',
      message: `¿Estás seguro de eliminar "${purchase.concept}" (${purchase.storeOrPlatform})? Se eliminarán también su pago inicial y las cuotas vinculadas de tus movimientos.`,
      confirmLabel: 'Sí, eliminar compra y movimientos',
      onConfirm: () => {
        setAppData((prev) =>
          eliminarCompraCreditoEnAppData(prev, purchase.id, true)
        );
        setConfirmDialog(null);
        showToast('Compra a cuotas eliminada correctamente.', 'info');
      },
    });
  };

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedPurchaseIds, setExpandedPurchaseIds] = useState<
    Record<string, boolean>
  >({});

  const toggleExpandPurchase = (id: string) => {
    setExpandedPurchaseIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return creditPurchases.filter((p) => {
      if (filterStatus !== 'all' && p.status !== filterStatus) return false;
      if (q) {
        const matchConcept = p.concept.toLowerCase().includes(q);
        const matchStore = p.storeOrPlatform.toLowerCase().includes(q);
        if (!matchConcept && !matchStore) return false;
      }
      return true;
    });
  }, [creditPurchases, filterStatus, searchQuery]);

  const getCategoryName = (catId: string): string =>
    appData.categories.find((c) => c.id === catId)?.name || 'Compras';

  const getWalletName = (wId?: string | null): string =>
    (appData.wallets || []).find((w) => w.id === wId)?.name || 'Billetera';

  const visibleUpcoming = showAllUpcoming
    ? summary.upcomingInstallments
    : summary.upcomingInstallments.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* CABECERA EDITORIAL (sin barra de sub-pestañas duplicada: ya existe en el hub) */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight text-balance">
            Compras por Cuota
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] text-pretty">
            Líneas de cupo independientes, cronograma editable por compra y
            liquidación directa en un movimiento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openNewCreditLineModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4 text-[var(--pink-primary)]" />
            <span>Nueva app / línea</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] text-xs font-semibold transition-colors whitespace-nowrap shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva compra</span>
          </button>
        </div>
      </section>

      {/* 1. EDITORIAL HERO BENTO (7 cols Capacidad & Liquidez / 5 cols Líneas de Cupo) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Izquierda (7 cols): Capacidad y Liquidez */}
        <article className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5 min-w-0">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {creditLineTotals.dominantPlatform
                  ? `Cupo libre consolidado (${creditLineTotals.dominantPlatform})`
                  : scopedLineStats.length > 0
                    ? 'Cupo libre consolidado'
                    : 'Cupo libre en líneas de crédito'}
              </span>

              {scopedLineStats.length > 0 ? (
                <div className="flex flex-wrap items-baseline gap-3">
                  <p
                    className={`text-2xl sm:text-[28px] font-bold font-mono-tabular tracking-tight leading-none ${
                      creditLineTotals.totalAvailable < 0
                        ? 'text-[var(--expense-color)]'
                        : 'text-[var(--income-color)]'
                    }`}
                  >
                    {creditLineTotals.totalAvailable < 0 ? '-' : ''}
                    {displayMonto(
                      Math.abs(creditLineTotals.totalAvailable),
                      'USD',
                      locale
                    )}{' '}
                    <span className="text-base font-semibold opacity-80">
                      USD
                    </span>
                  </p>
                  <span
                    className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                      creditLineTotals.totalAvailable < 0
                        ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                        : creditLineTotals.availablePct <= 25
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-[var(--income-bg)] text-[var(--income-color)]'
                    }`}
                  >
                    {creditLineTotals.totalAvailable < 0
                      ? 'Sobregirado'
                      : `${creditLineTotals.availablePct}% disponible`}
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <p className="text-2xl sm:text-[28px] font-bold font-mono-tabular tracking-tight text-[var(--text-primary)] leading-none">
                    {displayMonto(0, 'USD', locale)}{' '}
                    <span className="text-base font-semibold opacity-70">
                      USD
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      openNewCreditLineModal(QUICK_INSTALLMENT_LINE_PRESETS[0])
                    }
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-[var(--pink-light)]/60 text-[var(--pink-primary)] hover:bg-[var(--pink-primary)] hover:text-white transition-colors"
                  >
                    + Configurar cupo
                  </button>
                </div>
              )}
            </div>

            {/* Próximo vencimiento callout */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl px-4 py-2.5 flex flex-col sm:items-end min-w-[175px]">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Próximo vencimiento
              </span>
              {summary.nextDueInstallment ? (
                <>
                  <span className="text-base font-bold font-mono-tabular text-[var(--text-primary)]">
                    {displayMonto(
                      summary.nextDueInstallment.remainingUsd,
                      'USD',
                      locale
                    )}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] font-mono-tabular truncate max-w-[200px]">
                    {summary.nextDueInstallment.installment.dueDate} ·{' '}
                    {summary.nextDueInstallment.storeOrPlatform}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-lg font-bold text-[var(--income-color)] leading-snug">
                    Al día
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Sin cuotas pendientes
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Tira inferior de 3 indicadores financieros con hairline */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-divider)]">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Saldo Real Disponible
              </span>
              <span className="text-[15px] sm:text-base font-semibold font-mono-tabular text-[var(--text-primary)]">
                {displayMonto(
                  resumenMes.dineroDisponibleEstimadoUsd,
                  'USD',
                  locale
                )}{' '}
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  USD
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Deuda en Cuotas
              </span>
              <span
                className={`text-[15px] sm:text-base font-semibold font-mono-tabular ${
                  summary.totalFinancedPendingUsd > 0
                    ? 'text-[var(--expense-color)]'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                {displayMonto(summary.totalFinancedPendingUsd, 'USD', locale)}{' '}
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  USD
                </span>
              </span>
            </div>

            <div className="flex flex-col gap-0.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Saldo Libre Proyectado
              </span>
              <span className="text-[15px] sm:text-base font-semibold font-mono-tabular text-[var(--pink-primary)]">
                {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}{' '}
                <span className="text-xs font-medium opacity-80">USD</span>
              </span>
            </div>
          </div>
        </article>

        {/* Derecha (5 cols): Líneas de Cupo Activas */}
        <article className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Líneas de Cupo ({scopedLineStats.length})
            </h3>
            {creditLineTotals.linesHeaderHint ? (
              <span className="text-xs font-medium text-[var(--pink-primary)] truncate">
                {creditLineTotals.linesHeaderHint}
              </span>
            ) : scopedLineStats.length > 0 ? (
              <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                Tope {displayMonto(creditLineTotals.totalLimit, 'USD', locale)}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => openNewCreditLineModal()}
                className="text-xs font-semibold text-[var(--pink-primary)] hover:underline"
              >
                + Agregar
              </button>
            )}
          </div>

          {scopedLineStats.length === 0 ? (
            <div className="flex-1 flex flex-col justify-between gap-3 rounded-xl bg-[var(--surface-subtle)]/60 border border-dashed border-[var(--border-hairline)] p-4">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Crea tus plataformas y sub-líneas (ej. Cashea Principal y
                Cotidiana) para monitorear su cupo disponible al instante.
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_INSTALLMENT_LINE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => openNewCreditLineModal(preset)}
                    className="px-3 py-1 rounded-full text-[11px] font-medium bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] hover:text-[var(--pink-primary)] transition-colors"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 max-h-[255px] overflow-y-auto pr-0.5">
              {scopedLineStats.map((card, idx) => {
                const freePct = card.isOver
                  ? 100
                  : Math.min(100, Math.max(0, 100 - card.pct));
                const barColor = card.isDanger
                  ? 'bg-[var(--expense-color)]'
                  : card.isWarning
                    ? 'bg-amber-500'
                    : 'bg-[var(--income-color)]';
                const availableColor = card.isOver
                  ? 'text-[var(--expense-color)]'
                  : card.isWarning
                    ? 'text-amber-500'
                    : 'text-[var(--income-color)]';
                const isSecondaryTag =
                  normalizePlatformKey(card.limit.lineName || '') ===
                    'cotidiana' || idx % 2 === 1;

                return (
                  <div
                    key={card.limit.id}
                    className={`group bg-[var(--surface-subtle)]/70 border rounded-xl p-3 flex flex-col gap-2 transition-colors ${
                      card.isOver
                        ? 'border-[var(--expense-color)]/45'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-input)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {card.limit.platformName}
                        </span>
                        {card.limit.lineName && (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              isSecondaryTag
                                ? 'bg-[var(--lavender-accent)]/15 text-[var(--lavender-accent)]'
                                : 'bg-[var(--pink-light)]/70 text-[var(--pink-primary)]'
                            }`}
                          >
                            {card.limit.lineName}
                          </span>
                        )}
                        {card.isOver && (
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--expense-color)] shrink-0" />
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs sm:text-sm font-semibold font-mono-tabular ${availableColor}`}
                        >
                          {card.isOver
                            ? `-${displayMonto(Math.abs(card.availableUsd), 'USD', locale)}`
                            : `${displayMonto(card.availableUsd, 'USD', locale)} libre`}
                        </span>
                        <div className="flex items-center gap-0.5 opacity-75 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() =>
                              openNewCreditLineModal({
                                platformName: card.limit.platformName,
                                lineName:
                                  normalizePlatformKey(
                                    card.limit.lineName || ''
                                  ) === 'principal'
                                    ? 'Cotidiana'
                                    : '',
                              })
                            }
                            className="p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--surface)]"
                            title={`Agregar otra línea en ${card.limit.platformName}`}
                          >
                            <GitBranch className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditCreditLineModal(card.limit)}
                            className="p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
                            title="Editar cupo"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteCreditLimit(
                                card.limit.id,
                                card.displayName
                              )
                            }
                            className="p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface)]"
                            title="Eliminar línea"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Barra de cupo disponible */}
                    <div className="w-full h-2 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${freePct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                      <span className="truncate">
                        Límite: {displayMonto(card.limit.limitUsd, 'USD', locale)}{' '}
                        · Ocupado: {card.pct}%
                      </span>
                      <span className="shrink-0">
                        {officialRate && officialRate > 0 && !card.isOver
                          ? `≈ ${displayMonto(card.availableUsd * officialRate, 'VES', locale)}`
                          : card.isOver
                            ? 'Excedido'
                            : '100% libre'}
                      </span>
                    </div>
                  </div>
                );
              })}

              {unassignedGroups.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-divider)] space-y-1.5">
                  {unassignedGroups.map((group) => (
                    <div
                      key={group.rawKey}
                      className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[var(--text-secondary)]"
                    >
                      <span className="truncate">
                        Sin línea: <strong>{group.rawName}</strong> (
                        <span className="font-mono-tabular">
                          {displayMonto(group.usedUsd, 'USD', locale)}
                        </span>
                        )
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {group.candidateLimits.length > 0 ? (
                          group.candidateLimits.map((cand) => (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() =>
                                handleAssignLegacyPlatform(group.rawName, cand)
                              }
                              className="px-2 py-0.5 rounded-full bg-[var(--pink-light)]/50 text-[var(--pink-primary)] hover:bg-[var(--pink-primary)] hover:text-white font-semibold transition-colors"
                            >
                              Asignar a {getLimitDisplayName(cand)}
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              openNewCreditLineModal({
                                platformName: group.rawName,
                              })
                            }
                            className="px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] font-medium"
                          >
                            + Crear cupo
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </article>
      </section>

      {/* AGENDA COMPACTA DE PRÓXIMOS VENCIMIENTOS (solo visible cuando hay cuotas pendientes) */}
      {summary.upcomingInstallments.length > 0 && (
        <section className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--pink-primary)]" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Próximos vencimientos ({summary.upcomingInstallments.length})
              </h3>
            </div>
            {summary.upcomingInstallments.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllUpcoming((prev) => !prev)}
                className="text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
              >
                {showAllUpcoming
                  ? 'Ver menos'
                  : `Ver todos (${summary.upcomingInstallments.length})`}
              </button>
            )}
          </div>

          <div className="divide-y divide-[var(--border-divider)]">
            {visibleUpcoming.map((item) => {
              const targetPurchase = creditPurchases.find(
                (p) => p.id === item.purchaseId
              );
              const urgencyColor =
                item.urgency === 'overdue'
                  ? 'text-[var(--expense-color)] font-semibold'
                  : item.urgency === 'today' || item.urgency === 'soon'
                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                    : 'text-[var(--text-secondary)]';

              const urgencyLabel =
                item.daysUntilDue < 0
                  ? `Vencida hace ${Math.abs(item.daysUntilDue)}d`
                  : item.daysUntilDue === 0
                    ? 'Vence hoy'
                    : `En ${item.daysUntilDue}d`;

              return (
                <div
                  key={item.installment.id}
                  className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/40 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] shrink-0">
                      {item.installment.dueDate}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {item.concept}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        <span className="text-[var(--pink-primary)] font-medium">
                          {item.storeOrPlatform}
                        </span>{' '}
                        · Cuota #{item.installment.number}/
                        {item.totalInstallments} ·{' '}
                        <span className={urgencyColor}>{urgencyLabel}</span>
                        {item.paidUsd > 0 && (
                          <span className="font-mono-tabular text-amber-600 dark:text-amber-400">
                            {' '}
                            · Abonado{' '}
                            {displayMonto(item.paidUsd, 'USD', locale)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right font-mono-tabular">
                      <div className="text-sm font-bold text-[var(--text-primary)]">
                        {displayMonto(item.remainingUsd, 'USD', locale)}
                      </div>
                      {officialRate && (
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          ≈{' '}
                          {displayMonto(
                            item.remainingUsd * officialRate,
                            'VES',
                            locale
                          )}
                        </div>
                      )}
                    </div>

                    {targetPurchase && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPayingTarget({
                              purchase: targetPurchase,
                              installment: item.installment,
                            })
                          }
                          className="px-3.5 py-1.5 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          Pagar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickMarkPaidBefore(
                              targetPurchase,
                              item.installment
                            )
                          }
                          className="px-3 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--income-color)] text-xs font-medium transition-colors whitespace-nowrap"
                          title="Marcar como pagada antes sin descontar de billeteras"
                        >
                          Ya pagada
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. MIS COMPRAS A CRÉDITO (Filter Dock + Expandable Purchase Cards) */}
      <section className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-[var(--text-primary)]">
            Mis Compras a Crédito ({filteredPurchases.length})
          </h3>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Buscar compra o app"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar compra o app..."
                className="w-full sm:w-56 pl-9 pr-4 py-1.5 text-xs rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <div
              role="group"
              aria-label="Filtrar compras"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
            >
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'active', label: 'En curso' },
                  { id: 'completed', label: 'Pagadas' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={filterStatus === tab.id}
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    filterStatus === tab.id
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {filteredPurchases.length === 0 ? (
          <div className="py-10 px-6 rounded-xl bg-[var(--surface-subtle)]/40 border border-dashed border-[var(--border-hairline)] text-center space-y-3">
            <ShoppingBag className="w-7 h-7 text-[var(--pink-primary)] mx-auto opacity-80" />
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              No hay compras financiadas en esta vista
            </h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              Registra tus compras con Cashea, Krece u otras tiendas y ajusta
              cada cuota a lo que ves en tu aplicación real.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-2 rounded-full bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar compra</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {filteredPurchases.map((purchase) => {
              const paidInstallments = purchase.installments.filter(
                (i) => i.status === 'paid'
              );
              const installmentsPaidAndPartialSumUsd =
                purchase.installments.reduce(
                  (acc, inst) =>
                    acc + obtenerEstadoAbonosCuotaCompra(inst).paidUsd,
                  0
                );
              const totalPaidSoFarUsd = Number(
                (
                  purchase.initialPaymentUsd + installmentsPaidAndPartialSumUsd
                ).toFixed(2)
              );
              const remainingDebtUsd = Number(
                Math.max(
                  0,
                  purchase.totalAmountUsd - totalPaidSoFarUsd
                ).toFixed(2)
              );
              const progressPct =
                purchase.totalAmountUsd > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (totalPaidSoFarUsd / purchase.totalAmountUsd) * 100
                      )
                    )
                  : 100;

              const nextPendingInst = purchase.installments
                .filter((i) => i.status !== 'paid')
                .sort((a, b) => a.number - b.number)[0];

              const isExpanded =
                expandedPurchaseIds[purchase.id] ?? purchase.status === 'active';

              return (
                <article
                  key={purchase.id}
                  className="bg-[var(--surface-subtle)]/45 border border-[var(--border-hairline)] rounded-xl p-4 sm:p-5 flex flex-col gap-3 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-[var(--pink-primary)]">
                          {purchase.storeOrPlatform} ·{' '}
                          {getCategoryName(purchase.categoryId)}
                        </span>
                        <span className="text-[var(--text-secondary)] font-mono-tabular">
                          · {purchase.purchaseDate}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                            purchase.status === 'completed'
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                              : 'bg-[var(--pink-light)]/60 text-[var(--pink-primary)]'
                          }`}
                        >
                          {purchase.status === 'completed'
                            ? 'Liquidada 100%'
                            : `${paidInstallments.length}/${purchase.installmentsCount} cuotas`}
                        </span>
                      </div>

                      <h4 className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                        {purchase.concept}
                      </h4>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                      <div className="flex items-center gap-5 font-mono-tabular">
                        <div className="flex flex-col items-end">
                          <span className="text-[11px] font-sans text-[var(--text-secondary)]">
                            Total
                          </span>
                          <span className="text-sm sm:text-[15px] font-semibold text-[var(--text-primary)]">
                            {displayMonto(
                              purchase.totalAmountUsd,
                              'USD',
                              locale
                            )}
                          </span>
                        </div>

                        <div className="flex flex-col items-end">
                          <span className="text-[11px] font-sans text-[var(--income-color)]">
                            Pagado
                          </span>
                          <span className="text-sm sm:text-[15px] font-semibold text-[var(--income-color)]">
                            {displayMonto(totalPaidSoFarUsd, 'USD', locale)}
                          </span>
                        </div>

                        <div className="flex flex-col items-end">
                          <span className="text-[11px] font-sans text-[var(--text-secondary)]">
                            Resta
                          </span>
                          <span
                            className={`text-sm sm:text-[15px] font-semibold ${
                              remainingDebtUsd > 0
                                ? 'text-[var(--expense-color)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {displayMonto(remainingDebtUsd, 'USD', locale)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {purchase.status !== 'completed' && nextPendingInst && (
                          <button
                            type="button"
                            onClick={() =>
                              setPayingTarget({
                                purchase,
                                installment: nextPendingInst,
                              })
                            }
                            className="px-3.5 py-1.5 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Pagar</span>
                          </button>
                        )}

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpandPurchase(purchase.id)}
                          className="px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <span>Cuotas</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeletePurchase(purchase)}
                          className="w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface)] flex items-center justify-center transition-colors"
                          title="Eliminar compra"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Barra de progreso limpia */}
                  <div className="w-full h-2 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        purchase.status === 'completed'
                          ? 'bg-[var(--income-color)]'
                          : 'bg-[var(--pink-primary)]'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  {/* Pie de la tarjeta */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono-tabular">
                      Inicial:{' '}
                      {displayMonto(purchase.initialPaymentUsd, 'USD', locale)}{' '}
                      USD
                      {purchase.initialAlreadyPaidExternally
                        ? ' · Pagada antes'
                        : purchase.initialPaymentWalletId
                          ? ` · ${getWalletName(purchase.initialPaymentWalletId)}`
                          : ''}
                    </span>

                    {nextPendingInst ? (
                      <span className="font-mono-tabular">
                        Próxima: #{nextPendingInst.number} (
                        {displayMonto(
                          obtenerEstadoAbonosCuotaCompra(nextPendingInst)
                            .remainingUsd,
                          'USD',
                          locale
                        )}
                        ) · {nextPendingInst.dueDate}
                      </span>
                    ) : (
                      <span className="text-[var(--income-color)] font-medium">
                        Plan completado
                      </span>
                    )}
                  </div>

                  {/* DESGLOSE EXPANDIBLE DE CUOTAS (Grid de tarjetas estilo Stitch) */}
                  {isExpanded && (
                    <div className="pt-3 border-t border-[var(--border-divider)] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {purchase.installments.map((inst) => {
                        const isPaid = inst.status === 'paid';
                        const {
                          paidUsd: instPaidUsd,
                          remainingUsd: instRemainingUsd,
                          hasPartialPayments,
                          partialPayments,
                        } = obtenerEstadoAbonosCuotaCompra(inst);

                        return (
                          <div
                            key={inst.id}
                            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-xl p-3 flex flex-col justify-between gap-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                                  <span>Cuota {inst.number}</span>
                                  <span className="text-[var(--text-secondary)] font-normal font-mono-tabular">
                                    · {isPaid ? inst.paidAt || inst.dueDate : inst.dueDate}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                                  {isPaid
                                    ? inst.alreadyPaidExternally
                                      ? 'Cubierta antes · Sin descuento'
                                      : getWalletName(inst.paidWalletId)
                                    : hasPartialPayments
                                      ? `Abonado ${displayMonto(instPaidUsd, 'USD', locale)}`
                                      : 'Pendiente'}
                                </div>
                              </div>

                              <div className="text-right font-mono-tabular shrink-0">
                                <span
                                  className={`text-xs font-bold block ${
                                    isPaid
                                      ? 'text-[var(--income-color)]'
                                      : 'text-[var(--text-primary)]'
                                  }`}
                                >
                                  {displayMonto(
                                    isPaid ? inst.amountUsd : instRemainingUsd,
                                    'USD',
                                    locale
                                  )}
                                  {isPaid ? ' ✓' : ''}
                                </span>
                                {!isPaid && hasPartialPayments && (
                                  <span className="text-[10px] text-[var(--text-secondary)] block">
                                    de {displayMonto(inst.amountUsd, 'USD', locale)}
                                  </span>
                                )}
                              </div>
                            </div>

                            {isPaid &&
                              !inst.alreadyPaidExternally &&
                              inst.paidCurrency === 'VES' &&
                              inst.paidAmountNominal && (
                                <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                                  {displayMonto(
                                    inst.paidAmountNominal,
                                    'VES',
                                    locale
                                  )}{' '}
                                  · Tasa{' '}
                                  {formatearTasa(
                                    inst.paidExchangeRate || 0,
                                    locale
                                  )}
                                </div>
                              )}

                            {partialPayments.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-divider)] text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                                {partialPayments.map((abono) => (
                                  <span
                                    key={abono.id}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
                                  >
                                    <strong className="text-[var(--text-primary)]">
                                      {displayMonto(
                                        abono.amountUsd,
                                        'USD',
                                        locale
                                      )}
                                    </strong>
                                    <span>({abono.date})</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDeletePartialPayment(
                                          purchase,
                                          inst,
                                          abono.id,
                                          abono.amountUsd
                                        )
                                      }
                                      className="text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                                      title="Eliminar este abono"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[var(--border-divider)]">
                              {!isPaid ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuickMarkPaidBefore(purchase, inst)
                                    }
                                    className="px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--income-color)] text-[11px] font-medium transition-colors whitespace-nowrap"
                                    title="Marcar como pagada antes sin descontar de billeteras"
                                  >
                                    Ya pagada
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPayingTarget({
                                        purchase,
                                        installment: inst,
                                      })
                                    }
                                    className="px-3 py-1 rounded-full bg-[var(--pink-primary)] text-white text-[11px] font-semibold hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap"
                                  >
                                    Pagar
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRevertInstallment(purchase, inst)
                                  }
                                  className="px-2.5 py-1 rounded-full text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Revertir</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* MODAL WIDE 2-COLUMNAS: NUEVA COMPRA POR CUOTA (Stitch Redesign) */}
      {showCreateForm && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateForm(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-installment-modal-title"
            className="w-full max-w-5xl bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            {/* Cabecera del modal */}
            <header className="px-5 sm:px-7 py-4 bg-[var(--surface-subtle)]/75 border-b border-[var(--border-divider)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex flex-col gap-0.5 min-w-0">
                <h2
                  id="new-installment-modal-title"
                  className="text-lg sm:text-[22px] font-bold tracking-tight text-[var(--text-primary)] leading-tight"
                >
                  Nueva Compra por Cuota
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Configura el plan a la izquierda y ajusta cualquier cuota o
                  fecha a la derecha antes de guardar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                aria-label="Cerrar modal"
                className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Cuerpo 2 columnas (7 cols formulario / 5 cols cronograma vivo) */}
            <form
              onSubmit={handleCreatePurchase}
              className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1"
            >
              {/* Columna Izquierda (7 cols): Formulario y Controles de Financiamiento */}
              <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col gap-4 lg:border-r lg:border-[var(--border-divider)]">
                {/* Concepto + Tienda */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-item-name"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Artículo o concepto *
                    </label>
                    <input
                      id="inst-item-name"
                      type="text"
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                      placeholder="Ej: Zapatos deportivos, Mercado..."
                      required
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-sm px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-app-name"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      App, Línea o Tienda
                    </label>
                    <input
                      id="inst-app-name"
                      type="text"
                      value={storeOrPlatform}
                      onChange={(e) => {
                        setStoreOrPlatform(e.target.value);
                        setSelectedCreditLineId('');
                      }}
                      placeholder="Cashea, Krece, Tienda..."
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-sm px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                </div>

                {/* Mis Apps y Líneas Creadas */}
                {scopedLineStats.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Mis apps y líneas creadas
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {scopedLineStats.map((stat) => {
                        const isSelected =
                          selectedCreditLineId === stat.limit.id ||
                          (!selectedCreditLineId &&
                            normalizePlatformKey(storeOrPlatform) ===
                              normalizePlatformKey(stat.displayName));
                        return (
                          <button
                            key={stat.limit.id}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              setSelectedCreditLineId(stat.limit.id);
                              setStoreOrPlatform(stat.displayName);
                              if (
                                stat.limit.defaultInstallments &&
                                stat.limit.defaultInstallments >= 1
                              ) {
                                setInstallmentsCount(
                                  stat.limit.defaultInstallments
                                );
                              }
                            }}
                            className={`text-left px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                              isSelected
                                ? 'bg-[var(--pink-light)]/30 border-[var(--pink-primary)] text-[var(--text-primary)]'
                                : 'bg-[var(--surface-subtle)]/70 border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)]'
                            }`}
                          >
                            <span className="text-xs font-semibold truncate">
                              {stat.displayName}
                            </span>
                            <span
                              className={`text-xs font-semibold font-mono-tabular shrink-0 ${
                                stat.isOver
                                  ? 'text-[var(--expense-color)]'
                                  : 'text-[var(--income-color)]'
                              }`}
                            >
                              {formatearMonto(stat.availableUsd, 'USD', locale)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Plataforma Presets (rounded-full pills) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {['Cashea', 'Krece', 'Chollo', 'Crédito Directo'].map(
                    (plat) => {
                      const active =
                        !selectedCreditLineId &&
                        storeOrPlatform.trim().toLowerCase() ===
                          plat.toLowerCase();
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => {
                            setSelectedCreditLineId('');
                            setStoreOrPlatform(plat);
                          }}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                              : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {plat}
                        </button>
                      );
                    }
                  )}
                </div>

                {/* Categoría + Fecha de compra */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-cat-select"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Categoría
                    </label>
                    <select
                      id="inst-cat-select"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] text-sm px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    >
                      {expenseCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-buy-date"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Fecha de compra
                    </label>
                    <input
                      id="inst-buy-date"
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setPurchaseDate(nextDate);
                        setCustomDatesOverride({});
                        const lookup = obtenerTasaPorFecha(
                          nextDate,
                          appData.rateHistory,
                          officialRate || appData.settings.defaultExchangeRate,
                          appData.transactions
                        );
                        if (lookup.rate && lookup.rate > 0) {
                          const rounded = Number(lookup.rate.toFixed(2));
                          setPurchaseDateMatchedRate(rounded);
                          setInitialCustomRateStr(String(rounded));
                          setPurchaseDateRateHint(
                            lookup.exactMatch || lookup.matchedDate
                              ? `${lookup.sourceLabel}: ${rounded.toFixed(2)} Bs/$`
                              : null
                          );
                        } else {
                          setPurchaseDateMatchedRate(null);
                          setPurchaseDateRateHint(null);
                        }
                      }}
                      required
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] font-mono-tabular text-sm px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                    {purchaseDateRateHint && (
                      <span className="text-[11px] font-medium text-[var(--income-color)]">
                        {purchaseDateRateHint}
                      </span>
                    )}
                  </div>
                </div>

                {/* Monto Total Base + Pago Inicial */}
                <div className="pt-3.5 border-t border-[var(--border-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-total-base"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Monto Total Base (USD) *
                    </label>
                    <input
                      id="inst-total-base"
                      type="text"
                      inputMode="decimal"
                      value={totalAmountStr}
                      onChange={(e) => {
                        setTotalAmountStr(e.target.value);
                        setCustomAmountsOverride({});
                        setLastEditedQuota(null);
                      }}
                      placeholder="120.00"
                      required
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] font-mono-tabular font-semibold text-[15px] px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="inst-initial-pay"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Pago Inicial (USD)
                    </label>
                    <input
                      id="inst-initial-pay"
                      type="text"
                      inputMode="decimal"
                      value={
                        initialPctPreset === 'custom'
                          ? initialPaymentStr
                          : initialPctPreset === 0
                            ? '0.00'
                            : parsedInitialUsd > 0
                              ? parsedInitialUsd.toFixed(2)
                              : ''
                      }
                      onChange={(e) => {
                        setInitialPctPreset('custom');
                        setInitialPaymentStr(e.target.value);
                        setCustomAmountsOverride({});
                        setLastEditedQuota(null);
                      }}
                      placeholder="48.00"
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--income-color)] font-mono-tabular font-semibold text-[15px] px-3.5 py-2.5 focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                </div>

                {/* Porcentaje Inicial Rápido (rounded-full pills) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { pct: 0, label: '0%' },
                    { pct: 25, label: '25%' },
                    { pct: 40, label: '40%' },
                    { pct: 50, label: '50%' },
                    { pct: 60, label: '60%' },
                  ].map((preset) => (
                    <button
                      key={preset.pct}
                      type="button"
                      aria-pressed={initialPctPreset === preset.pct}
                      onClick={() => handleSelectInitialPct(preset.pct)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                        initialPctPreset === preset.pct
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={initialPctPreset === 'custom'}
                    onClick={() => handleSelectInitialPct('custom')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap ${
                      initialPctPreset === 'custom'
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Manual
                  </button>
                </div>

                {/* Frecuencia + Cantidad de cuotas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Frecuencia
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => {
                          setFrequency('biweekly');
                          setCustomDatesOverride({});
                        }}
                        className={`py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                          frequency === 'biweekly'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Quincenal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFrequency('monthly');
                          setCustomDatesOverride({});
                        }}
                        className={`py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                          frequency === 'monthly'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Mensual
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Cantidad de cuotas
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[3, 4, 6, 9, 12].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setInstallmentsCount(n);
                            setCustomDatesOverride({});
                            setCustomAmountsOverride({});
                            setLastEditedQuota(null);
                          }}
                          className={`w-9 h-9 rounded-full text-xs font-mono-tabular font-semibold border transition-colors flex items-center justify-center ${
                            installmentsCount === n
                              ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={36}
                        value={installmentsCount}
                        onChange={(e) => {
                          setInstallmentsCount(
                            Math.max(
                              1,
                              Math.min(36, Number(e.target.value) || 1)
                            )
                          );
                          setCustomDatesOverride({});
                          setCustomAmountsOverride({});
                          setLastEditedQuota(null);
                        }}
                        className="w-12 h-9 px-1.5 text-center text-xs font-mono-tabular font-semibold rounded-full bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                        title="Cantidad personalizada"
                      />
                    </div>
                  </div>
                </div>

                {/* Cuenta y moneda del Pago Inicial (preserva BCV, Bs exacto, comisión y Ya pagada antes) */}
                {(parsedInitialUsd > 0 || initialPctPreset === 'custom') && (
                  <div className="pt-3.5 border-t border-[var(--border-divider)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Pago inicial (
                        <span className="font-mono-tabular text-[var(--text-primary)] font-semibold">
                          {formatearMonto(parsedInitialUsd, 'USD', locale)}
                        </span>
                        )
                      </span>
                      <div className="inline-flex p-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <button
                          type="button"
                          onClick={() => setInitialAlreadyPaidExternally(false)}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            !initialAlreadyPaidExternally
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Descontar hoy
                        </button>
                        <button
                          type="button"
                          onClick={() => setInitialAlreadyPaidExternally(true)}
                          className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            initialAlreadyPaidExternally
                              ? 'bg-[var(--income-color)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Ya pagada antes
                        </button>
                      </div>
                    </div>

                    {!initialAlreadyPaidExternally ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Cuenta origen
                            </label>
                            <select
                              value={initialWalletId}
                              onChange={(e) => {
                                setInitialWalletId(e.target.value);
                                const w = activeWallets.find(
                                  (item) => item.id === e.target.value
                                );
                                if (w) {
                                  setInitialCurrency(w.currency);
                                  if (w.currency === 'USD') {
                                    setIsInitialNominalManual(false);
                                    setInitialNominalManualStr('');
                                  }
                                }
                              }}
                              className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)]"
                            >
                              {activeWallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name} ({w.currency})
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex flex-col gap-1">
                            <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Moneda del pago
                            </label>
                            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                              <button
                                type="button"
                                onClick={() => {
                                  setInitialCurrency('USD');
                                  setIsInitialNominalManual(false);
                                  setInitialNominalManualStr('');
                                }}
                                className={`py-1 rounded-full text-xs font-semibold transition-colors ${
                                  initialCurrency === 'USD'
                                    ? 'bg-[var(--pink-primary)] text-white'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                USD ($)
                              </button>
                              <button
                                type="button"
                                onClick={() => setInitialCurrency('VES')}
                                className={`py-1 rounded-full text-xs font-semibold transition-colors ${
                                  initialCurrency === 'VES'
                                    ? 'bg-[var(--pink-primary)] text-white'
                                    : 'text-[var(--text-secondary)]'
                                }`}
                              >
                                Bolívares (Bs)
                              </button>
                            </div>
                          </div>
                        </div>

                        {initialCurrency === 'VES' && (
                          <div className="space-y-2.5 p-3.5 rounded-xl bg-[var(--surface-subtle)]/70 border border-[var(--border-hairline)]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setInitialRateSource('bcv')}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                    initialRateSource === 'bcv'
                                      ? 'bg-[var(--pink-primary)] text-white'
                                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                                  }`}
                                >
                                  Tasa del día{' '}
                                  {purchaseDateMatchedRate || officialRate
                                    ? `(${formatearTasa(purchaseDateMatchedRate || officialRate || 0, locale)})`
                                    : ''}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setInitialRateSource('manual')}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                                    initialRateSource === 'manual'
                                      ? 'bg-[var(--pink-primary)] text-white'
                                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                                  }`}
                                >
                                  Manual
                                </button>
                                {(initialRateSource === 'manual' ||
                                  !officialRate) && (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={initialCustomRateStr}
                                    onChange={(e) =>
                                      setInitialCustomRateStr(e.target.value)
                                    }
                                    placeholder="Tasa"
                                    className="w-24 px-2.5 py-1 text-xs font-mono-tabular rounded-full bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                  />
                                )}
                              </div>

                              {isInitialNominalManual && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsInitialNominalManual(false);
                                    setInitialNominalManualStr('');
                                  }}
                                  className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline"
                                >
                                  Recalcular automático
                                </button>
                              )}
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  Monto exacto pagado en Bs:
                                </label>
                                {isInitialNominalManual && (
                                  <span className="text-[10px] font-semibold text-[var(--pink-primary)]">
                                    Manual
                                  </span>
                                )}
                              </div>
                              <div className="relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono-tabular text-[var(--text-secondary)] pointer-events-none">
                                  Bs
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={
                                    isInitialNominalManual
                                      ? initialNominalManualStr
                                      : autoInitialVesNominal > 0
                                        ? autoInitialVesNominal.toFixed(2)
                                        : ''
                                  }
                                  onChange={(e) => {
                                    setIsInitialNominalManual(true);
                                    setInitialNominalManualStr(e.target.value);
                                  }}
                                  placeholder="Ej: 18624.37"
                                  className={`w-full pl-9 pr-3 py-2 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] ${
                                    isInitialNominalManual
                                      ? 'border-[var(--pink-primary)]'
                                      : 'border-[var(--border-input)]'
                                  }`}
                                />
                              </div>

                              {isInitialNominalManual &&
                                effectiveInitialRate &&
                                effectiveInitialRate > 0 &&
                                parsedInitialNominalManual > 0 &&
                                (() => {
                                  const impliedUsd = Number(
                                    (
                                      parsedInitialNominalManual /
                                      effectiveInitialRate
                                    ).toFixed(2)
                                  );
                                  const differsFromInitialUsd =
                                    Math.abs(impliedUsd - parsedInitialUsd) >=
                                    0.01;
                                  return (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                                      <span className="text-[var(--text-secondary)]">
                                        Equivale a la tasa:{' '}
                                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                                          {formatearMonto(
                                            impliedUsd,
                                            'USD',
                                            locale
                                          )}
                                        </strong>
                                      </span>
                                      {differsFromInitialUsd && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setInitialPctPreset('custom');
                                            setInitialPaymentStr(
                                              impliedUsd.toFixed(2)
                                            );
                                            setCustomAmountsOverride({});
                                            setLastEditedQuota(null);
                                          }}
                                          className="font-semibold text-[var(--pink-primary)] hover:underline"
                                        >
                                          Ajustar inicial USD a{' '}
                                          {formatearMonto(
                                            impliedUsd,
                                            'USD',
                                            locale
                                          )}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })()}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-[var(--text-secondary)]">
                            Comisión bancaria:
                          </span>
                          <div className="inline-flex flex-wrap items-center gap-1">
                            {(
                              [
                                ['none', 'Ninguna'],
                                ['pago_movil', 'Pago Móvil'],
                                ['transferencia', 'Transferencia'],
                              ] as const
                            ).map(([k, label]) => (
                              <button
                                key={k}
                                type="button"
                                onClick={() => setInitialFeeType(k)}
                                className={`px-2.5 py-1 rounded-full border font-medium transition-colors ${
                                  initialFeeType === k
                                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                                }`}
                              >
                                {label}
                              </button>
                            ))}
                            {initialFeeType !== 'none' &&
                              calculatedInitialFeeNominal > 0 && (
                                <span className="font-mono-tabular font-semibold text-[var(--expense-color)] ml-1">
                                  +
                                  {formatearMonto(
                                    calculatedInitialFeeNominal,
                                    initialCurrency,
                                    locale
                                  )}
                                </span>
                              )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--income-color)] font-medium">
                        La inicial no descontará dinero de tus billeteras
                        actuales.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Columna Derecha (5 cols): Cronograma Editable en Vivo */}
              <div className="lg:col-span-5 p-5 sm:p-6 bg-[var(--surface-subtle)]/55 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-3.5">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                        Cronograma editable ({installmentsCount}{' '}
                        {installmentsCount === 1 ? 'cuota' : 'cuotas'})
                      </h3>
                      <span className="text-xs font-semibold text-[var(--pink-primary)]">
                        {frequency === 'biweekly' ? 'Quincenal' : 'Mensual'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Si tu app muestra otro monto por cuota, edítalo aquí antes
                      de guardar.
                    </p>
                  </div>

                  {/* Acciones rápidas de ajuste */}
                  {(hasCustomAmounts ||
                    (lastEditedQuota &&
                      baseAutoSchedule.length > 1 &&
                      Number(lastEditedQuota.valueStr.replace(',', '.')) >
                        0)) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {lastEditedQuota &&
                        baseAutoSchedule.length > 1 &&
                        Number(lastEditedQuota.valueStr.replace(',', '.')) >
                          0 && (
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyAmountToAllQuotas(
                                lastEditedQuota.valueStr
                              )
                            }
                            className="px-3 py-1 rounded-full text-[11px] font-semibold bg-[var(--surface)] border border-[var(--border-input)] text-[var(--pink-primary)] hover:border-[var(--pink-primary)] transition-colors whitespace-nowrap"
                          >
                            Aplicar $
                            {Number(
                              lastEditedQuota.valueStr.replace(',', '.')
                            ).toFixed(2)}{' '}
                            a todas
                          </button>
                        )}
                      {hasCustomAmounts && (
                        <button
                          type="button"
                          onClick={handleResetCustomAmounts}
                          className="px-3 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] bg-[var(--surface)] whitespace-nowrap"
                        >
                          Restablecer
                        </button>
                      )}
                    </div>
                  )}

                  {previewSchedule.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface)] text-center text-xs text-[var(--text-secondary)]">
                      Ingresa el <strong>Monto Total Base</strong> para generar
                      y ajustar tus cuotas.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                      {/* Tarjeta de Inicial si existe */}
                      {parsedInitialUsd > 0 && (
                        <div className="bg-[var(--surface)]/80 border border-[var(--border-hairline)] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <div className="flex flex-col">
                            <span className="font-semibold text-[var(--income-color)]">
                              Pago inicial
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                              {purchaseDate} ·{' '}
                              {initialAlreadyPaidExternally
                                ? 'Pagada antes'
                                : 'Descuenta hoy'}
                            </span>
                          </div>
                          <div className="text-right font-mono-tabular">
                            <span className="font-bold text-[var(--income-color)] block">
                              {formatearMonto(parsedInitialUsd, 'USD', locale)}
                            </span>
                            {!initialAlreadyPaidExternally &&
                              initialCurrency === 'VES' &&
                              initialBaseNominal > 0 && (
                                <span className="text-[10px] font-semibold text-[var(--pink-primary)] block">
                                  {formatearMonto(
                                    initialBaseNominal,
                                    'VES',
                                    locale
                                  )}
                                </span>
                              )}
                          </div>
                        </div>
                      )}

                      {/* Filas editables estilo tarjetas Stitch */}
                      {previewSchedule.map((item) => {
                        const isMarkedPaidBefore = Boolean(
                          prePaidInstallmentsMap[item.number]
                        );
                        const inputValue =
                          customAmountsOverride[item.number] !== undefined
                            ? customAmountsOverride[item.number]
                            : item.autoAmountUsd.toFixed(2);

                        return (
                          <div
                            key={item.number}
                            className={`bg-[var(--surface)] border rounded-xl p-3 flex items-center justify-between gap-2.5 transition-colors ${
                              isMarkedPaidBefore
                                ? 'border-[var(--income-color)]/45 bg-[var(--income-bg)]/25'
                                : 'border-[var(--border-hairline)]'
                            }`}
                          >
                            <div className="flex flex-col gap-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  Cuota {item.number} de {installmentsCount}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPrePaidInstallmentsMap((prev) => ({
                                      ...prev,
                                      [item.number]: !prev[item.number],
                                    }))
                                  }
                                  title="Marcar si esta cuota ya la pagaste antes de usar la app"
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                                    isMarkedPaidBefore
                                      ? 'bg-[var(--income-color)] text-white border-[var(--income-color)]'
                                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  {isMarkedPaidBefore ? 'Pagada antes' : 'Pendiente'}
                                </button>
                              </div>
                              <input
                                type="date"
                                aria-label={`Fecha cuota ${item.number}`}
                                value={item.dueDate}
                                onChange={(e) =>
                                  setCustomDatesOverride((prev) => ({
                                    ...prev,
                                    [item.number]: e.target.value,
                                  }))
                                }
                                className="bg-transparent border-0 p-0 text-xs font-mono-tabular text-[var(--text-secondary)] focus:outline-none focus:text-[var(--text-primary)] w-fit"
                              />
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                                $
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Monto cuota ${item.number}`}
                                value={inputValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setCustomAmountsOverride((prev) => ({
                                    ...prev,
                                    [item.number]: val,
                                  }));
                                  setLastEditedQuota({
                                    number: item.number,
                                    valueStr: val,
                                  });
                                }}
                                className={`w-24 rounded-lg bg-[var(--surface-subtle)] border px-2.5 py-1.5 text-right text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] ${
                                  item.isAmountEdited
                                    ? 'border-[var(--pink-primary)]'
                                    : 'border-[var(--border-input)]'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Resumen y Acciones de Guardado */}
                <div className="pt-4 border-t border-[var(--border-divider)] flex flex-col gap-3">
                  {parsedTotalUsd > 0 &&
                    Math.abs(planDiffVsBaseUsd) >= 0.01 && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                        Ajuste en cuotas:{' '}
                        <span className="font-mono-tabular">
                          {planDiffVsBaseUsd > 0 ? '+' : ''}
                          {formatearMonto(planDiffVsBaseUsd, 'USD', locale)}
                        </span>{' '}
                        · Total real:{' '}
                        {formatearMonto(scheduleTotalPlanUsd, 'USD', locale)}.
                      </p>
                    )}

                  {(() => {
                    const matchedLimit = findMatchingCreditLimit(
                      appData.creditLineLimits || [],
                      'installments',
                      storeOrPlatform,
                      selectedCreditLineId || undefined
                    );
                    if (!matchedLimit) return null;
                    const lineStat = scopedLineStats.find(
                      (s) => s.limit.id === matchedLimit.id
                    );
                    const currentUsedUsd = lineStat?.usedUsd || 0;
                    const currentFreeUsd = matchedLimit.limitUsd - currentUsedUsd;
                    const pendingNewUsd = Number(
                      previewSchedule
                        .filter((item) => !prePaidInstallmentsMap[item.number])
                        .reduce(
                          (acc, item) => acc + (Number(item.amountUsd) || 0),
                          0
                        )
                        .toFixed(2)
                    );
                    const afterFreeUsd = Number(
                      (currentFreeUsd - pendingNewUsd).toFixed(2)
                    );
                    const exceeds = afterFreeUsd < 0;
                    return (
                      <div
                        className={`rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-1.5 font-mono-tabular ${
                          exceeds
                            ? 'bg-[var(--expense-bg)] border-[var(--expense-color)]/40 text-[var(--expense-color)]'
                            : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="truncate">
                          {getLimitDisplayName(matchedLimit)}
                        </span>
                        <span>
                          Libre tras compra:{' '}
                          <strong
                            className={
                              exceeds
                                ? 'text-[var(--expense-color)]'
                                : 'text-[var(--income-color)]'
                            }
                          >
                            {formatearMonto(afterFreeUsd, 'USD', locale)}
                          </strong>
                        </span>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="text-xs text-[var(--text-secondary)]">
                        Financiado en cuotas
                      </span>
                      <span className="text-[15px] font-semibold font-mono-tabular text-[var(--text-primary)]">
                        {formatearMonto(scheduleFinancedUsd, 'USD', locale)} USD
                      </span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-xs text-[var(--text-secondary)]">
                        Total real del plan
                      </span>
                      <span className="text-[15px] font-semibold font-mono-tabular text-[var(--pink-primary)]">
                        {formatearMonto(scheduleTotalPlanUsd, 'USD', locale)} USD
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-full bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        Guardar compra (
                        {formatearMonto(scheduleTotalPlanUsd, 'USD', locale)})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR APP O LÍNEA DE CUPO */}
      {showCreditLineModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCreditLineModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="credit-line-modal-title"
            className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="px-6 py-4 bg-[var(--surface-subtle)]/75 border-b border-[var(--border-divider)] flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <h3
                  id="credit-line-modal-title"
                  className="text-lg font-bold text-[var(--text-primary)]"
                >
                  {editingCreditLineId
                    ? 'Editar Línea de Cupo'
                    : 'Nueva App / Línea de Cupo'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Define el cupo aprobado de cada app o sub-línea (ej. Cashea
                  Principal / Cotidiana).
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreditLineModal}
                aria-label="Cerrar"
                className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <form onSubmit={handleSubmitCreditLine} className="p-6 space-y-4">
              {/* Plantillas rápidas */}
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_INSTALLMENT_LINE_PRESETS.map((preset) => {
                  const active =
                    normalizePlatformKey(linePlatformInput) ===
                      normalizePlatformKey(preset.platformName) &&
                    normalizePlatformKey(lineNameInput) ===
                      normalizePlatformKey(preset.lineName || '');
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => openNewCreditLineModal(preset)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    App o Plataforma *
                  </label>
                  <input
                    type="text"
                    required
                    value={linePlatformInput}
                    onChange={(e) => setLinePlatformInput(e.target.value)}
                    placeholder="Ej: Cashea, Krece, Chollo..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Línea (opcional)
                  </label>
                  <input
                    type="text"
                    value={lineNameInput}
                    onChange={(e) => setLineNameInput(e.target.value)}
                    placeholder="Principal / Cotidiana"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <div className="flex items-center gap-1 pt-0.5">
                    {[
                      { label: 'Única', val: '' },
                      { label: 'Principal', val: 'Principal' },
                      { label: 'Cotidiana', val: 'Cotidiana' },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setLineNameInput(opt.val)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors ${
                          normalizePlatformKey(lineNameInput) ===
                          normalizePlatformKey(opt.val)
                            ? 'bg-[var(--pink-light)]/60 border-[var(--pink-primary)] text-[var(--pink-primary)]'
                            : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Cupo Aprobado (USD) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={lineLimitUsdInput}
                    onChange={(e) => setLineLimitUsdInput(e.target.value)}
                    placeholder="250.00"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-semibold rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Cuotas default
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="48"
                    value={lineDefaultInstallmentsInput}
                    onChange={(e) =>
                      setLineDefaultInstallmentsInput(e.target.value)
                    }
                    placeholder="3"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Nivel / Nota
                  </label>
                  <input
                    type="text"
                    value={lineNotesInput}
                    onChange={(e) => setLineNotesInput(e.target.value)}
                    placeholder="Ej: Nivel 5"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeCreditLineModal}
                  className="px-4 py-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {editingCreditLineId ? 'Actualizar línea' : 'Guardar línea'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para pagar 1 cuota, varias cuotas o abonar otro monto en USD o Bs */}
      <PayInstallmentModal
        isOpen={Boolean(payingTarget)}
        onClose={() => setPayingTarget(null)}
        purchase={payingTarget?.purchase || null}
        installment={payingTarget?.installment || null}
        wallets={appData.wallets || []}
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        preferManualByDefault={appData.settings.preferManualRateByDefault}
        rateHistory={appData.rateHistory}
        existingTransactions={appData.transactions}
        locale={locale}
        onConfirmPay={handleConfirmPayInstallment}
      />
    </div>
  );
};
