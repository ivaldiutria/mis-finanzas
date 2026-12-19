import {
  AppDataSchema,
  CurrencyCode,
  ExchangeRateSource,
  Subscription,
  SubscriptionFrequency,
  SubscriptionPartialPayment,
  SubscriptionPaymentRecord,
  SubscriptionStatus,
  Transaction,
} from '../types/finance';
import {
  calcularEquivalenteUsd,
  obtenerFechaLocalIso,
  obtenerIdCategoriaComisionBancaria,
} from './calculations';

/**
 * ============================================================================
 * CONTROLADOR DEL GESTOR DE SUSCRIPCIONES (PROYECCIÓN Y CICLOS AUTOMÁTICOS)
 * ============================================================================
 *
 * ARQUITECTURA DE SALDOS (REAL VS. PROYECTADO):
 * 1. Suscripciones Activas (`status === 'active'`):
 *    - NUNCA restan del Saldo Real (`dineroDisponibleEstimadoUsd`) mientras no se
 *      confirme su pago.
 *    - Restan automáticamente su equivalente en USD del `Saldo Proyectado` del mes
 *      en curso a través de `esSuscripcionPendienteEnMes()` en `calculations.ts`.
 * 2. Suscripciones Pausadas (`status === 'paused'`):
 *    - No restan ni del Saldo Real ni del Saldo Proyectado.
 * 3. Confirmación de Pago (`registrarPagoSuscripcionEnAppData`):
 *    - Genera un egreso estándar `'completed'` en `data.transactions` asociado a la
 *      billetera seleccionada (aplicando la tasa oficial BCV o tasa manual si se
 *      ejecuta en Bolívares). Esto descuenta inmediatamente del Saldo Real.
 *    - Avanza automáticamente `nextBillingDate` al siguiente ciclo (+1 mes para
 *      mensuales, +1 año para anuales) y actualiza `lastPaidDate`, liberando la
 *      reserva pendiente del mes en curso para evitar doble descuento.
 */

export interface CreateSubscriptionInput {
  name: string;
  categoryId: string;
  amount: number;
  currency: CurrencyCode;
  exchangeRate?: number | null;
  frequency: SubscriptionFrequency;
  nextBillingDate: string; // YYYY-MM-DD
  alertDaysBefore: number;
  status: SubscriptionStatus;
  defaultWalletId?: string;
  notes?: string;
}

export interface PaySubscriptionInput {
  paidDate: string; // YYYY-MM-DD
  walletId: string;
  currency: CurrencyCode; // Moneda en que se ejecuta el pago ('USD' | 'VES')
  amountNominal: number; // Monto pagado en esa moneda
  exchangeRate: number | null; // Tasa Bs/USD si se paga en VES
  exchangeRateSource: ExchangeRateSource;
  isPartialPayment?: boolean; // Si true, registra un abono al ciclo actual sin avanzar el próximo corte (salvo que cubra 100%)
  alreadyPaidExternally?: boolean; // Si true, actualiza la suscripción sin descontar de billeteras ni crear transacción
  notes?: string;
  paymentMethod?: string;
  isInterbankTransfer?: boolean;
  interbankFeeType?: 'pago_movil' | 'transferencia';
  interbankFeeAmount?: number;
}

export interface UpdateSubscriptionPartialInput {
  date: string; // YYYY-MM-DD
  walletId: string;
  currency: CurrencyCode;
  amountNominal: number;
  exchangeRate: number | null;
  exchangeRateSource: ExchangeRateSource;
  alreadyPaidExternally?: boolean;
  notes?: string;
}

export type SubscriptionAlertState =
  | 'overdue'
  | 'due_today'
  | 'within_alert_window'
  | 'upcoming'
  | 'paused';

export interface SubscriptionCycleBalanceState {
  totalInSubCurrency: number;
  paidInSubCurrency: number;
  remainingInSubCurrency: number;
  totalUsd: number;
  paidUsd: number;
  remainingUsd: number;
  progressPct: number;
  partialPayments: SubscriptionPartialPayment[];
  hasPartialPayments: boolean;
}

export interface EnrichedSubscriptionItem {
  subscription: Subscription;
  effectiveAmountUsd: number;
  effectiveAmountVes: number | null;
  paidInSubCurrency: number;
  remainingInSubCurrency: number;
  remainingUsd: number;
  remainingVes: number | null;
  progressPct: number;
  hasPartialPayments: boolean;
  partialPayments: SubscriptionPartialPayment[];
  daysUntilBilling: number;
  alertState: SubscriptionAlertState;
  isWithinAlertWindow: boolean;
  isPendingThisMonth: boolean;
}

/**
 * Avanza una fecha YYYY-MM-DD exactamente al siguiente ciclo según la frecuencia
 * ('monthly' -> +1 mes calendario, 'annual' -> +1 año calendario), ajustando
 * de forma segura los fines de mes (ej. 31 de enero -> 28/29 de febrero).
 */
export function avanzarFechaSiguienteCiclo(
  fechaStr: string,
  frequency: SubscriptionFrequency
): string {
  const parts = fechaStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const fallback = new Date();
    if (frequency === 'annual') {
      fallback.setFullYear(fallback.getFullYear() + 1);
    } else {
      fallback.setMonth(fallback.getMonth() + 1);
    }
    return obtenerFechaLocalIso(fallback);
  }

  const [year, month, day] = parts;
  const targetYear = frequency === 'annual' ? year + 1 : year;
  const targetMonthIndex = frequency === 'annual' ? month - 1 : month; // 0-indexed + 1 mes si monthly

  // Calcular año y mes normalizados
  const normalizedDate = new Date(targetYear, targetMonthIndex, 1);
  const finalYear = normalizedDate.getFullYear();
  const finalMonth = normalizedDate.getMonth(); // 0..11

  // Último día válido del mes destino (protege 31 -> 28/29/30)
  const maxDayInTargetMonth = new Date(finalYear, finalMonth + 1, 0).getDate();
  const finalDay = Math.min(day, maxDayInTargetMonth);

  const yStr = String(finalYear);
  const mStr = String(finalMonth + 1).padStart(2, '0');
  const dStr = String(finalDay).padStart(2, '0');
  return `${yStr}-${mStr}-${dStr}`;
}

