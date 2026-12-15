import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  Copy,
  CreditCard,
  HelpCircle,
  Percent,
  Save,
  Search,
  Wallet,
} from 'lucide-react';
import { CurrencyCode, WalletAccount } from '../types/finance';
import {
  formatearMonto,
  formatearPorcentaje,
} from '../services/bcvApi';
import { ResumenBilleteraItem } from '../utils/calculations';

export interface TransferNetCalculatorToolProps {
  wallets: WalletAccount[];
  walletSummaries: ResumenBilleteraItem[];
  officialRate: number | null;
  defaultManualRate: number | null;
  locale: 'es-VE' | 'en-US';
  onSaveWalletFeePct?: (walletId: string, feePct: number) => void;
  onNavigateToWallets?: () => void;
}

type CalcMode = 'empty_balance' | 'target_net' | 'discover_pct';
type DiscoverInputMode = 'sent_and_fee' | 'total_and_net';

function parseDecimalInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function floor2(n: number): number {
  return Math.floor((n + 1e-9) * 100) / 100;
}

export const TransferNetCalculatorTool: React.FC<TransferNetCalculatorToolProps> = ({
  wallets,
  walletSummaries,
  officialRate,
  defaultManualRate,
  locale,
  onSaveWalletFeePct,
  onNavigateToWallets,
}) => {
  // Ordenar billeteras activas personales poniendo tarjetas de bonos / VES primero
  const personalWallets = useMemo(() => {
    const active = wallets.filter(
      (w) =>
        w.active && !w.isThirdPartyExpenseAccount && !w.isPassThroughAccount
    );
    return [...active].sort((a, b) => {
      const scoreA =
        (a.isBonusCard ? 4 : 0) +
        (a.name.toLowerCase().includes('todoticket') ? 2 : 0) +
        (a.currency === 'VES' ? 1 : 0);
      const scoreB =
        (b.isBonusCard ? 4 : 0) +
        (b.name.toLowerCase().includes('todoticket') ? 2 : 0) +
        (b.currency === 'VES' ? 1 : 0);
      return scoreB - scoreA;
    });
  }, [wallets]);

  const summaryByWalletId = useMemo(() => {
    const map = new Map<string, ResumenBilleteraItem>();
    for (const item of walletSummaries) {
      map.set(item.wallet.id, item);
    }
    return map;
  }, [walletSummaries]);

  const defaultWallet = useMemo(() => {
    return (
      personalWallets.find((w) => w.isBonusCard) ||
      personalWallets.find((w) =>
        w.name.toLowerCase().includes('todoticket')
      ) ||
      personalWallets.find((w) => w.currency === 'VES') ||
      personalWallets[0] ||
      null
    );
  }, [personalWallets]);

  const getWalletNominalBalance = (w: WalletAccount | null): number => {
    if (!w) return 0;
    const summary = summaryByWalletId.get(w.id);
    if (!summary) {
      return w.currency === 'VES'
        ? w.initialBalanceVes || 0
        : w.initialBalanceUsd || 0;
    }
    return w.currency === 'VES'
      ? summary.saldoActualVes
      : summary.saldoActualUsd;
  };

  const getWalletDefaultPct = (w: WalletAccount | null): number => {
    if (!w) return 1.5;
    if (
      w.comisionTransferenciaTipo === 'percent' &&
      typeof w.comisionTransferencia === 'number' &&
      w.comisionTransferencia > 0
    ) {
      return w.comisionTransferencia;
    }
    if (w.isBonusCard) return 1.5;
    return 1.5;
  };

  const [mode, setMode] = useState<CalcMode>('empty_balance');
  const [sourceType, setSourceType] = useState<'wallet' | 'manual'>(() =>
    defaultWallet ? 'wallet' : 'manual'
  );
  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    () => defaultWallet?.id || ''
  );
  const [manualCurrency, setManualCurrency] = useState<CurrencyCode>('VES');
  const [amountStr, setAmountStr] = useState<string>(() => {
    if (defaultWallet) {
      const bal = getWalletNominalBalance(defaultWallet);
      return bal > 0 ? bal.toFixed(2) : '5000';
    }
    return '5000';
  });
  const [feePctStr, setFeePctStr] = useState<string>(() =>
    String(getWalletDefaultPct(defaultWallet))
  );

  // Estado para descubrir % de Todoticket / banco
  const [discoverMode, setDiscoverMode] =
    useState<DiscoverInputMode>('sent_and_fee');
  const [discSentStr, setDiscSentStr] = useState<string>('1000');
  const [discFeeStr, setDiscFeeStr] = useState<string>('15');
  const [discTotalStr, setDiscTotalStr] = useState<string>('1015');
  const [discNetStr, setDiscNetStr] = useState<string>('1000');

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [savedToastLocal, setSavedToastLocal] = useState<string | null>(null);

  const selectedWallet = useMemo(
    () => personalWallets.find((w) => w.id === selectedWalletId) || null,
    [personalWallets, selectedWalletId]
  );

  const activeCurrency: CurrencyCode =
    sourceType === 'wallet' && selectedWallet
      ? selectedWallet.currency
      : manualCurrency;

  const activeExchangeRate = useMemo(() => {
    if (officialRate && officialRate > 0) return officialRate;
    if (defaultManualRate && defaultManualRate > 0) return defaultManualRate;
    return 0;
  }, [officialRate, defaultManualRate]);

  const handleSelectWallet = (walletId: string) => {
    setSourceType('wallet');
    setSelectedWalletId(walletId);
    const w = personalWallets.find((item) => item.id === walletId) || null;
    if (w) {
      const bal = getWalletNominalBalance(w);
      setAmountStr(bal > 0 ? bal.toFixed(2) : '0.00');
      const walletPct = getWalletDefaultPct(w);
      setFeePctStr(String(walletPct));
    }
  };

  const handleUseFullWalletBalance = () => {
    if (!selectedWallet) return;
    const bal = getWalletNominalBalance(selectedWallet);
    setAmountStr(bal > 0 ? bal.toFixed(2) : '0.00');
  };

  const handleCopyValue = (val: number, fieldKey: string) => {
    const formatted = val.toFixed(2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(formatted).catch(() => {});
    }
    setCopiedField(fieldKey);
    setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 1800);
  };

  const parsedAmount = parseDecimalInput(amountStr);
  const parsedFeePct = parseDecimalInput(feePctStr);

  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const isFeeValid =
    Number.isFinite(parsedFeePct) && parsedFeePct >= 0 && parsedFeePct < 100;

  // Cálculos principales
  const emptyBalanceCalc = useMemo(() => {
    if (!isAmountValid || !isFeeValid) return null;
    const B = parsedAmount;
    const r = parsedFeePct / 100;

    // Comisión cobrada ADICIONAL sobre el monto transferido: Monto + Monto * r <= B
    const exactTransfer = B / (1 + r);
    // Ajuste seguro a 2 decimales para nunca exceder B por redondeo de centavos en el banco
    let safeTransfer = floor2(exactTransfer);
    let estimatedFee = round2(safeTransfer * r);
    let totalDebited = round2(safeTransfer + estimatedFee);

    if (totalDebited > round2(B) && safeTransfer >= 0.01) {
      safeTransfer = round2(safeTransfer - 0.01);
      estimatedFee = round2(safeTransfer * r);
      totalDebited = round2(safeTransfer + estimatedFee);
    }

    const leftover = Math.max(0, round2(B - totalDebited));

    // Escenario alternativo: si la plataforma descuenta la comisión DEL mismo monto enviado
    const deductFee = round2(B * r);
    const netIfDeducted = round2(B - deductFee);

    return {
      balance: B,
      exactTransfer,
      safeTransfer,
      estimatedFee,
      totalDebited,
      leftover,
      deductFee,
      netIfDeducted,
    };
  }, [isAmountValid, isFeeValid, parsedAmount, parsedFeePct]);

  const targetNetCalc = useMemo(() => {
    if (!isAmountValid || !isFeeValid) return null;
    const N = parsedAmount;
    const r = parsedFeePct / 100;

    // Caso A: cobran la comisión aparte (envías N, te llega N, debitan N*(1+r))
    const onTopFee = round2(N * r);
    const onTopRequiredTotal = round2(N + onTopFee);

    // Caso B: descuentan la comisión del monto enviado (envías N/(1-r), te descuentan fee, te llega N)
    const deductToSend = r < 1 ? round2(N / (1 - r)) : NaN;
    const deductFee = Number.isFinite(deductToSend)
      ? round2(deductToSend - N)
      : NaN;

    return {
      targetNet: N,
      onTopFee,
      onTopRequiredTotal,
      deductToSend,
      deductFee,
    };
  }, [isAmountValid, isFeeValid, parsedAmount, parsedFeePct]);

  // Cálculo para descubrir el %
  const discoverCalc = useMemo(() => {
    if (discoverMode === 'sent_and_fee') {
      const sent = parseDecimalInput(discSentStr);
      const fee = parseDecimalInput(discFeeStr);
      if (
        !Number.isFinite(sent) ||
        sent <= 0 ||
        !Number.isFinite(fee) ||
        fee < 0
      ) {
        return null;
      }
      const totalDebited = round2(sent + fee);
      const pctOnSent = (fee / sent) * 100;
      const pctOnTotal = totalDebited > 0 ? (fee / totalDebited) * 100 : 0;
      return {
        primaryPct: pctOnSent,
        secondaryPct: pctOnTotal,
        sent,
        fee,
        totalDebited,
        netReceived: sent,
      };
    } else {
      const total = parseDecimalInput(discTotalStr);
      const net = parseDecimalInput(discNetStr);
      if (
        !Number.isFinite(total) ||
        total <= 0 ||
        !Number.isFinite(net) ||
        net <= 0 ||
        total < net
      ) {
        return null;
      }
      const fee = round2(total - net);
      const pctOnNet = (fee / net) * 100;
      const pctOnTotal = (fee / total) * 100;
      return {
        primaryPct: pctOnNet,
        secondaryPct: pctOnTotal,
        sent: net,
        fee,
        totalDebited: total,
        netReceived: net,
      };
    }
  }, [discoverMode, discSentStr, discFeeStr, discTotalStr, discNetStr]);

  const formatMoney = (val: number, cur: CurrencyCode = activeCurrency) =>
    formatearMonto(val, cur, locale);

  const renderUsdHint = (val: number) => {
    if (activeCurrency !== 'VES' || activeExchangeRate <= 0) return null;
    const usd = val / activeExchangeRate;
    return (
      <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
        ≈ {formatearMonto(usd, 'USD', locale)}
      </span>
    );
  };

  const handleApplyDiscoveredPct = (pct: number) => {
    const roundedPct = Math.round(pct * 100) / 100;
    setFeePctStr(String(roundedPct));
    setMode('empty_balance');
    setSavedToastLocal(
      `Se aplicó ${roundedPct.toFixed(2)}% a la calculadora.`
    );
    setTimeout(() => setSavedToastLocal(null), 2600);
  };

  const handleSavePctToWallet = (pctToSave: number) => {
    if (!selectedWallet || !onSaveWalletFeePct) return;
    const roundedPct = Math.round(pctToSave * 100) / 100;
    onSaveWalletFeePct(selectedWallet.id, roundedPct);
    setSavedToastLocal(
      `Comisión ${roundedPct.toFixed(2)}% guardada en "${selectedWallet.name}".`
    );
    setTimeout(() => setSavedToastLocal(null), 3000);
  };

  const selectedWalletBalance = selectedWallet
    ? getWalletNominalBalance(selectedWallet)
    : 0;

  return (
    <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <Percent className="w-4 h-4" />
            </span>
            <h3 className="text-xl font-bold font-editorial text-[var(--text-primary)]">
              Calculadora de Retiro y Traspaso con Comisión (%)
            </h3>
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-[var(--lavender-soft)] text-[var(--lavender-text)]">
              Todoticket · Bonos · Bancos
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Calcula el monto exacto que debes transferir desde tu tarjeta de bonos (como Todoticket) u otra billetera hacia Mercantil, Venezuela o cualquier banco sin que te rechace por fondos insuficientes al sumarse la comisión.
          </p>
        </div>

        {onNavigateToWallets && (
          <button
            type="button"
            onClick={onNavigateToWallets}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <Wallet className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
            <span>Ir a Billeteras y Traspasos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Selector de modo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={() => setMode('empty_balance')}
          className={`px-3.5 py-2.5 rounded-xl text-left transition-all ${
            mode === 'empty_balance'
              ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/70'
          }`}
        >
          <div className="text-xs font-bold">1. Vaciar saldo disponible</div>
          <div
            className={`text-[11px] mt-0.5 ${
              mode === 'empty_balance'
                ? 'text-white/85'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Cuánto transferir exacto para no pasarte
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode('target_net')}
          className={`px-3.5 py-2.5 rounded-xl text-left transition-all ${
            mode === 'target_net'
              ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/70'
          }`}
        >
          <div className="text-xs font-bold">2. Recibir monto exacto</div>
          <div
            className={`text-[11px] mt-0.5 ${
              mode === 'target_net'
                ? 'text-white/85'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Cuánto necesito para que caiga X en mi banco
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode('discover_pct')}
          className={`px-3.5 py-2.5 rounded-xl text-left transition-all ${
            mode === 'discover_pct'
              ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/70'
          }`}
        >
          <div className="text-xs font-bold">3. Descubrir % de Todoticket</div>
          <div
            className={`text-[11px] mt-0.5 ${
              mode === 'discover_pct'
                ? 'text-white/85'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Saca tu porcentaje real con un traspaso previo
          </div>
        </button>
      </div>

      {savedToastLocal && (
        <div className="px-4 py-2.5 rounded-xl bg-[var(--income-bg)] border border-[var(--income-border)] text-xs font-medium text-[var(--income-color)] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedToastLocal}</span>
        </div>
      )}

      {/* MODO 1 Y MODO 2: CALCULADORA PRINCIPAL */}
      {mode !== 'discover_pct' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Columna izquierda: Origen de saldo y porcentaje */}
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-5">
            {/* Selector Wallet vs Manual */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  {mode === 'empty_balance'
                    ? '1. Origen o saldo disponible a pasar'
                    : '1. Cuenta de origen y monto que deseas recibir'}
                </label>
                <div className="inline-flex rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSourceType('wallet')}
                    disabled={personalWallets.length === 0}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      sourceType === 'wallet'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40'
                    }`}
                  >
                    Billetera
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceType('manual')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      sourceType === 'manual'
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Monto manual
                  </button>
                </div>
              </div>

              {sourceType === 'wallet' && personalWallets.length > 0 && (
                <div className="space-y-2">
                  <select
                    value={selectedWalletId}
                    onChange={(e) => handleSelectWallet(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  >
                    {personalWallets.map((w) => {
                      const bal = getWalletNominalBalance(w);
                      const tag = w.isBonusCard ? ' [Tarjeta Bonos]' : '';
                      return (
                        <option key={w.id} value={w.id}>
                          {w.name}
                          {tag} — {formatearMonto(bal, w.currency, locale)}
                        </option>
                      );
                    })}
                  </select>

                  {selectedWallet && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CreditCard className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                        <span className="text-[var(--text-secondary)] truncate">
                          Saldo actual en{' '}
                          <strong className="text-[var(--text-primary)]">
                            {selectedWallet.name}
                          </strong>
                          :
                        </span>
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {formatearMonto(
                            selectedWalletBalance,
                            selectedWallet.currency,
                            locale
                          )}
                        </strong>
                      </div>
                      {mode === 'empty_balance' && selectedWalletBalance > 0 && (
                        <button
                          type="button"
                          onClick={handleUseFullWalletBalance}
                          className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0"
                        >
                          Usar todo el saldo
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {sourceType === 'manual' && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Moneda del monto:
                  </span>
                  {(['VES', 'USD'] as CurrencyCode[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setManualCurrency(cur)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        manualCurrency === cur
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      {cur === 'VES' ? 'Bolívares (Bs)' : 'Dólares ($)'}
                    </button>
                  ))}
                </div>
              )}

              {/* Campo numérico principal */}
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  {mode === 'empty_balance'
                    ? `Monto disponible en la tarjeta o cuenta (${activeCurrency === 'VES' ? 'Bs' : '$'}):`
                    : `Monto neto que quieres que caiga en tu banco (${activeCurrency === 'VES' ? 'Bs' : '$'}):`}
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-secondary)]">
                    {activeCurrency === 'VES' ? 'Bs' : '$'}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="Ej. 5000"
                    className="w-full pl-10 pr-3.5 py-2.5 text-base font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                {isAmountValid && activeCurrency === 'VES' && activeExchangeRate > 0 && (
                  <div className="text-right">{renderUsdHint(parsedAmount)}</div>
                )}
              </div>
            </div>

            {/* Porcentaje de comisión */}
            <div className="pt-4 border-t border-[var(--border-divider)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  2. Porcentaje de comisión que cobran (%)
                </label>
                <button
                  type="button"
                  onClick={() => setMode('discover_pct')}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>¿No sabes tu %? Calcúlalo aquí</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={feePctStr}
                    onChange={(e) => setFeePctStr(e.target.value)}
                    placeholder="Ej. 1.5"
                    className="w-full pl-3.5 pr-9 py-2.5 text-base font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-secondary)]">
                    %
                  </span>
                </div>

                {sourceType === 'wallet' &&
                  selectedWallet &&
                  onSaveWalletFeePct &&
                  isFeeValid && (
                    <button
                      type="button"
                      onClick={() => handleSavePctToWallet(parsedFeePct)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                      title={`Guardar ${parsedFeePct}% como comisión por defecto en ${selectedWallet.name}`}
                    >
                      <Save className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                      <span>Guardar % en billetera</span>
                    </button>
                  )}
              </div>

              {/* Atajos rápidos de % */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[var(--text-secondary)] mr-1">
                  Referencia rápida:
                </span>
                {[0.3, 1, 1.5, 2, 2.5, 3, 5].map((pct) => {
                  const isActive =
                    isFeeValid && Math.abs(parsedFeePct - pct) < 0.001;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setFeePctStr(String(pct))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold border transition-colors ${
                        isActive
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pct}%
                    </button>
                  );
                })}
              </div>

              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">
                  Nota sobre Todoticket:
                </strong>{' '}
                Todoticket Integral no usa un porcentaje único público; la comisión depende del convenio de tu empresa y la ves en la pantalla de confirmación en Mi Todoticket. Si no la conoces, revisa un movimiento anterior en la pestaña{' '}
                <button
                  type="button"
                  onClick={() => setMode('discover_pct')}
                  className="font-semibold text-[var(--pink-primary)] hover:underline"
                >
                  3. Descubrir % de Todoticket
                </button>
                .
              </div>
            </div>
          </div>

          {/* Columna derecha: Resultado exacto */}
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[var(--surface-subtle)] border-2 border-[var(--border-input)] flex flex-col justify-between space-y-4">
            {mode === 'empty_balance' && emptyBalanceCalc ? (
              <>
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                        Monto exacto que debes transferir
                      </span>
                      <div className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-[var(--text-primary)] mt-1">
                        {formatMoney(emptyBalanceCalc.safeTransfer)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3">
                        {renderUsdHint(emptyBalanceCalc.safeTransfer)}
                        <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                          Fórmula: {formatMoney(emptyBalanceCalc.balance)} ÷{' '}
                          {(1 + parsedFeePct / 100).toFixed(4)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyValue(
                          emptyBalanceCalc.safeTransfer,
                          'safeTransfer'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedField === 'safeTransfer' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar monto</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Desglose exacto */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-divider)]">
                    <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] block">
                        Comisión ({formatearPorcentaje(parsedFeePct, 2, locale)})
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--expense-color)] mt-0.5 block">
                        {formatMoney(emptyBalanceCalc.estimatedFee)}
                      </strong>
                      {renderUsdHint(emptyBalanceCalc.estimatedFee)}
                    </div>

                    <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] block">
                        Total que debitarán
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--text-primary)] mt-0.5 block">
                        {formatMoney(emptyBalanceCalc.totalDebited)}
                      </strong>
                      {renderUsdHint(emptyBalanceCalc.totalDebited)}
                    </div>

                    <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] block">
                        Sobrante en tarjeta
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--income-color)] mt-0.5 block">
                        {formatMoney(emptyBalanceCalc.leftover)}
                      </strong>
                      <span className="text-[10px] text-[var(--text-secondary)]">
                        Ajustado a 2 decimales
                      </span>
                    </div>
                  </div>
                </div>

                {/* Nota del caso alternativo (comisión descontada del monto enviado) */}
                <div className="p-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-1.5 text-xs">
                  <div className="font-semibold text-[var(--text-primary)]">
                    Si la plataforma descuenta la comisión del mismo monto que envías:
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    Puedes colocar el saldo completo (
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {formatMoney(emptyBalanceCalc.balance)}
                    </strong>
                    ), te descontarán{' '}
                    <strong className="font-mono-tabular text-[var(--expense-color)]">
                      {formatMoney(emptyBalanceCalc.deductFee)}
                    </strong>{' '}
                    y te caerán en el banco{' '}
                    <strong className="font-mono-tabular text-[var(--income-color)]">
                      {formatMoney(emptyBalanceCalc.netIfDeducted)}
                    </strong>
                    .
                  </p>
                </div>
              </>
            ) : mode === 'target_net' && targetNetCalc ? (
              <>
                <div className="space-y-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                      Para recibir exactamente {formatMoney(targetNetCalc.targetNet)} en tu banco
                    </span>
                  </div>

                  {/* Escenario A: Comisión aparte */}
                  <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--pink-primary)] block">
                          Opción A · Si cobran la comisión aparte (sobre lo que envías)
                        </span>
                        <div className="text-2xl font-extrabold font-mono-tabular text-[var(--text-primary)] mt-1">
                          Debes tener {formatMoney(targetNetCalc.onTopRequiredTotal)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyValue(targetNetCalc.targetNet, 'targetSendA')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] whitespace-nowrap shrink-0"
                      >
                        {copiedField === 'targetSendA' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>Copiar envío</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-divider)] text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Escribes como monto a pasar:
                        </span>
                        <strong className="font-mono-tabular text-[var(--text-primary)]">
                          {formatMoney(targetNetCalc.targetNet)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Comisión adicional ({formatearPorcentaje(parsedFeePct, 2, locale)}):
                        </span>
                        <strong className="font-mono-tabular text-[var(--expense-color)]">
                          +{formatMoney(targetNetCalc.onTopFee)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Escenario B: Descontada del monto */}
                  <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)] block">
                          Opción B · Si descuentan la comisión del monto enviado
                        </span>
                        <div className="text-2xl font-extrabold font-mono-tabular text-[var(--text-primary)] mt-1">
                          Debes transferir{' '}
                          {Number.isFinite(targetNetCalc.deductToSend)
                            ? formatMoney(targetNetCalc.deductToSend)
                            : '—'}
                        </div>
                      </div>
                      {Number.isFinite(targetNetCalc.deductToSend) && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyValue(
                              targetNetCalc.deductToSend,
                              'targetSendB'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] whitespace-nowrap shrink-0"
                        >
                          {copiedField === 'targetSendB' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copiar envío</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-divider)] text-xs">
                      <div>
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Comisión descontada:
                        </span>
                        <strong className="font-mono-tabular text-[var(--expense-color)]">
                          -
                          {Number.isFinite(targetNetCalc.deductFee)
                            ? formatMoney(targetNetCalc.deductFee)
                            : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Te cae neto en tu banco:
                        </span>
                        <strong className="font-mono-tabular text-[var(--income-color)]">
                          {formatMoney(targetNetCalc.targetNet)}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-[var(--text-secondary)] space-y-2">
                <Calculator className="w-8 h-8 mx-auto opacity-40" />
                <p>
                  Ingresa un <strong>monto mayor a 0</strong> y un{' '}
                  <strong>porcentaje entre 0% y 99.9%</strong> para ver el cálculo exacto.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODO 3: DESCUBRIR EL % REAL DE TODOTICKET / BANCO */}
      {mode === 'discover_pct' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-[var(--pink-primary)]" />
                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  Averigua el % exacto que te cobra Todoticket
                </h4>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Toma cualquier traspaso anterior de tu historial o de la pantalla previa de confirmación en Todoticket e introduce los datos:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDiscoverMode('sent_and_fee')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                  discoverMode === 'sent_and_fee'
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] font-semibold'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                }`}
              >
                Sé cuánto pasé y cuánto fue la comisión
              </button>
              <button
                type="button"
                onClick={() => setDiscoverMode('total_and_net')}
                className={`p-2.5 rounded-xl border text-left text-xs transition-colors ${
                  discoverMode === 'total_and_net'
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] font-semibold'
                    : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                }`}
              >
                Sé cuánto debitaron y cuánto llegó al banco
              </button>
            </div>

            {discoverMode === 'sent_and_fee' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Monto que transferiste (Bs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={discSentStr}
                    onChange={(e) => setDiscSentStr(e.target.value)}
                    placeholder="Ej. 1000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Comisión que te cobraron (Bs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={discFeeStr}
                    onChange={(e) => setDiscFeeStr(e.target.value)}
                    placeholder="Ej. 15"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Total que salió de Todoticket (Bs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={discTotalStr}
                    onChange={(e) => setDiscTotalStr(e.target.value)}
                    placeholder="Ej. 1015"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Monto neto que llegó al banco (Bs)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={discNetStr}
                    onChange={(e) => setDiscNetStr(e.target.value)}
                    placeholder="Ej. 1000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>
            )}

            {personalWallets.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-divider)] space-y-1.5">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  Billetera donde guardar este porcentaje (opcional):
                </label>
                <select
                  value={selectedWalletId}
                  onChange={(e) => setSelectedWalletId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                >
                  {personalWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.isBonusCard ? '(Tarjeta de Bonos)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Resultado del % descubierto */}
          <div className="lg:col-span-6 p-5 rounded-2xl bg-[var(--surface-subtle)] border-2 border-[var(--border-input)] flex flex-col justify-between space-y-4">
            {discoverCalc ? (
              <>
                <div className="space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                    Porcentaje de comisión detectado
                  </span>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <div className="text-4xl font-extrabold font-mono-tabular text-[var(--pink-primary)]">
                      {discoverCalc.primaryPct.toFixed(2)}%
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">
                      sobre el monto transferido
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-[var(--border-divider)] text-xs">
                    <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] text-[var(--text-secondary)] block">
                        Comisión pagada
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--expense-color)]">
                        {formatearMonto(discoverCalc.fee, 'VES', locale)}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] text-[var(--text-secondary)] block">
                        Total debitado
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--text-primary)]">
                        {formatearMonto(discoverCalc.totalDebited, 'VES', locale)}
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                      <span className="text-[10px] text-[var(--text-secondary)] block">
                        % sobre total debitado
                      </span>
                      <strong className="font-mono-tabular text-sm text-[var(--text-primary)]">
                        {discoverCalc.secondaryPct.toFixed(2)}%
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-divider)]">
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyDiscoveredPct(discoverCalc.primaryPct)
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      Usar {discoverCalc.primaryPct.toFixed(2)}% en la calculadora
                    </span>
                  </button>

                  {selectedWallet && onSaveWalletFeePct && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSavePctToWallet(discoverCalc.primaryPct)
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Save className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                      <span>Guardar en {selectedWallet.name}</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-[var(--text-secondary)] space-y-2">
                <Percent className="w-8 h-8 mx-auto opacity-40" />
                <p>
                  Ingresa montos válidos (y que el total debitado sea mayor o igual al monto recibido) para descubrir el porcentaje exacto de comisión.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
