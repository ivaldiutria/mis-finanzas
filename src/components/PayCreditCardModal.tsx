import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  CreditCard,
  Landmark,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Percent,
} from 'lucide-react';
import {
  Category,
  Transaction,
  WalletAccount,
  WalletTransfer,
} from '../types/finance';
import {
  obtenerFechaLocalIso,
  obtenerIdCategoriaComisionBancaria,
  ResumenBilleteraItem,
} from '../utils/calculations';
import { formatearMonto } from '../services/bcvApi';

interface PayCreditCardModalProps {
  isOpen: boolean;
  cardEntry: ResumenBilleteraItem | null;
  wallets: WalletAccount[];
  resumenBilleteras: ResumenBilleteraItem[];
  categories: Category[];
  activeRate: number;
  locale: 'es-VE' | 'en-US';
  onClose: () => void;
  onConfirmPayment: (transfer: WalletTransfer, interestFeeTxn?: Transaction) => void;
}

export const PayCreditCardModal: React.FC<PayCreditCardModalProps> = ({
  isOpen,
  cardEntry,
  wallets,
  resumenBilleteras,
  categories,
  activeRate,
  locale,
  onClose,
  onConfirmPayment,
}) => {
  const cardWallet = cardEntry?.wallet || null;
  const isVes = cardWallet?.currency === 'VES';
  const currencyCode = isVes ? 'VES' : 'USD';

  const eligibleSourceWallets = useMemo(() => {
    if (!cardWallet) return [];
    const cardIsVes = cardWallet.currency === 'VES';
    return wallets.filter(
      (w) =>
        w.active &&
        w.id !== cardWallet.id &&
        !w.isCreditCard &&
        w.type !== 'credit_card' &&
        !w.isThirdPartyExpenseAccount &&
        !w.isPassThroughAccount &&
        (w.currency === 'VES') === cardIsVes
    );
  }, [wallets, cardWallet]);

  const [sourceWalletId, setSourceWalletId] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [interestStr, setInterestStr] = useState<string>('');
  const [date, setDate] = useState<string>(() => obtenerFechaLocalIso());
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !cardEntry || !cardWallet) return;
    setErrorMsg(null);
    setDate(obtenerFechaLocalIso());
    setInterestStr('');
    setNotes('');

    const preferredId =
      cardWallet.linkedBankWalletId &&
      eligibleSourceWallets.some((w) => w.id === cardWallet.linkedBankWalletId)
        ? cardWallet.linkedBankWalletId
        : eligibleSourceWallets.find(
            (w) =>
              w.banco &&
              cardWallet.banco &&
              w.banco.trim().toLowerCase() === cardWallet.banco.trim().toLowerCase()
          )?.id || eligibleSourceWallets[0]?.id || '';

    setSourceWalletId(preferredId);
    setAmountStr(
      cardEntry.creditUsedNominal > 0
        ? String(Number(cardEntry.creditUsedNominal.toFixed(2)))
        : ''
    );
  }, [isOpen, cardEntry, cardWallet, eligibleSourceWallets]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen || !cardEntry || !cardWallet) return null;

  const parsedAmount = Number(amountStr.replace(',', '.')) || 0;
  const parsedInterest = Math.max(0, Number(interestStr.replace(',', '.')) || 0);
  const sourceSummary = resumenBilleteras.find((r) => r.wallet.id === sourceWalletId);
  const sourceBalanceNominal = sourceSummary
    ? isVes
      ? sourceSummary.saldoActualVes
      : sourceSummary.saldoActualUsd
    : 0;

  const newDebtAfter = Math.max(
    0,
    Number((cardEntry.creditUsedNominal - parsedAmount).toFixed(2))
  );
  const newAvailableAfter = Number(
    (cardEntry.creditLimitNominal - newDebtAfter).toFixed(2)
  );
  const totalDebitFromSource = Number((parsedAmount + parsedInterest).toFixed(2));
  const rate = activeRate > 0 ? Number(activeRate.toFixed(2)) : 450;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!sourceWalletId) {
      setErrorMsg(
        `Necesitas una cuenta activa en ${isVes ? 'Bolívares (Bs)' : 'Dólares (USD)'} para pagar esta tarjeta.`
      );
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Ingresa un monto de pago mayor que cero.');
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErrorMsg('Selecciona una fecha válida.');
      return;
    }

    const nowIso = new Date().toISOString();
    const transferId = `tr_ccpay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let interestFeeTxn: Transaction | undefined = undefined;
    if (parsedInterest > 0) {
      const bankFeesCatId = obtenerIdCategoriaComisionBancaria(categories);
      const interestUsd = isVes
        ? Number((parsedInterest / rate).toFixed(6))
        : Number(parsedInterest.toFixed(6));

      interestFeeTxn = {
        id: `txn_ccint_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        type: 'expense',
        status: 'completed',
        walletId: sourceWalletId,
        description: `Interés / mantenimiento TDC (${cardWallet.name})`,
        categoryId: bankFeesCatId,
        amount: Number(parsedInterest.toFixed(2)),
        currency: cardWallet.currency,
        exchangeRate: isVes ? rate : null,
        amountUsd: interestUsd,
        exchangeRateSource: isVes ? 'bcv' : 'none',
        expenseType: 'variable',
        notes: `Cargo bancario adicional registrado al pagar ${cardWallet.name}.`,
        createdAt: nowIso,
        processedAt: nowIso,
      };
    }

    const transfer: WalletTransfer = {
      id: transferId,
      date,
      sourceWalletId,
      sourceCurrency: cardWallet.currency,
      amountOut: Number(parsedAmount.toFixed(2)),
      destinationWalletId: cardWallet.id,
      destinationCurrency: cardWallet.currency,
      amountIn: Number(parsedAmount.toFixed(2)),
      exchangeRate: isVes ? rate : 1,
      feeAmount: parsedInterest > 0 ? Number(parsedInterest.toFixed(2)) : undefined,
      feeTransactionId: interestFeeTxn?.id,
      notes: notes.trim()
        ? `Pago TDC ${cardWallet.name} · ${notes.trim()}`
        : `Pago de tarjeta ${cardWallet.name}`,
      createdAt: nowIso,
    };

    onConfirmPayment(transfer, interestFeeTxn);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-[500px] max-h-[92dvh] flex flex-col bg-[var(--surface)] sm:rounded-2xl rounded-t-2xl border border-[var(--border-hairline)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center text-white"
              style={{ backgroundColor: cardWallet.color || '#C89B3C' }}
            >
              <CreditCard className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                Pagar {cardWallet.name}
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Descuenta de tu cuenta débito y libera tu cupo sin duplicar gastos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="pay-credit-card-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {errorMsg && (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-color)]/30 text-[var(--expense-color)] text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Resumen de estado actual de la tarjeta */}
          <div className="grid grid-cols-2 divide-x divide-[var(--border-divider)] rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
            <div className="p-3">
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Saldo utilizado (Por pagar)
              </span>
              <span className="text-base font-bold font-mono-tabular text-[var(--expense-color)] block mt-0.5">
                {formatearMonto(cardEntry.creditUsedNominal, currencyCode, locale)}
              </span>
            </div>
            <div className="p-3">
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Cupo disponible actual
              </span>
              <span className="text-base font-bold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                {formatearMonto(cardEntry.creditAvailableNominal, currencyCode, locale)}
              </span>
            </div>
          </div>

          {/* Cuenta origen */}
          <div className="space-y-1.5">
            <label
              htmlFor="cc-pay-source"
              className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Pagar desde cuenta</span>
              </span>
              {sourceSummary && (
                <span className="text-[11px] font-mono-tabular font-normal text-[var(--text-secondary)]">
                  Saldo: {formatearMonto(sourceBalanceNominal, currencyCode, locale)}
                </span>
              )}
            </label>

            {eligibleSourceWallets.length === 0 ? (
              <div className="px-3.5 py-2.5 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] text-xs">
                No tienes ninguna cuenta débito activa en {isVes ? 'Bolívares (Bs)' : 'Dólares (USD)'}.
              </div>
            ) : (
              <select
                id="cc-pay-source"
                value={sourceWalletId}
                onChange={(e) => setSourceWalletId(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              >
                {eligibleSourceWallets.map((w) => {
                  const s = resumenBilleteras.find((r) => r.wallet.id === w.id);
                  const bal = s ? (isVes ? s.saldoActualVes : s.saldoActualUsd) : 0;
                  return (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatearMonto(bal, currencyCode, locale)})
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          {/* Monto a abonar + atajos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cc-pay-amount"
                className="text-xs font-semibold text-[var(--text-primary)]"
              >
                Monto a pagar ({isVes ? 'Bs' : 'USD'})
              </label>
              {cardEntry.creditUsedNominal > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setAmountStr(String(Number(cardEntry.creditUsedNominal.toFixed(2))))
                    }
                    className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)] hover:opacity-85 transition-opacity"
                  >
                    Deuda total
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAmountStr(
                        String(Number((cardEntry.creditUsedNominal * 0.5).toFixed(2)))
                      )
                    }
                    className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
                  >
                    50%
                  </button>
                </div>
              )}
            </div>
            <input
              id="cc-pay-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              required
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="0.00"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-lg font-bold font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>

          {/* Fecha + Intereses opcionales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="cc-pay-date"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Calendar className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Fecha del pago</span>
              </label>
              <input
                id="cc-pay-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cc-pay-interest"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <Percent className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>Interés / mantenimiento (opc.)</span>
              </label>
              <input
                id="cc-pay-interest"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={interestStr}
                onChange={(e) => setInterestStr(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cc-pay-notes"
              className="text-xs font-semibold text-[var(--text-primary)]"
            >
              Referencia o nota <span className="font-normal text-[var(--text-secondary)]">(opcional)</span>
            </label>
            <input
              id="cc-pay-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Pago corte de mes, pago parcial..."
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>

          {/* Vista previa tras el pago */}
          {parsedAmount > 0 && (
            <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Total debitado de cuenta origen</span>
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  -{formatearMonto(totalDebitFromSource, currencyCode, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Nuevo saldo por pagar en tarjeta</span>
                <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                  {formatearMonto(newDebtAfter, currencyCode, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Nuevo cupo disponible</span>
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {formatearMonto(newAvailableAfter, currencyCode, locale)}
                </span>
              </div>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/65 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="pay-credit-card-form"
            disabled={eligibleSourceWallets.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--income-color)] text-white hover:opacity-90 disabled:opacity-45 transition-opacity"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Confirmar pago</span>
          </button>
        </div>
      </div>
    </div>
  );
};
