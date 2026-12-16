import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileDown,
  ListChecks,
  Plus,
  Search,
  ShoppingBag,
  Square,
  X,
} from 'lucide-react';
import {
  AppCredit,
  AppCreditInstallment,
  AppDataSchema,
  CreditInstallment,
  CreditPurchase,
  CurrencyCode,
  Debt,
  MarketList,
  NavigationSection,
  P2POperation,
  Subscription,
  Transaction,
  WalletTransfer,
} from '../types/finance';
import {
  calcularProximaFechaDiaMensual,
  calcularResumenBilleteras,
  obtenerFechaLocalIso,
  ResumenBilleteraItem,
} from '../utils/calculations';
import {
  obtenerEstadoAbonosCuotaCompra,
  PayInstallmentInput,
  registrarPagoCuotaEnAppData,
} from '../utils/installmentsController';
import {
  obtenerEstadoAbonosCuotaCreditoApp,
  registrarPagoCuotaCreditoAppEnAppData,
} from '../utils/appCreditsController';
import {
  obtenerEstadoAbonosSuscripcion,
  PaySubscriptionInput,
  registrarPagoSuscripcionEnAppData,
} from '../utils/subscriptionsController';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { downloadSelectedAgendaPaymentsPdf } from '../utils/agendaSelectionPdf';
import { PayInstallmentModal } from './InstallmentsModuleView';
import { PayAppCreditInstallmentModal } from './AppCreditsModuleView';
import { PaySubscriptionModal } from './SubscriptionsModuleView';
import { PayCreditCardModal } from './PayCreditCardModal';
import { CashflowCalendarPanel } from './CashflowCalendarPanel';

export type UnifiedPaymentSourceType =
  | 'installment' // Cashea / Compras a cuotas
  | 'app_credit' // Ubii / Avila / Créditos de Apps
  | 'credit_card' // Tarjetas de crédito bancarias (fecha de corte / pago)
  | 'subscription' // Suscripciones recurrentes
  | 'pending_expense' // Gastos pendientes / Listas de Mercado
  | 'debt_payable'; // Deudas por pagar / Compromisos P2P

export type UnifiedUrgencyBucket =
  | 'overdue_or_today'
  | 'next_7_days'
  | 'next_15_days'
  | 'later';

export interface UnifiedUpcomingPaymentItem {
  id: string;
  sourceType: UnifiedPaymentSourceType;
  sourceBadgeLabel: string;
  title: string;
  subtitle: string;
  dueDate: string; // YYYY-MM-DD
  daysUntilDue: number;
  urgencyBucket: UnifiedUrgencyBucket;
  amountUsd: number;
  originalAmount: number;
  originalCurrency: CurrencyCode;
  progressText?: string;
  categoryName: string;
  categoryColor: string;
  // Referencias para abrir el modal de pago directo sin cambiar de sección
  creditPurchase?: CreditPurchase;
  creditInstallment?: CreditInstallment;
  appCredit?: AppCredit;
  appCreditInstallment?: AppCreditInstallment;
  creditCardEntry?: ResumenBilleteraItem;
  subscription?: Subscription;
  pendingTransaction?: Transaction;
  linkedMarketList?: MarketList;
  debtItem?: Debt;
  p2pPayableItem?: P2POperation;
}

interface UpcomingPaymentsViewProps {
  data: AppDataSchema;
  officialRate: number | null;
  defaultManualRate: number | null;
  preferManualByDefault: boolean;
  locale: 'es-VE' | 'en-US';
  onUpdateData: (updater: (prev: AppDataSchema) => AppDataSchema) => void;
  onPayPendingTransaction: (txn: Transaction) => void;
  onNavigate: (section: NavigationSection) => void;
  showToast: (msg: string, type?: 'success' | 'info' | 'error') => void;
  onNewCommitment?: () => void;
}

