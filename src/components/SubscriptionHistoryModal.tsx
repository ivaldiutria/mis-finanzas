import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  History,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  Subscription,
  SubscriptionPartialPayment,
  SubscriptionPaymentRecord,
  WalletAccount,
} from '../types/finance';
import { formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { obtenerFechaLocalIso } from '../utils/calculations';
import { HistoricalSubscriptionPaymentInput } from '../utils/subscriptionsController';
import { sanitizeDecimalInput } from '../utils/numberFormat';

interface SubscriptionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  subscription: Subscription | null;
  wallets: WalletAccount[];
  categoryName: string;
  officialRate: number | null;
  defaultManualRate: number | null;
  locale?: string;
  onPayCurrentCycle: (sub: Subscription, presetAlreadyPaid?: boolean) => void;
  onAddHistoricalPayment: (
    subId: string,
    input: HistoricalSubscriptionPaymentInput
  ) => void;
  onDeletePaymentRecord: (
    sub: Subscription,
    record: SubscriptionPaymentRecord
  ) => void;
  onEditPartial?: (
    sub: Subscription,
    partial: SubscriptionPartialPayment
  ) => void;
  onDeletePartial?: (
    sub: Subscription,
    partial: SubscriptionPartialPayment
  ) => void;
}

type HistoryOriginFilter = 'all' | 'wallet' | 'external';

