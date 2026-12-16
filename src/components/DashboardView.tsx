import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Banknote,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Droplets,
  Edit3,
  Landmark,
  ListTodo,
  RefreshCw,
  Scale,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sprout,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppDataSchema,
  Category,
  CurrencyCode,
  NavigationSection,
  TaskItem,
  Transaction,
  WalletAccount,
} from '../types/finance';
import {
  DashboardPulseSummary,
  DistribucionCategoriaItem,
  ResumenBilleteraItem,
  ResumenFinanciero,
  SerieMensualItem,
  calcularEquivalenteUsd,
  compararTransaccionesRecientesPrimero,
  esBilleteraEfectivo,
  esTransaccionCompletada,
  formatearNombreMes,
  obtenerFechaLocalIso,
} from '../utils/calculations';
import { formatearPorcentaje } from '../services/bcvApi';
import { PlantStatusEvaluation } from '../utils/plantsHelper';
import { getDaysDiffFromToday } from '../utils/tasksHelper';
import {
  CategoryDonutChart,
  IncomeVsExpenseBarChart,
  MonthlyBalanceLineChart,
} from './ChartsView';

interface DashboardCommitmentPreview {
  id: string;
  title: string;
  subtitle: string;
  dueDate: string;
  amountUsd: number;
  kind: 'app_credit' | 'bnpl' | 'subscription' | 'expense';
  targetSection: NavigationSection;
  actionLabel: string;
}

interface DashboardViewProps {
  appData: AppDataSchema;
  selectedMonth: string;
  onChangeSelectedMonth: (month: string) => void;
  locale: 'es-VE' | 'en-US';
  effectiveConversionRate: number | null;
  resumenMes: ResumenFinanciero;
  pulsoDashboard: DashboardPulseSummary;
  resumenBilleteras: { billeteras: ResumenBilleteraItem[] };
  serieSeisMeses: SerieMensualItem[];
  distribucionGastosMes: DistribucionCategoriaItem[];
  achievementsUnlockedCount: number;
  achievementsTotalCount: number;
  plantsDueTodayList: PlantStatusEvaluation[];
  tasksDueTodayList: TaskItem[];
  showDetailedBreakdown: boolean;
  onToggleDetailedBreakdown: () => void;
  dashboardBottomTab: 'movements' | 'wallets' | 'charts';
  onChangeDashboardBottomTab: (tab: 'movements' | 'wallets' | 'charts') => void;
  dashboardSelectedWalletId: string;
  onSelectDashboardWalletId: (walletId: string) => void;
  onReorderWallets: (draggedId: string, targetId: string) => void;
  displayMonto: (
    amount: number,
    currency: CurrencyCode,
    localeStr: 'es-VE' | 'en-US'
  ) => string;
  getCategoryById: (id: string) => Category | undefined;
  getWalletById: (id?: string) => WalletAccount | undefined;
  onSelectSection: (section: NavigationSection) => void;
  onOpenTrophyModal: () => void;
  onOpenWrappedModal: () => void;
  onQuickWaterPlant: (plantId: string) => void;
  onQuickCompleteTask: (taskId: string) => void;
  onToggleTransactionStatus: (txn: Transaction) => void;
  onEditTransaction: (txn: Transaction) => void;
  onDeleteTransaction: (txn: Transaction) => void;
  onOpenNewExpenseModal: (preset?: {
    walletId?: string;
    currency?: CurrencyCode;
  }) => void;
  onOpenThirdPartyReloadModal: (wallet: WalletAccount) => void;
  onOpenBonusCardModal: (
    wallet: WalletAccount,
    mode: 'load_bonus' | 'transfer_to_bank'
  ) => void;
}

