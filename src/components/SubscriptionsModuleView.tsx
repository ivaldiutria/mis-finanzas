import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Edit3,
  History,
  Info,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  CurrencyCode,
  ExchangeRateSource,
  MonthlyFinancialSummary,
  Subscription,
  SubscriptionFrequency,
  SubscriptionPartialPayment,
  SubscriptionPaymentRecord,
  SubscriptionStatus,
  WalletAccount,
} from '../types/finance';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { obtenerFechaLocalIso } from '../utils/calculations';
import {
  actualizarSuscripcionEnAppData,
  alternarEstadoSuscripcionEnAppData,
  avanzarFechaSiguienteCiclo,
  calcularResumenSuscripciones,
  crearSuscripcion,
  editarAbonoSuscripcionEnAppData,
  eliminarAbonoSuscripcionEnAppData,
  eliminarPagoHistorialSuscripcionEnAppData,
  eliminarSuscripcionEnAppData,
  HistoricalSubscriptionPaymentInput,
  obtenerEstadoAbonosSuscripcion,
  PaySubscriptionInput,
  registrarPagoHistoricoSuscripcionEnAppData,
  registrarPagoSuscripcionEnAppData,
  UpdateSubscriptionPartialInput,
} from '../utils/subscriptionsController';
import { PushModuleInlineBar } from './PushNotificationCenter';
import { UsdToVesHelper } from './UsdToVesHelper';
import { SubscriptionHistoryModal } from './SubscriptionHistoryModal';
import { sanitizeDecimalInput, parseNumberInput } from '../utils/numberFormat';

interface PaySubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscription: Subscription | null;
  wallets: WalletAccount[];
  officialRate: number | null;
  defaultManualRate: number | null;
  preferManualByDefault?: boolean;
  initialAlreadyPaidExternally?: boolean;
  locale?: string;
  onConfirmPay: (subId: string, payment: PaySubscriptionInput) => void;
  editingPartial?: SubscriptionPartialPayment | null;
  onConfirmEditPartial?: (
    subId: string,
    partialId: string,
    changes: UpdateSubscriptionPartialInput
  ) => void;
}

/**
 * MODAL DE CONFIRMACIÓN DE PAGO / EDICIÓN DE ABONO DE SUSCRIPCIÓN:
 * Genera un egreso estándar ('completed') en la billetera seleccionada
 * (aplicando la tasa oficial BCV o tasa manual) o modifica un abono existente.
 */