/**
 * Calcula el equivalente en USD de una suscripción respetando el entorno multimoneda.
 * Si la suscripción está fijada en Bolívares (VES), utiliza la tasa oficial BCV vigente
 * (o la tasa guardada en la suscripción como respaldo) para proyectar su impacto real en USD.
 */
export function calcularMontoSuscripcionUsd(
  sub: Subscription,
  officialRate?: number | null,
  fallbackRate?: number | null
): number {
  if (!Number.isFinite(sub.amount) || sub.amount <= 0) return 0;
  if (sub.currency === 'USD' || sub.currency === 'USDT') {
    return Number(sub.amount.toFixed(6));
  }
  const activeRate =
    officialRate && officialRate > 0
      ? officialRate
      : sub.exchangeRate && sub.exchangeRate > 0
        ? sub.exchangeRate
        : fallbackRate && fallbackRate > 0
          ? fallbackRate
          : null;

  if (activeRate && activeRate > 0) {
    return calcularEquivalenteUsd(sub.amount, 'VES', activeRate);
  }
  return Number.isFinite(sub.amountUsd) && sub.amountUsd > 0 ? sub.amountUsd : 0;
}

/**
 * Devuelve el estado de abonos parciales y saldo restante del ciclo actual
 * de una suscripción (similar a cuotas de Cashea / Créditos de Apps).
 */
export function obtenerEstadoAbonosSuscripcion(
  sub: Subscription,
  officialRate?: number | null,
  fallbackRate?: number | null
): SubscriptionCycleBalanceState {
  const totalInSubCurrency = Math.max(0, Number((sub.amount || 0).toFixed(2)));
  const totalUsd = calcularMontoSuscripcionUsd(sub, officialRate, fallbackRate);
  const partialPayments = sub.cyclePartialPayments ?? [];

  const rawPaidInSubCurrency =
    partialPayments.length > 0
      ? partialPayments.reduce(
          (acc, p) => acc + (Number(p.amountInSubCurrency) || 0),
          0
        )
      : typeof sub.cyclePaidAmount === 'number' && sub.cyclePaidAmount > 0
        ? sub.cyclePaidAmount
        : 0;

  const paidInSubCurrency = Number(
    Math.min(totalInSubCurrency, Math.max(0, rawPaidInSubCurrency)).toFixed(2)
  );
  const remainingInSubCurrency = Number(
    Math.max(0, totalInSubCurrency - paidInSubCurrency).toFixed(2)
  );

  const rawPaidUsd =
    partialPayments.length > 0
      ? partialPayments.reduce((acc, p) => acc + (Number(p.amountUsd) || 0), 0)
      : typeof sub.cyclePaidAmountUsd === 'number' && sub.cyclePaidAmountUsd > 0
        ? sub.cyclePaidAmountUsd
        : 0;

  let paidUsd: number;
  let remainingUsd: number;

  if (sub.currency === 'USD' || sub.currency === 'USDT') {
    paidUsd = paidInSubCurrency;
    remainingUsd = remainingInSubCurrency;
  } else {
    const activeRate =
      officialRate && officialRate > 0
        ? officialRate
        : sub.exchangeRate && sub.exchangeRate > 0
          ? sub.exchangeRate
          : fallbackRate && fallbackRate > 0
            ? fallbackRate
            : null;
    paidUsd = Number(Math.min(totalUsd, Math.max(0, rawPaidUsd)).toFixed(2));
    remainingUsd =
      activeRate && activeRate > 0
        ? calcularEquivalenteUsd(remainingInSubCurrency, 'VES', activeRate)
        : Number(Math.max(0, totalUsd - paidUsd).toFixed(2));
  }

  const progressPct =
    totalInSubCurrency > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((paidInSubCurrency / totalInSubCurrency) * 100))
        )
      : 0;

  return {
    totalInSubCurrency,
    paidInSubCurrency,
    remainingInSubCurrency,
    totalUsd,
    paidUsd,
    remainingUsd,
    progressPct,
    partialPayments,
    hasPartialPayments: partialPayments.length > 0 || paidInSubCurrency > 0,
  };
}

/**
 * Determina si una suscripción activa debe restar del Saldo Proyectado en el mes consultado (`monthKey`).
 *
 * Regla de negocio:
 * - Solo las suscripciones con `status === 'active'` restan del Saldo Proyectado.
 * - NUNCA restan del Saldo Real (`dineroDisponibleEstimadoUsd`).
 * - Si la suscripción ya fue pagada durante `monthKey` (`lastPaidDate` pertenece a `monthKey`)
 *   y su `nextBillingDate` ya avanzó a un mes posterior (`> monthKey`), NO vuelve a restar
 *   en `monthKey` porque el egreso real ya fue descontado de la billetera al confirmar el pago.
 * - Para suscripciones mensuales activas no pagadas en el mes en curso, o suscripciones cuya
 *   `nextBillingDate` cae en o antes de `monthKey`, su monto se descuenta del Saldo Proyectado.
 */
export function esSuscripcionPendienteEnMes(
  sub: Subscription,
  monthKey: string
): boolean {
  if (sub.status !== 'active') return false;

  const billingMonth = (sub.nextBillingDate || '').slice(0, 7);
  const paidThisMonth =
    Boolean(sub.lastPaidDate) && sub.lastPaidDate!.slice(0, 7) === monthKey;

  // Si su fecha de próximo cobro es en este mes o está vencida de un mes anterior
  if (billingMonth && billingMonth <= monthKey) {
    return true;
  }

  // Si es mensual, está activa y aún no se ha pagado en el mes en curso,
  // reserva su cupo en el Saldo Proyectado del mes actual
  if (sub.frequency === 'monthly' && !paidThisMonth) {
    return true;
  }

  return false;
}

/**
 * Calcula los días restantes hasta `nextBillingDate` y determina si la tarjeta debe
 * resaltarse en color por estar dentro de la ventana de `alertDaysBefore` (Días de Aviso).
 */
