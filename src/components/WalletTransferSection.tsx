import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Landmark,
  RefreshCw,
  ShieldCheck,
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

  return (
    <div className="space-y-6">
      {/* Panel Principal de Transferencia / Traspaso */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Traspasos y Conversión entre Cuentas
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Mueve saldo entre tus billeteras o envía a una cuenta familiar sin duplicar ingresos ni gastos.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 text-xs text-[var(--income-color)] font-medium shrink-0">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Actualiza saldos al instante</span>
          </div>
        </div>

        <form onSubmit={handleSubmitTransfer} className="p-6 space-y-6">
          {/* Paso 1: Puente Origen <-> Destino con vista previa en vivo integrada */}
          <div className="grid grid-cols-1 lg:grid-cols-11 gap-3 items-stretch">
            {/* Cuenta Origen */}
            <div className="lg:col-span-5 p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: sourceWallet?.color || '#8A79A6',
                    }}
                  />
                  <span>Desde (Origen)</span>
                </span>
                {sourceWallet && (
                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    Disp:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatearMonto(
                        sourceCurrentRealBalance,
                        sourceWallet.currency === 'VES' ? 'VES' : 'USD',
                        locale
                      )}
                    </strong>
                  </span>
                )}
              </div>

              <select
                value={sourceWalletId}
                onChange={(e) => setSourceWalletId(e.target.value)}
                className="w-full px-3 py-2.5 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-medium focus:outline-none focus:border-[var(--pink-primary)]"
              >
                {sourceWallets.map((w) => {
                  const wb = resumenBilleteras.find(
                    (item) => item.wallet.id === w.id
                  );
                  const isCard = Boolean(w.isCreditCard || w.type === 'credit_card');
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
                <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1 border-t border-[var(--border-divider)]">
                  <span className="text-[var(--text-secondary)] font-sans">
                    Saldo tras operación:
                  </span>
                  {parsedAmountOut > 0 ? (
                    <span className="flex items-center gap-1.5">
                      <span className="text-[var(--expense-color)] font-semibold">
                        -
                        {formatearMonto(
                          parsedAmountOut + computedBankFee,
                          sourceWallet.currency === 'VES' ? 'VES' : 'USD',
                          locale
                        )}
                      </span>
                      <ArrowRight className="w-3 h-3 text-[var(--text-secondary)]" />
                      <strong
                        className={
                          sourceNewRealBalance >= 0
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--expense-color)]'
                        }
                      >
                        {formatearMonto(
                          sourceNewRealBalance,
                          sourceWallet.currency === 'VES' ? 'VES' : 'USD',
                          locale
                        )}
                      </strong>
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">
                      Ingresa un monto abajo
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Botón Intercambiar */}
            <div className="lg:col-span-1 flex items-center justify-center">
              <button
                type="button"
                onClick={handleSwapWallets}
                title="Intercambiar Origen y Destino"
                className="p-2.5 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--pink-primary)] border border-[var(--border-hairline)] transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            {/* Cuenta Destino */}
            <div className="lg:col-span-5 p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: destinationWallet?.color || '#8A79A6',
                    }}
                  />
                  <span>Hacia (Destino)</span>
                </span>
                {destinationWallet && (
                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    {destinationWallet.isThirdPartyExpenseAccount
                      ? 'Acumulado:'
                      : destinationWallet.isCreditCard ||
                          destinationWallet.type === 'credit_card'
                        ? 'Por pagar:'
                        : 'Disp:'}{' '}
                    <strong className="text-[var(--text-primary)]">
                      {formatearMonto(
                        destinationWallet.isCreditCard ||
                          destinationWallet.type === 'credit_card'
                          ? destWalletSummary?.creditUsedNominal ?? 0
                          : destCurrentRealBalance,
                        destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                        locale
                      )}
                    </strong>
                  </span>
                )}
              </div>

              <select
                value={destinationWalletId}
                onChange={(e) => setDestinationWalletId(e.target.value)}
                disabled={filteredDestinationWallets.length === 0}
                className="w-full px-3 py-2.5 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl font-medium focus:outline-none focus:border-[var(--pink-primary)] disabled:opacity-60"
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
                    const isCard = Boolean(w.isCreditCard || w.type === 'credit_card');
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
                <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1 border-t border-[var(--border-divider)]">
                  <span className="text-[var(--text-secondary)] font-sans">
                    {destinationWallet.isThirdPartyExpenseAccount
                      ? 'Nuevo acumulado:'
                      : destinationWallet.isCreditCard ||
                          destinationWallet.type === 'credit_card'
                        ? 'Deuda tras pago:'
                        : 'Saldo tras operación:'}
                  </span>
                  {effectiveAmountIn > 0 ? (
                    destinationWallet.isCreditCard ||
                    destinationWallet.type === 'credit_card' ? (
                      <span className="flex items-center gap-1.5">
                        <span className="text-[var(--income-color)] font-semibold">
                          -
                          {formatearMonto(
                            effectiveAmountIn,
                            destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[var(--text-secondary)]" />
                        <strong className="text-[var(--income-color)]">
                          {formatearMonto(
                            Math.max(
                              0,
                              (destWalletSummary?.creditUsedNominal ?? 0) -
                                effectiveAmountIn
                            ),
                            destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </strong>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <span className="text-[var(--income-color)] font-semibold">
                          +
                          {formatearMonto(
                            effectiveAmountIn,
                            destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[var(--text-secondary)]" />
                        <strong className="text-[var(--income-color)]">
                          {formatearMonto(
                            destNewRealBalance,
                            destinationWallet.currency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </strong>
                      </span>
                    )
                  ) : (
                    <span className="text-[var(--text-secondary)]">
                      Autocalculado con la tasa
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {(destinationWallet?.isCreditCard ||
            destinationWallet?.type === 'credit_card') && (
            <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-[var(--text-primary)] flex items-start gap-2.5">
              <CreditCard className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Pago de tarjeta de crédito ({destinationWallet.name}):
                </span>{' '}
                este traspaso descuenta de tu cuenta bancaria, reduce la deuda usada de la tarjeta y libera ese monto en tu cupo disponible sin duplicar tus gastos del mes.
              </div>
            </div>
          )}

          {destinationWallet?.isThirdPartyExpenseAccount && (
            <div className="px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-[var(--text-primary)] flex items-start gap-2.5">
              <Users className="w-4 h-4 text-[var(--warning-color)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--warning-color)]">
                  Envío a cuenta familiar ({destinationWallet.beneficiaryName || destinationWallet.name}):
                </span>{' '}
                Se descontará de <strong>{sourceWallet?.name}</strong> y se registrará en tu gasto mensual y acumulado histórico de {destinationWallet.name}.
              </div>
            </div>
          )}

          {/* Paso 2: Monto salida · Tasa · Monto entrada en una sola banda unificada */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-divider)]">
            {/* 1. Monto que sale */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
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
                    className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0"
                  >
                    Usar máx.
                  </button>
                )}
              </div>

              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={amountOutInput}
                  onChange={(e) => setAmountOutInput(e.target.value)}
                  placeholder={
                    sourceWallet?.currency === 'VES' ? 'Ej. 5000.00' : 'Ej. 25.00'
                  }
                  className="w-full px-3.5 py-2.5 pr-14 text-sm font-mono-tabular font-bold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular font-semibold text-[var(--text-secondary)]">
                  {sourceWallet?.currency || 'USD'}
                </span>
              </div>

              {sourceWallet?.currency === 'VES' && (
                <UsdToVesHelper
                  officialRate={appData.settings.lastOfficialRate}
                  defaultManualRate={appData.settings.defaultExchangeRate}
                  currentRate={Number(exchangeRateInput) || effectiveConversionRate}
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
              )}
            </div>

            {/* 2. Tasa de operación */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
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
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] hover:opacity-90 whitespace-nowrap"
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
                        className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--lavender-soft)] text-[var(--lavender-text)] hover:opacity-90 whitespace-nowrap"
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
                      className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] whitespace-nowrap"
                    >
                      1:1
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={exchangeRateInput}
                  onChange={(e) => {
                    setExchangeRateInput(e.target.value);
                    setIsManualCreditMode(false);
                  }}
                  placeholder="Ej. 64.50"
                  className="w-full px-3.5 py-2.5 pr-16 text-sm font-mono-tabular font-bold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  {isSameCurrencyFamily ? 'Factor' : 'Bs / $'}
                </span>
              </div>

              <p className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                {conversionFormulaExplanation}
              </p>
            </div>

            {/* 3. Monto que entra */}
            <div className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  A acreditar ({destinationWallet?.currency || 'VES'})
                </label>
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
                  className="text-[11px] font-semibold text-[var(--income-color)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isManualCreditMode ? 'Automático' : 'Ajustar'}</span>
                </button>
              </div>

              {isManualCreditMode ? (
                <div className="relative">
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
                    className="w-full px-3.5 py-2.5 pr-14 text-sm font-mono-tabular font-bold bg-[var(--surface)] text-[var(--income-color)] border border-[var(--income-color)] rounded-xl focus:outline-none"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-tabular font-semibold text-[var(--income-color)]">
                    {destinationWallet?.currency || 'VES'}
                  </span>
                </div>
              ) : (
                <div className="px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-between gap-2">
                  <span className="text-sm font-bold font-mono-tabular text-[var(--income-color)]">
                    +
                    {formatearMonto(
                      effectiveAmountIn,
                      destinationWallet?.currency === 'VES' ? 'VES' : 'USD',
                      locale
                    )}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Auto
                  </span>
                </div>
              )}

              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Destino: <strong className="text-[var(--text-primary)]">{destinationWallet?.name || 'Cuenta'}</strong>
              </p>
            </div>
          </div>

          {/* Comisión bancaria opcional (solo cuentas en Bs) */}
          {sourceWallet?.currency === 'VES' && (
            <div className="px-4 py-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Comisión bancaria en {sourceWallet.name}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)] block">
                    Si transfieres a otro banco o vía Pago Móvil, se descuenta de {sourceWallet.name}.
                  </span>
                </div>

                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => setFeeMode('none')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      feeMode === 'none'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Sin comisión (0 Bs)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeeMode('pago_movil')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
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
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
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
                <div className="pt-2 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                  <span className="text-[var(--text-secondary)] font-sans">
                    Comisión bancaria aplicada:
                  </span>
                  <strong className="text-[var(--expense-color)]">
                    -{formatearMonto(computedBankFee, 'VES', locale)} · Débito total:{' '}
                    {formatearMonto(parsedAmountOut + computedBankFee, 'VES', locale)}
                  </strong>
                </div>
              )}
            </div>
          )}

          {/* Barra inferior: Fecha, Hora, Referencia y Ejecutar */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Fecha y hora de la operación
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                />
                <input
                  type="time"
                  value={timeStr}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs text-[var(--text-secondary)] mb-1">
                Concepto o referencia (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Cambio USDT a Mercantil Bs vía P2P"
                className="w-full px-3 py-2.5 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={!sourceWallet || !destinationWallet || !isSameCurrencyFamily}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Registrar traspaso</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Historial de Traspasos */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[var(--pink-primary)]" />
            <span>Historial de traspasos internos</span>
          </h3>
          <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
            {transfersList.length}{' '}
            {transfersList.length === 1 ? 'operación' : 'operaciones'}
          </span>
        </div>

        {transfersList.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
            Aún no has registrado traspasos entre billeteras. Cuando muevas fondos entre tus cuentas, aparecerán aquí sin duplicar gastos ni ingresos del mes.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-secondary)]">
                  <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                  <th className="py-3 px-4">Origen (Débito)</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Tasa</th>
                  <th className="py-3 px-4">Destino (Crédito)</th>
                  <th className="py-3 px-4">Referencia / Nota</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Revertir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {transfersList.slice(0, 20).map((tr) => {
                  const trTime = obtenerInfoHoraProcesoTransaccion(tr, locale);
                  return (
                    <tr
                      key={tr.id}
                      className="hover:bg-[var(--surface-subtle)]/60 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-tabular whitespace-nowrap">
                        <div className="font-medium text-[var(--text-primary)]">
                          {tr.date}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {trTime.timeFormatted}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: getWalletColor(tr.sourceWalletId),
                            }}
                          />
                          <span>{getWalletName(tr.sourceWalletId)}</span>
                        </div>
                        <div className="font-mono-tabular font-semibold text-[var(--expense-color)] mt-0.5">
                          -
                          {formatearMonto(
                            tr.amountOut,
                            tr.sourceCurrency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </div>
                        {tr.feeAmount && tr.feeAmount > 0 ? (
                          <div className="text-[11px] font-mono-tabular text-[var(--warning-color)]">
                            Comisión: -
                            {formatearMonto(
                              tr.feeAmount,
                              tr.sourceCurrency === 'VES' ? 'VES' : 'USD',
                              locale
                            )}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-4 text-right font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                        {formatearTasa(tr.exchangeRate, locale)}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: getWalletColor(
                                tr.destinationWalletId
                              ),
                            }}
                          />
                          <span>{getWalletName(tr.destinationWalletId)}</span>
                        </div>
                        <div className="font-mono-tabular font-semibold text-[var(--income-color)] mt-0.5">
                          +
                          {formatearMonto(
                            tr.amountIn,
                            tr.destinationCurrency === 'VES' ? 'VES' : 'USD',
                            locale
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-[var(--text-secondary)] max-w-xs truncate">
                        {tr.notes || 'Transferencia interna'}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteTransfer(tr)}
                          title="Revertir y eliminar transferencia"
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--expense-bg)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