export const PaySubscriptionModal: React.FC<PaySubscriptionModalProps> = ({
  isOpen,
  onClose,
  subscription,
  wallets,
  officialRate,
  defaultManualRate,
  preferManualByDefault = false,
  initialAlreadyPaidExternally = false,
  locale = 'es-VE',
  onConfirmPay,
  editingPartial = null,
  onConfirmEditPartial,
}) => {
  const activeWallets = useMemo(
    () => wallets.filter((w) => w.active && !w.isThirdPartyExpenseAccount),
    [wallets]
  );

  const isEditingPartial = Boolean(editingPartial);
  const needsConversionRate =
    currencyIsVesNeeded(subscription) || false;

  const [paidDate, setPaidDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [walletId, setWalletId] = useState<string>(
    () => activeWallets[0]?.id || 'wallet_zelle'
  );
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [rateSource, setRateSource] = useState<ExchangeRateSource>(() =>
    preferManualByDefault && defaultManualRate ? 'manual' : 'bcv'
  );
  const [customRateStr, setCustomRateStr] = useState<string>(() =>
    defaultManualRate
      ? String(defaultManualRate)
      : officialRate
        ? String(officialRate)
        : ''
  );
  const [paymentMode, setPaymentMode] = useState<'full' | 'partial'>('full');
  const [alreadyPaidExternally, setAlreadyPaidExternally] = useState<boolean>(false);
  const [amountInputStr, setAmountInputStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Método de pago y comisión bancaria
  const [paymentMethod, setPaymentMethod] = useState<string>('Tarjeta / Débito');
  const [isInterbankTransfer, setIsInterbankTransfer] = useState<boolean>(false);
  const [interbankFeeType, setInterbankFeeType] = useState<'pago_movil' | 'transferencia'>('pago_movil');
  const [interbankFeeTransferMode, setInterbankFeeTransferMode] = useState<'percent' | 'fixed_ves'>('fixed_ves');
  const [interbankFeeValueStr, setInterbankFeeValueStr] = useState<string>('0.3');

  function currencyIsVesNeeded(sub: Subscription | null): boolean {
    return Boolean(sub && sub.currency === 'VES');
  }

  const showRateControls =
    currency === 'VES' || (subscription?.currency === 'VES');

  const selectedWalletObj = useMemo(
    () => activeWallets.find((w) => w.id === walletId),
    [activeWallets, walletId]
  );

  const effectiveRate = useMemo(() => {
    if (!showRateControls && !needsConversionRate) return null;
    if (rateSource === 'bcv' && officialRate && officialRate > 0) {
      return officialRate;
    }
    const parsed = Number(customRateStr.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [showRateControls, needsConversionRate, rateSource, officialRate, customRateStr]);

  const applyWalletFeeDefaults = (
    w: WalletAccount | undefined,
    feeType: 'pago_movil' | 'transferencia',
    curr: CurrencyCode
  ) => {
    if (feeType === 'pago_movil') {
      const pct = w?.comisionPagoMovil !== undefined ? w.comisionPagoMovil : 0.3;
      setInterbankFeeValueStr(String(pct));
    } else {
      const mode: 'percent' | 'fixed_ves' =
        curr === 'VES'
          ? w?.comisionTransferenciaTipo || (w?.isBonusCard ? 'percent' : 'fixed_ves')
          : 'percent';
      setInterbankFeeTransferMode(mode);
      const val =
        w?.comisionTransferencia !== undefined
          ? w.comisionTransferencia
          : mode === 'fixed_ves'
            ? 54
            : 1.5;
      setInterbankFeeValueStr(String(val));
    }
  };

  // Sincronizar valores iniciales al abrir el modal con la suscripción seleccionada (o abono en edición)
  useEffect(() => {
    if (!subscription || !isOpen) return;
    setError(null);

    if (editingPartial) {
      const wasExternal =
        Boolean(editingPartial.alreadyPaidExternally) ||
        !editingPartial.linkedTransactionId;
      setPaidDate(editingPartial.date);
      setWalletId(editingPartial.walletId || activeWallets[0]?.id || 'wallet_zelle');
      setCurrency(editingPartial.paymentCurrency);
      setPaymentMode('partial');
      setAlreadyPaidExternally(wasExternal);
      setNotes(editingPartial.notes || '');
      setIsInterbankTransfer(false);

      const usedPartialRate = editingPartial.exchangeRate;
      const matchesOfficial =
        usedPartialRate &&
        officialRate &&
        Math.abs(usedPartialRate - officialRate) < 0.005;

      if (usedPartialRate && usedPartialRate > 0 && !matchesOfficial) {
        setRateSource('manual');
        setCustomRateStr(String(Number(usedPartialRate.toFixed(2))));
      } else if (officialRate && officialRate > 0 && (matchesOfficial || !preferManualByDefault)) {
        setRateSource('bcv');
        const fallbackMan =
          defaultManualRate && defaultManualRate > 0
            ? defaultManualRate
            : officialRate;
        setCustomRateStr(String(Number(fallbackMan.toFixed(2))));
      } else {
        setRateSource(preferManualByDefault && defaultManualRate ? 'manual' : 'bcv');
        const initMan =
          usedPartialRate || defaultManualRate || officialRate || subscription.exchangeRate || 0;
        setCustomRateStr(initMan > 0 ? String(Number(initMan.toFixed(2))) : '');
      }

      setAmountInputStr(editingPartial.paymentAmountNominal.toFixed(2));
      return;
    }

    setPaidDate(obtenerFechaLocalIso());
    setPaymentMode('full');
    setAlreadyPaidExternally(Boolean(initialAlreadyPaidExternally));
    setNotes('');

    const preferredWallet =
      activeWallets.find((w) => w.id === subscription.defaultWalletId) ||
      activeWallets.find((w) => w.currency === subscription.currency) ||
      activeWallets[0];

    const initialWalletId = preferredWallet?.id || 'wallet_zelle';
    const initialCurrency: CurrencyCode =
      preferredWallet?.currency === 'VES'
        ? 'VES'
        : subscription.currency === 'VES'
          ? 'VES'
          : 'USD';

    setWalletId(initialWalletId);
    setCurrency(initialCurrency);

    const defaultPm =
      initialCurrency === 'VES' ? 'Pago Móvil' : 'Tarjeta / Débito';
    setPaymentMethod(defaultPm);
    if (defaultPm === 'Pago Móvil') {
      setIsInterbankTransfer(true);
      setInterbankFeeType('pago_movil');
      applyWalletFeeDefaults(preferredWallet, 'pago_movil', initialCurrency);
    } else {
      setIsInterbankTransfer(false);
      setInterbankFeeType('pago_movil');
      applyWalletFeeDefaults(preferredWallet, 'pago_movil', initialCurrency);
    }

    const initialRateSource: ExchangeRateSource =
      preferManualByDefault && defaultManualRate && defaultManualRate > 0
        ? 'manual'
        : officialRate && officialRate > 0
          ? 'bcv'
          : 'manual';
    setRateSource(initialRateSource);

    const initialManualVal =
      defaultManualRate && defaultManualRate > 0
        ? defaultManualRate
        : officialRate && officialRate > 0
          ? officialRate
          : subscription.exchangeRate || 0;
    setCustomRateStr(
      initialManualVal > 0 ? String(Number(initialManualVal.toFixed(2))) : ''
    );

    const rateForCalc =
      initialRateSource === 'manual'
        ? initialManualVal || officialRate || subscription.exchangeRate || 1
        : officialRate || subscription.exchangeRate || defaultManualRate || 1;

    const cycleState = obtenerEstadoAbonosSuscripcion(
      subscription,
      officialRate,
      defaultManualRate
    );

    if (initialCurrency === 'VES') {
      const vesAmount =
        subscription.currency === 'VES'
          ? cycleState.remainingInSubCurrency
          : Number((cycleState.remainingUsd * rateForCalc).toFixed(2));
      setAmountInputStr(vesAmount.toFixed(2));
    } else {
      const usdAmount =
        subscription.currency === 'VES'
          ? Number((cycleState.remainingInSubCurrency / rateForCalc).toFixed(2))
          : cycleState.remainingUsd;
      setAmountInputStr(usdAmount.toFixed(2));
    }
  }, [
    subscription,
    isOpen,
    editingPartial,
    activeWallets,
    officialRate,
    defaultManualRate,
    preferManualByDefault,
    initialAlreadyPaidExternally,
  ]);

  if (!isOpen || !subscription) return null;

  const cycleState = obtenerEstadoAbonosSuscripcion(
    subscription,
    officialRate,
    defaultManualRate
  );
  const maxAllowedInSubCurrency = editingPartial
    ? Number(
        (
          cycleState.remainingInSubCurrency +
          editingPartial.amountInSubCurrency
        ).toFixed(2)
      )
    : cycleState.remainingInSubCurrency;

  const nextCyclePreview = avanzarFechaSiguienteCiclo(
    subscription.nextBillingDate,
    subscription.frequency
  );

  const resolveActiveRateForFallback = (): number => {
    if (effectiveRate && effectiveRate > 0) return effectiveRate;
    return (
      officialRate ||
      subscription.exchangeRate ||
      defaultManualRate ||
      1
    );
  };

  const getSuggestedFullNominal = (
    targetCurrency: CurrencyCode,
    rateVal: number | null
  ): number => {
    const resolvedRate =
      rateVal && rateVal > 0 ? rateVal : resolveActiveRateForFallback();
    const targetSubAmount = editingPartial
      ? maxAllowedInSubCurrency
      : cycleState.remainingInSubCurrency;

    if (targetCurrency === 'VES') {
      return subscription.currency === 'VES'
        ? targetSubAmount
        : Number((targetSubAmount * resolvedRate).toFixed(2));
    }
    return subscription.currency === 'VES'
      ? Number((targetSubAmount / resolvedRate).toFixed(2))
      : targetSubAmount;
  };

  const recalculateFullNominalIfRateApplies = (
    nextRate: number | null,
    targetCurrency: CurrencyCode = currency
  ) => {
    if (isEditingPartial || paymentMode !== 'full') return;
    if (!nextRate || nextRate <= 0) return;
    const rateAffectsAmount =
      (subscription.currency !== 'VES' && targetCurrency === 'VES') ||
      (subscription.currency === 'VES' && targetCurrency === 'USD');
    if (rateAffectsAmount) {
      setAmountInputStr(
        getSuggestedFullNominal(targetCurrency, nextRate).toFixed(2)
      );
    }
  };

  const handleCurrencySwitch = (nextCurr: CurrencyCode) => {
    setCurrency(nextCurr);
    const parsedCustom = Number(customRateStr.replace(',', '.'));
    const rate =
      rateSource === 'manual' && Number.isFinite(parsedCustom) && parsedCustom > 0
        ? parsedCustom
        : (rateSource === 'bcv' && officialRate ? officialRate : null) ||
          (Number.isFinite(parsedCustom) && parsedCustom > 0 ? parsedCustom : null) ||
          subscription.exchangeRate ||
          defaultManualRate ||
          1;

    if (paymentMode === 'full') {
      setAmountInputStr(getSuggestedFullNominal(nextCurr, rate).toFixed(2));
    } else {
      const currVal = Number(amountInputStr.replace(',', '.')) || 0;
      if (currVal > 0 && nextCurr !== currency) {
        const converted =
          nextCurr === 'VES'
            ? Number((currVal * rate).toFixed(2))
            : Number((currVal / rate).toFixed(2));
        setAmountInputStr(converted.toFixed(2));
      }
    }
  };

  const handleWalletChange = (newWalletId: string) => {
    setWalletId(newWalletId);
    const selectedW = activeWallets.find((w) => w.id === newWalletId);
    if (selectedW) {
      const nextCurr: CurrencyCode = selectedW.currency === 'VES' ? 'VES' : 'USD';
      handleCurrencySwitch(nextCurr);
      if (!isEditingPartial) {
        applyWalletFeeDefaults(selectedW, interbankFeeType, nextCurr);
      }
    }
  };

  const handleSelectPaymentMethod = (method: string) => {
    setPaymentMethod(method);
    if (method === 'Pago Móvil') {
      setIsInterbankTransfer(true);
      setInterbankFeeType('pago_movil');
      applyWalletFeeDefaults(selectedWalletObj, 'pago_movil', currency);
    } else if (method === 'Transferencia') {
      setIsInterbankTransfer(true);
      setInterbankFeeType('transferencia');
      applyWalletFeeDefaults(selectedWalletObj, 'transferencia', currency);
    } else {
      setIsInterbankTransfer(false);
    }
  };

  const handleSwitchPaymentMode = (nextMode: 'full' | 'partial') => {
    setPaymentMode(nextMode);
    setError(null);
    const rate = resolveActiveRateForFallback();
    if (nextMode === 'full') {
      setAmountInputStr(getSuggestedFullNominal(currency, rate).toFixed(2));
    } else {
      const fullVal = getSuggestedFullNominal(currency, rate);
      setAmountInputStr((fullVal / 2).toFixed(2));
    }
  };

  const parsedNominal = Number(amountInputStr.replace(',', '.')) || 0;
  const activeRateForPreview = effectiveRate || resolveActiveRateForFallback();

  const equivalentUsdPreview =
    currency === 'VES'
      ? activeRateForPreview > 0
        ? Number((parsedNominal / activeRateForPreview).toFixed(2))
        : 0
      : parsedNominal;

  const creditedInSubCurrencyPreview = (() => {
    if (subscription.currency === 'USD' || subscription.currency === 'USDT') {
      return equivalentUsdPreview;
    }
    if (currency === 'VES') {
      return parsedNominal;
    }
    return Number((parsedNominal * activeRateForPreview).toFixed(2));
  })();

  const remainingAfterPreview = Math.max(
    0,
    Number(
      (maxAllowedInSubCurrency - creditedInSubCurrencyPreview).toFixed(2)
    )
  );

  const otherPartialsInSub =
    isEditingPartial && editingPartial
      ? (subscription.cyclePartialPayments || [])
          .filter((p) => p.id !== editingPartial.id)
          .reduce((acc, p) => acc + (Number(p.amountInSubCurrency) || 0), 0)
      : cycleState.paidInSubCurrency;

  const totalCoveredPreview = Number(
    (otherPartialsInSub + creditedInSubCurrencyPreview).toFixed(2)
  );

  let previewNextDate = subscription.nextBillingDate;
  let previewCarry = 0;
  let previewCyclesClosed = 0;

  if (totalCoveredPreview >= subscription.amount - 0.01) {
    let rem = totalCoveredPreview;
    while (rem >= subscription.amount - 0.01 && previewCyclesClosed < 120) {
      previewCyclesClosed += 1;
      previewNextDate = avanzarFechaSiguienteCiclo(
        previewNextDate,
        subscription.frequency
      );
      rem = Number(Math.max(0, rem - subscription.amount).toFixed(2));
    }
    previewCarry = rem > 0.01 ? rem : 0;
  } else if (!isEditingPartial && paymentMode === 'full') {
    previewCyclesClosed = 1;
    previewNextDate = nextCyclePreview;
    previewCarry = 0;
  }

  const willCompleteCycle = previewCyclesClosed > 0;
  const surplusAfterPreview = previewCarry;

  const parsedFeeVal = parseNumberInput(interbankFeeValueStr);
  const calculatedInterbankFee = (() => {
    if (
      isEditingPartial ||
      alreadyPaidExternally ||
      !isInterbankTransfer ||
      parsedNominal <= 0 ||
      parsedFeeVal === null ||
      parsedFeeVal <= 0
    ) {
      return 0;
    }
    if (interbankFeeType === 'pago_movil') {
      const rawFee = (parsedNominal * parsedFeeVal) / 100;
      const finalFee = currency === 'VES' ? Math.max(14, rawFee) : rawFee;
      return Number(finalFee.toFixed(2));
    }
    const effectiveMode = currency === 'VES' ? interbankFeeTransferMode : 'percent';
    if (effectiveMode === 'fixed_ves') {
      return Number(parsedFeeVal.toFixed(2));
    }
    return Number(((parsedNominal * parsedFeeVal) / 100).toFixed(2));
  })();

  const totalToDebit = Number((parsedNominal + calculatedInterbankFee).toFixed(2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!alreadyPaidExternally && !walletId) {
      setError('Selecciona una billetera para debitar el pago o abono.');
      return;
    }
    if (parsedNominal <= 0) {
      setError('El monto a pagar debe ser mayor que 0.');
      return;
    }
    if (showRateControls && (!effectiveRate || effectiveRate <= 0)) {
      setError(
        'Ingresa o actualiza una tasa de cambio válida (Bs/USD) para calcular la conversión.'
      );
      return;
    }

    if (isEditingPartial && editingPartial && onConfirmEditPartial) {
      onConfirmEditPartial(subscription.id, editingPartial.id, {
        date: paidDate,
        walletId: alreadyPaidExternally ? '' : walletId,
        currency,
        amountNominal: parsedNominal,
        exchangeRate: showRateControls ? effectiveRate : null,
        exchangeRateSource: currency === 'VES' ? rateSource : 'none',
        alreadyPaidExternally,
        notes: notes.trim() || undefined,
      });
      onClose();
      return;
    }

    onConfirmPay(subscription.id, {
      paidDate,
      walletId: alreadyPaidExternally ? '' : walletId,
      currency,
      amountNominal: parsedNominal,
      exchangeRate: showRateControls ? effectiveRate : null,
      exchangeRateSource: currency === 'VES' ? rateSource : 'none',
      isPartialPayment: paymentMode === 'partial',
      alreadyPaidExternally,
      notes: notes.trim() || undefined,
      paymentMethod: alreadyPaidExternally ? undefined : paymentMethod,
      isInterbankTransfer: alreadyPaidExternally ? false : isInterbankTransfer,
      interbankFeeType:
        !alreadyPaidExternally && isInterbankTransfer
          ? interbankFeeType
          : undefined,
      interbankFeeAmount:
        !alreadyPaidExternally && isInterbankTransfer
          ? calculatedInterbankFee
          : 0,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col my-auto shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--pink-primary)]/15 text-[var(--pink-primary)] border border-[var(--pink-primary)]/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                {isEditingPartial
                  ? `Editar Abono · ${subscription.name}`
                  : `Registrar Pago · ${subscription.name}`}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {isEditingPartial && editingPartial
                  ? `Abono registrado: ${formatearMonto(editingPartial.paymentAmountNominal, editingPartial.paymentCurrency, locale)} (${editingPartial.date})`
                  : `Corte: ${subscription.nextBillingDate} → Próximo: ${nextCyclePreview}`}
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

          {/* Banner de progreso si ya existen abonos previos en este ciclo */}
          {cycleState.hasPartialPayments && (
            <div className="p-3.5 rounded-2xl bg-[var(--pink-light)]/75 border border-[var(--pink-primary)]/35 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--pink-primary)]">
                  Abonos acumulados en este ciclo ({cycleState.progressPct}%)
                </span>
                <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                  Resta:{' '}
                  {formatearMonto(
                    cycleState.remainingInSubCurrency,
                    subscription.currency,
                    locale
                  )}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                <div
                  className="h-full bg-[var(--pink-primary)] transition-all"
                  style={{ width: `${cycleState.progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                <span>
                  Abonado:{' '}
                  <strong className="font-mono-tabular text-[var(--text-primary)]">
                    {formatearMonto(
                      cycleState.paidInSubCurrency,
                      subscription.currency,
                      locale
                    )}
                  </strong>
                </span>
                <span>
                  Total ciclo:{' '}
                  <strong className="font-mono-tabular text-[var(--text-primary)]">
                    {formatearMonto(
                      cycleState.totalInSubCurrency,
                      subscription.currency,
                      locale
                    )}
                  </strong>
                </span>
              </div>
            </div>
          )}

          {/* Selector de modalidad: Liquidar Total/Restante vs. Abono Parcial */}
          {!isEditingPartial && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => handleSwitchPaymentMode('full')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  paymentMode === 'full'
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cycleState.hasPartialPayments
                  ? 'Liquidar Saldo Restante'
                  : 'Pagar Ciclo Completo'}
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPaymentMode('partial')}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  paymentMode === 'partial'
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Hacer Abono Parcial
              </button>
            </div>
          )}

          {/* Selector de origen: Descontar de billetera vs. Ya lo pagué antes (solo registro) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                ¿Cómo deseas registrar este pago?
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {alreadyPaidExternally
                  ? 'Sin descontar saldo'
                  : 'Descuenta de tu billetera'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAlreadyPaidExternally(false)}
                className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                  !alreadyPaidExternally
                    ? 'bg-emerald-500/10 border-emerald-500/60 text-[var(--text-primary)] shadow-xs'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--border-input)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    !alreadyPaidExternally
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  <Wallet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Descontar de billetera
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                    Crea el egreso real y actualiza el saldo de tu cuenta.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAlreadyPaidExternally(true)}
                className={`p-3 rounded-2xl border text-left transition-all flex items-start gap-2.5 cursor-pointer ${
                  alreadyPaidExternally
                    ? 'bg-amber-500/12 border-amber-500/60 text-[var(--text-primary)] shadow-xs'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-[var(--text-primary)]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    alreadyPaidExternally
                      ? 'bg-amber-600 text-white'
                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    Ya lo pagué antes
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
                    Solo llevar el registro en el historial, sin tocar billeteras.
                  </p>
                </div>
              </button>
            </div>

            {alreadyPaidExternally && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Modo <strong>Ya lo pagué antes (solo registro)</strong>: este pago quedará guardado en el <strong>Historial</strong> de la suscripción y actualizará tu próximo corte, sin crear egresos ni descontar saldo de ninguna billetera.
                </span>
              </div>
            )}
          </div>

          {/* 1. Fecha de pago y Cuenta (Antes del monto) */}
          <div
            className={`grid grid-cols-1 ${
              !alreadyPaidExternally ? 'sm:grid-cols-2' : ''
            } gap-3.5`}
          >
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                Fecha de pago *
              </label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            {!alreadyPaidExternally && (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                  Cuenta a debitar *
                </label>
                <select
                  value={walletId}
                  onChange={(e) => handleWalletChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 2. Tarjeta Principal de Monto y Moneda */}
          <div className="p-4 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <label className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider block">
                  {alreadyPaidExternally
                    ? paymentMode === 'partial'
                      ? 'Monto del abono (solo registro) *'
                      : 'Monto pagado (solo registro) *'
                    : paymentMode === 'partial'
                      ? 'Monto del abono *'
                      : 'Monto a debitar *'}
                </label>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  {cycleState.hasPartialPayments
                    ? `Pendiente: ${formatearMonto(cycleState.remainingInSubCurrency, subscription.currency, locale)} (de ${formatearMonto(subscription.amount, subscription.currency, locale)})`
                    : `Pactado: ${formatearMonto(subscription.amount, subscription.currency, locale)}`}
                </span>
              </div>
              <div className="inline-flex p-0.5 bg-[var(--surface)] border border-[var(--border-input)] rounded-xl">
                <button
                  type="button"
                  onClick={() => handleCurrencySwitch('USD')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    currency === 'USD'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  USD ($)
                </button>
                <button
                  type="button"
                  onClick={() => handleCurrencySwitch('VES')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                    currency === 'VES'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Bolívares (Bs)
                </button>
              </div>
            </div>

            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-xl sm:text-2xl font-bold font-mono-tabular text-[var(--text-secondary)] select-none">
                {currency === 'USD' ? '$' : 'Bs'}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={amountInputStr}
                onChange={(e) => setAmountInputStr(sanitizeDecimalInput(e.target.value))}
                required
                className="w-full pl-12 pr-4 py-3 text-xl sm:text-2xl font-mono-tabular font-bold rounded-2xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            {(paymentMode === 'partial' || isEditingPartial || surplusAfterPreview > 0.01) && (
              <div className="space-y-2">
                {paymentMode === 'partial' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[var(--text-secondary)]">Atajos:</span>
                      {[
                        { label: '25%', factor: 0.25 },
                        { label: '50%', factor: 0.5 },
                        { label: 'Restante', factor: 1 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            const fullVal = getSuggestedFullNominal(
                              currency,
                              effectiveRate
                            );
                            setAmountInputStr(
                              (fullVal * preset.factor).toFixed(2)
                            );
                          }}
                          className="px-2 py-0.5 rounded-md font-semibold bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {!willCompleteCycle && (
                      <span className="font-mono-tabular font-semibold text-[var(--pink-primary)]">
                        Quedará pendiente:{' '}
                        {formatearMonto(
                          remainingAfterPreview,
                          subscription.currency,
                          locale
                        )}
                      </span>
                    )}
                    {willCompleteCycle && surplusAfterPreview <= 0.01 && (
                      <span className="font-mono-tabular font-semibold text-emerald-600 dark:text-emerald-400">
                        Completa{' '}
                        {previewCyclesClosed > 1
                          ? `${previewCyclesClosed} ciclos`
                          : 'el ciclo'}{' '}
                        → {previewNextDate}
                      </span>
                    )}
                  </div>
                )}

                {surplusAfterPreview > 0.01 && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Completa{' '}
                      <strong>
                        {previewCyclesClosed > 1
                          ? `${previewCyclesClosed} ciclos`
                          : 'este ciclo'}
                      </strong>{' '}
                      (próximo cobro: <strong className="font-mono-tabular">{previewNextDate}</strong>) y guarda{' '}
                      <strong className="font-mono-tabular">
                        {formatearMonto(
                          surplusAfterPreview,
                          subscription.currency,
                          locale
                        )}
                      </strong>{' '}
                      como saldo a favor para el siguiente corte.
                    </span>
                  </div>
                )}
              </div>
            )}

            {currency === 'VES' && (
              <UsdToVesHelper
                officialRate={officialRate}
                defaultManualRate={defaultManualRate}
                currentRate={effectiveRate}
                rateSource={rateSource === 'manual' ? 'manual' : 'bcv'}
                locale={locale}
                compact
                onRateChange={(usedRate, src) => {
                  setRateSource(src);
                  if (src === 'manual') {
                    setCustomRateStr(String(usedRate));
                  }
                  recalculateFullNominalIfRateApplies(usedRate);
                }}
                onApplyVesAmount={(vesStr, usedRate, src) => {
                  setAmountInputStr(vesStr);
                  setRateSource(src);
                  if (src === 'manual') {
                    setCustomRateStr(String(usedRate));
                  }
                }}
              />
            )}

            {showRateControls && (
              <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span>Tasa:</span>
                    <div className="inline-flex items-center gap-1 bg-[var(--surface)] p-0.5 rounded-lg border border-[var(--border-input)]">
                      <button
                        type="button"
                        onClick={() => {
                          setRateSource('bcv');
                          if (officialRate && officialRate > 0) {
                            recalculateFullNominalIfRateApplies(officialRate);
                          }
                        }}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          rateSource === 'bcv'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        BCV ({formatearTasa(officialRate, locale)})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRateSource('manual');
                          const parsedCur = Number(
                            customRateStr.replace(',', '.')
                          );
                          const fallbackMan =
                            Number.isFinite(parsedCur) && parsedCur > 0
                              ? parsedCur
                              : defaultManualRate && defaultManualRate > 0
                                ? defaultManualRate
                                : officialRate && officialRate > 0
                                  ? officialRate
                                  : 0;
                          if (
                            (!customRateStr || !Number.isFinite(parsedCur) || parsedCur <= 0) &&
                            fallbackMan > 0
                          ) {
                            setCustomRateStr(
                              String(Number(fallbackMan.toFixed(2)))
                            );
                          }
                          if (fallbackMan > 0) {
                            recalculateFullNominalIfRateApplies(fallbackMan);
                          }
                        }}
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
                  <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {currency === 'VES'
                      ? `≈ ${formatearMonto(equivalentUsdPreview, 'USD', locale)}`
                      : `≈ ${formatearMonto(creditedInSubCurrencyPreview, subscription.currency, locale)}`}
                  </span>
                </div>

                {rateSource === 'manual' && (
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customRateStr}
                    onChange={(e) => {
                      const clean = sanitizeDecimalInput(e.target.value);
                      setCustomRateStr(clean);
                      const parsed = Number(clean.replace(',', '.'));
                      if (Number.isFinite(parsed) && parsed > 0) {
                        recalculateFullNominalIfRateApplies(parsed);
                      }
                    }}
                    placeholder="Ej: 65.50"
                    className="w-full px-3 py-1.5 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                  />
                )}
              </div>
            )}
          </div>

          {/* 3. Comisión Bancaria y Método de Pago */}
          {!isEditingPartial && !alreadyPaidExternally && (
          <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                ¿Aplica comisión bancaria?
              </span>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--surface)] rounded-xl border border-[var(--border-input)]">
                <button
                  type="button"
                  onClick={() => setIsInterbankTransfer(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    !isInterbankTransfer
                      ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] shadow-xs font-bold'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Sin comisión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsInterbankTransfer(true);
                    setInterbankFeeType('pago_movil');
                    setPaymentMethod('Pago Móvil');
                    applyWalletFeeDefaults(selectedWalletObj, 'pago_movil', currency);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    isInterbankTransfer && interbankFeeType === 'pago_movil'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs font-bold'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  📲 Pago Móvil
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsInterbankTransfer(true);
                    setInterbankFeeType('transferencia');
                    setPaymentMethod('Transferencia');
                    applyWalletFeeDefaults(selectedWalletObj, 'transferencia', currency);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    isInterbankTransfer && interbankFeeType === 'transferencia'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs font-bold'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  🏦 Transferencia
                </button>
              </div>
            </div>

            {isInterbankTransfer && (
              <div className="space-y-2.5 pt-2.5 border-t border-[var(--border-divider)]">
                {interbankFeeType === 'transferencia' && currency === 'VES' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setInterbankFeeTransferMode('fixed_ves');
                        setInterbankFeeValueStr(
                          String(
                            selectedWalletObj?.comisionTransferenciaTipo === 'fixed_ves' &&
                              selectedWalletObj?.comisionTransferencia
                              ? selectedWalletObj.comisionTransferencia
                              : 54
                          )
                        );
                      }}
                      className={`flex-1 py-1 px-2 rounded-md text-[10px] font-bold border ${
                        interbankFeeTransferMode === 'fixed_ves'
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      Monto fijo (Bs)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInterbankFeeTransferMode('percent');
                        setInterbankFeeValueStr(
                          String(
                            selectedWalletObj?.comisionTransferenciaTipo === 'percent' &&
                              selectedWalletObj?.comisionTransferencia
                              ? selectedWalletObj.comisionTransferencia
                              : 1.5
                          )
                        );
                      }}
                      className={`flex-1 py-1 px-2 rounded-md text-[10px] font-bold border ${
                        interbankFeeTransferMode === 'percent'
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      Porcentaje (%)
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <div>
                    <label className="block text-[10px] font-semibold text-[var(--text-secondary)] mb-1">
                      {interbankFeeType === 'pago_movil'
                        ? 'Comisión Pago Móvil (%)'
                        : interbankFeeTransferMode === 'fixed_ves' && currency === 'VES'
                          ? 'Comisión Fija (Bs)'
                          : 'Comisión Transferencia (%)'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={interbankFeeValueStr}
                      onChange={(e) =>
                        setInterbankFeeValueStr(sanitizeDecimalInput(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                    />
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs">
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Comisión:</span>
                      <span className="font-mono-tabular font-bold text-[var(--expense-color)]">
                        +{formatearMonto(calculatedInterbankFee, currency, locale)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-[var(--text-primary)] pt-0.5 border-t border-[var(--border-divider)] mt-0.5">
                      <span>Total a debitar:</span>
                      <span className="font-mono-tabular text-[var(--pink-primary)]">
                        {formatearMonto(totalToDebit, currency, locale)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          )}

          <div
            className={`grid grid-cols-1 ${
              !alreadyPaidExternally ? 'sm:grid-cols-2' : ''
            } gap-3`}
          >
            {!alreadyPaidExternally && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Método de pago
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => handleSelectPaymentMethod(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                >
                  {[
                    'Pago Móvil',
                    'Transferencia',
                    'Tarjeta / Débito',
                    'Zelle / Digital',
                    'Efectivo',
                  ].map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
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
                placeholder="Ej: Referencia #123456"
                className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
              />
            </div>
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
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isEditingPartial
                  ? 'Guardar Cambios del Abono'
                  : alreadyPaidExternally
                    ? willCompleteCycle
                      ? 'Guardar en Historial (Ya lo pagué)'
                      : 'Guardar Abono (Ya lo pagué)'
                    : willCompleteCycle
                      ? 'Confirmar Pago'
                      : 'Confirmar Abono'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface SubscriptionsModuleViewProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  resumenMes: MonthlyFinancialSummary;
  selectedMonth: string;
  officialRate: number | null;
  locale: string;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  setConfirmDialog: React.Dispatch<
    React.SetStateAction<{
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void;
    } | null>
  >;
  onOpenPushCenter?: () => void;
  autoOpenTrigger?: number;
}

const POPULAR_PRESETS: {
  name: string;
  amount: number;
  currency: CurrencyCode;
  frequency: SubscriptionFrequency;
  categoryId: string;
}[] = [
  {
    name: 'Netflix',
    amount: 7.99,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
  {
    name: 'Spotify Premium',
    amount: 5.99,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
  {
    name: 'YouTube Premium',
    amount: 7.99,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
  {
    name: 'ChatGPT Plus',
    amount: 20.0,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
  {
    name: 'Internet Fibra Óptica',
    amount: 30.0,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_internet',
  },
  {
    name: 'Gimnasio',
    amount: 25.0,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_health',
  },
  {
    name: 'iCloud+ / Google One',
    amount: 2.99,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
  {
    name: 'Amazon Prime',
    amount: 5.99,
    currency: 'USD',
    frequency: 'monthly',
    categoryId: 'cat_exp_subscriptions',
  },
];

export const SubscriptionsModuleView: React.FC<SubscriptionsModuleViewProps> = ({
  appData,
  setAppData,
  resumenMes,
  selectedMonth,
  officialRate,
  locale,
  showToast,
  setConfirmDialog,
  onOpenPushCenter,
  autoOpenTrigger,
}) => {
  const subscriptions = appData.subscriptions || [];
  const { displayMonto } = usePrivacyMode();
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

  // Estado del formulario (Crear / Editar suscripción)
  const [showForm, setShowForm] = useState<boolean>(
    subscriptions.length === 0
  );

  useEffect(() => {
    if (autoOpenTrigger && autoOpenTrigger > 0) {
      setShowForm(true);
    }
  }, [autoOpenTrigger]);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [name, setName] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>(
    () =>
      expenseCategories.find((c) => c.id === 'cat_exp_subscriptions')?.id ||
      expenseCategories[0]?.id ||
      'cat_exp_subscriptions'
  );
  const [amountStr, setAmountStr] = useState<string>('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [customRateStr, setCustomRateStr] = useState<string>(() =>
    officialRate
      ? String(officialRate)
      : appData.settings.defaultExchangeRate
        ? String(appData.settings.defaultExchangeRate)
        : ''
  );
  const [frequency, setFrequency] = useState<SubscriptionFrequency>('monthly');
  const [nextBillingDate, setNextBillingDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return obtenerFechaLocalIso(d);
  });
  const [alertDaysBefore, setAlertDaysBefore] = useState<number>(5);
  const [status, setStatus] = useState<SubscriptionStatus>('active');
  const [defaultWalletId, setDefaultWalletId] = useState<string>(
    () => activeWallets[0]?.id || 'wallet_zelle'
  );
  const [notes, setNotes] = useState<string>('');

  // Filtro de vista de tarjetas
  const [filterTab, setFilterTab] = useState<
    'all' | 'active' | 'alert' | 'paused'
  >('all');

  // Estado del modal de pago, edición de abono e historial
  const [payingSubscription, setPayingSubscription] =
    useState<Subscription | null>(null);
  const [payPresetAlreadyPaid, setPayPresetAlreadyPaid] =
    useState<boolean>(false);
  const [editingPartialTarget, setEditingPartialTarget] = useState<{
    sub: Subscription;
    partial: SubscriptionPartialPayment;
  } | null>(null);
  const [historySubscriptionId, setHistorySubscriptionId] = useState<
    string | null
  >(null);

  const historySubscription = useMemo(
    () =>
      historySubscriptionId
        ? subscriptions.find((s) => s.id === historySubscriptionId) || null
        : null,
    [historySubscriptionId, subscriptions]
  );

  const summary = useMemo(
    () =>
      calcularResumenSuscripciones(appData, selectedMonth, officialRate),
    [appData, selectedMonth, officialRate]
  );

  const filteredItems = useMemo(() => {
    return summary.items.filter((item) => {
      if (filterTab === 'active') return item.subscription.status === 'active';
      if (filterTab === 'paused') return item.subscription.status === 'paused';
      if (filterTab === 'alert') return item.isWithinAlertWindow;
      return true;
    });
  }, [summary.items, filterTab]);

  const resetForm = () => {
    setEditingSubId(null);
    setName('');
    setAmountStr('');
    setCurrency('USD');
    setFrequency('monthly');
    const d = new Date();
    d.setDate(d.getDate() + 3);
    setNextBillingDate(obtenerFechaLocalIso(d));
    setAlertDaysBefore(5);
    setStatus('active');
    setNotes('');
  };

  const handleApplyPreset = (preset: (typeof POPULAR_PRESETS)[number]) => {
    setName(preset.name);
    setAmountStr(preset.amount.toFixed(2));
    setCurrency(preset.currency);
    setFrequency(preset.frequency);
    if (expenseCategories.some((c) => c.id === preset.categoryId)) {
      setCategoryId(preset.categoryId);
    }
  };

  const handleEditSubscription = (sub: Subscription) => {
    setEditingSubId(sub.id);
    setName(sub.name);
    setCategoryId(sub.categoryId);
    setAmountStr(sub.amount.toFixed(2));
    setCurrency(sub.currency === 'VES' ? 'VES' : 'USD');
    if (sub.exchangeRate) {
      setCustomRateStr(String(sub.exchangeRate));
    }
    setFrequency(sub.frequency);
    setNextBillingDate(sub.nextBillingDate);
    setAlertDaysBefore(sub.alertDaysBefore);
    setStatus(sub.status);
    setDefaultWalletId(
      sub.defaultWalletId || activeWallets[0]?.id || 'wallet_zelle'
    );
    setNotes(sub.notes || '');
    setShowForm(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Ingresa el nombre de la suscripción.', 'error');
      return;
    }
    const parsedAmount = Number(amountStr.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('Ingresa un monto válido mayor que 0.', 'error');
      return;
    }

    const effectiveRate =
      currency === 'VES'
        ? officialRate && officialRate > 0
          ? officialRate
          : Number(customRateStr.replace(',', '.')) || 1
        : null;

    if (editingSubId) {
      setAppData((prev) =>
        actualizarSuscripcionEnAppData(
          prev,
          editingSubId,
          {
            name: name.trim(),
            categoryId,
            amount: parsedAmount,
            currency,
            exchangeRate: effectiveRate,
            frequency,
            nextBillingDate,
            alertDaysBefore,
            status,
            defaultWalletId,
            notes,
          },
          officialRate
        )
      );
      showToast(`Suscripción "${name.trim()}" actualizada.`, 'success');
    } else {
      const newSub = crearSuscripcion(
        {
          name: name.trim(),
          categoryId,
          amount: parsedAmount,
          currency,
          exchangeRate: effectiveRate,
          frequency,
          nextBillingDate,
          alertDaysBefore,
          status,
          defaultWalletId,
          notes,
        },
        officialRate
      );
      setAppData((prev) => ({
        ...prev,
        subscriptions: [newSub, ...(prev.subscriptions || [])],
      }));
      showToast(
        status === 'active'
          ? `Suscripción "${newSub.name}" creada. Su monto ahora se proyecta en tu Saldo Proyectado sin tocar tu Saldo Real.`
          : `Suscripción "${newSub.name}" creada en estado Pausada.`,
        'success'
      );
    }

    resetForm();
    setShowForm(false);
  };

  const handleToggleStatus = (sub: Subscription) => {
    setAppData((prev) => alternarEstadoSuscripcionEnAppData(prev, sub.id));
    showToast(
      sub.status === 'active'
        ? `"${sub.name}" pausada: dejó de restar en tu Saldo Proyectado.`
        : `"${sub.name}" reactivada: ahora vuelve a proyectarse en tu Saldo Proyectado.`,
      'info'
    );
  };

  const handleDeleteSubscription = (sub: Subscription) => {
    setConfirmDialog({
      title: 'Eliminar suscripción',
      message: `¿Deseas eliminar la suscripción "${sub.name}"? Los pagos históricos que ya registraste en tus billeteras se conservarán intactos.`,
      confirmLabel: 'Sí, eliminar suscripción',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => eliminarSuscripcionEnAppData(prev, sub.id));
        setConfirmDialog(null);
        showToast('Suscripción eliminada.', 'info');
      },
    });
  };

  const handleConfirmPaySubscription = (
    subId: string,
    payment: PaySubscriptionInput
  ) => {
    const targetSub = subscriptions.find((s) => s.id === subId);
    const prevState = targetSub
      ? obtenerEstadoAbonosSuscripcion(
          targetSub,
          officialRate,
          appData.settings.defaultExchangeRate
        )
      : null;

    let completedCycle = true;
    let remainingAfter = 0;
    let carryOverAfter = 0;
    let nextDate = targetSub
      ? avanzarFechaSiguienteCiclo(
          targetSub.nextBillingDate,
          targetSub.frequency
        )
      : '';

    if (targetSub && prevState) {
      const rateForCalc =
        payment.exchangeRate && payment.exchangeRate > 0
          ? payment.exchangeRate
          : officialRate ||
            appData.settings.defaultExchangeRate ||
            targetSub.exchangeRate ||
            1;
      const paidUsd =
        payment.currency === 'VES'
          ? payment.amountNominal / rateForCalc
          : payment.amountNominal;
      const credited =
        targetSub.currency === 'USD' || targetSub.currency === 'USDT'
          ? paidUsd
          : payment.currency === 'VES'
            ? payment.amountNominal
            : payment.amountNominal * rateForCalc;

      const totalCovered = Number(
        (prevState.paidInSubCurrency + credited).toFixed(2)
      );

      if (totalCovered >= targetSub.amount - 0.01) {
        completedCycle = true;
        let rem = totalCovered;
        let curDate = targetSub.nextBillingDate;
        let iter = 0;
        while (rem >= targetSub.amount - 0.01 && iter < 120) {
          iter += 1;
          curDate = avanzarFechaSiguienteCiclo(curDate, targetSub.frequency);
          rem = Number(Math.max(0, rem - targetSub.amount).toFixed(2));
        }
        nextDate = curDate;
        carryOverAfter = rem > 0.01 ? rem : 0;
      } else if (payment.isPartialPayment) {
        completedCycle = false;
        remainingAfter = Math.max(
          0,
          Number((prevState.remainingInSubCurrency - credited).toFixed(2))
        );
      }
    }

    setAppData((prev) =>
      registrarPagoSuscripcionEnAppData(prev, subId, payment, officialRate)
    );

    const isExternal = Boolean(payment.alreadyPaidExternally);
    const feeMsg =
      !isExternal &&
      payment.isInterbankTransfer &&
      payment.interbankFeeAmount &&
      payment.interbankFeeAmount > 0
        ? ` (+ comisión bancaria de ${formatearMonto(payment.interbankFeeAmount, payment.currency, locale)})`
        : '';

    const carryMsg =
      carryOverAfter > 0.01 && targetSub
        ? ` y guardó ${formatearMonto(carryOverAfter, targetSub.currency, locale)} a favor`
        : '';

    if (completedCycle) {
      showToast(
        isExternal
          ? `Pago externo registrado (sin afectar billeteras). Próximo cobro: ${nextDate}${carryMsg}.`
          : `Pago (${payment.paymentMethod || 'Suscripción'})${feeMsg} registrado en tu billetera. Próximo cobro: ${nextDate}${carryMsg}.`,
        'success'
      );
    } else if (targetSub) {
      showToast(
        isExternal
          ? `Abono externo registrado (sin afectar billeteras). Resta por pagar ${formatearMonto(remainingAfter, targetSub.currency, locale)} para el corte ${targetSub.nextBillingDate}.`
          : `Abono registrado en tu billetera${feeMsg}. Resta por pagar ${formatearMonto(remainingAfter, targetSub.currency, locale)} para el corte ${targetSub.nextBillingDate}.`,
        'success'
      );
    }
  };

  const handleConfirmEditPartial = (
    subId: string,
    partialId: string,
    changes: UpdateSubscriptionPartialInput
  ) => {
    setAppData((prev) =>
      editarAbonoSuscripcionEnAppData(
        prev,
        subId,
        partialId,
        changes,
        officialRate
      )
    );
    showToast(
      changes.alreadyPaidExternally
        ? 'Abono actualizado (sin descontar de billetera).'
        : 'Abono actualizado junto con su movimiento en billetera.',
      'success'
    );
  };

  const handleDeletePartial = (
    sub: Subscription,
    partial: SubscriptionPartialPayment
  ) => {
    const hasLinkedTxn = Boolean(partial.linkedTransactionId);
    const extraMsg = hasLinkedTxn
      ? 'También se eliminará el egreso vinculado de tu billetera.'
      : partial.isCarryOverCredit
        ? 'Este saldo a favor no tiene egreso vinculado y no modificará tus billeteras.'
        : 'Este abono fue marcado como "Lo pagué antes" y no modificará tus billeteras.';

    setConfirmDialog({
      title: 'Eliminar abono de suscripción',
      message: `¿Deseas eliminar el abono del ${partial.date} por ${formatearMonto(
        partial.paymentAmountNominal,
        partial.paymentCurrency,
        locale
      )} en "${sub.name}"? ${extraMsg}`,
      confirmLabel: 'Sí, eliminar abono',
      danger: true,
      onConfirm: () => {
        setAppData((prev) =>
          eliminarAbonoSuscripcionEnAppData(prev, sub.id, partial.id)
        );
        setConfirmDialog(null);
        showToast('Abono eliminado y saldo actualizado.', 'info');
      },
    });
  };

  const handleAddHistoricalPayment = (
    subId: string,
    input: HistoricalSubscriptionPaymentInput
  ) => {
    setAppData((prev) =>
      registrarPagoHistoricoSuscripcionEnAppData(prev, subId, input, officialRate)
    );
    showToast(
      'Pago anterior guardado en el historial (sin afectar tus billeteras).',
      'success'
    );
  };

  const handleDeletePaymentRecord = (
    sub: Subscription,
    record: SubscriptionPaymentRecord
  ) => {
    const hasLinkedTxn = Boolean(record.linkedTransactionId);
    const willRevertDate = Boolean(
      record.previousBillingDate &&
        record.nextBillingDateAfterPay &&
        record.nextBillingDateAfterPay === sub.nextBillingDate
    );

    const details: string[] = [];
    if (hasLinkedTxn) {
      details.push('También se eliminará el egreso vinculado de tu billetera.');
    } else {
      details.push('No modificará el saldo de tus billeteras.');
    }
    if (willRevertDate) {
      details.push(
        `La fecha de próximo cobro volverá a ${record.previousBillingDate}.`
      );
    }

    setConfirmDialog({
      title: 'Eliminar pago del historial',
      message: `¿Deseas eliminar el pago del ${record.paidDate} por ${formatearMonto(
        record.amount,
        record.currency,
        locale
      )} en "${sub.name}"? ${details.join(' ')}`,
      confirmLabel: 'Sí, eliminar registro',
      danger: true,
      onConfirm: () => {
        setAppData((prev) =>
          eliminarPagoHistorialSuscripcionEnAppData(prev, sub.id, record.id)
        );
        setConfirmDialog(null);
        showToast('Pago eliminado del historial.', 'info');
      },
    });
  };

  const getCategoryName = (catId: string): string =>
    appData.categories.find((c) => c.id === catId)?.name || 'Suscripciones';

  const getWalletName = (wId?: string): string =>
    (appData.wallets || []).find((w) => w.id === wId)?.name || 'Billetera';

  return (
    <div className="space-y-6">
      {/* Cabecera del Gestor de Suscripciones */}
      <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[var(--pink-primary)] flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Pagos Recurrentes · Proyección Automática Multimoneda</span>
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Gestor de Suscripciones
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
            Las suscripciones <strong>Activas</strong> restan automáticamente del{' '}
            <strong>Saldo Proyectado</strong> del mes en curso, pero{' '}
            <strong>nunca del Saldo Real</strong>. Al ejecutar{' '}
            <strong>«Registrar Pago»</strong>, se descuenta el egreso real en tu
            billetera y la fecha de próximo cobro avanza al siguiente ciclo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              resetForm();
              setShowForm(false);
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="px-4 py-2.5 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] transition-colors flex items-center gap-2 self-start md:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Ocultar formulario' : 'Nueva Suscripción'}</span>
        </button>
      </div>

      {/* Barra de Notificaciones Push integrada con el Service Worker de la PWA */}
      <PushModuleInlineBar
        kind="subscription"
        appData={appData}
        showToast={showToast}
        onOpenPushCenter={onOpenPushCenter}
      />

      {/* KPIs de Enlace con Saldos (Real vs Proyectado) y Alertas */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Saldo Real Disponible</span>
            <Wallet className="w-4 h-4 text-[var(--income-color)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {displayMonto(
              resumenMes.dineroDisponibleEstimadoUsd,
              'USD',
              locale
            )}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Intacto hasta que confirmes el pago de cada suscripción.
          </p>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Reserva en Saldo Proyectado</span>
            <RefreshCw className="w-4 h-4 text-[var(--expense-color)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--expense-color)]">
            -{displayMonto(summary.impactoProyectadoMesUsd, 'USD', locale)}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {summary.activasCount} activa(s) · Restan solo al Saldo Proyectado del mes.
          </p>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Saldo Proyectado del Mes</span>
            <Layers className="w-4 h-4 text-[var(--pink-primary)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--pink-primary)]">
            {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Disponible tras descontar tus suscripciones activas y pendientes.
          </p>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Alertas de Corte Próximo</span>
            <Bell className="w-4 h-4 text-amber-400" />
          </div>
          <div
            className={`text-2xl font-bold font-mono-tabular ${
              summary.enAlertaCount > 0
                ? 'text-amber-400'
                : 'text-[var(--income-color)]'
            }`}
          >
            {summary.enAlertaCount > 0
              ? `${summary.enAlertaCount} en aviso`
              : '0 alertas hoy'}
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Costo mensual equiv.:{' '}
            {displayMonto(summary.gastoMensualEquivalenteUsd, 'USD', locale)}/mes
          </p>
        </div>
      </div>

      {/* Formulario de Creación / Edición de Suscripción */}
      {showForm && (
        <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--pink-primary)]/40 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-divider)] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                <CreditCard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {editingSubId
                    ? 'Editar Suscripción'
                    : 'Registrar Nueva Suscripción'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Configura el monto en USD o Bolívares, frecuencia, fecha de próximo cobro y días de aviso previos al corte.
                </p>
              </div>
            </div>

            {!editingSubId && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--text-secondary)] mr-1">
                  Plantillas rápidas:
                </span>
                {POPULAR_PRESETS.slice(0, 5).map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Nombre de la suscripción *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Netflix, Spotify, Internet Fibra, Gimnasio..."
                  required
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Categoría
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Billetera sugerida al pagar
                </label>
                <select
                  value={defaultWalletId}
                  onChange={(e) => setDefaultWalletId(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                >
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.currency})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Monto *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  placeholder="Ej: 9.99"
                  required
                  className="w-full px-3.5 py-2 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Moneda (Bs / $)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      currency === 'USD'
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    USD ($)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrency('VES')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      currency === 'VES'
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Bolívares (Bs)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Frecuencia
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFrequency('monthly')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      frequency === 'monthly'
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Mensual
                  </button>
                  <button
                    type="button"
                    onClick={() => setFrequency('annual')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      frequency === 'annual'
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Anual
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Fecha de Próximo Cobro *
                </label>
                <input
                  type="date"
                  value={nextBillingDate}
                  onChange={(e) => setNextBillingDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Días de Aviso (Alerta)
                </label>
                <div className="flex items-center gap-1.5">
                  {[3, 5, 7].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setAlertDaysBefore(d)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors ${
                        alertDaysBefore === d
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={alertDaysBefore}
                    onChange={(e) =>
                      setAlertDaysBefore(
                        Math.max(0, Math.min(60, Number(e.target.value) || 0))
                      )
                    }
                    className="w-14 px-2 py-2 text-center text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                    title="Días de anticipación para resaltar la tarjeta en alerta"
                  />
                </div>
              </div>
            </div>

            {currency === 'VES' && (
              <UsdToVesHelper
                officialRate={officialRate}
                defaultManualRate={appData.settings.defaultExchangeRate}
                currentRate={Number(customRateStr.replace(',', '.')) || officialRate}
                locale={locale}
                compact
                onApplyVesAmount={(vesStr, usedRate) => {
                  setAmountStr(vesStr);
                  setCustomRateStr(String(usedRate));
                }}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Estado de la Suscripción
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStatus('active')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      status === 'active'
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Activa (Proyecta)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('paused')}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      status === 'paused'
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Pausada
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Notas adicionales (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Plan familiar compartido, renovar con tarjeta virtual..."
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <Info className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                <span>
                  Si faltan <strong>{alertDaysBefore} día(s) o menos</strong>{' '}
                  para el corte, la tarjeta se resaltará automáticamente con una
                  alerta visual.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowForm(false);
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-xl bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingSubId
                      ? 'Guardar Cambios'
                      : 'Guardar Suscripción'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Filtros y Vista de Tarjetas (Subscription Cards) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            Mis Suscripciones ({filteredItems.length})
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todas (${summary.items.length})` },
                { id: 'active', label: `Activas (${summary.activasCount})` },
                {
                  id: 'alert',
                  label: `En Alerta (${summary.enAlertaCount})`,
                },
                { id: 'paused', label: `Pausadas (${summary.pausadasCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                  filterTab === tab.id
                    ? 'bg-[var(--pink-primary)] text-white'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="bg-[var(--surface)] p-10 rounded-2xl border border-[var(--border-hairline)] text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center mx-auto">
              <RefreshCw className="w-6 h-6" />
            </div>
            <h4 className="text-base font-semibold text-[var(--text-primary)]">
              No hay suscripciones en esta vista
            </h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              Registra tus servicios recurrentes (streaming, internet, gimnasio,
              software) para proyectar su impacto en el Saldo Proyectado del mes
              y recibir alertas antes de cada fecha de corte.
            </p>
            {!showForm && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Agregar primera suscripción</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const {
                subscription: sub,
                effectiveAmountUsd,
                effectiveAmountVes,
                paidInSubCurrency,
                remainingInSubCurrency,
                remainingUsd,
                remainingVes,
                progressPct,
                hasPartialPayments,
                partialPayments,
                daysUntilBilling,
                alertState,
                isWithinAlertWindow,
                isPendingThisMonth,
              } = item;

              const isPaused = sub.status === 'paused';
              const isOverdueOrToday =
                alertState === 'overdue' || alertState === 'due_today';

              // Resaltado visual de la tarjeta cuando está dentro de los Días de Aviso
              const cardSurfaceClasses = isPaused
                ? 'bg-[var(--surface)]/65 border-[var(--border-hairline)] opacity-80'
                : isOverdueOrToday
                  ? 'bg-rose-500/[0.08] border-rose-500/60 shadow-sm'
                  : isWithinAlertWindow
                    ? 'bg-amber-500/[0.08] border-amber-500/60 shadow-sm'
                    : 'bg-[var(--surface)] border-[var(--border-hairline)]';

              const alertBannerText =
                alertState === 'overdue'
                  ? `Corte vencido hace ${Math.abs(daysUntilBilling)} día(s)`
                  : alertState === 'due_today'
                    ? '¡Día de corte HOY! Confirmar cobro'
                    : alertState === 'within_alert_window'
                      ? `Aviso de corte: faltan ${daysUntilBilling} día(s)`
                      : null;

              return (
                <div
                  key={sub.id}
                  className={`p-5 rounded-2xl border transition-all flex flex-col justify-between gap-4 ${cardSurfaceClasses}`}
                >
                  <div className="space-y-3">
                    {/* Banner superior resaltado si está dentro de los Días de Aviso */}
                    {isWithinAlertWindow && alertBannerText && (
                      <div
                        className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 ${
                          isOverdueOrToday
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>{alertBannerText}</span>
                        </div>
                        <span className="text-[10px] font-mono-tabular opacity-85">
                          Aviso {sub.alertDaysBefore}d
                        </span>
                      </div>
                    )}

                    {/* Encabezado de la tarjeta */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                          <span>{getCategoryName(sub.categoryId)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {sub.frequency === 'annual' ? 'Anual' : 'Mensual'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              isPaused
                                ? 'text-amber-400 font-semibold'
                                : 'text-emerald-400 font-semibold'
                            }
                          >
                            {isPaused ? 'Pausada' : 'Activa'}
                          </span>
                        </div>
                        <h4 className="text-base font-bold text-[var(--text-primary)] truncate mt-0.5">
                          {sub.name}
                        </h4>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold font-mono-tabular text-[var(--text-primary)]">
                          {hasPartialPayments
                            ? displayMonto(
                                remainingInSubCurrency,
                                sub.currency,
                                locale
                              )
                            : displayMonto(sub.amount, sub.currency, locale)}
                        </div>
                        {hasPartialPayments ? (
                          <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                            Resta de{' '}
                            {displayMonto(sub.amount, sub.currency, locale)}
                          </div>
                        ) : (
                          <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                            {sub.currency === 'VES'
                              ? `≈ ${displayMonto(effectiveAmountUsd, 'USD', locale)}`
                              : effectiveAmountVes
                                ? `≈ ${displayMonto(effectiveAmountVes, 'VES', locale)}`
                                : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Barra de progreso si tiene abonos o saldo a favor en este ciclo */}
                    {hasPartialPayments && (
                      <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[var(--pink-primary)]">
                            {partialPayments.length > 0 &&
                            partialPayments.every((p) => p.isCarryOverCredit)
                              ? 'Saldo a favor:'
                              : 'Abonado:'}{' '}
                            <span className="font-mono-tabular">
                              {displayMonto(
                                paidInSubCurrency,
                                sub.currency,
                                locale
                              )}
                            </span>
                          </span>
                          <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--surface)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--pink-primary)] transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        {partialPayments.length > 0 && (
                          <div className="space-y-1 pt-1">
                            {partialPayments.map((ab) => (
                              <div
                                key={ab.id}
                                className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px] bg-[var(--surface)] border border-[var(--border-hairline)]"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5 font-mono-tabular text-[var(--text-primary)] font-semibold">
                                    <span>{ab.date}</span>
                                    <span className="text-[var(--text-secondary)]">·</span>
                                    <span>
                                      {displayMonto(
                                        ab.paymentAmountNominal,
                                        ab.paymentCurrency,
                                        locale
                                      )}
                                    </span>
                                    {ab.paymentCurrency !== sub.currency && (
                                      <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                                        ({displayMonto(ab.amountInSubCurrency, sub.currency, locale)}
                                        {ab.exchangeRate ? ` @ ${formatearTasa(ab.exchangeRate, locale)}` : ''})
                                      </span>
                                    )}
                                    {ab.isCarryOverCredit ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-sans font-bold">
                                        Saldo a favor
                                      </span>
                                    ) : (ab.alreadyPaidExternally || !ab.linkedTransactionId) ? (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[9px] font-sans font-bold">
                                        Pagado antes
                                      </span>
                                    ) : null}
                                  </div>
                                  {ab.notes && (
                                    <div className="text-[10px] text-[var(--text-secondary)] truncate">
                                      {ab.notes}
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingPartialTarget({ sub, partial: ab })
                                    }
                                    title="Modificar abono"
                                    aria-label={`Modificar abono del ${ab.date}`}
                                    className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePartial(sub, ab)}
                                    title="Eliminar abono"
                                    aria-label={`Eliminar abono del ${ab.date}`}
                                    className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Detalles de Próximo Cobro, Alerta y Estado en Proyección */}
                    <div className="pt-2.5 border-t border-[var(--border-divider)] space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                          Próximo cobro:
                        </span>
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                          {sub.nextBillingDate}{' '}
                          {!isPaused && daysUntilBilling > sub.alertDaysBefore && (
                            <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                              (en {daysUntilBilling}d)
                            </span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-[var(--text-secondary)]">
                          Impacto en saldos:
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            isPaused
                              ? 'text-[var(--text-secondary)]'
                              : isPendingThisMonth
                                ? 'text-[var(--pink-primary)]'
                                : 'text-emerald-400'
                          }`}
                        >
                          {isPaused
                            ? 'Sin impacto (Pausada)'
                            : isPendingThisMonth
                              ? `Resta ${displayMonto(
                                  hasPartialPayments
                                    ? remainingUsd
                                    : effectiveAmountUsd,
                                  'USD',
                                  locale
                                )} al Proyectado`
                              : 'Cubierta en el mes actual'}
                        </span>
                      </div>

                      {sub.currency === 'USD' && remainingVes && hasPartialPayments && (
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>Restante en Bs:</span>
                          <span className="font-mono-tabular font-semibold">
                            ≈ {displayMonto(remainingVes, 'VES', locale)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>
                          Alerta configurada: {sub.alertDaysBefore} día(s) antes
                        </span>
                        {sub.lastPaidDate ? (
                          <button
                            type="button"
                            onClick={() => setHistorySubscriptionId(sub.id)}
                            className="hover:text-[var(--pink-primary)] transition-colors cursor-pointer"
                            title="Ver historial de pagos"
                          >
                            Últ. pago: {sub.lastPaidDate}
                          </button>
                        ) : (
                          <span>Sin pagos aún</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Acciones de la Tarjeta */}
                  <div className="pt-2 border-t border-[var(--border-divider)] space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPayPresetAlreadyPaid(false);
                        setPayingSubscription(sub);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {hasPartialPayments
                          ? `Abonar / Completar (${displayMonto(remainingInSubCurrency, sub.currency, locale)})`
                          : 'Pagar / Abonar Ciclo'}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setHistorySubscriptionId(sub.id)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--pink-primary)]/50 hover:text-[var(--pink-primary)] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        title="Ver historial de pagos de esta suscripción"
                      >
                        <History className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                        <span>
                          Historial
                          {(sub.paymentHistory?.length || 0) > 0
                            ? ` (${sub.paymentHistory!.length})`
                            : ''}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleStatus(sub)}
                        className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isPaused ? (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Reactivar</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-400" />
                            <span>Pausar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleEditSubscription(sub)}
                        className="p-1.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        title="Editar suscripción"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSubscription(sub)}
                        className="p-1.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--expense-color)] cursor-pointer"
                        title="Eliminar suscripción"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Confirmación de Pago / Edición de Abono */}
      <PaySubscriptionModal
        isOpen={Boolean(payingSubscription || editingPartialTarget)}
        onClose={() => {
          setPayingSubscription(null);
          setEditingPartialTarget(null);
          setPayPresetAlreadyPaid(false);
        }}
        subscription={editingPartialTarget?.sub || payingSubscription}
        editingPartial={editingPartialTarget?.partial || null}
        wallets={appData.wallets || []}
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        preferManualByDefault={appData.settings.preferManualRateByDefault}
        initialAlreadyPaidExternally={payPresetAlreadyPaid}
        locale={locale}
        onConfirmPay={handleConfirmPaySubscription}
        onConfirmEditPartial={handleConfirmEditPartial}
      />

      {/* Modal de Historial de Pagos de la Suscripción */}
      <SubscriptionHistoryModal
        isOpen={Boolean(historySubscription)}
        onClose={() => setHistorySubscriptionId(null)}
        subscription={historySubscription}
        wallets={appData.wallets || []}
        categoryName={
          historySubscription
            ? getCategoryName(historySubscription.categoryId)
            : 'Suscripciones'
        }
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        locale={locale}
        onPayCurrentCycle={(sub, presetAlreadyPaid) => {
          setPayPresetAlreadyPaid(Boolean(presetAlreadyPaid));
          setPayingSubscription(sub);
        }}
        onAddHistoricalPayment={handleAddHistoricalPayment}
        onDeletePaymentRecord={handleDeletePaymentRecord}
        onEditPartial={(sub, partial) =>
          setEditingPartialTarget({ sub, partial })
        }
        onDeletePartial={handleDeletePartial}
      />
    </div>
  );
};