function formatShortDueDate(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return 'Sin fecha';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  appData,
  selectedMonth,
  onChangeSelectedMonth,
  locale,
  effectiveConversionRate,
  resumenMes,
  pulsoDashboard,
  resumenBilleteras,
  serieSeisMeses,
  distribucionGastosMes,
  achievementsUnlockedCount,
  achievementsTotalCount,
  plantsDueTodayList,
  tasksDueTodayList,
  showDetailedBreakdown,
  onToggleDetailedBreakdown,
  dashboardBottomTab,
  onChangeDashboardBottomTab,
  dashboardSelectedWalletId,
  onSelectDashboardWalletId,
  onReorderWallets,
  displayMonto,
  getCategoryById,
  getWalletById,
  onSelectSection,
  onOpenTrophyModal,
  onOpenWrappedModal,
  onQuickWaterPlant,
  onQuickCompleteTask,
  onToggleTransactionStatus,
  onEditTransaction,
  onDeleteTransaction,
  onOpenNewExpenseModal,
  onOpenThirdPartyReloadModal,
  onOpenBonusCardModal,
}) => {
  const userName = appData.settings.userName?.trim() || 'Ivaldi Utria';
  const monthLabel = formatearNombreMes(selectedMonth);
  const prevMonthLabel = formatearNombreMes(pulsoDashboard.prevMonthKey);

  // Construir vista previa real de compromisos pendientes del mes (máx. 3 ítems priorizados por fecha)
  const commitmentPreviews = useMemo<DashboardCommitmentPreview[]>(() => {
    const items: DashboardCommitmentPreview[] = [];
    const activeRate =
      effectiveConversionRate || appData.settings.defaultExchangeRate || 450;
    const linkedPendingTxnIds = new Set<string>();

    // 1. Cuotas de Créditos de Apps
    for (const credit of appData.appCredits || []) {
      const totalInstallments = (credit.installments || []).length;
      for (const inst of credit.installments || []) {
        if (inst.linkedTransactionId) {
          linkedPendingTxnIds.add(inst.linkedTransactionId);
        }
        if (inst.status !== 'pending') continue;
        const dueMonth = (inst.dueDate || '').slice(0, 7);
        if (dueMonth && dueMonth > selectedMonth) continue;

        const partials = inst.partialPayments ?? [];
        const paidInCurr =
          partials.length > 0
            ? partials.reduce(
                (acc, p) => acc + (Number(p.amountInCreditCurrency) || 0),
                0
              )
            : typeof inst.paidProgressAmount === 'number' &&
                inst.paidProgressAmount > 0
              ? inst.paidProgressAmount
              : 0;
        const remainingInCurr = Math.max(
          0,
          inst.totalInstallmentAmount -
            Math.min(inst.totalInstallmentAmount, paidInCurr)
        );
        const ratio =
          inst.totalInstallmentAmount > 0
            ? remainingInCurr / inst.totalInstallmentAmount
            : 0;
        const remainingUsd = Number(
          (inst.totalInstallmentAmountUsd * ratio).toFixed(2)
        );
        if (remainingUsd <= 0.005) continue;

        items.push({
          id: `app_${credit.id}_${inst.id}`,
          title: `${credit.appName}${credit.concept ? ` · ${credit.concept}` : ''} (Cuota ${inst.number}/${totalInstallments})`,
          subtitle: `Vence ${formatShortDueDate(inst.dueDate)} · Créditos de Apps`,
          dueDate: inst.dueDate || '9999-12-31',
          amountUsd: remainingUsd,
          kind: 'app_credit',
          targetSection: 'upcoming_payments',
          actionLabel: 'Pagar',
        });
      }
    }

    // 2. Cuotas BNPL / Compras por Cuota
    for (const purchase of appData.creditPurchases || []) {
      const totalInst = (purchase.installments || []).length;
      for (const inst of purchase.installments || []) {
        if (inst.linkedTransactionId) {
          linkedPendingTxnIds.add(inst.linkedTransactionId);
        }
        if (inst.status !== 'pending') continue;
        const dueMonth = (inst.dueDate || '').slice(0, 7);
        if (dueMonth && dueMonth > selectedMonth) continue;

        const partials = inst.partialPayments ?? [];
        const paidUsd =
          partials.length > 0
            ? partials.reduce((acc, p) => acc + (Number(p.amountUsd) || 0), 0)
            : typeof inst.paidProgressAmountUsd === 'number' &&
                inst.paidProgressAmountUsd > 0
              ? inst.paidProgressAmountUsd
              : 0;
        const remainingUsd = Math.max(
          0,
          Number((inst.amountUsd - Math.min(inst.amountUsd, paidUsd)).toFixed(2))
        );
        if (remainingUsd <= 0.005) continue;

        items.push({
          id: `bnpl_${purchase.id}_${inst.id}`,
          title: `${purchase.storeOrPlatform || 'Cuotas'} · ${purchase.concept} (Cuota ${inst.number}/${totalInst})`,
          subtitle: `Vence ${formatShortDueDate(inst.dueDate)} · Compras por Cuota`,
          dueDate: inst.dueDate || '9999-12-31',
          amountUsd: remainingUsd,
          kind: 'bnpl',
          targetSection: 'upcoming_payments',
          actionLabel: 'Pagar',
        });
      }
    }

    // 3. Suscripciones activas pendientes del mes (agrupadas si hay más de una para mantener limpieza)
    const pendingSubs: { name: string; dueDate: string; remUsd: number }[] = [];
    for (const sub of appData.subscriptions || []) {
      if (sub.status !== 'active') continue;
      const billingMonth = (sub.nextBillingDate || '').slice(0, 7);
      const paidThisMonth =
        Boolean(sub.lastPaidDate) &&
        sub.lastPaidDate!.slice(0, 7) === selectedMonth;
      const isDue =
        (billingMonth && billingMonth <= selectedMonth) ||
        (sub.frequency === 'monthly' && !paidThisMonth);
      if (!isDue) continue;

      const partials = sub.cyclePartialPayments ?? [];
      const paidInSub =
        partials.length > 0
          ? partials.reduce(
              (acc, p) => acc + (Number(p.amountInSubCurrency) || 0),
              0
            )
          : typeof sub.cyclePaidAmount === 'number' && sub.cyclePaidAmount > 0
            ? sub.cyclePaidAmount
            : 0;
      const remInSub = Math.max(0, sub.amount - Math.min(sub.amount, paidInSub));
      const remUsd =
        sub.currency === 'USD' || sub.currency === 'USDT'
          ? remInSub
          : calcularEquivalenteUsd(remInSub, 'VES', activeRate || sub.exchangeRate);
      if (Number.isFinite(remUsd) && remUsd > 0.005) {
        pendingSubs.push({
          name: sub.name,
          dueDate: sub.nextBillingDate || '9999-12-31',
          remUsd,
        });
      }
    }

    if (pendingSubs.length === 1) {
      items.push({
        id: `sub_single_${pendingSubs[0].name}`,
        title: pendingSubs[0].name,
        subtitle: `Vence ${formatShortDueDate(pendingSubs[0].dueDate)} · Suscripción fija`,
        dueDate: pendingSubs[0].dueDate,
        amountUsd: pendingSubs[0].remUsd,
        kind: 'subscription',
        targetSection: 'upcoming_payments',
        actionLabel: 'Revisar',
      });
    } else if (pendingSubs.length > 1) {
      const totalSubsUsd = pendingSubs.reduce((acc, s) => acc + s.remUsd, 0);
      const earliestDate = [...pendingSubs].sort((a, b) =>
        a.dueDate.localeCompare(b.dueDate)
      )[0].dueDate;
      const sampleNames = pendingSubs
        .slice(0, 3)
        .map((s) => s.name)
        .join(', ');
      items.push({
        id: 'subs_group',
        title: `Suscripciones y servicios fijos (${pendingSubs.length})`,
        subtitle:
          pendingSubs.length > 3
            ? `${sampleNames} y ${pendingSubs.length - 3} más`
            : sampleNames,
        dueDate: earliestDate,
        amountUsd: totalSubsUsd,
        kind: 'subscription',
        targetSection: 'upcoming_payments',
        actionLabel: 'Revisar',
      });
    }

    // 4. Gastos programados pendientes directos del mes
    for (const txn of appData.transactions || []) {
      if (txn.type !== 'expense') continue;
      if (esTransaccionCompletada(txn)) continue;
      if (linkedPendingTxnIds.has(txn.id)) continue;
      const txnMonth = (txn.date || '').slice(0, 7);
      if (txnMonth !== selectedMonth) continue;
      if (txn.amountUsd <= 0.005) continue;

      const cat = getCategoryById(txn.categoryId);
      items.push({
        id: `exp_${txn.id}`,
        title: txn.description,
        subtitle: `Fecha ${formatShortDueDate(txn.date)} · ${cat?.name || 'Gasto programado'}`,
        dueDate: txn.date || '9999-12-31',
        amountUsd: txn.amountUsd,
        kind: 'expense',
        targetSection: 'upcoming_payments',
        actionLabel: 'Pagar',
      });
    }

    return items
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3);
  }, [
    appData.appCredits,
    appData.creditPurchases,
    appData.subscriptions,
    appData.transactions,
    appData.settings.defaultExchangeRate,
    effectiveConversionRate,
    selectedMonth,
    getCategoryById,
  ]);

  // Cuentas principales (activas propias, priorizando orden definido y hasta 4 cuentas)
  const primaryWallets = useMemo(() => {
    return resumenBilleteras.billeteras
      .filter(
        (wb) =>
          wb.wallet.active &&
          !wb.wallet.isThirdPartyExpenseAccount &&
          !wb.wallet.isPassThroughAccount
      )
      .slice(0, 4);
  }, [resumenBilleteras.billeteras]);

  // Resumen en texto de los compromisos por origen
  const commitmentsBreakdownText = useMemo(() => {
    const parts: string[] = [];
    if (pulsoDashboard.cuotasBnplMesUsd > 0) {
      parts.push(
        `Cuotas BNPL ${displayMonto(pulsoDashboard.cuotasBnplMesUsd, 'USD', locale)}`
      );
    }
    if (pulsoDashboard.cuotasAppsMesUsd > 0) {
      parts.push(
        `Apps crédito ${displayMonto(pulsoDashboard.cuotasAppsMesUsd, 'USD', locale)}`
      );
    }
    if (pulsoDashboard.suscripcionesMesUsd > 0) {
      parts.push(
        `Suscripciones ${displayMonto(pulsoDashboard.suscripcionesMesUsd, 'USD', locale)}`
      );
    }
    if (pulsoDashboard.gastosPendientesMesUsd > 0) {
      parts.push(
        `Gastos pend. ${displayMonto(pulsoDashboard.gastosPendientesMesUsd, 'USD', locale)}`
      );
    }
    return parts.length > 0
      ? parts.join(' · ')
      : `Todos los compromisos de ${monthLabel} están al día.`;
  }, [pulsoDashboard, displayMonto, locale, monthLabel]);

  // Progreso visual para la barra del ritmo diario
  const rhythmBarPercent = useMemo(() => {
    if (pulsoDashboard.margenDiarioSugeridoUsd === null) {
      if (pulsoDashboard.diasTotalesMes <= 0) return 0;
      return Math.min(
        100,
        Math.round(
          (pulsoDashboard.cutoffDay / pulsoDashboard.diasTotalesMes) * 100
        )
      );
    }
    if (pulsoDashboard.margenDiarioSugeridoUsd < 0) return 100;
    const baseTotal =
      pulsoDashboard.gastosMesHastaCorteUsd +
      Math.max(0, pulsoDashboard.margenRestanteUsd);
    if (baseTotal <= 0) return 0;
    return Math.min(
      100,
      Math.round((pulsoDashboard.gastosMesHastaCorteUsd / baseTotal) * 100)
    );
  }, [pulsoDashboard]);

  const isMarginExceeded =
    pulsoDashboard.margenDiarioSugeridoUsd !== null &&
    pulsoDashboard.margenDiarioSugeridoUsd < 0;

  const isFreeBalanceHealthy = pulsoDashboard.saldoRealLibreUsd >= 0;

  const dayContextLabel =
    pulsoDashboard.diasTranscurridos === 0
      ? 'Mes futuro'
      : pulsoDashboard.diasRestantes === 0
        ? `Mes cerrado (${pulsoDashboard.diasTotalesMes} días)`
        : `Día ${pulsoDashboard.cutoffDay} de ${pulsoDashboard.diasTotalesMes}`;

  const activeWalletsList = useMemo(
    () => resumenBilleteras.billeteras.filter((wb) => wb.wallet.active),
    [resumenBilleteras.billeteras]
  );

  const selectedWb =
    activeWalletsList.find(
      (wb) => wb.wallet.id === dashboardSelectedWalletId
    ) ||
    activeWalletsList[0] ||
    null;

  const currentWalletIdx = selectedWb
    ? activeWalletsList.findIndex(
        (wb) => wb.wallet.id === selectedWb.wallet.id
      )
    : -1;

  const recentTransactions = useMemo(
    () =>
      [...appData.transactions]
        .sort((a, b) => compararTransaccionesRecientesPrimero(a, b))
        .slice(0, 8),
    [appData.transactions]
  );

  return (
    <div className="space-y-6">
      {/* 1. CABECERA CONTEXTUAL COMPACTA (Sin duplicar BCV ni + Nuevo) */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div
            id="tour-quick-actions"
            className="flex flex-wrap items-center gap-2.5"
          >
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
              Hola, {userName}
            </h1>

            <button
              type="button"
              onClick={onOpenTrophyModal}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="font-mono-tabular">
                Logros {achievementsUnlockedCount}/{achievementsTotalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenWrappedModal}
              title="Abrir tu Resumen Financiero estilo Historias"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--lavender-accent)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Mi Wrapped</span>
            </button>
          </div>

          <p className="text-sm text-[var(--text-secondary)]">
            Resumen financiero de{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {monthLabel}
            </strong>{' '}
            · {dayContextLabel}
          </p>
        </div>

        {/* Selector de mes estilo pill */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] hover:bg-[var(--surface-subtle)] transition-colors">
            <Calendar className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
            <label htmlFor="dashboard-month" className="sr-only">
              Mes y año
            </label>
            <input
              id="dashboard-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onChangeSelectedMonth(e.target.value);
              }}
              className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] bg-transparent focus:outline-none cursor-pointer"
            />
          </div>
        </div>
      </section>

      {/* 2. HERO ASIMÉTRICO 8 / 4 BENTO: LIQUIDEZ + FLUJO & RITMO DIARIO */}
      <section
        id="tour-balance-cards"
        className="grid grid-cols-12 gap-5 items-stretch"
      >
        {/* Izquierda 8 Cols: Liquidez Real + Flujo del Mes */}
        <div className="col-span-12 lg:col-span-8 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-6">
          {/* Mitad Superior: Disponible Total + Caja Saldo Real Libre */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-6 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                  Disponible total ($ + Bs)
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isFreeBalanceHealthy
                      ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                      : 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                  }`}
                >
                  {isFreeBalanceHealthy ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {isFreeBalanceHealthy
                      ? 'Margen cubierto'
                      : 'Compromisos altos'}
                  </span>
                </span>
              </div>

              <div className="text-3xl sm:text-[42px] font-bold font-mono-tabular tracking-tight text-[var(--text-primary)] leading-tight mt-0.5">
                {displayMonto(
                  resumenMes.dineroDisponibleEstimadoUsd,
                  'USD',
                  locale
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-secondary)] mt-0.5">
                {effectiveConversionRate && (
                  <>
                    <span className="font-mono-tabular">
                      ≈{' '}
                      {displayMonto(
                        resumenMes.dineroDisponibleEstimadoUsd *
                          effectiveConversionRate,
                        'VES',
                        locale
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>
                  USD:{' '}
                  <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {displayMonto(
                      resumenMes.balanceSoloDolaresUsd,
                      'USD',
                      locale
                    )}
                  </strong>{' '}
                  · Bs:{' '}
                  <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    {displayMonto(
                      resumenMes.balanceSoloBolivaresVes,
                      'VES',
                      locale
                    )}
                  </strong>
                </span>
              </div>
            </div>

            {/* Caja Destacada: Saldo real libre hoy */}
            <div className="md:col-span-6 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--pink-primary)]">
                  Saldo real libre hoy
                </span>
                <span className="text-[11px] font-medium font-mono-tabular text-[var(--text-secondary)]">
                  Proyectado:{' '}
                  {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span
                  className={`text-2xl sm:text-[28px] font-bold font-mono-tabular leading-tight ${
                    isFreeBalanceHealthy
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--expense-color)]'
                  }`}
                >
                  {displayMonto(
                    pulsoDashboard.saldoRealLibreUsd,
                    'USD',
                    locale
                  )}
                </span>
                {effectiveConversionRate && (
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                    ≈{' '}
                    {displayMonto(
                      pulsoDashboard.saldoRealLibreUsd *
                        effectiveConversionRate,
                      'VES',
                      locale
                    )}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-divider)] text-[11px]">
                <span className="text-[var(--text-secondary)] font-mono-tabular">
                  Disp.{' '}
                  {displayMonto(
                    pulsoDashboard.saldoDisponibleUsd,
                    'USD',
                    locale
                  )}{' '}
                  − Comp.{' '}
                  {displayMonto(
                    pulsoDashboard.compromisosMesUsd,
                    'USD',
                    locale
                  )}
                </span>
                <button
                  type="button"
                  onClick={onToggleDetailedBreakdown}
                  className="font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
                >
                  {showDetailedBreakdown ? 'Ocultar detalle' : 'Ver detalle'}
                </button>
              </div>
            </div>
          </div>

          {/* Tira Inferior de 3 Columnas: Ingresos, Gastos y Balance Neto */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 pt-5 border-t border-[var(--border-hairline)]">
            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 rounded-xl p-4 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                  Ingresos de {monthLabel}
                </span>
                <ArrowDownLeft className="w-4 h-4 text-[var(--income-color)] shrink-0" />
              </div>
              <span className="text-xl sm:text-[22px] font-bold font-mono-tabular text-[var(--income-color)] leading-snug">
                +{displayMonto(resumenMes.ingresosMesUsd, 'USD', locale)}
              </span>
              <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                {resumenMes.ingresosPendientesMesUsd > 0
                  ? `Por cobrar: +${displayMonto(resumenMes.ingresosPendientesMesUsd, 'USD', locale)}`
                  : effectiveConversionRate
                    ? `≈ ${displayMonto(resumenMes.ingresosMesUsd * effectiveConversionRate, 'VES', locale)}`
                    : 'Sin ingresos pendientes'}
              </span>
            </div>

            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 rounded-xl p-4 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                  Gastos de {monthLabel}
                </span>
                <ArrowUpRight className="w-4 h-4 text-[var(--expense-color)] shrink-0" />
              </div>
              <span className="text-xl sm:text-[22px] font-bold font-mono-tabular text-[var(--expense-color)] leading-snug">
                -{displayMonto(resumenMes.gastosMesUsd, 'USD', locale)}
              </span>
              <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                Pendiente: -
                {displayMonto(pulsoDashboard.compromisosMesUsd, 'USD', locale)}
              </span>
            </div>

            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 rounded-xl p-4 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
                  Balance neto del mes
                </span>
                <Scale className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              </div>
              <span
                className={`text-xl sm:text-[22px] font-bold font-mono-tabular leading-snug ${
                  resumenMes.balanceNetoMensualUsd >= 0
                    ? 'text-[var(--income-color)]'
                    : 'text-[var(--expense-color)]'
                }`}
              >
                {resumenMes.balanceNetoMensualUsd >= 0 ? '+' : ''}
                {displayMonto(resumenMes.balanceNetoMensualUsd, 'USD', locale)}
              </span>
              <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                Ahorros reservados:{' '}
                {displayMonto(resumenMes.totalAhorradoUsd, 'USD', locale)}
              </span>
            </div>
          </div>
        </div>

        {/* Derecha 4 Cols: Ritmo Diario y Comparativa */}
        <div className="col-span-12 lg:col-span-4 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Ritmo diario de gasto
              </span>
              <span className="text-xs font-mono-tabular font-medium text-[var(--text-secondary)]">
                {pulsoDashboard.diasTranscurridos === 0
                  ? 'Mes futuro'
                  : `Día ${pulsoDashboard.cutoffDay} / ${pulsoDashboard.diasTotalesMes}`}
              </span>
            </div>

            {pulsoDashboard.diasTranscurridos > 0 ? (
              <>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl font-bold font-mono-tabular text-[var(--text-primary)] leading-tight">
                    {displayMonto(
                      pulsoDashboard.gastoPromedioDiarioUsd,
                      'USD',
                      locale
                    )}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    / día promedio
                  </span>
                </div>

                {pulsoDashboard.variacionGastosCortePct !== null ? (
                  <div
                    className={`inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full text-xs font-semibold ${
                      pulsoDashboard.variacionGastosCortePct <= 0
                        ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                        : 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                    }`}
                  >
                    {pulsoDashboard.variacionGastosCortePct <= 0 ? (
                      <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="font-mono-tabular">
                      {pulsoDashboard.variacionGastosCortePct > 0 ? '+' : ''}
                      {formatearPorcentaje(
                        pulsoDashboard.variacionGastosCortePct,
                        1,
                        locale
                      )}{' '}
                      vs. días 1–{pulsoDashboard.cutoffDay} ({prevMonthLabel})
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">
                    Sin gastos registrados al día {pulsoDashboard.cutoffDay} de{' '}
                    {prevMonthLabel}
                  </span>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] py-2">
                Aún no inicia el mes seleccionado para calcular el ritmo diario.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2.5 pt-4 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                {pulsoDashboard.diasRestantes > 0
                  ? `Margen diario (${pulsoDashboard.diasRestantes}d rest.)`
                  : 'Gasto acumulado del mes'}
              </span>
              {pulsoDashboard.margenDiarioSugeridoUsd !== null ? (
                pulsoDashboard.margenDiarioSugeridoUsd >= 0 ? (
                  <span className="font-mono-tabular font-bold text-[var(--income-color)]">
                    {displayMonto(
                      pulsoDashboard.margenDiarioSugeridoUsd,
                      'USD',
                      locale
                    )}{' '}
                    / día
                  </span>
                ) : (
                  <span className="font-mono-tabular font-bold text-[var(--expense-color)]">
                    Excedido{' '}
                    {displayMonto(
                      Math.abs(pulsoDashboard.margenRestanteUsd),
                      'USD',
                      locale
                    )}
                  </span>
                )
              ) : (
                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                  {displayMonto(
                    pulsoDashboard.gastosMesHastaCorteUsd,
                    'USD',
                    locale
                  )}
                </span>
              )}
            </div>

            {/* Barra de ritmo visual */}
            <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isMarginExceeded
                    ? 'bg-[var(--expense-color)]'
                    : 'bg-[var(--income-color)]'
                }`}
                style={{ width: `${rhythmBarPercent}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[var(--text-secondary)]">
                Ingresos al día {pulsoDashboard.cutoffDay}
              </span>
              <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                +
                {displayMonto(
                  pulsoDashboard.ingresosMesHastaCorteUsd,
                  'USD',
                  locale
                )}
                {pulsoDashboard.variacionIngresosCortePct !== null && (
                  <span className="ml-1 text-[11px]">
                    ({pulsoDashboard.variacionIngresosCortePct >= 0 ? '+' : ''}
                    {formatearPorcentaje(
                      pulsoDashboard.variacionIngresosCortePct,
                      1,
                      locale
                    )}
                    )
                  </span>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                Cierre {prevMonthLabel}
              </span>
              <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                -
                {displayMonto(
                  pulsoDashboard.gastosMesAnteriorTotalUsd,
                  'USD',
                  locale
                )}{' '}
                · +
                {displayMonto(
                  pulsoDashboard.ingresosMesAnteriorTotalUsd,
                  'USD',
                  locale
                )}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* PANEL DESPLEGABLE DE DESGLOSE DETALLADO (Cuentas vs Efectivo, Proyectado y Patrimonio) */}
      {showDetailedBreakdown && (
        <section className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs font-mono-tabular">
          <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
            <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
              Detalle en Dólares (USD)
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                En Cuentas / Digital:
              </span>
              <strong className="text-[var(--text-primary)]">
                {displayMonto(resumenMes.enCuentasDolaresUsd, 'USD', locale)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                En Efectivo ($):
              </span>
              <strong className="text-[var(--income-color)]">
                {displayMonto(resumenMes.enEfectivoDolaresUsd, 'USD', locale)}
              </strong>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[var(--border-divider)]">
              <span className="font-sans text-[var(--text-secondary)]">
                Proyectado USD:
              </span>
              <strong className="text-[var(--lavender-accent)]">
                {displayMonto(
                  resumenMes.proyectadoSoloDolaresUsd,
                  'USD',
                  locale
                )}
              </strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
            <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
              Detalle en Bolívares (Bs)
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                En Bancos (Bs):
              </span>
              <strong className="text-[var(--text-primary)]">
                {displayMonto(resumenMes.enCuentasBolivaresVes, 'VES', locale)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                En Efectivo (Bs):
              </span>
              <strong className="text-[var(--income-color)]">
                {displayMonto(
                  resumenMes.enEfectivoBolivaresVes,
                  'VES',
                  locale
                )}
              </strong>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[var(--border-divider)]">
              <span className="font-sans text-[var(--text-secondary)]">
                Proyectado Bs:
              </span>
              <strong className="text-[var(--lavender-accent)]">
                {displayMonto(
                  resumenMes.proyectadoSoloBolivaresVes,
                  'VES',
                  locale
                )}
              </strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
            <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
              Patrimonio y Proyección Global
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                Saldo proyectado total:
              </span>
              <strong className="text-[var(--lavender-accent)]">
                {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-sans text-[var(--text-secondary)]">
                Ahorro acumulado:
              </span>
              <strong className="text-[var(--pink-primary)]">
                {displayMonto(resumenMes.totalAhorradoUsd, 'USD', locale)}
              </strong>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[var(--border-divider)]">
              <span className="font-sans text-[var(--text-secondary)]">
                Patrimonio total:
              </span>
              <strong className="text-[var(--text-primary)]">
                {displayMonto(
                  resumenMes.patrimonioFinancieroUsd,
                  'USD',
                  locale
                )}
              </strong>
            </div>
          </div>
        </section>
      )}

      {/* AVISOS CONTEXTUALES DISCRETOS (Matas y Tareas de Hoy) */}
      {(plantsDueTodayList.length > 0 || tasksDueTodayList.length > 0) && (
        <section className="space-y-3">
          {plantsDueTodayList.length > 0 && (
            <div className="bg-[var(--surface)] px-5 py-3.5 rounded-2xl border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <Sprout className="w-5 h-5 text-[var(--income-color)] shrink-0 mt-0.5 sm:mt-0" />
                <div className="min-w-0 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {plantsDueTodayList.length === 1
                      ? 'Hoy toca cuidar 1 mata:'
                      : `Hoy toca cuidar ${plantsDueTodayList.length} matas:`}
                  </span>{' '}
                  <span className="text-[var(--text-secondary)]">
                    {plantsDueTodayList
                      .slice(0, 3)
                      .map((ev) => {
                        const needsWater =
                          ev.wateringUrgency === 'overdue' ||
                          ev.wateringUrgency === 'today';
                        const needsFert =
                          ev.fertilizingUrgency === 'overdue' ||
                          ev.fertilizingUrgency === 'today';
                        const tag =
                          needsWater && needsFert
                            ? 'riego y abono'
                            : needsWater
                              ? 'riego'
                              : 'abono';
                        return `${ev.plant.name} (${tag})`;
                      })
                      .join(' · ')}
                    {plantsDueTodayList.length > 3
                      ? ` · +${plantsDueTodayList.length - 3} más`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(plantsDueTodayList[0].wateringUrgency === 'overdue' ||
                  plantsDueTodayList[0].wateringUrgency === 'today') && (
                  <button
                    type="button"
                    onClick={() =>
                      onQuickWaterPlant(plantsDueTodayList[0].plant.id)
                    }
                    className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Droplets className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                    <span>Regar {plantsDueTodayList[0].plant.name}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectSection('plants')}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Ver Mis Matas</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {tasksDueTodayList.length > 0 &&
            (() => {
              const todayIsoDash = obtenerFechaLocalIso();
              const overdueTasksCount = tasksDueTodayList.filter(
                (t) =>
                  t.dueDate &&
                  getDaysDiffFromToday(t.dueDate, todayIsoDash) < 0
              ).length;
              const todayTasksCount =
                tasksDueTodayList.length - overdueTasksCount;
              const headline =
                overdueTasksCount > 0 && todayTasksCount > 0
                  ? `Tienes ${overdueTasksCount} tarea(s) atrasada(s) y ${todayTasksCount} para hoy:`
                  : overdueTasksCount > 0
                    ? overdueTasksCount === 1
                      ? 'Tienes 1 tarea atrasada:'
                      : `Tienes ${overdueTasksCount} tareas atrasadas:`
                    : todayTasksCount === 1
                      ? 'Tienes 1 tarea para hoy:'
                      : `Tienes ${todayTasksCount} tareas para hoy:`;
              const firstTask = tasksDueTodayList[0];

              return (
                <div className="bg-[var(--surface)] px-5 py-3.5 rounded-2xl border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <ListTodo
                      className={`w-5 h-5 shrink-0 mt-0.5 sm:mt-0 ${
                        overdueTasksCount > 0
                          ? 'text-[var(--expense-color)]'
                          : 'text-[var(--pink-primary)]'
                      }`}
                    />
                    <div className="min-w-0 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {headline}
                      </span>{' '}
                      <span className="text-[var(--text-secondary)]">
                        {tasksDueTodayList
                          .slice(0, 3)
                          .map((t) =>
                            t.dueTime ? `${t.title} (${t.dueTime})` : t.title
                          )
                          .join(' · ')}
                        {tasksDueTodayList.length > 3
                          ? ` · +${tasksDueTodayList.length - 3} más`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuickCompleteTask(firstTask.id)}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 whitespace-nowrap max-w-[210px]"
                      title={`Completar "${firstTask.title}"`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--income-color)] shrink-0" />
                      <span className="truncate">Hecha: {firstTask.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSection('tasks')}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <span>Ver Tareas</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}
        </section>
      )}

      {/* 3. BLOQUE INTERMEDIO 7 / 5: COMPROMISOS PENDIENTES & CUENTAS PRINCIPALES */}
      <section className="grid grid-cols-12 gap-5 items-stretch">
        {/* Izquierda 7 Cols: Compromisos Pendientes del Mes */}
        <div className="col-span-12 lg:col-span-7 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1 min-w-0">
              <h2 className="text-lg font-bold text-[var(--text-primary)] leading-snug">
                Compromisos pendientes de {monthLabel}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {commitmentsBreakdownText}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectSection('upcoming_payments')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Ver agenda ({pulsoDashboard.compromisosCount})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {commitmentPreviews.length === 0 ? (
            <div className="flex items-center gap-3 px-4 py-5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 text-xs text-[var(--text-secondary)]">
              <CheckCircle2 className="w-5 h-5 text-[var(--income-color)] shrink-0" />
              <span>
                ¡Excelente! No tienes cuotas ni pagos pendientes registrados para{' '}
                <strong className="text-[var(--text-primary)]">
                  {monthLabel}
                </strong>
                .
              </span>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {commitmentPreviews.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 ${
                        item.kind === 'subscription'
                          ? 'text-[var(--lavender-accent)]'
                          : item.kind === 'expense'
                            ? 'text-[var(--expense-color)]'
                            : 'text-[var(--pink-primary)]'
                      }`}
                    >
                      {item.kind === 'app_credit' ? (
                        <Smartphone className="w-4 h-4" />
                      ) : item.kind === 'bnpl' ? (
                        <ShoppingBag className="w-4 h-4" />
                      ) : item.kind === 'subscription' ? (
                        <RefreshCw className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                    </span>
                    <div className="flex flex-col min-w-0">
                      <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)] truncate">
                        {item.subtitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="text-[15px] font-bold font-mono-tabular text-[var(--expense-color)]">
                      -{displayMonto(item.amountUsd, 'USD', locale)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectSection(item.targetSection)}
                      className="px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--pink-light)] transition-colors whitespace-nowrap"
                    >
                      {item.actionLabel}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Derecha 5 Cols: Cuentas Principales */}
        <div className="col-span-12 lg:col-span-5 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Cuentas principales
            </h2>
            <button
              type="button"
              onClick={() => onSelectSection('wallets')}
              className="text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
            >
              Ir a Billeteras
            </button>
          </div>

          {primaryWallets.length === 0 ? (
            <div className="px-4 py-5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 text-xs text-[var(--text-secondary)] text-center">
              No tienes billeteras activas configuradas todavía.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {primaryWallets.map((wb) => {
                const isVes = wb.wallet.currency === 'VES';
                const isCash = esBilleteraEfectivo(wb.wallet);
                const balance = isVes ? wb.saldoActualVes : wb.saldoActualUsd;
                return (
                  <button
                    key={wb.wallet.id}
                    type="button"
                    onClick={() => {
                      onSelectDashboardWalletId(wb.wallet.id);
                      onChangeDashboardBottomTab('wallets');
                    }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]/60 hover:bg-[var(--surface-hover)] transition-colors text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0"
                        style={{ color: wb.wallet.color || 'var(--pink-primary)' }}
                      >
                        {isCash ? (
                          <Banknote className="w-4 h-4" />
                        ) : isVes ? (
                          <Landmark className="w-4 h-4" />
                        ) : (
                          <Wallet className="w-4 h-4" />
                        )}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                          {wb.wallet.name}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] truncate">
                          {isCash
                            ? 'Efectivo'
                            : wb.wallet.banco || wb.wallet.currency}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`text-[15px] font-bold font-mono-tabular whitespace-nowrap shrink-0 ${
                        balance < 0
                          ? 'text-[var(--expense-color)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {displayMonto(balance, isVes ? 'VES' : 'USD', locale)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. PANEL INFERIOR CON PESTAÑAS: ÚLTIMOS MOVIMIENTOS · CONSULTAR CUENTA · GRÁFICAS */}
      <section className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-7 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Pestañas estilo segmented pill */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => onChangeDashboardBottomTab('movements')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-colors ${
                dashboardBottomTab === 'movements'
                  ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Últimos Movimientos</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeDashboardBottomTab('wallets')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-colors ${
                dashboardBottomTab === 'wallets'
                  ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 shrink-0" />
              <span>Consultar una Cuenta</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeDashboardBottomTab('charts')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-colors ${
                dashboardBottomTab === 'charts'
                  ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Gráficas del Mes</span>
            </button>
          </div>

          {dashboardBottomTab === 'movements' && (
            <button
              type="button"
              onClick={() => onSelectSection('movements')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[var(--pink-primary)] hover:underline"
            >
              <span>Ver historial completo</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {dashboardBottomTab === 'wallets' && (
            <button
              type="button"
              onClick={() => onSelectSection('wallets')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[var(--pink-primary)] hover:underline"
            >
              <span>Ir al módulo de Billeteras</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          {dashboardBottomTab === 'charts' && (
            <button
              type="button"
              onClick={() => onSelectSection('statistics')}
              className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[var(--pink-primary)] hover:underline"
            >
              <span>Ver más estadísticas</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* PESTAÑA A: ÚLTIMOS MOVIMIENTOS */}
        {dashboardBottomTab === 'movements' && (
          <>
            {recentTransactions.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-[var(--text-secondary)]">
                  Todavía no hay movimientos registrados.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenNewExpenseModal()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-full transition-colors"
                >
                  Registrar primer movimiento
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-2.5 pr-4 whitespace-nowrap w-[1%]">Fecha</th>
                      <th className="py-2.5 px-4 w-full">Descripción · Cuenta</th>
                      <th className="py-2.5 px-4 whitespace-nowrap w-[1%]">Estado</th>
                      <th className="py-2.5 px-4 text-right whitespace-nowrap w-[1%]">Monto</th>
                      <th className="py-2.5 pl-4 text-right whitespace-nowrap w-[1%]">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)] text-xs sm:text-[13px]">
                    {recentTransactions.map((txn) => {
                      const cat = getCategoryById(txn.categoryId);
                      const wallet = getWalletById(txn.walletId);
                      const isCompleted = esTransaccionCompletada(txn);

                      return (
                        <tr
                          key={txn.id}
                          className="hover:bg-[var(--surface-subtle)]/70 transition-colors"
                        >
                          <td className="py-3.5 pr-4 font-mono-tabular text-xs text-[var(--text-secondary)] whitespace-nowrap">
                            {txn.date}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[var(--text-primary)]">
                              {txn.description}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5 mt-0.5">
                              {wallet && (
                                <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: wallet.color }}
                                  />
                                  <span>{wallet.name}</span>
                                  <span>·</span>
                                </span>
                              )}
                              <span>{cat?.name || 'General'}</span>
                              {txn.purchasedItems &&
                                txn.purchasedItems.length > 0 && (
                                  <>
                                    <span>·</span>
                                    <span className="text-[var(--pink-primary)] font-semibold">
                                      {txn.purchasedItems.length} art.
                                    </span>
                                  </>
                                )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onToggleTransactionStatus(txn)}
                              title="Haz clic para cambiar entre Completado y Pendiente"
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-opacity hover:opacity-80 ${
                                isCompleted
                                  ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                                  : 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                              }`}
                            >
                              {isCompleted ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  <span>Completado</span>
                                </>
                              ) : (
                                <>
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>Pendiente</span>
                                </>
                              )}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div
                              className={`text-[14px] font-bold font-mono-tabular ${
                                !isCompleted
                                  ? 'text-[var(--expense-color)]/85'
                                  : txn.type === 'income'
                                    ? 'text-[var(--income-color)]'
                                    : 'text-[var(--expense-color)]'
                              }`}
                            >
                              {txn.type === 'income' ? '+' : '-'}
                              {displayMonto(txn.amount, txn.currency, locale)}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                              ≈{' '}
                              {txn.currency === 'VES'
                                ? displayMonto(txn.amountUsd, 'USD', locale)
                                : displayMonto(
                                    txn.amountUsd *
                                      (txn.exchangeRate ||
                                        effectiveConversionRate ||
                                        450),
                                    'VES',
                                    locale
                                  )}
                            </div>
                          </td>
                          <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditTransaction(txn)}
                                aria-label="Editar movimiento"
                                title="Editar"
                                className="w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] inline-flex items-center justify-center transition-colors"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTransaction(txn)}
                                aria-label="Eliminar movimiento"
                                title="Eliminar"
                                className="w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-hover)] inline-flex items-center justify-center transition-colors"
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
            )}
          </>
        )}

        {/* PESTAÑA B: CONSULTAR UNA CUENTA INDIVIDUAL */}
        {dashboardBottomTab === 'wallets' && (
          <div className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Selecciona la cuenta que deseas consultar
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Mostrando únicamente los datos de la cuenta elegida · Puedes
                  arrastrar las pestañas para ordenarlas.
                </p>
              </div>

              {activeWalletsList.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectSection('wallets')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors"
                    title="Personalizar orden de tus cuentas"
                  >
                    Ordenar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeWalletsList.length <= 1) return;
                      const prevIndex =
                        (currentWalletIdx - 1 + activeWalletsList.length) %
                        activeWalletsList.length;
                      onSelectDashboardWalletId(
                        activeWalletsList[prevIndex].wallet.id
                      );
                    }}
                    className="w-8 h-8 inline-flex items-center justify-center text-xs font-semibold rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
                    title="Cuenta anterior"
                  >
                    ◀
                  </button>
                  <select
                    value={selectedWb?.wallet.id || ''}
                    onChange={(e) => onSelectDashboardWalletId(e.target.value)}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-full focus:outline-none focus:border-[var(--pink-primary)]"
                  >
                    {activeWalletsList.map((wb, idx) => {
                      const isV = wb.wallet.currency === 'VES';
                      const bal = isV
                        ? wb.wallet.isThirdPartyExpenseAccount
                          ? wb.pasadoMesVes
                          : wb.saldoActualVes
                        : wb.wallet.isThirdPartyExpenseAccount
                          ? wb.pasadoMesUsd
                          : wb.saldoActualUsd;
                      return (
                        <option key={wb.wallet.id} value={wb.wallet.id}>
                          {idx + 1}º {wb.wallet.name} ({wb.wallet.currency}) —{' '}
                          {displayMonto(bal, isV ? 'VES' : 'USD', locale)}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeWalletsList.length <= 1) return;
                      const nextIndex =
                        (currentWalletIdx + 1) % activeWalletsList.length;
                      onSelectDashboardWalletId(
                        activeWalletsList[nextIndex].wallet.id
                      );
                    }}
                    className="w-8 h-8 inline-flex items-center justify-center text-xs font-semibold rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
                    title="Siguiente cuenta"
                  >
                    ▶
                  </button>
                </div>
              )}
            </div>

            {activeWalletsList.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {activeWalletsList.map((wb, idx) => {
                  const isSelected = selectedWb?.wallet.id === wb.wallet.id;
                  return (
                    <button
                      key={wb.wallet.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', wb.wallet.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const draggedId = e.dataTransfer.getData('text/plain');
                        onReorderWallets(draggedId, wb.wallet.id);
                      }}
                      onClick={() => onSelectDashboardWalletId(wb.wallet.id)}
                      title="Haz clic para ver o arrastra para cambiar de posición"
                      className={`px-3 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-2 shrink-0 border transition-all cursor-grab active:cursor-grabbing ${
                        isSelected
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold font-mono-tabular px-1.5 py-0.5 rounded-full ${
                          isSelected
                            ? 'bg-black/20 text-white'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {idx + 1}º
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                        style={{ backgroundColor: wb.wallet.color }}
                      />
                      <span className="truncate max-w-[160px]">
                        {wb.wallet.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedWb ? (
              (() => {
                const wb = selectedWb;
                const isVes = wb.wallet.currency === 'VES';
                const isThirdParty = Boolean(
                  wb.wallet.isThirdPartyExpenseAccount
                );
                const isBonusWallet =
                  Boolean(wb.wallet.isBonusCard) ||
                  (wb.wallet.banco || '').toLowerCase().includes('todoticket') ||
                  wb.wallet.name.toLowerCase().includes('todoticket');
                const isCashWallet = esBilleteraEfectivo(wb.wallet);
                const primaryBalance = isVes
                  ? wb.saldoActualVes
                  : wb.saldoActualUsd;
                const secondaryBalance = isVes
                  ? effectiveConversionRate && effectiveConversionRate > 0
                    ? wb.saldoActualVes / effectiveConversionRate
                    : wb.saldoActualUsd
                  : effectiveConversionRate
                    ? wb.saldoActualUsd * effectiveConversionRate
                    : wb.saldoActualVes;

                const isPassThrough = Boolean(wb.wallet.isPassThroughAccount);

                if (isThirdParty || isPassThrough) {
                  return (
                    <div
                      className={`p-5 rounded-2xl bg-[var(--surface-subtle)] border space-y-4 ${
                        isPassThrough
                          ? 'border-violet-500/40'
                          : 'border-amber-500/40'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <h4 className="text-base font-bold text-[var(--text-primary)]">
                            {wb.wallet.name}
                          </h4>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {isPassThrough
                              ? `Cuenta de terceros (${wb.wallet.beneficiaryName || 'Dinero de paso'}) · Aislada de tus ingresos y saldo`
                              : `Uso de ${wb.wallet.beneficiaryName || 'Tercero'} · No suma a disponible`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenThirdPartyReloadModal(wb.wallet)}
                          className="px-4 py-2 text-xs font-semibold rounded-full bg-[var(--pink-primary)] text-white whitespace-nowrap shrink-0"
                        >
                          {isPassThrough
                            ? '+ Depositar / Pasar'
                            : '+ Pasar dinero'}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                          <span className="text-xs text-[var(--text-secondary)] block">
                            {isPassThrough
                              ? 'Depositado este mes'
                              : 'Pasado este mes'}
                          </span>
                          <div
                            className={`text-xl font-bold font-mono-tabular mt-1 ${
                              isPassThrough
                                ? 'text-violet-500 dark:text-violet-300'
                                : 'text-[var(--expense-color)]'
                            }`}
                          >
                            {displayMonto(
                              isVes ? wb.pasadoMesVes : wb.pasadoMesUsd,
                              isVes ? 'VES' : 'USD',
                              locale
                            )}
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                          <span className="text-xs text-[var(--text-secondary)] block">
                            Acumulado histórico
                          </span>
                          <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
                            {displayMonto(
                              isVes
                                ? wb.acumuladoHistoricoVes
                                : wb.acumuladoHistoricoUsdHistorico,
                              isVes ? 'VES' : 'USD',
                              locale
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-4 h-4 rounded-lg shrink-0"
                          style={{ backgroundColor: wb.wallet.color }}
                        />
                        <div>
                          <h4 className="text-base font-bold text-[var(--text-primary)]">
                            {wb.wallet.name}
                          </h4>
                          <span className="text-xs text-[var(--text-secondary)]">
                            {wb.wallet.currency} ·{' '}
                            {isCashWallet
                              ? 'Efectivo'
                              : isBonusWallet
                                ? 'Tarjeta de Bonos'
                                : wb.wallet.banco || 'Cuenta'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isBonusWallet && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenBonusCardModal(wb.wallet, 'load_bonus')
                              }
                              className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                            >
                              + Cargar Bono
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenBonusCardModal(
                                  wb.wallet,
                                  'transfer_to_bank'
                                )
                              }
                              className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--pink-primary)] text-white"
                            >
                              Pasar a Banco
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenNewExpenseModal({
                              walletId: wb.wallet.id,
                              currency: wb.wallet.currency,
                            })
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-full bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors"
                        >
                          + Registrar gasto aquí
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Saldo disponible (
                          {isVes ? 'Bolívares' : 'Dólares'})
                        </span>
                        <div
                          className={`text-2xl font-bold font-mono-tabular mt-1 ${
                            primaryBalance >= 0
                              ? isVes
                                ? 'text-[var(--pink-primary)]'
                                : 'text-[var(--text-primary)]'
                              : 'text-[var(--expense-color)]'
                          }`}
                        >
                          {displayMonto(
                            primaryBalance,
                            isVes ? 'VES' : 'USD',
                            locale
                          )}
                        </div>
                        <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          ≈{' '}
                          {displayMonto(
                            secondaryBalance,
                            isVes ? 'USD' : 'VES',
                            locale
                          )}
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)]">
                        <span className="text-xs text-[var(--text-secondary)] block">
                          Saldo proyectado
                        </span>
                        <div className="text-xl font-bold font-mono-tabular text-[var(--lavender-accent)] mt-1">
                          {displayMonto(
                            isVes
                              ? wb.saldoProyectadoVes
                              : wb.saldoProyectadoUsd,
                            isVes ? 'VES' : 'USD',
                            locale
                          )}
                        </div>
                        <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          ≈{' '}
                          {displayMonto(
                            isVes
                              ? wb.saldoProyectadoUsd
                              : wb.saldoProyectadoVes,
                            isVes ? 'USD' : 'VES',
                            locale
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                No hay cuentas activas registradas.
              </div>
            )}
          </div>
        )}

        {/* PESTAÑA C: GRÁFICAS DEL MES */}
        {dashboardBottomTab === 'charts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[var(--surface-subtle)] p-5 rounded-2xl border border-[var(--border-hairline)]">
              <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">
                Ingresos frente a gastos por mes
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mb-4">
                Comparativa en USD de los últimos 6 meses hasta {monthLabel}.
              </p>
              <IncomeVsExpenseBarChart serie={serieSeisMeses} locale={locale} />
            </div>

            <div className="bg-[var(--surface-subtle)] p-5 rounded-2xl border border-[var(--border-hairline)]">
              <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">
                Distribución de gastos por categoría
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mb-4">
                Proporción de tus gastos en {monthLabel}.
              </p>
              <CategoryDonutChart
                items={distribucionGastosMes}
                locale={locale}
              />
            </div>

            <div className="lg:col-span-2 bg-[var(--surface-subtle)] p-5 rounded-2xl border border-[var(--border-hairline)]">
              <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">
                Evolución del balance mensual
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mb-4">
                Tendencia de tu saldo neto mensual (Ingresos - Gastos en USD).
              </p>
              <MonthlyBalanceLineChart serie={serieSeisMeses} locale={locale} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
