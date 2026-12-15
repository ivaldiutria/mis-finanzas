import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  DollarSign,
  Info,
  Landmark,
  Layers,
  Percent,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  Category,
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
  UpcomingInstallmentItem,
} from '../utils/installmentsController';
import {
  buildScopedLineStats,
  CreditLimitPanel,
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

  // Estado del formulario de nueva compra a cuotas
  const [showCreateForm, setShowCreateForm] = useState<boolean>(
    creditPurchases.length === 0
  );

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

  const { lineStats: scopedLineStats } = useMemo(
    () =>
      buildScopedLineStats({
        scope: 'installments',
        creditLineLimits: appData.creditLineLimits || [],
        creditPurchases,
      }),
    [appData.creditLineLimits, creditPurchases]
  );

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
      {/* CABECERA EJECUTIVA + STRIP DE INDICADORES CON HAIRLINES */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)]">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--pink-primary)]">
                Financiamiento Comercial
              </span>
              {officialRate && (
                <>
                  <span>·</span>
                  <span className="font-mono-tabular">
                    BCV {formatearTasa(officialRate, locale)} Bs/$
                  </span>
                </>
              )}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Compras por Cuota
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Ajusta las cuotas exactas de tu app real, controla vencimientos y
              liquida 1 o varias cuotas en un solo movimiento.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 self-start sm:self-auto shrink-0 whitespace-nowrap ${
              showCreateForm
                ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)]'
                : 'bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)]'
            }`}
          >
            {showCreateForm ? (
              <>
                <X className="w-4 h-4" />
                <span>Cerrar formulario</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>Nueva compra</span>
              </>
            )}
          </button>
        </div>

        {/* Tira de 4 KPIs Financieros separada por hairlines 1px */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
          <div className="p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Saldo Real Disponible
            </div>
            <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
              {displayMonto(
                resumenMes.dineroDisponibleEstimadoUsd,
                'USD',
                locale
              )}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Liquidez actual en cuentas
            </p>
          </div>

          <div className="p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Deuda Pendiente en Cuotas
            </div>
            <div className="text-xl font-bold font-mono-tabular text-[var(--expense-color)]">
              -{displayMonto(summary.totalFinancedPendingUsd, 'USD', locale)}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
              {summary.pendingInstallmentsCount} cuota(s) ·{' '}
              {summary.activePurchasesCount} plan(es)
            </p>
          </div>

          <div className="p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Saldo Libre Proyectado
            </div>
            <div className="text-xl font-bold font-mono-tabular text-[var(--pink-primary)]">
              {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Disponible tras cubrir cuotas
            </p>
          </div>

          <div className="p-5 space-y-1">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Próximo Vencimiento
            </div>
            {summary.nextDueInstallment ? (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                    {displayMonto(
                      summary.nextDueInstallment.remainingUsd,
                      'USD',
                      locale
                    )}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    {summary.nextDueInstallment.installment.dueDate}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {summary.nextDueInstallment.storeOrPlatform} · Cuota #
                  {summary.nextDueInstallment.installment.number} (
                  {summary.nextDueInstallment.concept})
                </p>
              </>
            ) : (
              <>
                <div className="text-lg font-bold text-[var(--income-color)]">
                  Al día
                </div>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Sin cuotas pendientes
                </p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* PANEL DE CONTROL DE APPS Y LÍNEAS DE CUPO (Cashea Principal / Cotidiana, Krece, Tiendas) */}
      <CreditLimitPanel
        scope="installments"
        creditLineLimits={appData.creditLineLimits || []}
        creditPurchases={creditPurchases}
        suggestedPresets={['Cashea', 'Krece', 'Chollo', 'Crédito Directo']}
        activeRate={officialRate}
        locale={locale}
        onSaveLimit={handleSaveCreditLimit}
        onDeleteLimit={handleDeleteCreditLimit}
        onAssignLegacyPlatform={handleAssignLegacyPlatform}
      />

      {/* FORMULARIO LIMPIO DE REGISTRO CON EDICIÓN DE MONTO POR CUOTA */}
      {showCreateForm && (
        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-6 py-4 bg-[var(--surface-subtle)]/50 border-b border-[var(--border-hairline)] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Nueva Compra por Cuota
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Completa los datos básicos a la izquierda y ajusta el monto o
                fecha de cada cuota a la derecha si difiere de tu app.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] shrink-0"
              aria-label="Cerrar formulario"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreatePurchase}>
            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
              {/* COLUMNA IZQUIERDA: DATOS ESENCIALES Y PAGO INICIAL */}
              <div className="lg:col-span-6 p-6 space-y-5">
                {/* 1. Qué compraste y en qué app */}
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Artículo o concepto *
                      </label>
                      <input
                        type="text"
                        value={concept}
                        onChange={(e) => setConcept(e.target.value)}
                        placeholder="Ej: Zapatos, Mercado, Celular..."
                        required
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        App, Línea o Tienda
                      </label>
                      <input
                        type="text"
                        value={storeOrPlatform}
                        onChange={(e) => {
                          setStoreOrPlatform(e.target.value);
                          setSelectedCreditLineId('');
                        }}
                        placeholder="Cashea · Principal, Krece, Tienda..."
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>
                  </div>

                  {/* Selección directa de Apps / Líneas creadas + atajos rápidos */}
                  {scopedLineStats.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Mis Apps y Líneas Creadas
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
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
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors flex items-center gap-1.5 ${
                                isSelected
                                  ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                  : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]'
                              }`}
                            >
                              <span>{stat.displayName}</span>
                              <span
                                className={`font-mono-tabular text-[10px] ${
                                  isSelected
                                    ? 'text-white/90'
                                    : stat.isOver
                                      ? 'text-rose-500'
                                      : 'text-emerald-500'
                                }`}
                              >
                                ({formatearMonto(stat.availableUsd, 'USD', locale)})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {['Cashea', 'Krece', 'Chollo', 'Crédito Directo'].map(
                      (plat) => (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => {
                            setSelectedCreditLineId('');
                            setStoreOrPlatform(plat);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                            !selectedCreditLineId &&
                            storeOrPlatform.trim().toLowerCase() ===
                              plat.toLowerCase()
                              ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {plat}
                        </button>
                      )
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Categoría
                      </label>
                      <select
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)]"
                      >
                        {expenseCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Fecha de compra
                      </label>
                      <input
                        type="date"
                        value={purchaseDate}
                        onChange={(e) => {
                          const nextDate = e.target.value;
                          setPurchaseDate(nextDate);
                          setCustomDatesOverride({});
                          const lookup = obtenerTasaPorFecha(
                            nextDate,
                            appData.rateHistory,
                            officialRate ||
                              appData.settings.defaultExchangeRate,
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
                        className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)]"
                      />
                      {purchaseDateRateHint && (
                        <p className="mt-1 text-[10px] font-medium text-emerald-500">
                          {purchaseDateRateHint}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Monto Total, Inicial y Cuotas */}
                <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Monto Total Base (USD) *
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={totalAmountStr}
                        onChange={(e) => {
                          setTotalAmountStr(e.target.value);
                          setCustomAmountsOverride({});
                          setLastEditedQuota(null);
                        }}
                        placeholder="Ej: 120.00"
                        required
                        className="w-full px-3 py-2 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Pago Inicial (USD)
                      </label>
                      <input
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
                        placeholder="Ej: 48.00"
                        className="w-full px-3 py-2 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--income-color)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>
                  </div>

                  {/* Porcentaje Inicial Rápido */}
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
                        onClick={() => handleSelectInitialPct(preset.pct)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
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
                      onClick={() => handleSelectInitialPct('custom')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        initialPctPreset === 'custom'
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Manual
                    </button>
                  </div>

                  {/* Frecuencia y Cantidad de cuotas */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Frecuencia
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFrequency('biweekly');
                            setCustomDatesOverride({});
                          }}
                          className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                            frequency === 'biweekly'
                              ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)]'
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
                          className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                            frequency === 'monthly'
                              ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                              : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                          }`}
                        >
                          Mensual
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Cantidad de cuotas
                      </label>
                      <div className="flex items-center gap-1">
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
                            className={`flex-1 py-2 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors ${
                              installmentsCount === n
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)]'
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
                          className="w-12 px-1.5 py-2 text-center text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)]"
                          title="Cantidad personalizada"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Cuenta del Pago Inicial (colapsable limpio) */}
                {(parsedInitialUsd > 0 || initialPctPreset === 'custom') && (
                  <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Pago inicial ({formatearMonto(parsedInitialUsd, 'USD', locale)})
                      </span>
                      <div className="inline-flex p-0.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <button
                          type="button"
                          onClick={() => setInitialAlreadyPaidExternally(false)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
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
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                            initialAlreadyPaidExternally
                              ? 'bg-emerald-600 text-white'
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
                          <div>
                            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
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

                          <div>
                            <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                              Moneda del pago
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setInitialCurrency('USD');
                                  setIsInitialNominalManual(false);
                                  setInitialNominalManualStr('');
                                }}
                                className={`py-2 rounded-xl text-xs font-medium border ${
                                  initialCurrency === 'USD'
                                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                                }`}
                              >
                                USD ($)
                              </button>
                              <button
                                type="button"
                                onClick={() => setInitialCurrency('VES')}
                                className={`py-2 rounded-xl text-xs font-medium border ${
                                  initialCurrency === 'VES'
                                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                                }`}
                              >
                                Bolívares (Bs)
                              </button>
                            </div>
                          </div>
                        </div>

                        {initialCurrency === 'VES' && (
                          <div className="space-y-2 p-3 rounded-xl bg-[var(--surface-subtle)]/70 border border-[var(--border-hairline)]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setInitialRateSource('bcv')}
                                  className={`px-2 py-1 rounded-md text-[11px] font-medium ${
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
                                  className={`px-2 py-1 rounded-md text-[11px] font-medium ${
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
                                    className="w-24 px-2 py-1 text-xs font-mono-tabular rounded-lg bg-[var(--surface)] border border-[var(--border-input)]"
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
                                  Monto exacto pagado en Bs (editable dígito a dígito):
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
                                parsedInitialNominalManual > 0 && (() => {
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
                          <div className="inline-flex items-center gap-1">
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
                                className={`px-2 py-1 rounded-md border transition-colors ${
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
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        La inicial no descontará dinero de tus billeteras actuales.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* COLUMNA DERECHA: CRONOGRAMA EDITABLE DE CUOTAS */}
              <div className="lg:col-span-6 p-6 bg-[var(--surface-subtle)]/35 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text-primary)]">
                        Cronograma editable ({installmentsCount}{' '}
                        {installmentsCount === 1 ? 'cuota' : 'cuotas'})
                      </h4>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Si tu app muestra otro monto por cuota, edítalo directo
                        aquí abajo antes de guardar.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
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
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface)] border border-[var(--border-input)] text-[var(--pink-primary)] hover:border-[var(--pink-primary)] transition-colors whitespace-nowrap"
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
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] bg-[var(--surface)] whitespace-nowrap"
                        >
                          Restablecer
                        </button>
                      )}
                    </div>
                  </div>

                  {previewSchedule.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface)] text-center text-xs text-[var(--text-secondary)]">
                      Ingresa el <strong>Monto Total Base</strong> para generar y
                      ajustar tus cuotas.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] overflow-hidden">
                      {/* Fila 0: Inicial */}
                      <div className="px-3.5 py-2.5 bg-[var(--surface-subtle)]/60 border-b border-[var(--border-hairline)] flex items-center justify-between text-xs">
                        <div>
                          <span className="font-semibold text-[var(--income-color)]">
                            Inicial · {purchaseDate}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] ml-2">
                            {initialAlreadyPaidExternally
                              ? 'Pagada antes'
                              : parsedInitialUsd > 0
                                ? 'Descuenta hoy'
                                : 'Sin inicial'}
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

                      {/* Filas editables de cada cuota */}
                      <div className="divide-y divide-[var(--border-hairline)] max-h-72 overflow-y-auto">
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
                              className={`px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs ${
                                isMarkedPaidBefore ? 'bg-emerald-500/[0.04]' : ''
                              }`}
                            >
                              <div className="min-w-[78px]">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  Cuota #{item.number}
                                </span>
                                {item.isAmountEdited && (
                                  <span className="block text-[10px] text-[var(--pink-primary)] font-medium">
                                    Ajustada
                                  </span>
                                )}
                              </div>

                              <input
                                type="date"
                                value={item.dueDate}
                                onChange={(e) =>
                                  setCustomDatesOverride((prev) => ({
                                    ...prev,
                                    [item.number]: e.target.value,
                                  }))
                                }
                                className="px-2 py-1 text-[11px] font-mono-tabular rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)]"
                              />

                              <div className="relative w-28 shrink-0">
                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular text-[var(--text-secondary)] pointer-events-none">
                                  $
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  aria-label={`Monto de cuota ${item.number} en USD`}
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
                                  className={`w-full pl-5 pr-2 py-1 text-right text-xs font-mono-tabular font-bold rounded-lg bg-[var(--surface-subtle)] border text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] ${
                                    item.isAmountEdited
                                      ? 'border-[var(--pink-primary)]'
                                      : 'border-[var(--border-input)]'
                                  }`}
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  setPrePaidInstallmentsMap((prev) => ({
                                    ...prev,
                                    [item.number]: !prev[item.number],
                                  }))
                                }
                                title="Marcar si esta cuota ya la pagaste antes de usar la app"
                                className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                                  isMarkedPaidBefore
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {isMarkedPaidBefore ? 'Pagada antes' : 'Pendiente'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Cuadre del Plan + Botón Guardar */}
                <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      Financiado en cuotas:{' '}
                      <strong className="font-mono-tabular text-[var(--text-primary)]">
                        {formatearMonto(scheduleFinancedUsd, 'USD', locale)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      Total real del plan:{' '}
                      <strong className="font-mono-tabular text-[var(--pink-primary)]">
                        {formatearMonto(scheduleTotalPlanUsd, 'USD', locale)}
                      </strong>
                    </span>
                  </div>

                  {parsedTotalUsd > 0 &&
                    Math.abs(planDiffVsBaseUsd) >= 0.01 && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                        Diferencia por ajuste de cuotas:{' '}
                        <span className="font-mono-tabular">
                          {planDiffVsBaseUsd > 0 ? '+' : ''}
                          {formatearMonto(planDiffVsBaseUsd, 'USD', locale)}
                        </span>{' '}
                        · Se guardará con el total real de{' '}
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
                        .reduce((acc, item) => acc + (Number(item.amountUsd) || 0), 0)
                        .toFixed(2)
                    );
                    const afterFreeUsd = Number(
                      (currentFreeUsd - pendingNewUsd).toFixed(2)
                    );
                    const exceeds = afterFreeUsd < 0;
                    return (
                      <div
                        className={`rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 font-mono-tabular ${
                          exceeds
                            ? 'bg-rose-500/10 border-rose-500/35 text-rose-500'
                            : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span>
                          Cupo {getLimitDisplayName(matchedLimit)}: libre{' '}
                          <strong className="text-[var(--text-primary)]">
                            {formatearMonto(currentFreeUsd, 'USD', locale)}
                          </strong>
                        </span>
                        <span>
                          Tras esta compra:{' '}
                          <strong
                            className={
                              exceeds ? 'text-rose-500' : 'text-emerald-500'
                            }
                          >
                            {formatearMonto(afterFreeUsd, 'USD', locale)}
                          </strong>
                          {exceeds ? ' (excede límite)' : ' disponible'}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 text-xs font-medium rounded-xl bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-input)]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] flex items-center gap-1.5"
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
            </div>
          </form>
        </div>
      )}

      {/* AGENDA COMPACTA DE PRÓXIMOS VENCIMIENTOS */}
      {summary.upcomingInstallments.length > 0 && (
        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--pink-primary)]" />
              <h3 className="text-xs font-bold text-[var(--text-primary)]">
                Próximos vencimientos ({summary.upcomingInstallments.length})
              </h3>
            </div>
            {summary.upcomingInstallments.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllUpcoming((prev) => !prev)}
                className="text-xs font-medium text-[var(--pink-primary)] hover:underline whitespace-nowrap"
              >
                {showAllUpcoming
                  ? 'Ver menos'
                  : `Ver todos (${summary.upcomingInstallments.length})`}
              </button>
            )}
          </div>

          <div className="divide-y divide-[var(--border-hairline)]">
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
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-tabular text-xs font-medium text-[var(--text-secondary)] shrink-0">
                      {item.installment.dueDate}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {item.concept}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {item.storeOrPlatform} · Cuota #
                        {item.installment.number}/{item.totalInstallments} ·{' '}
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
                          className="px-3 py-1.5 rounded-lg bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold transition-colors whitespace-nowrap"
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
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-emerald-600 text-[11px] font-medium transition-colors whitespace-nowrap"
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
        </div>
      )}

      {/* PLANES DE FINANCIAMIENTO */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Mis Compras a Crédito
            </h3>
            <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
              {filteredPurchases.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar compra o app..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
              />
            </div>

            <div className="inline-flex p-1 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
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
                  onClick={() => setFilterStatus(tab.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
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
        </div>

        {filteredPurchases.length === 0 ? (
          <div className="bg-[var(--surface)] p-10 rounded-2xl border border-[var(--border-hairline)] text-center space-y-3">
            <ShoppingBag className="w-7 h-7 text-[var(--pink-primary)] mx-auto opacity-80" />
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              No hay compras financiadas en esta vista
            </h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              Registra tus compras con Cashea, Krece u otras tiendas y ajusta
              cada cuota a lo que ves en tu aplicación real.
            </p>
            {!showCreateForm && (
              <button
                type="button"
                onClick={() => setShowCreateForm(true)}
                className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar compra</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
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
                <div
                  key={purchase.id}
                  className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden"
                >
                  <div className="p-5 space-y-3.5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--pink-primary)]">
                            {purchase.storeOrPlatform}
                          </span>
                          <span>·</span>
                          <span>{getCategoryName(purchase.categoryId)}</span>
                          <span>·</span>
                          <span className="font-mono-tabular">
                            {purchase.purchaseDate}
                          </span>
                          <span>·</span>
                          <span
                            className={`font-semibold ${
                              purchase.status === 'completed'
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {purchase.status === 'completed'
                              ? 'Liquidada 100%'
                              : `${paidInstallments.length}/${purchase.installmentsCount} cuotas`}
                          </span>
                        </div>

                        <h4 className="text-base font-bold text-[var(--text-primary)] truncate">
                          {purchase.concept}
                        </h4>
                      </div>

                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-5 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--border-hairline)]">
                        <div className="flex items-center gap-5 font-mono-tabular">
                          <div>
                            <span className="text-[10px] text-[var(--text-secondary)] block">
                              Total
                            </span>
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {displayMonto(
                                purchase.totalAmountUsd,
                                'USD',
                                locale
                              )}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-[var(--text-secondary)] block">
                              Pagado ({progressPct}%)
                            </span>
                            <span className="text-sm font-bold text-[var(--income-color)]">
                              {displayMonto(totalPaidSoFarUsd, 'USD', locale)}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] text-[var(--text-secondary)] block">
                              Resta
                            </span>
                            <span
                              className={`text-sm font-bold ${
                                remainingDebtUsd > 0
                                  ? 'text-[var(--expense-color)]'
                                  : 'text-[var(--text-secondary)]'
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
                              className="px-3.5 py-2 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pagar</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => toggleExpandPurchase(purchase.id)}
                            className="px-2.5 py-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>{isExpanded ? 'Ocultar' : 'Cuotas'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePurchase(purchase)}
                            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-subtle)] transition-colors"
                            title="Eliminar compra"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Barra de progreso segmentada limpia */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 h-1.5 w-full">
                        {purchase.initialPaymentUsd > 0 && (
                          <div
                            className="h-full rounded-l-full bg-emerald-500"
                            style={{
                              width: `${Math.max(
                                10,
                                Math.round(
                                  (purchase.initialPaymentUsd /
                                    Math.max(1, purchase.totalAmountUsd)) *
                                    100
                                )
                              )}%`,
                            }}
                            title={`Inicial: ${displayMonto(
                              purchase.initialPaymentUsd,
                              'USD',
                              locale
                            )}`}
                          />
                        )}

                        {purchase.installments.map((inst, idx) => {
                          const { paidUsd: instPaidUsd } =
                            obtenerEstadoAbonosCuotaCompra(inst);
                          const fillPct =
                            inst.amountUsd > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (instPaidUsd / inst.amountUsd) * 100
                                  )
                                )
                              : 100;
                          const isLast =
                            idx === purchase.installments.length - 1;

                          return (
                            <div
                              key={inst.id}
                              className={`flex-1 h-full bg-[var(--surface-subtle)] overflow-hidden ${
                                isLast ? 'rounded-r-full' : 'rounded-xs'
                              }`}
                            >
                              <div
                                className={`h-full transition-all duration-300 ${
                                  inst.status === 'paid'
                                    ? 'bg-[var(--pink-primary)]'
                                    : instPaidUsd > 0
                                      ? 'bg-amber-500'
                                      : 'bg-transparent'
                                }`}
                                style={{ width: `${fillPct}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span>
                          Inicial:{' '}
                          <strong className="font-mono-tabular text-[var(--text-primary)]">
                            {displayMonto(
                              purchase.initialPaymentUsd,
                              'USD',
                              locale
                            )}
                          </strong>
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
                    </div>
                  </div>

                  {/* DESGLOSE DE CUOTAS */}
                  {isExpanded && (
                    <div className="border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/25 divide-y divide-[var(--border-hairline)]">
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
                            className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--surface-subtle)]/60 transition-colors"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                                <span className="font-semibold text-[var(--text-primary)]">
                                  Cuota #{inst.number}
                                </span>
                                <span className="text-[var(--text-secondary)]">
                                  ·
                                </span>
                                <span className="font-mono-tabular text-[var(--text-secondary)]">
                                  {isPaid
                                    ? inst.alreadyPaidExternally
                                      ? `Cubierta antes (${inst.paidAt || inst.dueDate})`
                                      : `Pagada ${inst.paidAt} · ${getWalletName(inst.paidWalletId)}`
                                    : `Vence ${inst.dueDate}`}
                                </span>
                                <span className="text-[var(--text-secondary)]">
                                  ·
                                </span>
                                <span
                                  className={`text-[11px] font-medium ${
                                    isPaid
                                      ? 'text-[var(--income-color)]'
                                      : hasPartialPayments
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {isPaid
                                    ? inst.alreadyPaidExternally
                                      ? 'Sin descuento'
                                      : 'Pagada'
                                    : hasPartialPayments
                                      ? `Abonado ${displayMonto(instPaidUsd, 'USD', locale)}`
                                      : 'Pendiente'}
                                </span>
                              </div>

                              {isPaid &&
                                !inst.alreadyPaidExternally &&
                                inst.paidCurrency === 'VES' &&
                                inst.paidAmountNominal && (
                                  <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                                    Bs{' '}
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
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                                  {partialPayments.map((abono) => (
                                    <span
                                      key={abono.id}
                                      className="inline-flex items-center gap-1"
                                    >
                                      <strong className="text-[var(--text-primary)]">
                                        {displayMonto(
                                          abono.amountUsd,
                                          'USD',
                                          locale
                                        )}
                                      </strong>
                                      <span>
                                        ({abono.date}
                                        {abono.alreadyPaidExternally
                                          ? ' · Antes'
                                          : ` · ${getWalletName(abono.walletId)}`}
                                        )
                                      </span>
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
                            </div>

                            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                              <div className="text-left sm:text-right font-mono-tabular">
                                <span className="text-sm font-bold text-[var(--text-primary)] block">
                                  {displayMonto(
                                    isPaid ? inst.amountUsd : instRemainingUsd,
                                    'USD',
                                    locale
                                  )}
                                </span>
                                {!isPaid && hasPartialPayments && (
                                  <span className="text-[10px] text-[var(--text-secondary)]">
                                    de{' '}
                                    {displayMonto(
                                      inst.amountUsd,
                                      'USD',
                                      locale
                                    )}
                                  </span>
                                )}
                              </div>

                              {!isPaid ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPayingTarget({
                                        purchase,
                                        installment: inst,
                                      })
                                    }
                                    className="py-1 px-2.5 rounded-lg bg-[var(--pink-primary)] text-white text-[11px] font-semibold hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap"
                                  >
                                    Pagar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuickMarkPaidBefore(purchase, inst)
                                    }
                                    className="py-1 px-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-emerald-600 text-[11px] font-medium transition-colors whitespace-nowrap"
                                    title="Marcar como pagada antes sin descontar de billeteras"
                                  >
                                    Ya pagada
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRevertInstallment(purchase, inst)
                                  }
                                  className="py-1 px-2 rounded-lg text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent hover:border-[var(--border-hairline)] flex items-center gap-1 whitespace-nowrap"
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
                </div>
              );
            })}
          </div>
        )}
      </div>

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