function diffDaysFromToday(dueDateStr: string, todayStr: string): number {
  const [y1, m1, d1] = (todayStr || '').split('-').map(Number);
  const [y2, m2, d2] = (dueDateStr || '').split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

function getUrgencyBucket(days: number): UnifiedUrgencyBucket {
  if (days <= 0) return 'overdue_or_today';
  if (days <= 7) return 'next_7_days';
  if (days <= 15) return 'next_15_days';
  return 'later';
}

function formatShortDateEs(dateStr: string): { dayNum: string; monthShort: string } {
  const parts = (dateStr || '').split('-');
  if (parts.length !== 3) return { dayNum: '--', monthShort: '---' };
  const months = [
    'Ene',
    'Feb',
    'Mar',
    'Abr',
    'May',
    'Jun',
    'Jul',
    'Ago',
    'Sep',
    'Oct',
    'Nov',
    'Dic',
  ];
  const mIdx = Math.max(0, Math.min(11, Number(parts[1]) - 1));
  return {
    dayNum: parts[2],
    monthShort: months[mIdx],
  };
}

export const UpcomingPaymentsView: React.FC<UpcomingPaymentsViewProps> = ({
  data,
  officialRate,
  defaultManualRate,
  preferManualByDefault,
  locale,
  onUpdateData,
  onPayPendingTransaction,
  onNavigate,
  showToast,
  onNewCommitment,
}) => {
  const todayStr = useMemo(() => obtenerFechaLocalIso(), []);
  const currentMonthKey = todayStr.slice(0, 7);
  const { displayMonto } = usePrivacyMode();

  const activeRate = useMemo(() => {
    if (preferManualByDefault && defaultManualRate && defaultManualRate > 0) {
      return defaultManualRate;
    }
    if (officialRate && officialRate > 0) return officialRate;
    if (defaultManualRate && defaultManualRate > 0) return defaultManualRate;
    return 450;
  }, [preferManualByDefault, defaultManualRate, officialRate]);

  const walletSummaries = useMemo(
    () => calcularResumenBilleteras(data),
    [data]
  );

  // Filtros interactivos
  const [horizonFilter, setHorizonFilter] = useState<
    'all' | 'overdue_today' | 'next_7' | 'next_15' | 'this_month'
  >('all');
  const [sourceFilter, setSourceFilter] = useState<
    'all' | UnifiedPaymentSourceType
  >('all');
  const [viewLayout, setViewLayout] = useState<
    'chronological' | 'grouped' | 'calendar'
  >('chronological');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(
    null
  );
  const [miniCalMonthOffset, setMiniCalMonthOffset] = useState<number>(0);

  // Modo opcional de selección manual (desactivado por defecto)
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [showOnlySelected, setShowOnlySelected] = useState<boolean>(false);

  // Estados de modales de pago directo en sitio
  const [payingInstallmentTarget, setPayingInstallmentTarget] = useState<{
    purchase: CreditPurchase;
    installment: CreditInstallment;
  } | null>(null);

  const [payingAppCreditTarget, setPayingAppCreditTarget] = useState<{
    credit: AppCredit;
    installment: AppCreditInstallment;
  } | null>(null);

  const [payingSubscriptionTarget, setPayingSubscriptionTarget] =
    useState<Subscription | null>(null);

  const [payingCreditCardEntry, setPayingCreditCardEntry] =
    useState<ResumenBilleteraItem | null>(null);

  // Construir lista unificada y desduplicada de todos los próximos pagos
  const allUnifiedItems = useMemo<UnifiedUpcomingPaymentItem[]>(() => {
    const items: UnifiedUpcomingPaymentItem[] = [];
    const linkedPendingTxnIds = new Set<string>();

    const getCatInfo = (catId?: string, fallbackName = 'Compromiso') => {
      const found = data.categories.find((c) => c.id === catId);
      return {
        name: found?.name || fallbackName,
        color: found?.color || '#EC4899',
      };
    };

    // 1. CUOTAS DE COMPRAS A CRÉDITO (CASHEA / KRECE / BNPL)
    for (const purchase of data.creditPurchases || []) {
      for (const inst of purchase.installments || []) {
        if (inst.linkedTransactionId) {
          linkedPendingTxnIds.add(inst.linkedTransactionId);
        }
        if (inst.status !== 'pending') continue;
        const { paidUsd, remainingUsd } = obtenerEstadoAbonosCuotaCompra(inst);
        if (remainingUsd <= 0.005) continue;

        const days = diffDaysFromToday(inst.dueDate, todayStr);
        const catInfo = getCatInfo(purchase.categoryId, 'Compras por Cuota');

        items.push({
          id: `inst_${purchase.id}_${inst.id}`,
          sourceType: 'installment',
          sourceBadgeLabel: `${purchase.storeOrPlatform || 'Cashea'} · Cuota #${inst.number}/${purchase.installmentsCount}`,
          title: purchase.concept,
          subtitle: `Cuota ${inst.number} de ${purchase.installmentsCount} (${purchase.storeOrPlatform})`,
          dueDate: inst.dueDate,
          daysUntilDue: days,
          urgencyBucket: getUrgencyBucket(days),
          amountUsd: remainingUsd,
          originalAmount: remainingUsd,
          originalCurrency: 'USD',
          progressText:
            paidUsd > 0
              ? `Abonado: $${paidUsd.toFixed(2)} de $${inst.amountUsd.toFixed(2)}`
              : undefined,
          categoryName: catInfo.name,
          categoryColor: catInfo.color,
          creditPurchase: purchase,
          creditInstallment: inst,
        });
      }
    }

    // 2. CUOTAS DE CRÉDITOS DE APPS (UBII APP / AVILA PAY / MICROCRÉDITOS)
    for (const credit of data.appCredits || []) {
      for (const inst of credit.installments || []) {
        if (inst.linkedTransactionId) {
          linkedPendingTxnIds.add(inst.linkedTransactionId);
        }
        if (inst.status !== 'pending') continue;
        const {
          paidInCreditCurrency,
          remainingInCreditCurrency,
          remainingUsd,
        } = obtenerEstadoAbonosCuotaCreditoApp(inst);
        if (remainingUsd <= 0.005) continue;

        const days = diffDaysFromToday(inst.dueDate, todayStr);
        const catInfo = getCatInfo(credit.categoryId, 'Créditos de Apps');
        const sym = credit.currency === 'VES' ? 'Bs.' : '$';

        items.push({
          id: `appcred_${credit.id}_${inst.id}`,
          sourceType: 'app_credit',
          sourceBadgeLabel: `${credit.appName} · Cuota #${inst.number}/${credit.installmentsCount}`,
          title: credit.concept
            ? `${credit.appName} — ${credit.concept}`
            : `Crédito ${credit.appName}`,
          subtitle: `Cuota ${inst.number} de ${credit.installmentsCount} (Capital + Comisión)`,
          dueDate: inst.dueDate,
          daysUntilDue: days,
          urgencyBucket: getUrgencyBucket(days),
          amountUsd: remainingUsd,
          originalAmount: remainingInCreditCurrency,
          originalCurrency: credit.currency,
          progressText:
            paidInCreditCurrency > 0
              ? `Abonado: ${sym}${paidInCreditCurrency.toFixed(2)} de ${sym}${inst.totalInstallmentAmount.toFixed(2)}`
              : undefined,
          categoryName: catInfo.name,
          categoryColor: catInfo.color,
          appCredit: credit,
          appCreditInstallment: inst,
        });
      }
    }

    // 3. SUSCRIPCIONES ACTIVAS (NETFLIX, SPOTIFY, INTERNET, ETC.)
    for (const sub of data.subscriptions || []) {
      if (sub.status !== 'active') continue;
      const subState = obtenerEstadoAbonosSuscripcion(
        sub,
        officialRate,
        defaultManualRate
      );
      if (subState.remainingUsd <= 0.005) continue;

      const days = diffDaysFromToday(sub.nextBillingDate, todayStr);
      const catInfo = getCatInfo(sub.categoryId, 'Suscripciones');
      const sym = sub.currency === 'VES' ? 'Bs.' : '$';

      items.push({
        id: `sub_${sub.id}`,
        sourceType: 'subscription',
        sourceBadgeLabel: `Suscripción ${sub.frequency === 'annual' ? 'Anual' : 'Mensual'}`,
        title: sub.name,
        subtitle: `Próximo corte: ${sub.nextBillingDate} · Aviso ${sub.alertDaysBefore} días antes`,
        dueDate: sub.nextBillingDate,
        daysUntilDue: days,
        urgencyBucket: getUrgencyBucket(days),
        amountUsd: subState.remainingUsd,
        originalAmount: subState.remainingInSubCurrency,
        originalCurrency: sub.currency,
        progressText: subState.hasPartialPayments
          ? `Abonado: ${sym}${subState.paidInSubCurrency.toFixed(2)} de ${sym}${sub.amount.toFixed(2)}`
          : undefined,
        categoryName: catInfo.name,
        categoryColor: catInfo.color,
        subscription: sub,
      });
    }

    // Mapear listas de mercado abiertas vinculadas a transacciones pendientes
    const marketByPendingTxId = new Map<string, MarketList>();
    for (const ml of data.marketLists || []) {
      if (ml.estado === 'abierta' && ml.linkedPendingTransactionId) {
        marketByPendingTxId.set(ml.linkedPendingTransactionId, ml);
      }
    }

    // 4. GASTOS PENDIENTES Y LISTAS DE MERCADO ABIERTAS (SIN DUPLICAR CUOTAS)
    for (const txn of data.transactions || []) {
      if (txn.status !== 'pending') continue;
      const isExpense = txn.type === 'expense' || Boolean(txn.isThirdPartyAllowance);
      if (!isExpense) continue;
      if (linkedPendingTxnIds.has(txn.id)) continue;

      const days = diffDaysFromToday(txn.date, todayStr);
      const linkedMarket = marketByPendingTxId.get(txn.id);
      const catInfo = getCatInfo(
        txn.categoryId,
        linkedMarket ? 'Lista de Mercado' : 'Gasto Pendiente'
      );

      items.push({
        id: `pendtxn_${txn.id}`,
        sourceType: 'pending_expense',
        sourceBadgeLabel: linkedMarket
          ? 'Lista de Mercado Abierta'
          : 'Gasto Pendiente',
        title: linkedMarket ? linkedMarket.nombre : txn.description,
        subtitle: linkedMarket
          ? `Presupuesto estimado de mercado (${linkedMarket.items.length} artículos)`
          : txn.notes || `Categoría: ${catInfo.name}`,
        dueDate: txn.date,
        daysUntilDue: days,
        urgencyBucket: getUrgencyBucket(days),
        amountUsd: txn.amountUsd,
        originalAmount: txn.amount,
        originalCurrency: txn.currency,
        categoryName: catInfo.name,
        categoryColor: catInfo.color,
        pendingTransaction: txn,
        linkedMarketList: linkedMarket,
      });
    }

    // 5. DEUDAS POR PAGAR (PRÉSTAMOS RECIBIDOS) Y COMPROMISOS P2P POR ENTREGAR
    for (const debt of data.debts || []) {
      const kind = debt.kind || 'payable';
      if (debt.status === 'paid' || kind !== 'payable') continue;
      const paidUsd = (debt.payments || []).reduce(
        (acc, p) => acc + (Number.isFinite(p.amountUsd) ? p.amountUsd : 0),
        0
      );
      const remUsd = Math.max(0, Number((debt.totalAmountUsd - paidUsd).toFixed(2)));
      if (remUsd <= 0.005) continue;

      const effectiveDueDate = debt.dueDate || todayStr;
      const days = diffDaysFromToday(effectiveDueDate, todayStr);

      items.push({
        id: `debt_${debt.id}`,
        sourceType: 'debt_payable',
        sourceBadgeLabel: 'Deuda por Pagar',
        title: `${debt.creditor} — ${debt.description}`,
        subtitle: debt.dueDate
          ? `Vencimiento acordado: ${debt.dueDate}`
          : 'Sin fecha límite fija (Activa)',
        dueDate: effectiveDueDate,
        daysUntilDue: days,
        urgencyBucket: getUrgencyBucket(days),
        amountUsd: remUsd,
        originalAmount: remUsd,
        originalCurrency: 'USD',
        progressText:
          paidUsd > 0
            ? `Abonado: $${paidUsd.toFixed(2)} de $${debt.totalAmountUsd.toFixed(2)}`
            : undefined,
        categoryName: 'Deudas y Préstamos',
        categoryColor: '#F59E0B',
        debtItem: debt,
      });
    }

    for (const op of data.p2pOperations || []) {
      if (op.status !== 'in_transit' || op.direction !== 'payable') continue;
      const effectiveDueDate = op.estimatedSettlementDate || op.operationDate || todayStr;
      const days = diffDaysFromToday(effectiveDueDate, todayStr);

      items.push({
        id: `p2p_${op.id}`,
        sourceType: 'debt_payable',
        sourceBadgeLabel: 'Compromiso P2P por Entregar',
        title: `Entregar a ${op.contactName}${op.concept ? ` · ${op.concept}` : ''}`,
        subtitle: `Pactado el ${op.operationDate} · Entregar ${op.deliveredCurrency} ${op.deliveredAmount.toFixed(2)}`,
        dueDate: effectiveDueDate,
        daysUntilDue: days,
        urgencyBucket: getUrgencyBucket(days),
        amountUsd: op.deliveredAmountUsd,
        originalAmount: op.deliveredAmount,
        originalCurrency: op.deliveredCurrency,
        categoryName: 'Compromiso P2P',
        categoryColor: '#8B5CF6',
        p2pPayableItem: op,
      });
    }

    // 6. TARJETAS DE CRÉDITO BANCARIAS CON SALDO UTILIZADO (FECHA LÍMITE DE PAGO / CORTE)
    for (const wb of walletSummaries.billeteras || []) {
      if (!wb.isCreditCard || !wb.wallet.active) continue;
      if (wb.creditUsedNominal <= 0.01) continue;

      const dueDay =
        wb.wallet.paymentDueDay || wb.wallet.statementCutoffDay || 25;
      const nextDueInfo = calcularProximaFechaDiaMensual(dueDay, todayStr);
      const effectiveDueDate = nextDueInfo.dateIso;
      const days = nextDueInfo.daysUntil;
      const isVesCard = wb.wallet.currency === 'VES';
      const cardTag = wb.wallet.creditCardLabel
        ? `Tarjeta · ${wb.wallet.creditCardLabel}`
        : 'Tarjeta de Crédito';
      const cutoffNote = wb.wallet.statementCutoffDay
        ? `Corte día ${wb.wallet.statementCutoffDay} · `
        : '';
      const dueNote = wb.wallet.paymentDueDay
        ? `Límite día ${wb.wallet.paymentDueDay}`
        : `Pago estimado día ${dueDay}`;

      items.push({
        id: `cc_${wb.wallet.id}`,
        sourceType: 'credit_card',
        sourceBadgeLabel: cardTag,
        title: `Pago de ${wb.wallet.name}`,
        subtitle: `${cutoffNote}${dueNote} · Uso ${wb.creditUtilizationPct.toFixed(0)}% del cupo (${formatearMonto(
          wb.creditLimitNominal,
          isVesCard ? 'VES' : 'USD',
          locale
        )})`,
        dueDate: effectiveDueDate,
        daysUntilDue: days,
        urgencyBucket: getUrgencyBucket(days),
        amountUsd: wb.creditUsedUsd,
        originalAmount: wb.creditUsedNominal,
        originalCurrency: wb.wallet.currency,
        progressText: `Disponible: ${formatearMonto(
          wb.creditAvailableNominal,
          isVesCard ? 'VES' : 'USD',
          locale
        )}`,
        categoryName: 'Tarjeta de Crédito',
        categoryColor: wb.wallet.color || '#C89B3C',
        creditCardEntry: wb,
      });
    }

    // Ordenar estrictamente por fecha de vencimiento (más próximos primero) y luego por mayor monto
    return items.sort((a, b) => {
      const cmpDate = a.dueDate.localeCompare(b.dueDate);
      if (cmpDate !== 0) return cmpDate;
      return b.amountUsd - a.amountUsd;
    });
  }, [
    data.creditPurchases,
    data.appCredits,
    data.subscriptions,
    data.transactions,
    data.marketLists,
    data.debts,
    data.p2pOperations,
    data.categories,
    walletSummaries.billeteras,
    todayStr,
    officialRate,
    defaultManualRate,
    locale,
  ]);

  // Métricas resumen por horizonte temporal
  const summaryStats = useMemo(() => {
    let overdueOrTodayUsd = 0;
    let overdueOrTodayCount = 0;
    let next7DaysUsd = 0;
    let next7DaysCount = 0;
    let next15DaysUsd = 0;
    let next15DaysCount = 0;
    let thisMonthUsd = 0;
    let thisMonthCount = 0;
    let totalAllUsd = 0;

    for (const item of allUnifiedItems) {
      totalAllUsd += item.amountUsd;
      if (item.daysUntilDue <= 0) {
        overdueOrTodayUsd += item.amountUsd;
        overdueOrTodayCount += 1;
      }
      if (item.daysUntilDue <= 7) {
        next7DaysUsd += item.amountUsd;
        next7DaysCount += 1;
      }
      if (item.daysUntilDue <= 15) {
        next15DaysUsd += item.amountUsd;
        next15DaysCount += 1;
      }
      if (item.dueDate.startsWith(currentMonthKey) || item.daysUntilDue <= 0) {
        thisMonthUsd += item.amountUsd;
        thisMonthCount += 1;
      }
    }

    return {
      overdueOrTodayUsd,
      overdueOrTodayCount,
      next7DaysUsd,
      next7DaysCount,
      next15DaysUsd,
      next15DaysCount,
      thisMonthUsd,
      thisMonthCount,
      totalAllUsd,
      totalAllCount: allUnifiedItems.length,
    };
  }, [allUnifiedItems, currentMonthKey]);

  // Totales de los movimientos elegidos manualmente en selectionMode
  const selectedSummary = useMemo(() => {
    const items: UnifiedUpcomingPaymentItem[] = [];
    let totalUsd = 0;
    for (const item of allUnifiedItems) {
      if (selectedIds.has(item.id)) {
        items.push(item);
        totalUsd += item.amountUsd;
      }
    }
    return {
      items,
      count: items.length,
      totalUsd,
      totalVes: totalUsd * activeRate,
    };
  }, [allUnifiedItems, selectedIds, activeRate]);

  const handleExportSelectedPdf = () => {
    if (selectedSummary.items.length === 0) return;
    downloadSelectedAgendaPaymentsPdf({
      items: selectedSummary.items,
      activeRate,
      saldoRealDisponibleUsd: walletSummaries.totalSaldoActualUsd,
      todayStr,
      locale,
    });
    showToast(
      `PDF generado con ${selectedSummary.count} ${selectedSummary.count === 1 ? 'pago seleccionado' : 'pagos seleccionados'}.`,
      'success'
    );
  };

  // Filtrar lista según controles activos
  const filteredItems = useMemo(() => {
    const filterBySelected =
      selectionMode && showOnlySelected && selectedSummary.count > 0;
    return allUnifiedItems.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) {
        return false;
      }
      if (selectedCalendarDate && item.dueDate !== selectedCalendarDate) {
        return false;
      }
      if (!selectedCalendarDate) {
        if (horizonFilter === 'overdue_today' && item.daysUntilDue > 0) {
          return false;
        }
        if (horizonFilter === 'next_7' && item.daysUntilDue > 7) {
          return false;
        }
        if (horizonFilter === 'next_15' && item.daysUntilDue > 15) {
          return false;
        }
        if (
          horizonFilter === 'this_month' &&
          !item.dueDate.startsWith(currentMonthKey) &&
          item.daysUntilDue > 0
        ) {
          return false;
        }
      }
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${item.title} ${item.subtitle} ${item.sourceBadgeLabel} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterBySelected && !selectedIds.has(item.id)) {
        return false;
      }
      return true;
    });
  }, [
    allUnifiedItems,
    sourceFilter,
    horizonFilter,
    selectedCalendarDate,
    currentMonthKey,
    searchQuery,
    selectionMode,
    showOnlySelected,
    selectedSummary.count,
    selectedIds,
  ]);

  // Elementos para la vista Calendario de Flujo (respeta tipo y buscador, sin recortar por horizonte)
  const calendarItems = useMemo(() => {
    return allUnifiedItems.filter((item) => {
      if (sourceFilter !== 'all' && item.sourceType !== sourceFilter) {
        return false;
      }
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${item.title} ${item.subtitle} ${item.sourceBadgeLabel} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allUnifiedItems, sourceFilter, searchQuery]);

  // Ingresos pendientes registrados para proyectar entradas en el calendario de flujo
  const pendingIncomes = useMemo(
    () =>
      (data.transactions || []).filter(
        (t) => t.status === 'pending' && t.type === 'income'
      ),
    [data.transactions]
  );

  const handleTriggerPayItem = (item: UnifiedUpcomingPaymentItem) => {
    if (
      item.sourceType === 'installment' &&
      item.creditPurchase &&
      item.creditInstallment
    ) {
      setPayingInstallmentTarget({
        purchase: item.creditPurchase,
        installment: item.creditInstallment,
      });
      return;
    }
    if (
      item.sourceType === 'app_credit' &&
      item.appCredit &&
      item.appCreditInstallment
    ) {
      setPayingAppCreditTarget({
        credit: item.appCredit,
        installment: item.appCreditInstallment,
      });
      return;
    }
    if (item.sourceType === 'subscription' && item.subscription) {
      setPayingSubscriptionTarget(item.subscription);
      return;
    }
    if (item.sourceType === 'credit_card' && item.creditCardEntry) {
      setPayingCreditCardEntry(item.creditCardEntry);
      return;
    }
    if (item.sourceType === 'pending_expense' && item.pendingTransaction) {
      if (item.linkedMarketList) {
        onNavigate('market');
      } else {
        onPayPendingTransaction(item.pendingTransaction);
      }
      return;
    }
    if (item.sourceType === 'debt_payable') {
      onNavigate(item.p2pPayableItem ? 'p2p' : 'debts');
    }
  };

  const handleConfirmCreditCardPayment = (
    transfer: WalletTransfer,
    interestFeeTxn?: Transaction
  ) => {
    onUpdateData((prev) => ({
      ...prev,
      walletTransfers: [...(prev.walletTransfers || []), transfer],
      transactions: interestFeeTxn
        ? [interestFeeTxn, ...(prev.transactions || [])]
        : prev.transactions,
    }));
    const cardName = payingCreditCardEntry?.wallet.name || 'Tarjeta de crédito';
    setPayingCreditCardEntry(null);
    showToast(
      interestFeeTxn
        ? `Pago de ${formatearMonto(transfer.amountIn, transfer.destinationCurrency, locale)} aplicado a "${cardName}" (+ interés registrado).`
        : `Pago de ${formatearMonto(transfer.amountIn, transfer.destinationCurrency, locale)} aplicado a "${cardName}". Cupo liberado.`,
      'success'
    );
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const item of filteredItems) {
        next.add(item.id);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setShowOnlySelected(false);
  };

  const handleToggleSelectionMode = () => {
    setSelectionMode((prev) => {
      const next = !prev;
      if (!next) {
        setShowOnlySelected(false);
      }
      return next;
    });
  };

  // Agrupación opcional por urgencia
  const groupedSections = useMemo(() => {
    const groups: {
      key: UnifiedUrgencyBucket;
      title: string;
      subtitle: string;
      badgeClass: string;
      items: UnifiedUpcomingPaymentItem[];
      totalUsd: number;
    }[] = [
      {
        key: 'overdue_or_today',
        title: 'Vencidos y para pagar hoy',
        subtitle: 'Compromisos que requieren atención inmediata',
        badgeClass:
          'bg-[var(--expense-bg)] text-[var(--expense-color)] border-[var(--expense-color)]/30',
        items: [],
        totalUsd: 0,
      },
      {
        key: 'next_7_days',
        title: 'Próximos 7 días (Esta semana)',
        subtitle: 'Vencen entre mañana y los próximos 7 días',
        badgeClass:
          'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
        items: [],
        totalUsd: 0,
      },
      {
        key: 'next_15_days',
        title: 'Próximos 8 a 15 días (Quincena)',
        subtitle: 'Compromisos de la quincena en curso',
        badgeClass:
          'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/30',
        items: [],
        totalUsd: 0,
      },
      {
        key: 'later',
        title: 'Más adelante (+15 días)',
        subtitle: 'Cuotas y suscripciones programadas a futuro',
        badgeClass:
          'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]',
        items: [],
        totalUsd: 0,
      },
    ];

    const map = new Map<UnifiedUrgencyBucket, (typeof groups)[0]>();
    for (const g of groups) map.set(g.key, g);

    for (const item of filteredItems) {
      const target = map.get(item.urgencyBucket);
      if (target) {
        target.items.push(item);
        target.totalUsd += item.amountUsd;
      }
    }

    return groups.filter((g) => g.items.length > 0);
  }, [filteredItems]);

  // Handlers de confirmación de pago para cada tipo
  const handleConfirmInstallmentPay = (
    purchaseId: string,
    installmentId: string,
    payment: PayInstallmentInput
  ) => {
    try {
      onUpdateData((prev) =>
        registrarPagoCuotaEnAppData(prev, purchaseId, installmentId, payment)
      );
      setPayingInstallmentTarget(null);
      showToast('Pago de cuota registrado exitosamente.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al registrar el pago de la cuota.',
        'error'
      );
    }
  };

  const handleConfirmSubscriptionPay = (
    subId: string,
    payment: PaySubscriptionInput
  ) => {
    try {
      const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
      const prevState = targetSub
        ? obtenerEstadoAbonosSuscripcion(
            targetSub,
            officialRate,
            defaultManualRate
          )
        : null;
      let completedCycle = true;
      let carryOverAfter = 0;

      if (targetSub && prevState) {
        const rateForCalc =
          payment.exchangeRate && payment.exchangeRate > 0
            ? payment.exchangeRate
            : officialRate ||
              defaultManualRate ||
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
          let leftover = totalCovered;
          let iter = 0;
          while (leftover >= targetSub.amount - 0.01 && iter < 120) {
            iter += 1;
            leftover = Number(Math.max(0, leftover - targetSub.amount).toFixed(2));
          }
          carryOverAfter = leftover > 0.01 ? leftover : 0;
        } else if (payment.isPartialPayment) {
          completedCycle = false;
        }
      }

      onUpdateData((prev) =>
        registrarPagoSuscripcionEnAppData(
          prev,
          subId,
          payment,
          officialRate || defaultManualRate
        )
      );
      setPayingSubscriptionTarget(null);

      const carryMsg =
        carryOverAfter > 0.01 && targetSub
          ? ` con ${formatearMonto(carryOverAfter, targetSub.currency, locale)} guardado a favor`
          : '';
      const extLabel = payment.alreadyPaidExternally
        ? ' (sin descontar de billetera)'
        : '';

      showToast(
        completedCycle
          ? `Suscripción pagada${extLabel} y avanzada al próximo ciclo${carryMsg}.`
          : `Abono de suscripción registrado${extLabel}.`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al pagar la suscripción.',
        'error'
      );
    }
  };

  const renderDaysStatusPill = (days: number) => {
    if (days < 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--expense-bg)] text-[var(--expense-color)]">
          Vencido ({Math.abs(days)}d)
        </span>
      );
    }
    if (days === 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--expense-bg)] text-[var(--expense-color)]">
          ¡Vence Hoy!
        </span>
      );
    }
    if (days === 1) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
          Mañana
        </span>
      );
    }
    if (days <= 7) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)]">
          En {days} días
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
        En {days} días
      </span>
    );
  };

  const renderPaymentRow = (item: UnifiedUpcomingPaymentItem) => {
    const { dayNum, monthShort } = formatShortDateEs(item.dueDate);
    const vesEquiv = item.amountUsd * activeRate;
    const isUrgent = item.daysUntilDue <= 0;
    const isSoon = item.daysUntilDue > 0 && item.daysUntilDue <= 5;
    const isSelected = selectionMode && selectedIds.has(item.id);

    const actionButtonClass = isUrgent
      ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors cursor-pointer whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--pink-primary)] hover:text-white hover:border-[var(--pink-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0';

    return (
      <div
        key={item.id}
        onClick={selectionMode ? () => toggleSelectItem(item.id) : undefined}
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-xl border transition-colors ${
          selectionMode ? 'cursor-pointer select-none' : ''
        } ${
          isSelected
            ? 'bg-[var(--pink-light)]/75 border-[var(--pink-primary)] ring-1 ring-[var(--pink-primary)]/30'
            : isUrgent
              ? 'bg-[var(--expense-bg)]/45 border-[var(--expense-color)]/45'
              : isSoon
                ? 'bg-[var(--surface-subtle)]/70 border-[var(--pink-primary)]/35'
                : 'bg-[var(--surface-subtle)]/40 border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/40'
        }`}
      >
        {/* Izquierda: Checkbox opcional + Fecha + Información Limpia */}
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          {selectionMode && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSelectItem(item.id);
              }}
              aria-label={
                isSelected
                  ? `Deseleccionar ${item.title}`
                  : `Seleccionar ${item.title}`
              }
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors mt-1 sm:mt-0 cursor-pointer ${
                isSelected
                  ? 'bg-[var(--pink-primary)] border-[var(--pink-primary)] text-white'
                  : 'bg-[var(--surface)] border-[var(--border-input)] text-[var(--text-secondary)] hover:border-[var(--pink-primary)]'
              }`}
            >
              {isSelected ? (
                <CheckSquare className="w-4 h-4" />
              ) : (
                <Square className="w-4 h-4" />
              )}
            </button>
          )}

          {/* Bloque de Fecha */}
          <div
            className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0 border ${
              isUrgent
                ? 'bg-[var(--expense-bg)] border-[var(--expense-color)]/45 text-[var(--expense-color)]'
                : isSoon
                  ? 'bg-[var(--pink-light)] border-[var(--pink-primary)]/40 text-[var(--pink-primary)]'
                  : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-primary)]'
            }`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider leading-none opacity-85">
              {monthShort}
            </span>
            <span className="text-base font-bold font-mono-tabular leading-tight mt-0.5">
              {dayNum}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-sm text-[var(--text-primary)] truncate">
                {item.title}
              </span>
              {renderDaysStatusPill(item.daysUntilDue)}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]/85">
                {item.sourceBadgeLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{item.subtitle}</span>
              {item.progressText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--income-color)]">
                    {item.progressText}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Derecha: Monto + Equivalente Bs + Acción */}
        <div className="flex items-center justify-between sm:justify-end gap-3.5 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[var(--border-divider)] shrink-0">
          <div className="text-left sm:text-right">
            <div className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)]">
              {displayMonto(item.amountUsd, 'USD', locale)}
            </div>
            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
              ≈ {displayMonto(vesEquiv, 'VES', locale)}
            </div>
          </div>

          {item.sourceType === 'installment' &&
            item.creditPurchase &&
            item.creditInstallment && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPayingInstallmentTarget({
                    purchase: item.creditPurchase!,
                    installment: item.creditInstallment!,
                  });
                }}
                className={actionButtonClass}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pagar Cuota</span>
              </button>
            )}

          {item.sourceType === 'app_credit' &&
            item.appCredit &&
            item.appCreditInstallment && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPayingAppCreditTarget({
                    credit: item.appCredit!,
                    installment: item.appCreditInstallment!,
                  });
                }}
                className={actionButtonClass}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pagar Cuota</span>
              </button>
            )}

          {item.sourceType === 'subscription' && item.subscription && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPayingSubscriptionTarget(item.subscription!);
              }}
              className={actionButtonClass}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Pagar / Abonar</span>
            </button>
          )}

          {item.sourceType === 'pending_expense' && item.pendingTransaction && (
            item.linkedMarketList ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate('market');
                }}
                className={actionButtonClass}
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Cerrar Mercado</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPayPendingTransaction(item.pendingTransaction!);
                }}
                className={actionButtonClass}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Pagar Gasto</span>
              </button>
            )
          )}

          {item.sourceType === 'credit_card' && item.creditCardEntry && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPayingCreditCardEntry(item.creditCardEntry!);
              }}
              className={actionButtonClass}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Pagar Tarjeta</span>
            </button>
          )}

          {item.sourceType === 'debt_payable' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate(item.p2pPayableItem ? 'p2p' : 'debts');
              }}
              className={actionButtonClass}
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>Gestionar</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const saldoRealDisponibleUsd = walletSummaries.totalSaldoActualUsd;
  const saldoCubiertoNext7 =
    saldoRealDisponibleUsd >= summaryStats.next7DaysUsd;
  const coverageBarPctPayable =
    saldoRealDisponibleUsd > 0
      ? Math.min(
          100,
          Math.round((summaryStats.next7DaysUsd / saldoRealDisponibleUsd) * 100)
        )
      : summaryStats.next7DaysUsd > 0
        ? 100
        : 0;
  const coverageBarPctFree = Math.max(0, 100 - coverageBarPctPayable);

  // Desglose para la tarjeta Hero derecha (Cashea/Apps/Tarjetas vs Gastos/Subs/Deudas)
  const heroSplitTotals = useMemo(() => {
    let creditsAndInstallmentsUsd = 0;
    let expensesAndDebtsUsd = 0;
    for (const item of allUnifiedItems) {
      if (
        item.sourceType === 'installment' ||
        item.sourceType === 'app_credit' ||
        item.sourceType === 'credit_card'
      ) {
        creditsAndInstallmentsUsd += item.amountUsd;
      } else {
        expensesAndDebtsUsd += item.amountUsd;
      }
    }
    return { creditsAndInstallmentsUsd, expensesAndDebtsUsd };
  }, [allUnifiedItems]);

  const filteredTotalUsd = useMemo(
    () => filteredItems.reduce((acc, i) => acc + i.amountUsd, 0),
    [filteredItems]
  );

  // Datos del Mini-Calendario interactivo (lateral derecho)
  const miniCalendarData = useMemo(() => {
    const [baseYear, baseMonth] = todayStr.split('-').map(Number);
    const refDate = new Date(
      baseYear || 2026,
      (baseMonth || 1) - 1 + miniCalMonthOffset,
      1
    );
    const year = refDate.getFullYear();
    const monthIndex = refDate.getMonth();
    const monthNames = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const monthLabel = `${monthNames[monthIndex]} ${year}`;
    const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const firstWeekdayMondayZero = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const byDate = new Map<
      string,
      { count: number; totalUsd: number; hasUrgent: boolean; hasSoon: boolean }
    >();
    for (const item of calendarItems) {
      if (!item.dueDate.startsWith(monthKey)) continue;
      const cur = byDate.get(item.dueDate) || {
        count: 0,
        totalUsd: 0,
        hasUrgent: false,
        hasSoon: false,
      };
      cur.count += 1;
      cur.totalUsd += item.amountUsd;
      if (item.daysUntilDue <= 0) cur.hasUrgent = true;
      else if (item.daysUntilDue <= 7) cur.hasSoon = true;
      byDate.set(item.dueDate, cur);
    }

    const cells: {
      iso: string | null;
      dayNum: number | null;
      isToday: boolean;
      info: {
        count: number;
        totalUsd: number;
        hasUrgent: boolean;
        hasSoon: boolean;
      } | null;
    }[] = [];

    for (let i = 0; i < firstWeekdayMondayZero; i++) {
      cells.push({ iso: null, dayNum: null, isToday: false, info: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
      cells.push({
        iso,
        dayNum: d,
        isToday: iso === todayStr,
        info: byDate.get(iso) || null,
      });
    }

    return {
      monthLabel,
      keyDatesCount: byDate.size,
      cells,
    };
  }, [todayStr, miniCalMonthOffset, calendarItems]);

  return (
    <div className="space-y-6">
      {/* Cabecera Editorial */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-[var(--pink-primary)]">
            Centro unificado de vencimientos
          </span>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[var(--text-primary)] tracking-tight leading-tight text-balance">
            Agenda de Pagos y Compromisos
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl">
            Gastos pendientes, cuotas de Cashea, créditos de apps, suscripciones y deudas en una sola línea de tiempo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewLayout !== 'calendar' && (
            <button
              type="button"
              onClick={handleToggleSelectionMode}
              title="Activa la selección manual para elegir qué pagos quieres hacer y sumar cuánto necesitas en total"
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectionMode
                  ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/45'
                  : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>
                {selectionMode
                  ? selectedSummary.count > 0
                    ? `Elegidos (${selectedSummary.count})`
                    : 'Eligiendo pagos'
                  : 'Elegir pagos'}
              </span>
            </button>
          )}

          {onNewCommitment && (
            <button
              type="button"
              onClick={onNewCommitment}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo compromiso</span>
            </button>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECCIÓN 1: EDITORIAL HERO BENTO (7 cols Cobertura / 5 cols Totales)   */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Izquierda (7 cols): Cobertura 7 días & 4 Horizontes Clickables */}
        <article className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Cobertura próximos 7 días
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <p
                  className={`text-2xl sm:text-3xl font-bold font-mono-tabular tracking-tight ${
                    saldoCubiertoNext7
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--expense-color)]'
                  }`}
                >
                  {saldoCubiertoNext7
                    ? `+${displayMonto(
                        saldoRealDisponibleUsd - summaryStats.next7DaysUsd,
                        'USD',
                        locale
                      )} libre`
                    : `Faltan ${displayMonto(
                        summaryStats.next7DaysUsd - saldoRealDisponibleUsd,
                        'USD',
                        locale
                      )}`}
                </p>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    saldoCubiertoNext7
                      ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                      : 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                  }`}
                >
                  {saldoCubiertoNext7 ? 'Cubierto' : 'Requiere fondeo'}
                </span>
              </div>
            </div>

            <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl px-4 py-2.5 flex flex-col items-end min-w-[185px]">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Saldo real disponible
              </span>
              <span className="text-base font-bold font-mono-tabular text-[var(--text-primary)]">
                {displayMonto(saldoRealDisponibleUsd, 'USD', locale)}
              </span>
              <span className="text-[11px] font-mono-tabular font-semibold text-amber-600 dark:text-amber-400">
                Por pagar (7d): {displayMonto(summaryStats.next7DaysUsd, 'USD', locale)}
              </span>
            </div>
          </div>

          {/* Barra de Cobertura + 4 Horizontes en Línea */}
          <div className="space-y-3.5">
            <div className="w-full h-3 rounded-full bg-[var(--surface-subtle)] overflow-hidden flex gap-0.5">
              {coverageBarPctPayable > 0 && (
                <div
                  className={`h-full transition-all duration-300 ${
                    saldoCubiertoNext7
                      ? 'bg-amber-500'
                      : 'bg-[var(--expense-color)]'
                  }`}
                  style={{ width: `${coverageBarPctPayable}%` }}
                  title={`Por pagar en 7 días: ${displayMonto(
                    summaryStats.next7DaysUsd,
                    'USD',
                    locale
                  )}`}
                />
              )}
              {coverageBarPctFree > 0 && (
                <div
                  className="h-full bg-[var(--income-color)] transition-all duration-300"
                  style={{ width: `${coverageBarPctFree}%` }}
                  title={`Margen libre estimado: ${displayMonto(
                    Math.max(0, saldoRealDisponibleUsd - summaryStats.next7DaysUsd),
                    'USD',
                    locale
                  )}`}
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(null);
                  setHorizonFilter((prev) =>
                    prev === 'overdue_today' ? 'all' : 'overdue_today'
                  );
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  horizonFilter === 'overdue_today' && !selectedCalendarDate
                    ? 'bg-[var(--expense-bg)] border-[var(--expense-color)]'
                    : summaryStats.overdueOrTodayCount > 0
                      ? 'bg-[var(--expense-bg)]/45 border-[var(--expense-color)]/35 hover:border-[var(--expense-color)]/60'
                      : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="text-[11px] font-semibold text-[var(--expense-color)] block truncate">
                  Vencidos / Hoy
                </span>
                <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                  {displayMonto(summaryStats.overdueOrTodayUsd, 'USD', locale)}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {summaryStats.overdueOrTodayCount}{' '}
                  {summaryStats.overdueOrTodayCount === 1 ? 'pago' : 'pagos'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(null);
                  setHorizonFilter((prev) => (prev === 'next_7' ? 'all' : 'next_7'));
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  horizonFilter === 'next_7' && !selectedCalendarDate
                    ? 'bg-amber-500/15 border-amber-500'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 block truncate">
                  Próximos 7 días
                </span>
                <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                  {displayMonto(summaryStats.next7DaysUsd, 'USD', locale)}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {summaryStats.next7DaysCount}{' '}
                  {summaryStats.next7DaysCount === 1 ? 'pago' : 'pagos'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(null);
                  setHorizonFilter((prev) =>
                    prev === 'next_15' ? 'all' : 'next_15'
                  );
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  horizonFilter === 'next_15' && !selectedCalendarDate
                    ? 'bg-[var(--pink-light)] border-[var(--pink-primary)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="text-[11px] font-semibold text-[var(--lavender-accent)] block truncate">
                  Próximos 15 días
                </span>
                <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                  {displayMonto(summaryStats.next15DaysUsd, 'USD', locale)}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {summaryStats.next15DaysCount}{' '}
                  {summaryStats.next15DaysCount === 1 ? 'pago' : 'pagos'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedCalendarDate(null);
                  setHorizonFilter((prev) =>
                    prev === 'this_month' ? 'all' : 'this_month'
                  );
                }}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  horizonFilter === 'this_month' && !selectedCalendarDate
                    ? 'bg-[var(--pink-light)] border-[var(--pink-primary)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] block truncate">
                  Total este mes
                </span>
                <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                  {displayMonto(summaryStats.thisMonthUsd, 'USD', locale)}
                </span>
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  {summaryStats.thisMonthCount}{' '}
                  {summaryStats.thisMonthCount === 1 ? 'pago' : 'pagos'}
                </span>
              </button>
            </div>
          </div>
        </article>

        {/* Derecha (5 cols): Total Compromisos Activos & Distribución */}
        <article className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Total compromisos activos
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {summaryStats.totalAllCount}{' '}
                {summaryStats.totalAllCount === 1
                  ? 'compromiso registrado'
                  : 'compromisos registrados'}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--text-primary)] tracking-tight">
              {displayMonto(summaryStats.totalAllUsd, 'USD', locale)}
            </p>
            <span className="text-xs sm:text-sm font-mono-tabular text-[var(--text-secondary)]">
              ≈ {displayMonto(summaryStats.totalAllUsd * activeRate, 'VES', locale)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[var(--border-divider)]">
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Cashea, Apps y Tarjetas
              </span>
              <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--pink-primary)] mt-0.5">
                {displayMonto(
                  heroSplitTotals.creditsAndInstallmentsUsd,
                  'USD',
                  locale
                )}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Gastos, Subs y Deudas
              </span>
              <span className="text-sm sm:text-base font-bold font-mono-tabular text-[var(--text-primary)] mt-0.5">
                {displayMonto(heroSplitTotals.expensesAndDebtsUsd, 'USD', locale)}
              </span>
            </div>
          </div>
        </article>
      </section>

      {/* ===================================================================== */}
      {/* SECCIÓN 2: DOCK UNIFICADO DE FILTROS, BÚSQUEDA Y MODO DE VISTA        */}
      {/* ===================================================================== */}
      <section className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Filtro por Origen */}
          <div
            role="group"
            aria-label="Filtrar por origen del pago"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { id: 'all', label: `Todos (${allUnifiedItems.length})` },
                { id: 'credit_card', label: 'Tarjetas Crédito' },
                { id: 'installment', label: 'Cashea / Cuotas' },
                { id: 'app_credit', label: 'Créditos Apps' },
                { id: 'subscription', label: 'Suscripciones' },
                { id: 'pending_expense', label: 'Gastos / Mercado' },
                { id: 'debt_payable', label: 'Deudas / P2P' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSourceFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border whitespace-nowrap ${
                  sourceFilter === tab.id
                    ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Buscador + Selector de Modo de Vista */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[190px] sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar pago, cuota, app..."
                className="w-full pl-9 pr-8 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Modo de vista"
              className="inline-flex items-center p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewLayout('chronological')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewLayout === 'chronological'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Por Fecha
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('grouped')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewLayout === 'grouped'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Por Urgencia
              </button>
              <button
                type="button"
                onClick={() => setViewLayout('calendar')}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  viewLayout === 'calendar'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Calendar className="w-3 h-3" />
                <span>Calendario</span>
              </button>
            </div>
          </div>
        </div>

        {/* Franja secundaria compacta: Horizonte activo o resumen de filtro */}
        {viewLayout !== 'calendar' ? (
          (horizonFilter !== 'all' || selectedCalendarDate || searchQuery || sourceFilter !== 'all') && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-divider)] text-xs">
              <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
                <span>Filtros activos:</span>
                {selectedCalendarDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedCalendarDate(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] text-[11px] font-semibold cursor-pointer"
                  >
                    <span>Día {selectedCalendarDate}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {!selectedCalendarDate && horizonFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setHorizonFilter('all')}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-[11px] font-semibold cursor-pointer"
                  >
                    <span>
                      {horizonFilter === 'overdue_today'
                        ? 'Vencidos / Hoy'
                        : horizonFilter === 'next_7'
                          ? 'Próximos 7 días'
                          : horizonFilter === 'next_15'
                            ? 'Próximos 15 días'
                            : 'Este mes'}
                    </span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {(sourceFilter !== 'all' || searchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceFilter('all');
                      setSearchQuery('');
                      setHorizonFilter('all');
                      setSelectedCalendarDate(null);
                    }}
                    className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline cursor-pointer"
                  >
                    Restablecer todo
                  </button>
                )}
              </div>

              <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                Mostrando <strong className="text-[var(--text-primary)]">{filteredItems.length}</strong> ·{' '}
                <strong className="text-[var(--pink-primary)]">
                  {displayMonto(filteredTotalUsd, 'USD', locale)}
                </strong>{' '}
                (≈ {displayMonto(filteredTotalUsd * activeRate, 'VES', locale)})
              </div>
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-divider)] text-[11px] text-[var(--text-secondary)]">
            <span>
              Proyección diaria iniciando con tu Saldo Real disponible (
              <strong className="font-mono-tabular text-[var(--text-primary)]">
                {displayMonto(saldoRealDisponibleUsd, 'USD', locale)}
              </strong>
              ) más ingresos pendientes y simulaciones de quincena.
            </span>
            <span className="font-mono-tabular">
              Tasa activa: {formatearTasa(activeRate, locale)} Bs/$
            </span>
          </div>
        )}
      </section>

      {/* Panel de Resumen de Selección Manual (cuando "Elegir pagos" está activo) */}
      {selectionMode &&
        viewLayout !== 'calendar' &&
        (() => {
          const diffBalanceUsd =
            saldoRealDisponibleUsd - selectedSummary.totalUsd;
          const coversSelection = diffBalanceUsd >= 0;

          return (
            <div className="sticky top-2 z-20 bg-[var(--surface)] border-2 border-[var(--pink-primary)] rounded-2xl p-4 sm:p-5 shadow-md space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold bg-[var(--pink-light)] text-[var(--pink-primary)]">
                      <ListChecks className="w-3.5 h-3.5" />
                      Calculadora de Pagos Elegidos
                    </span>
                    <span className="text-xs font-mono-tabular font-semibold text-[var(--text-secondary)]">
                      {selectedSummary.count}{' '}
                      {selectedSummary.count === 1
                        ? 'movimiento seleccionado'
                        : 'movimientos seleccionados'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Haz clic en los compromisos de la lista que quieras pagar ahora para sumar cuánto dinero necesitas.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                  <div>
                    <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
                      Total que necesitas
                    </span>
                    <div className="text-2xl font-bold font-mono-tabular text-[var(--pink-primary)]">
                      {displayMonto(selectedSummary.totalUsd, 'USD', locale)}
                    </div>
                    <div className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                      ≈ {displayMonto(selectedSummary.totalVes, 'VES', locale)}
                    </div>
                  </div>

                  <div className="h-10 w-px bg-[var(--border-divider)] hidden sm:block" />

                  <div className="min-w-[170px]">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)] block">
                      Vs. Saldo Real ({displayMonto(saldoRealDisponibleUsd, 'USD', locale)})
                    </span>
                    {selectedSummary.count === 0 ? (
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Marca al menos 1 pago
                      </span>
                    ) : coversSelection ? (
                      <>
                        <div className="text-sm font-bold text-[var(--income-color)]">
                          Te alcanza perfecto
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                          Te quedarían +{displayMonto(diffBalanceUsd, 'USD', locale)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-bold font-mono-tabular text-[var(--expense-color)]">
                          Faltan {displayMonto(Math.abs(diffBalanceUsd), 'USD', locale)}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                          ≈ {displayMonto(Math.abs(diffBalanceUsd) * activeRate, 'VES', locale)}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllFiltered}
                    disabled={filteredItems.length === 0}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Seleccionar visibles ({filteredItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    disabled={selectedSummary.count === 0}
                    className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Limpiar selección
                  </button>
                  {selectedSummary.count > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowOnlySelected((prev) => !prev)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        showOnlySelected
                          ? 'bg-[var(--text-primary)] text-[var(--surface)] border-[var(--text-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]'
                      }`}
                    >
                      {showOnlySelected
                        ? `Solo elegidos (${selectedSummary.count})`
                        : `Ver solo elegidos (${selectedSummary.count})`}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportSelectedPdf}
                    disabled={selectedSummary.count === 0}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Exportar PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleSelectionMode}
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cerrar</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ===================================================================== */}
      {/* SECCIÓN 3: CALENDARIO COMPLETO O WORKSPACE ASIMÉTRICO 8 / 4           */}
      {/* ===================================================================== */}
      {viewLayout === 'calendar' ? (
        <CashflowCalendarPanel
          todayStr={todayStr}
          saldoRealDisponibleUsd={saldoRealDisponibleUsd}
          activeRate={activeRate}
          locale={locale}
          items={calendarItems}
          pendingIncomes={pendingIncomes}
          onTriggerPayItem={handleTriggerPayItem}
        />
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Izquierda (8 cols): Línea de Tiempo Cronológica o Agrupada por Urgencia */}
          <div className="lg:col-span-8 space-y-4">
            {filteredItems.length === 0 ? (
              <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--income-bg)] text-[var(--income-color)] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  No tienes pagos pendientes en este filtro
                </h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  Todos tus compromisos de cuotas, créditos de apps, suscripciones y gastos pendientes están al día para el criterio seleccionado.
                </p>
                {(horizonFilter !== 'all' ||
                  sourceFilter !== 'all' ||
                  searchQuery ||
                  selectedCalendarDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHorizonFilter('all');
                      setSourceFilter('all');
                      setSearchQuery('');
                      setSelectedCalendarDate(null);
                    }}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    Ver todos los compromisos
                  </button>
                )}
              </div>
            ) : viewLayout === 'chronological' ? (
              <article className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 space-y-3.5">
                <header className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-divider)]">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {selectedCalendarDate
                      ? `Compromisos del ${selectedCalendarDate}`
                      : 'Orden cronológico (más próximo primero)'}
                  </span>
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                    Tasa activa: {formatearTasa(activeRate, locale)} Bs/$
                  </span>
                </header>
                <div className="space-y-2.5">
                  {filteredItems.map((item) => renderPaymentRow(item))}
                </div>
              </article>
            ) : (
              <div className="space-y-4">
                {groupedSections.map((group) => (
                  <article
                    key={group.key}
                    className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 space-y-3.5"
                  >
                    <header className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-divider)]">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {group.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {group.subtitle}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold font-mono-tabular border ${group.badgeClass}`}
                      >
                        {group.items.length} pagos ·{' '}
                        {displayMonto(group.totalUsd, 'USD', locale)}
                      </span>
                    </header>

                    <div className="space-y-2.5">
                      {group.items.map((item) => renderPaymentRow(item))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* Derecha (4 cols): Mini-Calendario Interactivo del Mes */}
          <aside className="lg:col-span-4 space-y-4">
            <article className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 space-y-4">
              <header className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMiniCalMonthOffset((m) => m - 1)}
                    aria-label="Mes anterior"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {miniCalendarData.monthLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMiniCalMonthOffset((m) => m + 1)}
                    aria-label="Mes siguiente"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <span className="text-xs font-semibold text-[var(--pink-primary)]">
                  {miniCalendarData.keyDatesCount}{' '}
                  {miniCalendarData.keyDatesCount === 1
                    ? 'fecha clave'
                    : 'fechas clave'}
                </span>
              </header>

              <div className="grid grid-cols-7 gap-1 text-center">
                {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, idx) => (
                  <span
                    key={`${d}_${idx}`}
                    className="text-[11px] font-semibold text-[var(--text-secondary)] py-1"
                  >
                    {d}
                  </span>
                ))}

                {miniCalendarData.cells.map((cell, idx) => {
                  if (!cell.iso || cell.dayNum === null) {
                    return <span key={`empty_${idx}`} className="h-8" />;
                  }

                  const isDaySelected = selectedCalendarDate === cell.iso;
                  const hasItems = Boolean(cell.info);
                  let dayClass =
                    'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]';

                  if (isDaySelected) {
                    dayClass =
                      'bg-[var(--text-primary)] text-[var(--surface)] font-bold ring-2 ring-[var(--pink-primary)]';
                  } else if (cell.info?.hasUrgent) {
                    dayClass =
                      'bg-[var(--expense-bg)] text-[var(--expense-color)] font-bold hover:opacity-85';
                  } else if (cell.info?.hasSoon) {
                    dayClass =
                      'bg-[var(--pink-primary)] text-white font-bold hover:opacity-90';
                  } else if (hasItems) {
                    dayClass =
                      'bg-[var(--pink-light)] text-[var(--pink-primary)] font-semibold hover:opacity-85';
                  } else if (cell.isToday) {
                    dayClass =
                      'border border-[var(--pink-primary)] text-[var(--text-primary)] font-bold';
                  }

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={!hasItems && !isDaySelected}
                      onClick={() =>
                        setSelectedCalendarDate((prev) =>
                          prev === cell.iso ? null : cell.iso
                        )
                      }
                      title={
                        cell.info
                          ? `${cell.iso}: ${cell.info.count} compromiso(s) · ${displayMonto(
                              cell.info.totalUsd,
                              'USD',
                              locale
                            )}`
                          : cell.iso
                      }
                      className={`h-8 w-8 mx-auto rounded-full text-xs font-mono-tabular flex items-center justify-center transition-colors ${
                        hasItems || isDaySelected
                          ? 'cursor-pointer'
                          : 'cursor-default'
                      } ${dayClass}`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>

              {/* Leyenda compacta */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px] text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--expense-color)]" />
                  <span>Vencido / Hoy</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--pink-primary)]" />
                  <span>Próx. 7d</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--pink-light)] border border-[var(--pink-primary)]/40" />
                  <span>Programado</span>
                </span>
              </div>

              <div className="pt-3.5 border-t border-[var(--border-divider)] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Mostrando {filteredItems.length} compromisos
                  </span>
                  <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {displayMonto(filteredTotalUsd, 'USD', locale)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setViewLayout('calendar')}
                  className="w-full py-2 px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                  <span>Abrir proyección diaria de flujo</span>
                </button>
              </div>
            </article>
          </aside>
        </section>
      )}

      {/* Modal Directo 1: Pagar / Abonar Cuota de Cashea / Compra a Cuotas */}
      {payingInstallmentTarget && (
        <PayInstallmentModal
          isOpen={true}
          onClose={() => setPayingInstallmentTarget(null)}
          purchase={payingInstallmentTarget.purchase}
          installment={payingInstallmentTarget.installment}
          wallets={data.wallets}
          officialRate={officialRate}
          defaultManualRate={defaultManualRate}
          preferManualByDefault={preferManualByDefault}
          rateHistory={data.rateHistory}
          existingTransactions={data.transactions}
          locale={locale}
          onConfirmPay={handleConfirmInstallmentPay}
        />
      )}

      {/* Modal Directo 2: Pagar / Abonar Cuota de Crédito de App (Ubii / Avila) */}
      {payingAppCreditTarget && (
        <PayAppCreditInstallmentModal
          credit={payingAppCreditTarget.credit}
          installment={payingAppCreditTarget.installment}
          data={data}
          activeRate={activeRate}
          walletSummaries={walletSummaries}
          onClose={() => setPayingAppCreditTarget(null)}
          onConfirm={(input) => {
            try {
              onUpdateData((prev) =>
                registrarPagoCuotaCreditoAppEnAppData(prev, input)
              );
              setPayingAppCreditTarget(null);
              showToast('Pago de cuota de app registrado en tu Saldo Real.', 'success');
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : 'Error al pagar cuota.',
                'error'
              );
            }
          }}
        />
      )}

      {/* Modal Directo 3: Registrar Pago de Suscripción */}
      {payingSubscriptionTarget && (
        <PaySubscriptionModal
          isOpen={true}
          onClose={() => setPayingSubscriptionTarget(null)}
          subscription={payingSubscriptionTarget}
          wallets={data.wallets}
          officialRate={officialRate}
          defaultManualRate={defaultManualRate}
          preferManualByDefault={preferManualByDefault}
          locale={locale}
          onConfirmPay={handleConfirmSubscriptionPay}
        />
      )}

      {/* Modal Directo 4: Pagar Tarjeta de Crédito */}
      <PayCreditCardModal
        isOpen={Boolean(payingCreditCardEntry)}
        cardEntry={payingCreditCardEntry}
        wallets={data.wallets || []}
        resumenBilleteras={walletSummaries.billeteras || []}
        categories={data.categories || []}
        activeRate={activeRate}
        locale={locale}
        onClose={() => setPayingCreditCardEntry(null)}
        onConfirmPayment={handleConfirmCreditCardPayment}
      />
    </div>
  );
};
