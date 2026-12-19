import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  CreditCard,
  History,
  Landmark,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import {
  AppDataSchema,
  WalletAccount,
  WalletTransfer,
} from '../types/finance';
import {
  compararRegistrosConHoraRecientesPrimero,
  obtenerFechaLocalIso,
  obtenerInfoHoraProcesoTransaccion,
  ResumenBilleteraItem,
} from '../utils/calculations';
import { StorageService } from '../utils/storage';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { UsdToVesHelper } from './UsdToVesHelper';

interface WalletTransferSectionProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  resumenBilleteras: ResumenBilleteraItem[];
  effectiveConversionRate: number | null;
  locale: 'es-VE' | 'en-US';
  showToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
  preselectedSourceWalletId?: string;
  preselectedDestWalletId?: string;
}

export const WalletTransferSection: React.FC<WalletTransferSectionProps> = ({
  appData,
  setAppData,
  resumenBilleteras,
  effectiveConversionRate,
  locale,
  showToast,
  preselectedSourceWalletId,
  preselectedDestWalletId,
}) => {
  const sourceWallets = useMemo(
    () =>
      (appData.wallets || []).filter(
        (w) => w.active && !w.isThirdPartyExpenseAccount
      ),
    [appData.wallets]
  );

  const destinationWallets = useMemo(
    () => (appData.wallets || []).filter((w) => w.active),
    [appData.wallets]
  );

  const defaultRate = Number(
    (
      effectiveConversionRate ||
      appData.settings.lastOfficialRate ||
      appData.settings.defaultExchangeRate ||
      450
    ).toFixed(2)
  );

  const [sourceWalletId, setSourceWalletId] = useState<string>(() => {
    if (
      preselectedSourceWalletId &&
      sourceWallets.some((w) => w.id === preselectedSourceWalletId)
    ) {
      return preselectedSourceWalletId;
    }
    if (preselectedDestWalletId) {
      const preDest = destinationWallets.find(
        (w) => w.id === preselectedDestWalletId
      );
      if (preDest) {
        const destIsVes = preDest.currency === 'VES';
        const matchingSrc = sourceWallets.find(
          (w) =>
            w.id !== preDest.id && (w.currency === 'VES') === destIsVes
        );
        if (matchingSrc) return matchingSrc.id;
      }
    }
    const firstUsd = sourceWallets.find((w) => w.currency !== 'VES');
    return firstUsd?.id || sourceWallets[0]?.id || '';
  });

  const [destinationWalletId, setDestinationWalletId] = useState<string>(() => {
    const initialSource = sourceWallets.find((w) => w.id === sourceWalletId);
    const srcIsVes = initialSource ? initialSource.currency === 'VES' : false;
    if (
      preselectedDestWalletId &&
      destinationWallets.some(
        (w) =>
          w.id === preselectedDestWalletId &&
          w.id !== sourceWalletId &&
          (!initialSource || (w.currency === 'VES') === srcIsVes)
      )
    ) {
      return preselectedDestWalletId;
    }
    const matchingDest = destinationWallets.find(
      (w) =>
        w.id !== sourceWalletId &&
        !w.isThirdPartyExpenseAccount &&
        (!initialSource || (w.currency === 'VES') === srcIsVes)
    );
    if (matchingDest) return matchingDest.id;
    const anyMatchingDest = destinationWallets.find(
      (w) =>
        w.id !== sourceWalletId &&
        (!initialSource || (w.currency === 'VES') === srcIsVes)
    );
    return anyMatchingDest?.id || '';
  });

  useEffect(() => {
    if (
      preselectedSourceWalletId &&
      sourceWallets.some((w) => w.id === preselectedSourceWalletId)
    ) {
      const targetSrc = sourceWallets.find(
        (w) => w.id === preselectedSourceWalletId
      );
      setSourceWalletId(preselectedSourceWalletId);
      if (targetSrc) {
        const srcIsVes = targetSrc.currency === 'VES';
        const currentDest = destinationWallets.find(
          (w) => w.id === destinationWalletId
        );
        if (
          !currentDest ||
          currentDest.id === preselectedSourceWalletId ||
          (currentDest.currency === 'VES') !== srcIsVes
        ) {
          const alt = destinationWallets.find(
            (w) =>
              w.id !== preselectedSourceWalletId &&
              (w.currency === 'VES') === srcIsVes
          );
          setDestinationWalletId(alt?.id || '');
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedSourceWalletId]);

  useEffect(() => {
    if (
      preselectedDestWalletId &&
      destinationWallets.some((w) => w.id === preselectedDestWalletId)
    ) {
      const targetDest = destinationWallets.find(
        (w) => w.id === preselectedDestWalletId
      );
      setDestinationWalletId(preselectedDestWalletId);
      if (targetDest) {
        const destIsVes = targetDest.currency === 'VES';
        const currentSrc = sourceWallets.find((w) => w.id === sourceWalletId);
        if (
          !currentSrc ||
          currentSrc.id === preselectedDestWalletId ||
          (currentSrc.currency === 'VES') !== destIsVes
        ) {
          const alt = sourceWallets.find(
            (w) =>
              w.id !== preselectedDestWalletId &&
              (w.currency === 'VES') === destIsVes
          );
          if (alt) setSourceWalletId(alt.id);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedDestWalletId]);

  const [date, setDate] = useState<string>(() => obtenerFechaLocalIso());
  const [timeStr, setTimeStr] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [amountOutInput, setAmountOutInput] = useState<string>('');
  const [exchangeRateInput, setExchangeRateInput] = useState<string>(() =>
    String(defaultRate)
  );
  const [manualCreditOverride, setManualCreditOverride] = useState<string>('');
  const [isManualCreditMode, setIsManualCreditMode] = useState<boolean>(false);
  const [feeMode, setFeeMode] = useState<'none' | 'pago_movil' | 'transferencia'>(
    'none'
  );
  const [notes, setNotes] = useState<string>('');
  const [historyLimit, setHistoryLimit] = useState<number>(8);

  const sourceWallet = useMemo<WalletAccount | undefined>(
    () => (appData.wallets || []).find((w) => w.id === sourceWalletId),
    [appData.wallets, sourceWalletId]
  );

  const filteredDestinationWallets = useMemo(() => {
    if (!sourceWallet) return destinationWallets;
    const srcIsVes = sourceWallet.currency === 'VES';
    return destinationWallets.filter(
      (w) => w.id !== sourceWallet.id && (w.currency === 'VES') === srcIsVes
    );
  }, [destinationWallets, sourceWallet]);

  useEffect(() => {
    if (!sourceWallet) return;
    const isCurrentDestValid = filteredDestinationWallets.some(
      (w) => w.id === destinationWalletId
    );
    if (!isCurrentDestValid) {
      setDestinationWalletId(filteredDestinationWallets[0]?.id || '');
    }
  }, [sourceWallet, filteredDestinationWallets, destinationWalletId]);

  const destinationWallet = useMemo<WalletAccount | undefined>(
    () => (appData.wallets || []).find((w) => w.id === destinationWalletId),
    [appData.wallets, destinationWalletId]
  );

  const sourceWalletSummary = useMemo(
    () => resumenBilleteras.find((wb) => wb.wallet.id === sourceWalletId),
    [resumenBilleteras, sourceWalletId]
  );

  const destWalletSummary = useMemo(
    () => resumenBilleteras.find((wb) => wb.wallet.id === destinationWalletId),
    [resumenBilleteras, destinationWalletId]
  );

  const isSameCurrencyFamily = useMemo(() => {
    if (!sourceWallet || !destinationWallet) return false;
    const srcIsVes = sourceWallet.currency === 'VES';
    const dstIsVes = destinationWallet.currency === 'VES';
    return srcIsVes === dstIsVes;
  }, [sourceWallet, destinationWallet]);

  useEffect(() => {
    if (!sourceWallet || !destinationWallet) return;
    if (isSameCurrencyFamily) {
      setExchangeRateInput('1');
    } else {
      const currentVal = Number(exchangeRateInput.replace(',', '.'));
      if (!Number.isFinite(currentVal) || currentVal <= 1.05) {
        setExchangeRateInput(String(defaultRate));
      }
    }
    if (sourceWallet.currency !== 'VES') {
      setFeeMode('none');
    }
    setIsManualCreditMode(false);
    setManualCreditOverride('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceWalletId, destinationWalletId, isSameCurrencyFamily]);

  const parsedAmountOut = useMemo(() => {
    const val = Number(amountOutInput.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amountOutInput]);

  const parsedRate = useMemo(() => {
    const val = Number(exchangeRateInput.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [exchangeRateInput]);

  const computedBankFee = useMemo(() => {
    if (
      !sourceWallet ||
      sourceWallet.currency !== 'VES' ||
      feeMode === 'none' ||
      parsedAmountOut <= 0
    ) {
      return 0;
    }
    if (feeMode === 'pago_movil') {
      const pct =
        sourceWallet.comisionPagoMovil != null
          ? sourceWallet.comisionPagoMovil
          : 0.3;
      const raw = (parsedAmountOut * pct) / 100;
      return Number(Math.max(14, raw).toFixed(2));
    }
    const trTipo =
      sourceWallet.comisionTransferenciaTipo ||
      (sourceWallet.isBonusCard ? 'percent' : 'fixed_ves');
    if (trTipo === 'percent') {
      const pct =
        sourceWallet.comisionTransferencia != null
          ? sourceWallet.comisionTransferencia
          : 1.5;
      return Number(((parsedAmountOut * pct) / 100).toFixed(2));
    }
    const fixedBs =
      sourceWallet.comisionTransferencia != null &&
      sourceWallet.comisionTransferencia >= 1
        ? sourceWallet.comisionTransferencia
        : 54;
    return Number(fixedBs.toFixed(2));
  }, [sourceWallet, feeMode, parsedAmountOut]);

  const autoAmountIn = useMemo(() => {
    if (
      !sourceWallet ||
      !destinationWallet ||
      parsedAmountOut <= 0 ||
      parsedRate <= 0
    ) {
      return 0;
    }
    return StorageService.calculateWalletTransferCreditAmount(
      parsedAmountOut,
      sourceWallet.currency,
      destinationWallet.currency,
      parsedRate
    );
  }, [sourceWallet, destinationWallet, parsedAmountOut, parsedRate]);

  const effectiveAmountIn = useMemo(() => {
    if (isManualCreditMode) {
      const manualVal = Number(manualCreditOverride.replace(',', '.'));
      return Number.isFinite(manualVal) && manualVal > 0 ? manualVal : 0;
    }
    return autoAmountIn;
  }, [isManualCreditMode, manualCreditOverride, autoAmountIn]);

  const sourceCurrentRealBalance = useMemo(() => {
    if (!sourceWalletSummary) return 0;
    return sourceWalletSummary.wallet.currency === 'VES'
      ? sourceWalletSummary.saldoActualVes
      : sourceWalletSummary.saldoActualUsd;
  }, [sourceWalletSummary]);

  const destCurrentRealBalance = useMemo(() => {
    if (!destWalletSummary) return 0;
    return destWalletSummary.wallet.currency === 'VES'
      ? destWalletSummary.saldoActualVes
      : destWalletSummary.saldoActualUsd;
  }, [destWalletSummary]);

  const sourceNewRealBalance = useMemo(
    () => sourceCurrentRealBalance - parsedAmountOut - computedBankFee,
    [sourceCurrentRealBalance, parsedAmountOut, computedBankFee]
  );

  const destNewRealBalance = useMemo(
    () => destCurrentRealBalance + effectiveAmountIn,
    [destCurrentRealBalance, effectiveAmountIn]
  );

  const handleSwapWallets = () => {
    if (!sourceWalletId || !destinationWalletId) return;
    if (destinationWallet?.isThirdPartyExpenseAccount) {
      showToast(
        `La cuenta de ${destinationWallet.beneficiaryName || destinationWallet.name} solo puede recibir fondos, no puede usarse como cuenta de origen.`,
        'info'
      );
      return;
    }
    const prevSource = sourceWalletId;
    setSourceWalletId(destinationWalletId);
    setDestinationWalletId(prevSource);
  };

  const handleSubmitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceWallet || !destinationWallet) {
      showToast('Selecciona la Wallet Origen y la Wallet Destino.', 'error');
      return;
    }
    if (sourceWallet.id === destinationWallet.id) {
      showToast(
        'La Wallet Origen y la Wallet Destino deben ser cuentas diferentes.',
        'error'
      );
      return;
    }
    if ((sourceWallet.currency === 'VES') !== (destinationWallet.currency === 'VES')) {
      showToast(
        'Solo puedes traspasar entre cuentas del mismo tipo de moneda (Bs con Bs, o USD/USDT con USD/USDT).',
        'error'
      );
      return;
    }
    if (parsedAmountOut <= 0) {
      showToast('Ingresa un monto a debitar mayor que cero.', 'error');
      return;
    }
    if (parsedRate <= 0) {
      showToast(
        'Ingresa una tasa de cambio válida para esta operación.',
        'error'
      );
      return;
    }
    if (effectiveAmountIn <= 0) {
      showToast('El monto a acreditar debe ser mayor que cero.', 'error');
      return;
    }

    try {
      const { updatedData, transfer } = StorageService.registerWalletTransfer(
        {
          date,
          time: timeStr,
          sourceWalletId: sourceWallet.id,
          destinationWalletId: destinationWallet.id,
          amountOut: parsedAmountOut,
          exchangeRate: parsedRate,
          amountIn: effectiveAmountIn,
          feeAmount: computedBankFee > 0 ? computedBankFee : undefined,
          feeExchangeRateUsd: defaultRate,
          notes,
        },
        appData
      );

      setAppData(updatedData);
      setAmountOutInput('');
      setManualCreditOverride('');
      setIsManualCreditMode(false);
      setNotes('');
      const nowAfter = new Date();
      setTimeStr(
        `${String(nowAfter.getHours()).padStart(2, '0')}:${String(nowAfter.getMinutes()).padStart(2, '0')}`
      );

      const srcFormatted = formatearMonto(
        transfer.amountOut,
        transfer.sourceCurrency === 'VES' ? 'VES' : 'USD',
        locale
      );
      const dstFormatted = formatearMonto(
        transfer.amountIn,
        transfer.destinationCurrency === 'VES' ? 'VES' : 'USD',
        locale
      );

      const isDestCreditCard = Boolean(
        destinationWallet.isCreditCard || destinationWallet.type === 'credit_card'
      );

      if (destinationWallet.isThirdPartyExpenseAccount) {
        showToast(
          `Dinero enviado a ${destinationWallet.name}: Se debitaron -${srcFormatted}${computedBankFee > 0 ? ` (+ ${formatearMonto(computedBankFee, 'VES', locale)} comisión)` : ''} de ${sourceWallet.name} y se sumaron +${dstFormatted} al acumulado familiar y a tus Gastos del mes.`,
          'success'
        );
      } else if (isDestCreditCard) {
        showToast(
          `Pago de tarjeta registrado: -${srcFormatted}${computedBankFee > 0 ? ` (+ ${formatearMonto(computedBankFee, 'VES', locale)} comisión)` : ''} desde ${sourceWallet.name} → abonado +${dstFormatted} a ${destinationWallet.name}. Cupo liberado.`,
          'success'
        );
      } else {
        showToast(
          `Transferencia registrada: -${srcFormatted}${computedBankFee > 0 ? ` (+ ${formatearMonto(computedBankFee, 'VES', locale)} comisión)` : ''} en ${sourceWallet.name} → +${dstFormatted} en ${destinationWallet.name}.`,
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la transferencia entre wallets.',
        'error'
      );
    }
  };

  const handleDeleteTransfer = (tr: WalletTransfer) => {
    const updatedData = StorageService.deleteWalletTransfer(tr.id, appData);
    setAppData(updatedData);
    showToast(
      'Transferencia revertida. Los saldos reales de ambas Wallets han sido restablecidos.',
      'info'
    );
  };

  const transfersList = useMemo(
    () =>
      [...(appData.walletTransfers || [])].sort((a, b) =>
        compararRegistrosConHoraRecientesPrimero(a, b)
      ),
    [appData.walletTransfers]
  );

  const getWalletName = (id: string) =>
    (appData.wallets || []).find((w) => w.id === id)?.name ||
    'Cuenta eliminada';

  const getWalletColor = (id: string) =>
    (appData.wallets || []).find((w) => w.id === id)?.color || '#8A79A6';

  const conversionFormulaExplanation = useMemo(() => {
    if (!sourceWallet || !destinationWallet) return '';
    const srcIsVes = sourceWallet.currency === 'VES';
    const dstIsVes = destinationWallet.currency === 'VES';
    if (!srcIsVes && dstIsVes) {
      return `Débito ${sourceWallet.currency} × ${formatearTasa(parsedRate || defaultRate, locale)} Bs/$`;
    }
    if (srcIsVes && !dstIsVes) {
      return `Débito Bs ÷ ${formatearTasa(parsedRate || defaultRate, locale)} Bs/$`;
    }
    return `Misma moneda (${sourceWallet.currency} → ${destinationWallet.currency}) · Factor ${parsedRate || 1}`;
  }, [sourceWallet, destinationWallet, parsedRate, defaultRate, locale]);

  const usdQuickPresets = [10, 25, 50];

  return (
    <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Traspasos y Conversión entre Cuentas */}
      <div className="xl:col-span-7 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-3.5">
            <span className="w-10 h-10 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--income-color)] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </span>
            <div className="flex flex-col gap-0.5">
              <h2 className="text-lg font-semibold text-[var(--text-primary)] leading-tight">
                Traspasos y Conversión entre Cuentas
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Mueve saldo entre tus billeteras o envía a una cuenta familiar.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--income-bg)] text-[var(--income-color)] text-xs font-semibold shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Actualiza al instante</span>
          </span>
        </div>

        <form onSubmit={handleSubmitTransfer} className="flex flex-col gap-5">
          {/* From -> To Account Cards with Swap */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
            {/* Desde (Origen) */}
            <div className="md:col-span-5 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        sourceWallet?.color || 'var(--income-color)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Desde (Origen)
                  </span>
                </div>
                {sourceWallet && (
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                    Disp:{' '}
                    {formatearMonto(
                      sourceCurrentRealBalance,
                      sourceWallet.currency === 'VES' ? 'VES' : 'USD',
                      locale
                    )}
                  </span>
                )}
              </div>

              <select
                aria-label="Cuenta de origen"
                value={sourceWalletId}
                onChange={(e) => setSourceWalletId(e.target.value)}
                className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
              >
                {sourceWallets.map((w) => {
                  const wb = resumenBilleteras.find(
                    (item) => item.wallet.id === w.id
                  );
                  const isCard = Boolean(
                    w.isCreditCard || w.type === 'credit_card'
                  );
                  const bal = wb
                    ? isCard
                      ? wb.creditAvailableNominal
                      : w.currency === 'VES'
                        ? wb.saldoActualVes
                        : wb.saldoActualUsd
                    : 0;
                  return (
                    <option key={w.id} value={w.id}>
                      {w.name} ({isCard ? `Crédito · ${w.currency}` : w.currency}) —{' '}
                      {isCard ? 'Cupo disp: ' : ''}
                      {formatearMonto(
                        bal,
                        w.currency === 'VES' ? 'VES' : 'USD',
                        locale
                      )}
                    </option>
                  );
                })}
              </select>

              {sourceWallet && (
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-hairline)] text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Saldo tras operación
                  </span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      parsedAmountOut > 0
                        ? 'text-[var(--expense-color)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatearMonto(
                      parsedAmountOut > 0
                        ? sourceNewRealBalance
                        : sourceCurrentRealBalance,
                      sourceWallet.currency === 'VES' ? 'VES' : 'USD',
                      locale
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Swap Button */}
            <div className="md:col-span-1 flex items-center justify-center">
              <button
                type="button"
                onClick={handleSwapWallets}
                aria-label="Intercambiar origen y destino"
                title="Intercambiar origen y destino"
                className="w-10 h-10 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            {/* Hacia (Destino) */}
            <div className="md:col-span-5 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        destinationWallet?.color || 'var(--pink-primary)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Hacia (Destino)
                  </span>
                </div>
                {destinationWallet && (
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                    {destinationWallet.isThirdPartyExpenseAccount
                      ? 'Acum:'
                      : destinationWallet.isCreditCard ||
                          destinationWallet.type === 'credit_card'
                        ? 'Deuda:'
                        : 'Disp:'}{' '}
                    {formatearMonto(
                      destinationWallet.isCreditCard ||
                        destinationWallet.type === 'credit_card'
                        ? destWalletSummary?.creditUsedNominal ?? 0
                        : destCurrentRealBalance,
                      destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                      locale
                    )}
                  </span>
                )}
              </div>

              <select
                aria-label="Cuenta de destino"
                value={destinationWalletId}
                onChange={(e) => setDestinationWalletId(e.target.value)}
                disabled={filteredDestinationWallets.length === 0}
                className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)] disabled:opacity-60"
              >
                {filteredDestinationWallets.length === 0 ? (
                  <option value="">
                    Sin otra cuenta en{' '}
                    {sourceWallet?.currency === 'VES'
                      ? 'Bolívares (Bs)'
                      : 'Dólares (USD / USDT)'}
                  </option>
                ) : (
                  filteredDestinationWallets.map((w) => {
                    const wb = resumenBilleteras.find(
                      (item) => item.wallet.id === w.id
                    );
                    const isCard = Boolean(
                      w.isCreditCard || w.type === 'credit_card'
                    );
                    const bal = wb
                      ? isCard
                        ? wb.creditUsedNominal
                        : w.currency === 'VES'
                          ? wb.saldoActualVes
                          : wb.saldoActualUsd
                      : 0;
                    const isTp = Boolean(w.isThirdPartyExpenseAccount);
                    return (
                      <option key={w.id} value={w.id}>
                        {isTp
                          ? `${w.name} (${w.currency}) · Familiar (${w.beneficiaryName || 'Tercero'}) — `
                          : isCard
                            ? `${w.name} (Crédito · ${w.currency}) · Por pagar: `
                            : `${w.name} (${w.currency}) — `}
                        {formatearMonto(
                          bal,
                          w.currency === 'VES' ? 'VES' : 'USD',
                          locale
                        )}
                      </option>
                    );
                  })
                )}
              </select>

              {destinationWallet && (
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-hairline)] text-xs">
                  <span className="text-[var(--text-secondary)]">
                    {destinationWallet.isThirdPartyExpenseAccount
                      ? 'Nuevo acumulado'
                      : destinationWallet.isCreditCard ||
                          destinationWallet.type === 'credit_card'
                        ? 'Deuda tras pago'
                        : 'Saldo tras operación'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                    {destinationWallet.isCreditCard ||
                    destinationWallet.type === 'credit_card'
                      ? formatearMonto(
                          Math.max(
                            0,
                            (destWalletSummary?.creditUsedNominal ?? 0) -
                              effectiveAmountIn
                          ),
                          destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                          locale
                        )
                      : formatearMonto(
                          effectiveAmountIn > 0
                            ? destNewRealBalance
                            : destCurrentRealBalance,
                          destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                          locale
                        )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Contextual notices for Credit Card or Family Account */}
          {(destinationWallet?.isCreditCard ||
            destinationWallet?.type === 'credit_card') && (
            <div className="px-4 py-3 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] flex items-start gap-2.5">
              <CreditCard className="w-4 h-4 text-[var(--warning-color)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--warning-color)]">
                  Pago de tarjeta de crédito ({destinationWallet.name}):
                </span>{' '}
                descuenta de tu cuenta origen, reduce la deuda usada y libera ese monto en tu cupo disponible sin duplicar tus gastos del mes.
              </div>
            </div>
          )}

          {destinationWallet?.isThirdPartyExpenseAccount && (
            <div className="px-4 py-3 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] flex items-start gap-2.5">
              <Users className="w-4 h-4 text-[var(--warning-color)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--warning-color)]">
                  Envío a cuenta familiar (
                  {destinationWallet.beneficiaryName || destinationWallet.name}):
                </span>{' '}
                se descontará de <strong>{sourceWallet?.name}</strong> y se registrará en tu gasto mensual y acumulado de {destinationWallet.name}.
              </div>
            </div>
          )}

          {/* Amount, Conversion Rate & Credited Amount (3 Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Monto a debitar */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="transfer-debit-amount"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Monto a debitar ({sourceWallet?.currency || 'USD'})
                </label>
                {sourceCurrentRealBalance > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setAmountOutInput(
                        String(Number(sourceCurrentRealBalance.toFixed(2)))
                      )
                    }
                    className="text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Usar máx.
                  </button>
                )}
              </div>

              <div className="relative flex items-center">
                <input
                  id="transfer-debit-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={amountOutInput}
                  onChange={(e) => setAmountOutInput(e.target.value)}
                  placeholder={
                    sourceWallet?.currency === 'VES' ? '5000.00' : '50.00'
                  }
                  className="w-full rounded-xl bg-[var(--background)] border border-[var(--pink-primary)] px-3.5 py-2.5 pr-14 font-mono-tabular text-base font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--pink-primary)]"
                />
                <span className="text-xs font-mono-tabular font-medium text-[var(--text-secondary)] absolute right-3.5 pointer-events-none">
                  {sourceWallet?.currency || 'USD'}
                </span>
              </div>

              {sourceWallet?.currency === 'VES' ? (
                <UsdToVesHelper
                  officialRate={appData.settings.lastOfficialRate}
                  defaultManualRate={appData.settings.defaultExchangeRate}
                  currentRate={
                    Number(exchangeRateInput) || effectiveConversionRate
                  }
                  locale={locale}
                  compact
                  label="Calcular Bs desde $:"
                  onApplyVesAmount={(vesStr, usedRate) => {
                    setAmountOutInput(vesStr);
                    if (!isSameCurrencyFamily && usedRate > 0) {
                      setExchangeRateInput(String(usedRate));
                    }
                  }}
                />
              ) : (
                <div className="flex items-center gap-1.5">
                  {usdQuickPresets.map((preset) => {
                    const isActive = Math.abs(parsedAmountOut - preset) < 0.001;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountOutInput(String(preset))}
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold font-mono-tabular border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                            : 'bg-[var(--background)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        ${preset}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Tasa de conversión */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="transfer-conv-rate"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tasa de conversión
                </label>
                <div className="flex items-center gap-1">
                  {!isSameCurrencyFamily && appData.settings.lastOfficialRate && (
                    <button
                      type="button"
                      onClick={() => {
                        setExchangeRateInput(
                          String(appData.settings.lastOfficialRate)
                        );
                        setIsManualCreditMode(false);
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] hover:opacity-90 whitespace-nowrap cursor-pointer"
                    >
                      BCV
                    </button>
                  )}
                  {!isSameCurrencyFamily &&
                    appData.settings.defaultExchangeRate && (
                      <button
                        type="button"
                        onClick={() => {
                          setExchangeRateInput(
                            String(appData.settings.defaultExchangeRate)
                          );
                          setIsManualCreditMode(false);
                        }}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                      >
                        Manual
                      </button>
                    )}
                  {isSameCurrencyFamily && (
                    <button
                      type="button"
                      onClick={() => {
                        setExchangeRateInput('1');
                        setIsManualCreditMode(false);
                      }}
                      className="px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-semibold bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                    >
                      1:1
                    </button>
                  )}
                </div>
              </div>

              <div className="relative flex items-center">
                <input
                  id="transfer-conv-rate"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={exchangeRateInput}
                  onChange={(e) => {
                    setExchangeRateInput(e.target.value);
                    setIsManualCreditMode(false);
                  }}
                  placeholder="1"
                  className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3.5 py-2.5 pr-16 font-mono-tabular text-base font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                />
                <span className="text-xs font-medium text-[var(--text-secondary)] absolute right-3.5 pointer-events-none">
                  {isSameCurrencyFamily ? 'Factor' : 'Bs / $'}
                </span>
              </div>

              <span className="text-xs text-[var(--text-secondary)]">
                {conversionFormulaExplanation}
              </span>
            </div>

            {/* 3. A acreditar */}
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  A acreditar ({destinationWallet?.currency || 'USD'})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!isManualCreditMode) {
                      setManualCreditOverride(
                        autoAmountIn > 0 ? String(autoAmountIn) : ''
                      );
                      setIsManualCreditMode(true);
                    } else {
                      setIsManualCreditMode(false);
                      setManualCreditOverride('');
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{isManualCreditMode ? 'Auto' : 'Ajustar'}</span>
                </button>
              </div>

              {isManualCreditMode ? (
                <div className="relative flex items-center">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={manualCreditOverride}
                    onChange={(e) => {
                      const val = e.target.value;
                      setManualCreditOverride(val);
                      const num = Number(val.replace(',', '.'));
                      if (
                        Number.isFinite(num) &&
                        num > 0 &&
                        parsedAmountOut > 0 &&
                        sourceWallet &&
                        destinationWallet
                      ) {
                        const srcIsVes = sourceWallet.currency === 'VES';
                        const dstIsVes = destinationWallet.currency === 'VES';
                        if (!srcIsVes && dstIsVes) {
                          setExchangeRateInput(
                            String(Number((num / parsedAmountOut).toFixed(2)))
                          );
                        } else if (srcIsVes && !dstIsVes) {
                          setExchangeRateInput(
                            String(Number((parsedAmountOut / num).toFixed(2)))
                          );
                        } else {
                          setExchangeRateInput(
                            String(Number((num / parsedAmountOut).toFixed(2)))
                          );
                        }
                      }
                    }}
                    className="w-full rounded-xl bg-[var(--background)] border border-[var(--income-color)] px-3.5 py-2.5 pr-14 font-mono-tabular text-base font-semibold text-[var(--income-color)] focus:outline-none"
                  />
                  <span className="text-xs font-mono-tabular font-semibold text-[var(--income-color)] absolute right-3.5 pointer-events-none">
                    {destinationWallet?.currency || 'USD'}
                  </span>
                </div>
              ) : (
                <div className="rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-base font-semibold text-[var(--income-color)] truncate">
                    +
                    {formatearMonto(
                      effectiveAmountIn,
                      destinationWallet?.currency === 'VES' ? 'VES' : 'USD',
                      locale
                    )}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] shrink-0">
                    Auto
                  </span>
                </div>
              )}

              <span className="text-xs text-[var(--text-secondary)] truncate">
                Destino:{' '}
                <strong className="font-semibold text-[var(--text-primary)]">
                  {destinationWallet?.name || 'Cuenta'}
                </strong>
              </span>
            </div>
          </div>

          {/* Comisión bancaria opcional (solo cuentas en Bs) */}
          {sourceWallet?.currency === 'VES' && (
            <div className="px-4 py-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Comisión bancaria en {sourceWallet.name}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] block">
                    Si transfieres a otro banco o vía Pago Móvil, se descuenta de {sourceWallet.name}.
                  </span>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => setFeeMode('none')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      feeMode === 'none'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Sin comisión</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeeMode('pago_movil')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      feeMode === 'pago_movil'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Pago Móvil ({sourceWallet.comisionPagoMovil ?? 0.3}%)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeeMode('transferencia')}
                    className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      feeMode === 'transferencia'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Landmark className="w-3.5 h-3.5" />
                    <span>
                      Transferencia (
                      {sourceWallet.comisionTransferenciaTipo === 'percent'
                        ? `${sourceWallet.comisionTransferencia ?? 1.5}%`
                        : `${sourceWallet.comisionTransferencia != null && sourceWallet.comisionTransferencia >= 1 ? sourceWallet.comisionTransferencia : 54} Bs`}
                      )
                    </span>
                  </button>
                </div>
              </div>

              {computedBankFee > 0 && (
                <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                  <span className="text-[var(--text-secondary)] font-sans">
                    Comisión bancaria aplicada:
                  </span>
                  <strong className="text-[var(--expense-color)]">
                    -{formatearMonto(computedBankFee, 'VES', locale)} · Débito total:{' '}
                    {formatearMonto(
                      parsedAmountOut + computedBankFee,
                      'VES',
                      locale
                    )}
                  </strong>
                </div>
              )}
            </div>
          )}

          {/* Date, Time, Concept & Primary Submit */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end pt-4 border-t border-[var(--border-hairline)]">
            <div className="md:col-span-3 flex flex-col gap-1.5">
              <label
                htmlFor="transfer-tx-date"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Fecha
              </label>
              <input
                id="transfer-tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3 py-2.5 font-mono-tabular text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
              />
            </div>

            <div className="md:col-span-2 flex flex-col gap-1.5">
              <label
                htmlFor="transfer-tx-time"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Hora
              </label>
              <input
                id="transfer-tx-time"
                type="time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
                className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3 py-2.5 font-mono-tabular text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
              />
            </div>

            <div className="md:col-span-4 flex flex-col gap-1.5">
              <label
                htmlFor="transfer-tx-note"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Concepto o referencia
              </label>
              <input
                id="transfer-tx-note"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Fondeo Binance..."
                className="w-full rounded-xl bg-[var(--background)] border border-[var(--border-input)] px-3.5 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={
                  !sourceWallet || !destinationWallet || !isSameCurrencyFamily
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Registrar</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Right 5 Cols: Historial de traspasos */}
      <div className="xl:col-span-5 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <History
              className="w-4 h-4 text-[var(--pink-primary)] shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Historial de traspasos
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular font-medium text-[var(--text-secondary)] whitespace-nowrap">
            {transfersList.length}{' '}
            {transfersList.length === 1 ? 'operación' : 'operaciones'}
          </span>
        </div>

        {transfersList.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-secondary)] leading-relaxed">
            Aún no has registrado traspasos entre billeteras. Cuando muevas fondos entre tus cuentas, aparecerán aquí sin duplicar gastos ni ingresos del mes.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {transfersList.slice(0, historyLimit).map((tr) => {
              const trTime = obtenerInfoHoraProcesoTransaccion(tr, locale);
              return (
                <div
                  key={tr.id}
                  className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-1.5 hover:border-[var(--pink-primary)]/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {tr.date} · {trTime.timeFormatted}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                        Tasa {formatearTasa(tr.exchangeRate, locale)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteTransfer(tr)}
                        title="Revertir y eliminar transferencia"
                        aria-label="Revertir traspaso"
                        className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--expense-bg)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: getWalletColor(tr.sourceWalletId),
                        }}
                        aria-hidden="true"
                      />
                      <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                        {getWalletName(tr.sourceWalletId)} →{' '}
                        {getWalletName(tr.destinationWalletId)}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs sm:text-sm font-semibold text-[var(--income-color)] whitespace-nowrap shrink-0">
                      +
                      {formatearMonto(
                        tr.amountIn,
                        tr.destinationCurrency === 'VES' ? 'VES' : 'USD',
                        locale
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-secondary)] truncate">
                      {tr.notes || 'Transferencia interna'}
                    </span>
                    {tr.feeAmount && tr.feeAmount > 0 ? (
                      <span className="text-xs font-mono-tabular text-[var(--expense-color)] whitespace-nowrap shrink-0">
                        Comisión: -
                        {formatearMonto(
                          tr.feeAmount,
                          tr.sourceCurrency === 'VES' ? 'VES' : 'USD',
                          locale
                        )}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {transfersList.length > historyLimit && (
              <button
                type="button"
                onClick={() => setHistoryLimit((prev) => prev + 10)}
                className="w-full py-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                Ver más operaciones ({transfersList.length - historyLimit}{' '}
                restantes)
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