export function calcularEstadoAlertaSuscripcion(
  sub: Subscription,
  referenceDate?: Date
): {
  daysUntilBilling: number;
  alertState: SubscriptionAlertState;
  isWithinAlertWindow: boolean;
} {
  const now = referenceDate ? new Date(referenceDate) : new Date();
  const todayIso = obtenerFechaLocalIso(now);
  const [ty, tm, td] = todayIso.split('-').map((v) => Number(v));
  const todayMidnight = Date.UTC(ty || 2026, (tm || 1) - 1, td || 1);

  const [y, m, d] = (sub.nextBillingDate || '')
    .split('-')
    .map((v) => Number(v));
  const dueMidnight =
    y && m && d ? Date.UTC(y, m - 1, d) : todayMidnight;

  const diffMs = dueMidnight - todayMidnight;
  const daysUntilBilling = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const alertDays = Math.max(0, Number(sub.alertDaysBefore) || 0);

  if (sub.status === 'paused') {
    return {
      daysUntilBilling,
      alertState: 'paused',
      isWithinAlertWindow: false,
    };
  }

  if (daysUntilBilling < 0) {
    return {
      daysUntilBilling,
      alertState: 'overdue',
      isWithinAlertWindow: true,
    };
  }

  if (daysUntilBilling === 0) {
    return {
      daysUntilBilling: 0,
      alertState: 'due_today',
      isWithinAlertWindow: true,
    };
  }

  if (daysUntilBilling <= alertDays) {
    return {
      daysUntilBilling,
      alertState: 'within_alert_window',
      isWithinAlertWindow: true,
    };
  }

  return {
    daysUntilBilling,
    alertState: 'upcoming',
    isWithinAlertWindow: false,
  };
}

/**
 * Crea una nueva entidad `Subscription` normalizada.
 */
export function crearSuscripcion(
  input: CreateSubscriptionInput,
  officialRate?: number | null
): Subscription {
  const cleanAmount = Math.max(0.01, Number(input.amount.toFixed(2)));
  const effectiveRate =
    input.currency === 'VES'
      ? input.exchangeRate && input.exchangeRate > 0
        ? input.exchangeRate
        : officialRate && officialRate > 0
          ? officialRate
          : 1
      : null;

  const amountUsd =
    input.currency === 'USD' || input.currency === 'USDT'
      ? cleanAmount
      : calcularEquivalenteUsd(cleanAmount, 'VES', effectiveRate);

  return {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    categoryId: input.categoryId || 'cat_exp_subscriptions',
    amount: cleanAmount,
    currency: input.currency,
    exchangeRate: effectiveRate,
    amountUsd,
    frequency: input.frequency,
    nextBillingDate: input.nextBillingDate,
    alertDaysBefore: Math.max(0, Math.min(60, Math.round(input.alertDaysBefore))),
    status: input.status,
    defaultWalletId: input.defaultWalletId || undefined,
    lastPaidDate: null,
    paymentHistory: [],
    cyclePartialPayments: [],
    cyclePaidAmount: 0,
    cyclePaidAmountUsd: 0,
    notes: input.notes?.trim() || '',
    createdAt: new Date().toISOString(),
  };
}

/**
 * Actualiza los datos de una suscripción existente dentro de `AppDataSchema`.
 */
export function actualizarSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  changes: Partial<CreateSubscriptionInput>,
  officialRate?: number | null
): AppDataSchema {
  const updated = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;

    const nextCurrency = changes.currency ?? sub.currency;
    const nextAmount =
      changes.amount !== undefined
        ? Math.max(0.01, Number(changes.amount.toFixed(2)))
        : sub.amount;
    const nextRate =
      nextCurrency === 'VES'
        ? changes.exchangeRate !== undefined
          ? changes.exchangeRate
          : sub.exchangeRate || officialRate || 1
        : null;
    const nextAmountUsd =
      nextCurrency === 'USD' || nextCurrency === 'USDT'
        ? nextAmount
        : calcularEquivalenteUsd(nextAmount, 'VES', nextRate);

    return {
      ...sub,
      name: changes.name !== undefined ? changes.name.trim() : sub.name,
      categoryId: changes.categoryId ?? sub.categoryId,
      amount: nextAmount,
      currency: nextCurrency,
      exchangeRate: nextRate,
      amountUsd: nextAmountUsd,
      frequency: changes.frequency ?? sub.frequency,
      nextBillingDate: changes.nextBillingDate ?? sub.nextBillingDate,
      alertDaysBefore:
        changes.alertDaysBefore !== undefined
          ? Math.max(0, Math.min(60, Math.round(changes.alertDaysBefore)))
          : sub.alertDaysBefore,
      status: changes.status ?? sub.status,
      defaultWalletId:
        changes.defaultWalletId !== undefined
          ? changes.defaultWalletId
          : sub.defaultWalletId,
      notes: changes.notes !== undefined ? changes.notes.trim() : sub.notes,
    };
  });

  return {
    ...data,
    subscriptions: updated,
  };
}

/**
 * Alterna el estado de una suscripción entre 'active' (resta al Saldo Proyectado)
 * y 'paused' (pausada, no resta al Saldo Proyectado).
 */
export function alternarEstadoSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string
): AppDataSchema {
  return {
    ...data,
    subscriptions: (data.subscriptions || []).map((sub) =>
      sub.id === subId
        ? { ...sub, status: sub.status === 'active' ? 'paused' : 'active' }
        : sub
    ),
  };
}

/**
 * Elimina una suscripción de `AppDataSchema` (conservando en el historial los pagos reales ya ejecutados).
 */
export function eliminarSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string
): AppDataSchema {
  return {
    ...data,
    subscriptions: (data.subscriptions || []).filter((s) => s.id !== subId),
  };
}

/**
 * Resuelve el cierre de uno o más ciclos cuando los abonos acumulados cubren
 * el monto de la suscripción y guarda cualquier excedente como saldo a favor
 * (`isCarryOverCredit: true`) para el siguiente corte.
 */