export const SubscriptionHistoryModal: React.FC<SubscriptionHistoryModalProps> = ({
  isOpen,
  onClose,
  subscription,
  wallets,
  categoryName,
  officialRate,
  defaultManualRate,
  locale = 'es-VE',
  onPayCurrentCycle,
  onAddHistoricalPayment,
  onDeletePaymentRecord,
  onEditPartial,
  onDeletePartial,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [originFilter, setOriginFilter] = useState<HistoryOriginFilter>('all');
  const [showAddHistoricalForm, setShowAddHistoricalForm] =
    useState<boolean>(false);

  // Estado del formulario rápido para registrar un pago anterior (solo registro)
  const [histDate, setHistDate] = useState<string>(() => obtenerFechaLocalIso());
  const [histCurrency, setHistCurrency] = useState<CurrencyCode>('USD');
  const [histAmountStr, setHistAmountStr] = useState<string>('');
  const [histRateStr, setHistRateStr] = useState<string>('');
  const [histCoveredCycleDate, setHistCoveredCycleDate] = useState<string>('');
  const [histNotes, setHistNotes] = useState<string>('');
  const [histError, setHistError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !subscription) return;
    setOriginFilter('all');
    setShowAddHistoricalForm(false);
    setHistError(null);
    setHistDate(obtenerFechaLocalIso());
    setHistCurrency(subscription.currency === 'VES' ? 'VES' : 'USD');
    setHistAmountStr(subscription.amount.toFixed(2));
    const initRate =
      officialRate && officialRate > 0
        ? officialRate
        : defaultManualRate && defaultManualRate > 0
          ? defaultManualRate
          : subscription.exchangeRate || 0;
    setHistRateStr(initRate > 0 ? String(Number(initRate.toFixed(2))) : '');
    setHistCoveredCycleDate('');
    setHistNotes('');
  }, [isOpen, subscription?.id, officialRate, defaultManualRate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const sortedHistory = useMemo(() => {
    if (!subscription?.paymentHistory) return [];
    return [...subscription.paymentHistory].sort((a, b) =>
      (b.paidDate || '').localeCompare(a.paidDate || '')
    );
  }, [subscription?.paymentHistory]);

  const partialPayments = useMemo(
    () => subscription?.cyclePartialPayments || [],
    [subscription?.cyclePartialPayments]
  );

  const stats = useMemo(() => {
    let walletCount = 0;
    let externalCount = 0;
    let totalUsd = 0;

    for (const rec of sortedHistory) {
      const isExternal =
        Boolean(rec.alreadyPaidExternally) || !rec.linkedTransactionId;
      if (isExternal) externalCount += 1;
      else walletCount += 1;
      totalUsd += Number(rec.amountUsd) || 0;
    }

    const activePartialsUsd = partialPayments.reduce(
      (acc, p) => acc + (Number(p.amountUsd) || 0),
      0
    );

    return {
      totalCount: sortedHistory.length,
      walletCount,
      externalCount,
      totalUsd: Number((totalUsd + activePartialsUsd).toFixed(2)),
      lastDate: sortedHistory[0]?.paidDate || subscription?.lastPaidDate || null,
    };
  }, [sortedHistory, partialPayments, subscription?.lastPaidDate]);

  const filteredHistory = useMemo(() => {
    return sortedHistory.filter((rec) => {
      const isExternal =
        Boolean(rec.alreadyPaidExternally) || !rec.linkedTransactionId;
      if (originFilter === 'wallet') return !isExternal;
      if (originFilter === 'external') return isExternal;
      return true;
    });
  }, [sortedHistory, originFilter]);

  if (!isOpen || !subscription) return null;

  const getWalletName = (walletId?: string): string => {
    if (!walletId) return 'Billetera';
    return wallets.find((w) => w.id === walletId)?.name || 'Billetera';
  };

  const handleOpenAddForm = () => {
    setHistError(null);
    setHistDate(obtenerFechaLocalIso());
    setHistCurrency(subscription.currency === 'VES' ? 'VES' : 'USD');
    setHistAmountStr(subscription.amount.toFixed(2));
    const initRate =
      officialRate && officialRate > 0
        ? officialRate
        : defaultManualRate && defaultManualRate > 0
          ? defaultManualRate
          : subscription.exchangeRate || 0;
    setHistRateStr(initRate > 0 ? String(Number(initRate.toFixed(2))) : '');
    setHistCoveredCycleDate('');
    setHistNotes('');
    setShowAddHistoricalForm(true);
  };

  const handleSubmitHistorical = (e: React.FormEvent) => {
    e.preventDefault();
    setHistError(null);

    const parsedAmount = Number(histAmountStr.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setHistError('Ingresa un monto válido mayor que 0.');
      return;
    }

    let parsedRate: number | null = null;
    if (histCurrency === 'VES') {
      const r = Number(histRateStr.replace(',', '.'));
      if (!Number.isFinite(r) || r <= 0) {
        setHistError('Ingresa una tasa Bs/USD válida para calcular el equivalente.');
        return;
      }
      parsedRate = r;
    }

    onAddHistoricalPayment(subscription.id, {
      paidDate: histDate || obtenerFechaLocalIso(),
      currency: histCurrency,
      amountNominal: parsedAmount,
      exchangeRate: parsedRate,
      coveredCycleDate: histCoveredCycleDate || undefined,
      notes: histNotes.trim() || undefined,
    });
    setShowAddHistoricalForm(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Historial de pagos de ${subscription.name}`}
    >
      <div
        className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col my-auto shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--pink-primary)]/15 text-[var(--pink-primary)] border border-[var(--pink-primary)]/30 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
                Historial de Pagos · {subscription.name}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <span>{categoryName}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {subscription.frequency === 'annual' ? 'Anual' : 'Mensual'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  Próximo corte: {subscription.nextBillingDate}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido desplazable */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {/* Resumen KPI del historial */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-0.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Pagos registrados
              </span>
              <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                {stats.totalCount}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {stats.walletCount} con billetera · {stats.externalCount} solo registro
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-0.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Total pagado acumulado
              </span>
              <div className="text-xl font-bold font-mono-tabular text-[var(--pink-primary)]">
                {displayMonto(stats.totalUsd, 'USD', locale)}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                Tarifa actual:{' '}
                <span className="font-mono-tabular">
                  {displayMonto(subscription.amount, subscription.currency, locale)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-0.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Último pago registrado
              </span>
              <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                {stats.lastDate || 'Sin pagos'}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {partialPayments.length > 0
                  ? `${partialPayments.length} abono(s) en el ciclo actual`
                  : 'Ciclo al día en historial'}
              </div>
            </div>
          </div>

          {/* Barra de filtros y botón de registro anterior */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] self-start">
              {(
                [
                  { id: 'all', label: `Todos (${stats.totalCount})` },
                  { id: 'wallet', label: `Con billetera (${stats.walletCount})` },
                  {
                    id: 'external',
                    label: `Ya pagado antes (${stats.externalCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOriginFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    originFilter === tab.id
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                showAddHistoricalForm
                  ? setShowAddHistoricalForm(false)
                  : handleOpenAddForm()
              }
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {showAddHistoricalForm
                  ? 'Cerrar formulario'
                  : 'Registrar pago anterior (solo registro)'}
              </span>
            </button>
          </div>

          {/* Formulario en línea para agregar un pago anterior solo al historial */}
          {showAddHistoricalForm && (
            <form
              onSubmit={handleSubmitHistorical}
              className="p-4 rounded-2xl bg-[var(--surface-subtle)] border border-amber-500/40 space-y-3.5"
            >
              <div className="flex items-start gap-2.5">
                <ClipboardCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-[var(--text-primary)]">
                    Agregar pago previo (Ya lo pagué antes · Solo registro)
                  </h4>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    Añade este pago directamente al historial de{' '}
                    <strong>{subscription.name}</strong> sin descontar saldo de tus
                    billeteras ni modificar tu fecha de próximo corte ({subscription.nextBillingDate}).
                  </p>
                </div>
              </div>

              {histError && (
                <div className="p-2.5 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{histError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Fecha en que pagaste *
                  </label>
                  <input
                    type="date"
                    value={histDate}
                    onChange={(e) => setHistDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Monto pagado *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={histAmountStr}
                      onChange={(e) =>
                        setHistAmountStr(sanitizeDecimalInput(e.target.value))
                      }
                      required
                      className="w-full px-3 py-2 text-xs font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                    />
                    <div className="inline-flex p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--border-input)] shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistCurrency('USD')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          histCurrency === 'USD'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        $
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistCurrency('VES')}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                          histCurrency === 'VES'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Bs
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Corte cubierto (opcional)
                  </label>
                  <input
                    type="date"
                    value={histCoveredCycleDate}
                    onChange={(e) => setHistCoveredCycleDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {histCurrency === 'VES' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                      Tasa aplicada (Bs/USD) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={histRateStr}
                      onChange={(e) =>
                        setHistRateStr(sanitizeDecimalInput(e.target.value))
                      }
                      placeholder="Ej: 65.50"
                      required
                      className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                    />
                  </div>
                )}

                <div className={histCurrency === 'VES' ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                    Nota o referencia (opcional)
                  </label>
                  <input
                    type="text"
                    value={histNotes}
                    onChange={(e) => setHistNotes(e.target.value)}
                    placeholder="Ej: Pagado por fuera en efectivo / factura mes pasado"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddHistoricalForm(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-hairline)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 text-white hover:bg-amber-700 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Guardar en Historial</span>
                </button>
              </div>
            </form>
          )}

          {/* Abonos parciales del ciclo actual (si existen) */}
          {partialPayments.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[var(--text-primary)]">
                  Abonos acumulados del ciclo actual (Corte {subscription.nextBillingDate})
                </h4>
                <span className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                  {partialPayments.length} abono(s)
                </span>
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] divide-y divide-[var(--border-divider)] overflow-hidden">
                {partialPayments.map((ab) => {
                  const isExternal =
                    Boolean(ab.alreadyPaidExternally) || !ab.linkedTransactionId;
                  return (
                    <div
                      key={ab.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                            {ab.date}
                          </span>
                          <span className="text-[var(--text-secondary)]" aria-hidden="true">
                            ·
                          </span>
                          {ab.isCarryOverCredit ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Saldo a favor del ciclo anterior
                            </span>
                          ) : isExternal ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                              Ya pagado antes (solo registro)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)] font-medium">
                              <Wallet className="w-3.5 h-3.5 shrink-0 text-[var(--income-color)]" />
                              {getWalletName(ab.walletId)}
                            </span>
                          )}
                        </div>
                        {ab.notes && (
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {ab.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-bold font-mono-tabular text-[var(--text-primary)]">
                            {displayMonto(
                              ab.paymentAmountNominal,
                              ab.paymentCurrency,
                              locale
                            )}
                          </div>
                          {ab.paymentCurrency === 'VES' && (
                            <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                              ≈ {displayMonto(ab.amountUsd, 'USD', locale)}
                              {ab.exchangeRate
                                ? ` @ ${formatearTasa(ab.exchangeRate, locale)}`
                                : ''}
                            </div>
                          )}
                        </div>

                        {(onEditPartial || onDeletePartial) && (
                          <div className="flex items-center gap-1">
                            {onEditPartial && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onEditPartial(subscription, ab);
                                }}
                                title="Editar abono"
                                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeletePartial && (
                              <button
                                type="button"
                                onClick={() => onDeletePartial(subscription, ab)}
                                title="Eliminar abono"
                                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lista de pagos completados */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[var(--text-primary)]">
                Pagos completados ({filteredHistory.length})
              </h4>
              {sortedHistory.length > 0 && (
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Ordenados del más reciente al más antiguo
                </span>
              )}
            </div>

            {filteredHistory.length === 0 ? (
              <div className="p-8 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[var(--pink-primary)]/10 text-[var(--pink-primary)] flex items-center justify-center mx-auto">
                  <History className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h5 className="text-sm font-bold text-[var(--text-primary)]">
                    {sortedHistory.length === 0
                      ? 'Aún no hay pagos registrados para esta suscripción'
                      : 'No hay pagos que coincidan con este filtro'}
                  </h5>
                  <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                    {sortedHistory.length === 0
                      ? 'Cada vez que pagues un ciclo o marques «Ya lo pagué antes», quedará guardado aquí con su fecha, monto y método.'
                      : 'Cambia el filtro superior para ver los demás pagos registrados.'}
                  </p>
                </div>

                {sortedHistory.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPayCurrentCycle(subscription, false);
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Pagar ciclo actual</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPayCurrentCycle(subscription, true);
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Marcar ciclo como ya pagado</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setOriginFilter('all')}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] transition-colors cursor-pointer"
                  >
                    Ver todos los pagos
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] divide-y divide-[var(--border-divider)] overflow-hidden">
                {filteredHistory.map((rec) => {
                  const isExternal =
                    Boolean(rec.alreadyPaidExternally) || !rec.linkedTransactionId;
                  const canRevertCycle = Boolean(
                    rec.previousBillingDate &&
                      rec.nextBillingDateAfterPay &&
                      rec.nextBillingDateAfterPay === subscription.nextBillingDate
                  );

                  return (
                    <div
                      key={rec.id}
                      className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/60 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-mono-tabular font-bold text-[var(--text-primary)]">
                            <Calendar className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                            {rec.paidDate}
                          </span>
                          <span className="text-[var(--text-secondary)]" aria-hidden="true">
                            ·
                          </span>
                          {isExternal ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                              <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                              Ya pagado antes (Solo registro)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                              <Wallet className="w-3.5 h-3.5 shrink-0" />
                              {getWalletName(rec.walletId)}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                          {rec.previousBillingDate && (
                            <span className="font-mono-tabular">
                              Corte cubierto: {rec.previousBillingDate}
                              {rec.nextBillingDateAfterPay
                                ? ` → ${rec.nextBillingDateAfterPay}`
                                : ''}
                            </span>
                          )}
                          {rec.previousBillingDate && rec.notes && (
                            <span aria-hidden="true">·</span>
                          )}
                          {rec.notes && (
                            <span className="truncate max-w-md">{rec.notes}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="text-left sm:text-right">
                          <div className="text-sm font-bold font-mono-tabular text-[var(--text-primary)]">
                            {displayMonto(rec.amount, rec.currency, locale)}
                          </div>
                          {rec.currency === 'VES' && (
                            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                              ≈ {displayMonto(rec.amountUsd, 'USD', locale)}
                              {rec.exchangeRate
                                ? ` @ ${formatearTasa(rec.exchangeRate, locale)}`
                                : ''}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeletePaymentRecord(subscription, rec)}
                          title={
                            canRevertCycle
                              ? 'Eliminar pago y revertir fecha de corte'
                              : 'Eliminar registro del historial'
                          }
                          aria-label={`Eliminar pago del ${rec.paidDate}`}
                          className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--expense-bg)]/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pie del modal */}
        <div className="px-5 sm:px-6 py-3.5 bg-[var(--surface-subtle)] border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPayCurrentCycle(subscription, false);
            }}
            className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-bold hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Pagar / Registrar Ciclo Actual</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-input)] bg-[var(--surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