function resolverCierreConExcedenteSuscripcion(params: {
  sub: Subscription;
  partialsForCycle: SubscriptionPartialPayment[];
  forceCompleteCycle: boolean;
  paidDate: string;
  walletId: string;
  paymentCurrency: CurrencyCode;
  cleanNominal: number;
  paidAmountUsd: number;
  appliedRateForRecord: number | null;
  fallbackRate: number;
  linkedTransactionId: string;
  alreadyPaidExternally: boolean;
  notes?: string;
}): Subscription {
  const {
    sub,
    partialsForCycle,
    forceCompleteCycle,
    paidDate,
    walletId,
    paymentCurrency,
    cleanNominal,
    paidAmountUsd,
    appliedRateForRecord,
    fallbackRate,
    linkedTransactionId,
    alreadyPaidExternally,
    notes,
  } = params;

  const totalCoveredInSub = Number(
    partialsForCycle
      .reduce((acc, p) => acc + (Number(p.amountInSubCurrency) || 0), 0)
      .toFixed(2)
  );
  const totalCoveredUsd = Number(
    partialsForCycle
      .reduce((acc, p) => acc + (Number(p.amountUsd) || 0), 0)
      .toFixed(2)
  );

  const coversAtLeastOneCycle = totalCoveredInSub >= sub.amount - 0.01;
  const completesCycle = forceCompleteCycle || coversAtLeastOneCycle;

  if (!completesCycle) {
    return {
      ...sub,
      defaultWalletId: alreadyPaidExternally
        ? sub.defaultWalletId
        : walletId || sub.defaultWalletId,
      cyclePartialPayments: partialsForCycle,
      cyclePaidAmount: Number(
        Math.min(sub.amount, Math.max(0, totalCoveredInSub)).toFixed(2)
      ),
      cyclePaidAmountUsd: totalCoveredUsd,
    };
  }

  // Si cubrió el ciclo (con o sin excedente), cerramos cada ciclo cubierto y guardamos el excedente
  let remainingCarry = coversAtLeastOneCycle ? totalCoveredInSub : 0;
  let curBillingDate = sub.nextBillingDate;
  const newHistoryRecords: SubscriptionPaymentRecord[] = [];
  let iterations = 0;

  if (!coversAtLeastOneCycle && forceCompleteCycle) {
    // Pago marcado explícitamente como "ciclo completo" aunque por diferencia cambiaria sea levemente menor
    const nextBilling = avanzarFechaSiguienteCiclo(curBillingDate, sub.frequency);
    newHistoryRecords.push({
      id: `subpay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      paidDate,
      previousBillingDate: curBillingDate,
      nextBillingDateAfterPay: nextBilling,
      walletId: alreadyPaidExternally ? '' : walletId,
      amount: cleanNominal,
      currency: paymentCurrency,
      exchangeRate: appliedRateForRecord,
      amountUsd: paidAmountUsd,
      linkedTransactionId: alreadyPaidExternally ? '' : linkedTransactionId,
      alreadyPaidExternally,
      notes: notes?.trim() || undefined,
    });
    curBillingDate = nextBilling;
    remainingCarry = 0;
  } else {
    while (remainingCarry >= sub.amount - 0.01 && iterations < 120) {
      iterations += 1;
      const nextBilling = avanzarFechaSiguienteCiclo(
        curBillingDate,
        sub.frequency
      );
      const isSingleExactPayment =
        iterations === 1 &&
        partialsForCycle.length === 1 &&
        remainingCarry <= sub.amount + 0.01;

      const cycleAmount = isSingleExactPayment ? cleanNominal : sub.amount;
      const cycleCurrency = isSingleExactPayment
        ? paymentCurrency
        : sub.currency;
      const cycleRate =
        cycleCurrency === 'VES'
          ? appliedRateForRecord || sub.exchangeRate || fallbackRate
          : null;
      const cycleUsd = isSingleExactPayment
        ? paidAmountUsd
        : sub.currency === 'VES'
          ? calcularEquivalenteUsd(sub.amount, 'VES', cycleRate || fallbackRate)
          : sub.amount;

      newHistoryRecords.unshift({
        id: `subpay_${Date.now()}_${iterations}_${Math.random().toString(36).slice(2, 5)}`,
        paidDate,
        previousBillingDate: curBillingDate,
        nextBillingDateAfterPay: nextBilling,
        walletId: alreadyPaidExternally ? '' : walletId,
        amount: cycleAmount,
        currency: cycleCurrency,
        exchangeRate: cycleRate,
        amountUsd: Number(cycleUsd.toFixed(2)),
        linkedTransactionId:
          iterations === 1 && !alreadyPaidExternally ? linkedTransactionId : '',
        alreadyPaidExternally,
        notes:
          iterations === 1
            ? notes?.trim() || undefined
            : `Ciclo cubierto con saldo excedente (${sub.name})`,
      });

      curBillingDate = nextBilling;
      remainingCarry = Number(Math.max(0, remainingCarry - sub.amount).toFixed(2));
    }
  }

  let nextCyclePartials: SubscriptionPartialPayment[] = [];
  let nextCyclePaidAmount = 0;
  let nextCyclePaidAmountUsd = 0;

  if (remainingCarry > 0.01) {
    const rateForCarry =
      sub.currency === 'VES'
        ? appliedRateForRecord || sub.exchangeRate || fallbackRate
        : null;
    const carryUsd =
      sub.currency === 'USD' || sub.currency === 'USDT'
        ? remainingCarry
        : calcularEquivalenteUsd(remainingCarry, 'VES', rateForCarry);

    const carryPartial: SubscriptionPartialPayment = {
      id: `subsaldo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: paidDate,
      walletId: alreadyPaidExternally ? '' : walletId,
      amountInSubCurrency: remainingCarry,
      amountUsd: Number(carryUsd.toFixed(2)),
      paymentCurrency: sub.currency,
      paymentAmountNominal: remainingCarry,
      exchangeRate: rateForCarry,
      linkedTransactionId: '',
      alreadyPaidExternally: true,
      isCarryOverCredit: true,
      notes: `Saldo a favor guardado del corte ${sub.nextBillingDate}`,
    };

    nextCyclePartials = [carryPartial];
    nextCyclePaidAmount = remainingCarry;
    nextCyclePaidAmountUsd = Number(carryUsd.toFixed(2));
  }

  return {
    ...sub,
    nextBillingDate: curBillingDate,
    lastPaidDate: paidDate,
    defaultWalletId: alreadyPaidExternally
      ? sub.defaultWalletId
      : walletId || sub.defaultWalletId,
    cyclePartialPayments: nextCyclePartials,
    cyclePaidAmount: nextCyclePaidAmount,
    cyclePaidAmountUsd: nextCyclePaidAmountUsd,
    paymentHistory: [...newHistoryRecords, ...(sub.paymentHistory || [])],
  };
}

/**
 * CONFIRMACIÓN DE PAGO O ABONO PARCIAL DE SUSCRIPCIÓN:
 * 1. Si `!payment.alreadyPaidExternally`, genera un egreso estándar (`status: 'completed'`)
 *    en la Wallet seleccionada, afectando el Saldo Real. Si `alreadyPaidExternally === true`,
 *    actualiza la suscripción sin tocar billeteras (ideal si ya registró el gasto manualmente).
 * 2. Si aún queda saldo pendiente (> 0.01), acumula el abono en `cyclePartialPayments`.
 * 3. Si completa o supera el monto del ciclo, avanza `nextBillingDate` al siguiente ciclo
 *    y guarda cualquier excedente como saldo a favor para el próximo cobro.
 */
export function registrarPagoSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  payment: PaySubscriptionInput,
  officialRate?: number | null
): AppDataSchema {
  const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
  if (!targetSub) return data;

  const isExternal = Boolean(payment.alreadyPaidExternally);
  const isVes = payment.currency === 'VES';
  const fallbackRate =
    officialRate && officialRate > 0
      ? officialRate
      : data.settings?.defaultExchangeRate && data.settings.defaultExchangeRate > 0
        ? data.settings.defaultExchangeRate
        : targetSub.exchangeRate || 1;

  const appliedRate = isVes
    ? payment.exchangeRate && payment.exchangeRate > 0
      ? payment.exchangeRate
      : fallbackRate
    : null;

  const cleanNominal = Math.max(0.01, Number(payment.amountNominal.toFixed(2)));
  const paidAmountUsd = isVes
    ? calcularEquivalenteUsd(cleanNominal, 'VES', appliedRate)
    : cleanNominal;

  const rateForSub =
    payment.exchangeRate && payment.exchangeRate > 0
      ? payment.exchangeRate
      : fallbackRate;

  // Cuánto representa este pago en la moneda base de la suscripción
  const creditedInSubCurrency = (() => {
    if (targetSub.currency === 'USD' || targetSub.currency === 'USDT') {
      return Number(paidAmountUsd.toFixed(2));
    }
    if (payment.currency === 'VES') {
      return cleanNominal;
    }
    return Number((cleanNominal * rateForSub).toFixed(2));
  })();

  const cycleState = obtenerEstadoAbonosSuscripcion(
    targetSub,
    officialRate,
    fallbackRate
  );
  const completesCycle =
    !payment.isPartialPayment ||
    creditedInSubCurrency >= cycleState.remainingInSubCurrency - 0.01;

  const newTransactionId = isExternal
    ? ''
    : `txn_sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nextCycleDate = avanzarFechaSiguienteCiclo(
    targetSub.nextBillingDate,
    targetSub.frequency
  );

  const newTransactionsList: Transaction[] = [];

  if (!isExternal) {
    const hasBankFee = Boolean(
      payment.isInterbankTransfer &&
        payment.interbankFeeAmount !== undefined &&
        payment.interbankFeeAmount > 0
    );
    const cleanFeeNominal = hasBankFee
      ? Number((payment.interbankFeeAmount || 0).toFixed(2))
      : 0;
    const feeTransactionId = hasBankFee
      ? `txn_sub_fee_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      : undefined;

    const descriptionText = completesCycle
      ? cycleState.hasPartialPayments
        ? `Liquidación suscripción: ${targetSub.name} (Corte ${targetSub.nextBillingDate})`
        : `Suscripción: ${targetSub.name} (Corte ${targetSub.nextBillingDate})`
      : `Abono suscripción: ${targetSub.name} (Corte ${targetSub.nextBillingDate})`;

    const defaultNoteText = completesCycle
      ? `Pago confirmado de suscripción ${targetSub.frequency === 'annual' ? 'anual' : 'mensual'}. Próximo cobro: ${nextCycleDate}.`
      : `Abono parcial al ciclo ${targetSub.nextBillingDate} de ${targetSub.name}.`;

    const expenseTransaction: Transaction = {
      id: newTransactionId,
      date: payment.paidDate,
      type: 'expense',
      status: 'completed',
      walletId: payment.walletId,
      description: descriptionText,
      categoryId: targetSub.categoryId || 'cat_exp_subscriptions',
      amount: cleanNominal,
      currency: payment.currency,
      exchangeRate: isVes ? appliedRate : null,
      amountUsd: paidAmountUsd,
      exchangeRateSource: isVes ? payment.exchangeRateSource : 'none',
      expenseType: 'fixed',
      isRecurring: true,
      paymentMethod: payment.paymentMethod || undefined,
      isInterbankTransfer: hasBankFee ? true : undefined,
      interbankFeeType: hasBankFee ? payment.interbankFeeType : undefined,
      interbankFeeAmount: hasBankFee ? cleanFeeNominal : undefined,
      interbankFeeTxnId: feeTransactionId,
      notes: payment.notes?.trim() || defaultNoteText,
      createdAt: new Date().toISOString(),
      processedAt: new Date().toISOString(),
    };

    newTransactionsList.push(expenseTransaction);

    if (hasBankFee && feeTransactionId && cleanFeeNominal > 0) {
      const feeCategoryId = obtenerIdCategoriaComisionBancaria(
        data.categories || []
      );
      const feeAmountUsd = isVes
        ? calcularEquivalenteUsd(cleanFeeNominal, 'VES', appliedRate)
        : cleanFeeNominal;
      const feeLabel =
        payment.interbankFeeType === 'transferencia'
          ? 'Transferencia'
          : 'Pago Móvil';

      const feeTransaction: Transaction = {
        id: feeTransactionId,
        date: payment.paidDate,
        type: 'expense',
        status: 'completed',
        walletId: payment.walletId,
        description: `Comisión bancaria (${feeLabel}) - Suscripción: ${targetSub.name}`,
        categoryId: feeCategoryId,
        amount: cleanFeeNominal,
        currency: payment.currency,
        exchangeRate: isVes ? appliedRate : null,
        amountUsd: feeAmountUsd,
        exchangeRateSource: isVes ? payment.exchangeRateSource : 'none',
        expenseType: 'fixed',
        paymentMethod: payment.paymentMethod || feeLabel,
        parentTransactionId: newTransactionId,
        notes: `Comisión generada automáticamente al ${completesCycle ? 'pagar' : 'abonar'} suscripción (${targetSub.name})`,
        createdAt: new Date().toISOString(),
        processedAt: new Date().toISOString(),
      };
      newTransactionsList.unshift(feeTransaction);
    }
  }

  const appliedRateForRecord = isVes
    ? appliedRate
    : targetSub.currency === 'VES'
      ? rateForSub
      : null;

  const newPartialEntry: SubscriptionPartialPayment = {
    id: `subabono_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: payment.paidDate,
    walletId: isExternal ? '' : payment.walletId,
    amountInSubCurrency: creditedInSubCurrency,
    amountUsd: Number(paidAmountUsd.toFixed(2)),
    paymentCurrency: payment.currency,
    paymentAmountNominal: cleanNominal,
    exchangeRate: appliedRateForRecord,
    linkedTransactionId: newTransactionId,
    alreadyPaidExternally: isExternal || undefined,
    notes: payment.notes?.trim() || undefined,
  };

  const updatedSubscriptions = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;

    const partialsForCycle = [...(sub.cyclePartialPayments || []), newPartialEntry];
    return resolverCierreConExcedenteSuscripcion({
      sub,
      partialsForCycle,
      forceCompleteCycle: !payment.isPartialPayment,
      paidDate: payment.paidDate,
      walletId: payment.walletId,
      paymentCurrency: payment.currency,
      cleanNominal,
      paidAmountUsd,
      appliedRateForRecord,
      fallbackRate,
      linkedTransactionId: newTransactionId,
      alreadyPaidExternally: isExternal,
      notes: payment.notes,
    });
  });

  return {
    ...data,
    subscriptions: updatedSubscriptions,
    transactions:
      newTransactionsList.length > 0
        ? [...newTransactionsList, ...data.transactions]
        : data.transactions,
  };
}

/**
 * Edita un abono parcial existente del ciclo actual de una suscripción,
 * actualizando también su egreso vinculado en `data.transactions` (o su estado externo),
 * recalculando el saldo pendiente y guardando excedentes si supera el ciclo.
 */
export function editarAbonoSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  partialId: string,
  changes: UpdateSubscriptionPartialInput,
  officialRate?: number | null
): AppDataSchema {
  const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
  if (!targetSub) return data;

  const currentPartials = targetSub.cyclePartialPayments || [];
  const targetPartial = currentPartials.find((p) => p.id === partialId);
  if (!targetPartial) return data;

  const wasExternal =
    Boolean(targetPartial.alreadyPaidExternally) ||
    !targetPartial.linkedTransactionId;
  const willBeExternal =
    changes.alreadyPaidExternally !== undefined
      ? Boolean(changes.alreadyPaidExternally)
      : wasExternal;

  const isVes = changes.currency === 'VES';
  const fallbackRate =
    officialRate && officialRate > 0
      ? officialRate
      : data.settings?.defaultExchangeRate && data.settings.defaultExchangeRate > 0
        ? data.settings.defaultExchangeRate
        : targetSub.exchangeRate || 1;

  const appliedRate = isVes
    ? changes.exchangeRate && changes.exchangeRate > 0
      ? changes.exchangeRate
      : fallbackRate
    : null;

  const cleanNominal = Math.max(0.01, Number(changes.amountNominal.toFixed(2)));
  const paidAmountUsd = isVes
    ? calcularEquivalenteUsd(cleanNominal, 'VES', appliedRate)
    : cleanNominal;

  const rateForSub =
    changes.exchangeRate && changes.exchangeRate > 0
      ? changes.exchangeRate
      : fallbackRate;

  const creditedInSubCurrency = (() => {
    if (targetSub.currency === 'USD' || targetSub.currency === 'USDT') {
      return Number(paidAmountUsd.toFixed(2));
    }
    if (changes.currency === 'VES') {
      return cleanNominal;
    }
    return Number((cleanNominal * rateForSub).toFixed(2));
  })();

  const appliedRateForRecord = isVes
    ? appliedRate
    : targetSub.currency === 'VES'
      ? rateForSub
      : null;

  let nextLinkedTxnId = targetPartial.linkedTransactionId;
  let updatedTransactions = [...(data.transactions || [])];

  if (!wasExternal && willBeExternal) {
    // Eliminamos el movimiento de billetera porque el usuario marcó "Lo pagué antes"
    const oldId = targetPartial.linkedTransactionId;
    updatedTransactions = updatedTransactions.filter(
      (t) => t.id !== oldId && t.parentTransactionId !== oldId
    );
    nextLinkedTxnId = '';
  } else if (!wasExternal && !willBeExternal) {
    updatedTransactions = updatedTransactions.map((t) => {
      if (t.id === targetPartial.linkedTransactionId) {
        return {
          ...t,
          date: changes.date,
          walletId: changes.walletId,
          amount: cleanNominal,
          currency: changes.currency,
          exchangeRate: isVes ? appliedRate : null,
          amountUsd: paidAmountUsd,
          exchangeRateSource: isVes ? changes.exchangeRateSource : ('none' as const),
          notes: changes.notes?.trim() || t.notes,
        };
      }
      if (t.parentTransactionId === targetPartial.linkedTransactionId) {
        return {
          ...t,
          date: changes.date,
          walletId: changes.walletId,
        };
      }
      return t;
    });
  } else if (wasExternal && !willBeExternal) {
    nextLinkedTxnId = `txn_sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newTxn: Transaction = {
      id: nextLinkedTxnId,
      date: changes.date,
      type: 'expense',
      status: 'completed',
      walletId: changes.walletId,
      description: `Abono suscripción: ${targetSub.name} (Corte ${targetSub.nextBillingDate})`,
      categoryId: targetSub.categoryId || 'cat_exp_subscriptions',
      amount: cleanNominal,
      currency: changes.currency,
      exchangeRate: isVes ? appliedRate : null,
      amountUsd: paidAmountUsd,
      exchangeRateSource: isVes ? changes.exchangeRateSource : 'none',
      expenseType: 'fixed',
      isRecurring: true,
      notes:
        changes.notes?.trim() ||
        `Abono parcial al ciclo ${targetSub.nextBillingDate} de ${targetSub.name}.`,
      createdAt: new Date().toISOString(),
      processedAt: new Date().toISOString(),
    };
    updatedTransactions = [newTxn, ...updatedTransactions];
  } else {
    nextLinkedTxnId = '';
  }

  const updatedPartial: SubscriptionPartialPayment = {
    ...targetPartial,
    date: changes.date,
    walletId: willBeExternal ? '' : changes.walletId,
    amountInSubCurrency: creditedInSubCurrency,
    amountUsd: Number(paidAmountUsd.toFixed(2)),
    paymentCurrency: changes.currency,
    paymentAmountNominal: cleanNominal,
    exchangeRate: appliedRateForRecord,
    linkedTransactionId: nextLinkedTxnId,
    alreadyPaidExternally: willBeExternal || undefined,
    isCarryOverCredit: willBeExternal ? targetPartial.isCarryOverCredit : false,
    notes: changes.notes?.trim() || undefined,
  };

  const nextPartials = currentPartials.map((p) =>
    p.id === partialId ? updatedPartial : p
  );

  const updatedSubscriptions = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;
    return resolverCierreConExcedenteSuscripcion({
      sub,
      partialsForCycle: nextPartials,
      forceCompleteCycle: false,
      paidDate: changes.date,
      walletId: changes.walletId,
      paymentCurrency: changes.currency,
      cleanNominal,
      paidAmountUsd,
      appliedRateForRecord,
      fallbackRate,
      linkedTransactionId: nextLinkedTxnId,
      alreadyPaidExternally: willBeExternal,
      notes: changes.notes,
    });
  });

  return {
    ...data,
    subscriptions: updatedSubscriptions,
    transactions: updatedTransactions,
  };
}

/**
 * Elimina un abono parcial o saldo a favor del ciclo actual de una suscripción
 * junto con su transacción vinculada (si existe) en `data.transactions`.
 */
export function eliminarAbonoSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  partialId: string
): AppDataSchema {
  const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
  if (!targetSub) return data;

  const currentPartials = targetSub.cyclePartialPayments || [];
  const targetPartial = currentPartials.find((p) => p.id === partialId);
  if (!targetPartial) return data;

  const nextPartials = currentPartials.filter((p) => p.id !== partialId);
  const nextCyclePaidAmount = Number(
    Math.min(
      targetSub.amount,
      nextPartials.reduce(
        (acc, p) => acc + (Number(p.amountInSubCurrency) || 0),
        0
      )
    ).toFixed(2)
  );
  const nextCyclePaidAmountUsd = Number(
    nextPartials
      .reduce((acc, p) => acc + (Number(p.amountUsd) || 0), 0)
      .toFixed(2)
  );

  const linkedId = targetPartial.linkedTransactionId;
  const updatedTransactions = linkedId
    ? (data.transactions || []).filter(
        (t) => t.id !== linkedId && t.parentTransactionId !== linkedId
      )
    : data.transactions || [];

  const updatedSubscriptions = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;
    return {
      ...sub,
      cyclePartialPayments: nextPartials,
      cyclePaidAmount: nextCyclePaidAmount,
      cyclePaidAmountUsd: nextCyclePaidAmountUsd,
    };
  });

  return {
    ...data,
    subscriptions: updatedSubscriptions,
    transactions: updatedTransactions,
  };
}

export interface HistoricalSubscriptionPaymentInput {
  paidDate: string; // YYYY-MM-DD en que se realizó el pago anterior
  currency: CurrencyCode; // 'USD' | 'VES'
  amountNominal: number; // Monto pagado
  exchangeRate: number | null; // Tasa Bs/USD si se pagó en Bs
  coveredCycleDate?: string; // YYYY-MM-DD opcional del corte cubierto
  notes?: string;
}

/**
 * Registra un pago histórico ("Ya lo pagué antes") directamente en el historial
 * de la suscripción sin afectar billeteras ni alterar el próximo corte programado.
 */
export function registrarPagoHistoricoSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  input: HistoricalSubscriptionPaymentInput,
  officialRate?: number | null
): AppDataSchema {
  const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
  if (!targetSub) return data;

  const isVes = input.currency === 'VES';
  const fallbackRate =
    officialRate && officialRate > 0
      ? officialRate
      : data.settings?.defaultExchangeRate && data.settings.defaultExchangeRate > 0
        ? data.settings.defaultExchangeRate
        : targetSub.exchangeRate || 1;

  const appliedRate = isVes
    ? input.exchangeRate && input.exchangeRate > 0
      ? input.exchangeRate
      : fallbackRate
    : null;

  const cleanNominal = Math.max(0.01, Number(input.amountNominal.toFixed(2)));
  const paidAmountUsd = isVes
    ? calcularEquivalenteUsd(cleanNominal, 'VES', appliedRate)
    : cleanNominal;

  const newRecord: SubscriptionPaymentRecord = {
    id: `subpay_hist_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    paidDate: input.paidDate,
    previousBillingDate: input.coveredCycleDate?.trim() || '',
    nextBillingDateAfterPay: '',
    walletId: '',
    amount: cleanNominal,
    currency: input.currency,
    exchangeRate: appliedRate,
    amountUsd: Number(paidAmountUsd.toFixed(2)),
    linkedTransactionId: '',
    alreadyPaidExternally: true,
    notes: input.notes?.trim() || undefined,
  };

  const updatedSubscriptions = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;
    const mergedHistory = [newRecord, ...(sub.paymentHistory || [])].sort((a, b) =>
      (b.paidDate || '').localeCompare(a.paidDate || '')
    );
    const newestPaidDate = mergedHistory[0]?.paidDate || sub.lastPaidDate || null;

    return {
      ...sub,
      lastPaidDate: newestPaidDate,
      paymentHistory: mergedHistory,
    };
  });

  return {
    ...data,
    subscriptions: updatedSubscriptions,
  };
}

/**
 * Elimina un pago del historial de una suscripción.
 * - Si tenía una transacción vinculada en billetera, también la elimina (junto con su comisión hija).
 * - Si fue el último pago de ciclo que avanzó `nextBillingDate`, revierte `nextBillingDate` al corte anterior.
 * - Recalcula `lastPaidDate` a partir del historial restante.
 */
export function eliminarPagoHistorialSuscripcionEnAppData(
  data: AppDataSchema,
  subId: string,
  paymentRecordId: string
): AppDataSchema {
  const targetSub = (data.subscriptions || []).find((s) => s.id === subId);
  if (!targetSub) return data;

  const history = targetSub.paymentHistory || [];
  const targetRecord = history.find((r) => r.id === paymentRecordId);
  if (!targetRecord) return data;

  const nextHistory = history
    .filter((r) => r.id !== paymentRecordId)
    .sort((a, b) => (b.paidDate || '').localeCompare(a.paidDate || ''));

  const shouldRevertBillingDate = Boolean(
    targetRecord.previousBillingDate &&
      targetRecord.nextBillingDateAfterPay &&
      targetRecord.nextBillingDateAfterPay === targetSub.nextBillingDate
  );

  const linkedId = targetRecord.linkedTransactionId;
  const updatedTransactions = linkedId
    ? (data.transactions || []).filter(
        (t) => t.id !== linkedId && t.parentTransactionId !== linkedId
      )
    : data.transactions || [];

  const updatedSubscriptions = (data.subscriptions || []).map((sub) => {
    if (sub.id !== subId) return sub;
    return {
      ...sub,
      nextBillingDate: shouldRevertBillingDate
        ? targetRecord.previousBillingDate
        : sub.nextBillingDate,
      lastPaidDate: nextHistory[0]?.paidDate || null,
      paymentHistory: nextHistory,
    };
  });

  return {
    ...data,
    subscriptions: updatedSubscriptions,
    transactions: updatedTransactions,
  };
}

/**
 * Calcula métricas consolidadas y enriquece las suscripciones con su estado de alerta,
 * abonos parciales del ciclo y proyección para la interfaz de tarjetas.
 */
export function calcularResumenSuscripciones(
  data: AppDataSchema,
  monthKey: string,
  officialRate?: number | null
): {
  items: EnrichedSubscriptionItem[];
  activasCount: number;
  pausadasCount: number;
  enAlertaCount: number;
  impactoProyectadoMesUsd: number;
  gastoMensualEquivalenteUsd: number;
  costoAnualEstimadoUsd: number;
  pagadoEsteMesUsd: number;
} {
  const subs = data.subscriptions || [];
  const fallbackRate =
    officialRate ||
    data.settings.lastOfficialRate ||
    data.settings.defaultExchangeRate ||
    null;

  let activasCount = 0;
  let pausadasCount = 0;
  let enAlertaCount = 0;
  let impactoProyectadoMesUsd = 0;
  let gastoMensualEquivalenteUsd = 0;
  let costoAnualEstimadoUsd = 0;
  let pagadoEsteMesUsd = 0;

  const items: EnrichedSubscriptionItem[] = subs.map((sub) => {
    const abonosState = obtenerEstadoAbonosSuscripcion(
      sub,
      officialRate,
      fallbackRate
    );
    const effectiveAmountUsd = abonosState.totalUsd;
    const effectiveAmountVes =
      sub.currency === 'VES'
        ? sub.amount
        : fallbackRate && fallbackRate > 0
          ? Number((effectiveAmountUsd * fallbackRate).toFixed(2))
          : null;

    const remainingVes =
      sub.currency === 'VES'
        ? abonosState.remainingInSubCurrency
        : fallbackRate && fallbackRate > 0
          ? Number((abonosState.remainingUsd * fallbackRate).toFixed(2))
          : null;

    const { daysUntilBilling, alertState, isWithinAlertWindow } =
      calcularEstadoAlertaSuscripcion(sub);
    const isPendingThisMonth = esSuscripcionPendienteEnMes(sub, monthKey);

    if (sub.status === 'active') {
      activasCount += 1;
      if (isWithinAlertWindow) {
        enAlertaCount += 1;
      }
      if (isPendingThisMonth) {
        impactoProyectadoMesUsd += abonosState.remainingUsd;
      }
      const monthlyEq =
        sub.frequency === 'annual'
          ? effectiveAmountUsd / 12
          : effectiveAmountUsd;
      gastoMensualEquivalenteUsd += monthlyEq;
      costoAnualEstimadoUsd +=
        sub.frequency === 'annual'
          ? effectiveAmountUsd
          : effectiveAmountUsd * 12;
    } else {
      pausadasCount += 1;
    }

    // Sumar pagos confirmados en el mes consultado (cierres de ciclo + abonos parciales)
    for (const rec of sub.paymentHistory || []) {
      if (rec.paidDate.slice(0, 7) === monthKey) {
        pagadoEsteMesUsd += rec.amountUsd;
      }
    }
    for (const abono of sub.cyclePartialPayments || []) {
      if (abono.date.slice(0, 7) === monthKey) {
        pagadoEsteMesUsd += abono.amountUsd;
      }
    }

    return {
      subscription: sub,
      effectiveAmountUsd,
      effectiveAmountVes,
      paidInSubCurrency: abonosState.paidInSubCurrency,
      remainingInSubCurrency: abonosState.remainingInSubCurrency,
      remainingUsd: abonosState.remainingUsd,
      remainingVes,
      progressPct: abonosState.progressPct,
      hasPartialPayments: abonosState.hasPartialPayments,
      partialPayments: abonosState.partialPayments,
      daysUntilBilling,
      alertState,
      isWithinAlertWindow,
      isPendingThisMonth,
    };
  });

  // Ordenar tarjetas: 1) Activas en alerta/vencidas, 2) Activas próximas por fecha, 3) Pausadas
  items.sort((a, b) => {
    if (a.subscription.status !== b.subscription.status) {
      return a.subscription.status === 'active' ? -1 : 1;
    }
    if (a.isWithinAlertWindow !== b.isWithinAlertWindow) {
      return a.isWithinAlertWindow ? -1 : 1;
    }
    return a.daysUntilBilling - b.daysUntilBilling;
  });

  return {
    items,
    activasCount,
    pausadasCount,
    enAlertaCount,
    impactoProyectadoMesUsd: Number(impactoProyectadoMesUsd.toFixed(2)),
    gastoMensualEquivalenteUsd: Number(gastoMensualEquivalenteUsd.toFixed(2)),
    costoAnualEstimadoUsd: Number(costoAnualEstimadoUsd.toFixed(2)),
    pagadoEsteMesUsd: Number(pagadoEsteMesUsd.toFixed(2)),
  };
}
