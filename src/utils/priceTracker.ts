import {
  AppDataSchema,
  CurrencyCode,
  MarketItem,
  MarketList,
  Transaction,
  TransactionPurchasedItem,
} from '../types/finance';
import { calcularEquivalenteUsd } from './calculations';

export interface PriceObservation {
  id: string;
  sourceType: 'transaction_item' | 'market_item';
  sourceParentId: string;
  itemId: string;
  productKey: string;
  productName: string;
  storeName: string;
  date: string;
  sortTimestamp: number;
  quantity: number;
  currency: CurrencyCode;
  exchangeRate: number | null;
  unitPriceOriginal: number | null;
  unitPriceUsd: number | null;
  unitPriceVes: number | null;
  hasPrice: boolean;
  parentLabel: string;
}

export interface StorePriceComparison {
  storeName: string;
  lastPriceUsd: number;
  lastPriceVes: number | null;
  avgPriceUsd: number;
  minPriceUsd: number;
  count: number;
  lastDate: string;
}

export interface TrackedProductSummary {
  productKey: string;
  displayName: string;
  observations: PriceObservation[];
  pricedObservations: PriceObservation[];
  totalPurchaseCount: number;
  pricedCount: number;
  hasMissingPrices: boolean;
  latestObservation: PriceObservation;
  firstPricedObservation: PriceObservation | null;
  latestPricedObservation: PriceObservation | null;
  minPriceUsd: number | null;
  maxPriceUsd: number | null;
  avgPriceUsd: number | null;
  priceChangeUsd: number | null;
  priceChangePct: number | null;
  storeComparison: StorePriceComparison[];
  cheapestStoreName: string | null;
  potentialStoreSavingsUsd: number | null;
}

export interface PriceTrackerSummary {
  products: TrackedProductSummary[];
  totalTrackedProducts: number;
  totalObservations: number;
  repeatedProductsCount: number;
  personalInflationPct: number | null;
  risingCount: number;
  fallingCount: number;
  stableCount: number;
  topRiser: TrackedProductSummary | null;
  topDropper: TrackedProductSummary | null;
  multiStoreSavingsCount: number;
  knownStores: string[];
}

export function normalizarClaveProducto(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveExchangeRateForDate(
  explicitRate: number | null | undefined,
  fallbackRate: number | null | undefined
): number | null {
  if (explicitRate && Number.isFinite(explicitRate) && explicitRate > 0) {
    return explicitRate;
  }
  if (fallbackRate && Number.isFinite(fallbackRate) && fallbackRate > 0) {
    return fallbackRate;
  }
  return null;
}

function computeUnitPrices(
  unitPriceOriginal: number | null,
  currency: CurrencyCode,
  exchangeRate: number | null
): { unitPriceUsd: number | null; unitPriceVes: number | null } {
  if (
    unitPriceOriginal === null ||
    !Number.isFinite(unitPriceOriginal) ||
    unitPriceOriginal <= 0
  ) {
    return { unitPriceUsd: null, unitPriceVes: null };
  }

  if (currency === 'VES') {
    const usd =
      exchangeRate && exchangeRate > 0
        ? calcularEquivalenteUsd(unitPriceOriginal, 'VES', exchangeRate)
        : null;
    return {
      unitPriceUsd: usd && usd > 0 ? Number(usd.toFixed(4)) : null,
      unitPriceVes: Number(unitPriceOriginal.toFixed(2)),
    };
  }

  // USD or USDT
  const ves =
    exchangeRate && exchangeRate > 0
      ? Number((unitPriceOriginal * exchangeRate).toFixed(2))
      : null;
  return {
    unitPriceUsd: Number(unitPriceOriginal.toFixed(4)),
    unitPriceVes: ves,
  };
}

function buildSortTimestamp(dateIso: string, fallbackIso?: string | null): number {
  if (fallbackIso) {
    const parsed = new Date(fallbackIso).getTime();
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const [y, m, d] = dateIso.split('-').map(Number);
  if (y && m && d) {
    return new Date(y, m - 1, d, 12, 0, 0).getTime();
  }
  return 0;
}

export function extraerHistorialPreciosProductos(
  appData: AppDataSchema,
  fallbackRate?: number | null
): PriceTrackerSummary {
  const effectiveFallbackRate =
    fallbackRate && fallbackRate > 0
      ? fallbackRate
      : appData.settings.lastOfficialRate ||
        appData.settings.defaultExchangeRate ||
        null;

  const observations: PriceObservation[] = [];

  // 1. Transacciones con artículos desglosados (Tipo Farmatodo / Compras detalladas)
  for (const txn of appData.transactions || []) {
    if (txn.type !== 'expense' || !txn.purchasedItems || txn.purchasedItems.length === 0) {
      continue;
    }
    const rate = resolveExchangeRateForDate(txn.exchangeRate, effectiveFallbackRate);
    const store = (txn.storeName || '').trim() || 'Sin tienda';
    const sortTs = buildSortTimestamp(txn.date, txn.processedAt || txn.createdAt);

    for (const item of txn.purchasedItems) {
      const cleanName = (item.name || '').trim();
      if (!cleanName) continue;
      const productKey = normalizarClaveProducto(cleanName);
      if (!productKey) continue;

      const rawPrice =
        item.unitPrice != null && Number.isFinite(item.unitPrice) && item.unitPrice > 0
          ? Number(item.unitPrice)
          : null;
      const { unitPriceUsd, unitPriceVes } = computeUnitPrices(
        rawPrice,
        txn.currency,
        rate
      );

      observations.push({
        id: `obs_txn_${txn.id}_${item.id}`,
        sourceType: 'transaction_item',
        sourceParentId: txn.id,
        itemId: item.id,
        productKey,
        productName: cleanName,
        storeName: store,
        date: txn.date,
        sortTimestamp: sortTs,
        quantity: item.quantity > 0 ? item.quantity : 1,
        currency: txn.currency,
        exchangeRate: rate,
        unitPriceOriginal: rawPrice,
        unitPriceUsd,
        unitPriceVes,
        hasPrice: rawPrice !== null && rawPrice > 0,
        parentLabel: txn.description || 'Compra detallada',
      });
    }
  }

  // 2. Listas de Mercado (ítems comprados con precio real o listas cerradas)
  for (const list of appData.marketLists || []) {
    if (!list.items || list.items.length === 0) continue;
    const listCurrency: CurrencyCode = list.paymentCurrency || list.moneda || 'USD';
    const rate = resolveExchangeRateForDate(
      list.paymentExchangeRate || list.exchangeRate,
      effectiveFallbackRate
    );
    const store = (list.casheaStoreOrPlatform || list.nombre || '').trim() || 'Lista de Mercado';
    const sortTs = buildSortTimestamp(list.fecha, list.closedAt || list.createdAt);

    for (const item of list.items) {
      const cleanName = (item.nombre || '').trim();
      if (!cleanName) continue;
      const qty = item.cantidad && item.cantidad > 0 ? item.cantidad : 1;

      let rawUnitPrice: number | null = null;
      if (item.montoUnitario && Number.isFinite(item.montoUnitario) && item.montoUnitario > 0) {
        rawUnitPrice = Number(item.montoUnitario);
      } else if (
        item.precioRealTotal &&
        Number.isFinite(item.precioRealTotal) &&
        item.precioRealTotal > 0
      ) {
        rawUnitPrice = Number((item.precioRealTotal / qty).toFixed(2));
      } else if (
        list.estado === 'cerrada' &&
        item.comprado &&
        item.precioEstimadoUnitario &&
        Number.isFinite(item.precioEstimadoUnitario) &&
        item.precioEstimadoUnitario > 0
      ) {
        rawUnitPrice = Number(item.precioEstimadoUnitario);
      }

      // En listas abiertas, solo incluimos ítems que ya tengan precio real unitario/total
      if (list.estado === 'abierta' && rawUnitPrice === null) {
        continue;
      }
      if (list.estado === 'cerrada' && !item.comprado && rawUnitPrice === null) {
        continue;
      }

      const productKey = normalizarClaveProducto(cleanName);
      if (!productKey) continue;

      const { unitPriceUsd, unitPriceVes } = computeUnitPrices(
        rawUnitPrice,
        listCurrency,
        rate
      );

      observations.push({
        id: `obs_mkt_${list.id}_${item.id}`,
        sourceType: 'market_item',
        sourceParentId: list.id,
        itemId: item.id,
        productKey,
        productName: cleanName,
        storeName: store,
        date: list.fecha,
        sortTimestamp: sortTs,
        quantity: qty,
        currency: listCurrency,
        exchangeRate: rate,
        unitPriceOriginal: rawUnitPrice,
        unitPriceUsd,
        unitPriceVes,
        hasPrice: rawUnitPrice !== null && rawUnitPrice > 0,
        parentLabel: list.nombre || 'Mercado',
      });
    }
  }

  // Agrupar por productKey
  const byKey = new Map<string, PriceObservation[]>();
  const storeSet = new Set<string>();

  for (const obs of observations) {
    if (obs.storeName && obs.storeName !== 'Sin tienda') {
      storeSet.add(obs.storeName);
    }
    const list = byKey.get(obs.productKey) || [];
    list.push(obs);
    byKey.set(obs.productKey, list);
  }

  const products: TrackedProductSummary[] = [];
  let sumFirstUsd = 0;
  let sumLatestUsd = 0;
  let repeatedProductsCount = 0;
  let risingCount = 0;
  let fallingCount = 0;
  let stableCount = 0;
  let multiStoreSavingsCount = 0;

  for (const [productKey, rawObs] of byKey.entries()) {
    // Orden cronológico ascendente para historia y variación
    const sortedAsc = [...rawObs].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.sortTimestamp - b.sortTimestamp;
    });
    const latestObs = sortedAsc[sortedAsc.length - 1];

    const pricedAsc = sortedAsc.filter(
      (o) => o.hasPrice && o.unitPriceUsd !== null && o.unitPriceUsd > 0
    );

    const firstPriced = pricedAsc.length > 0 ? pricedAsc[0] : null;
    const latestPriced = pricedAsc.length > 0 ? pricedAsc[pricedAsc.length - 1] : null;

    let minPriceUsd: number | null = null;
    let maxPriceUsd: number | null = null;
    let avgPriceUsd: number | null = null;

    if (pricedAsc.length > 0) {
      const prices = pricedAsc.map((o) => o.unitPriceUsd as number);
      minPriceUsd = Math.min(...prices);
      maxPriceUsd = Math.max(...prices);
      avgPriceUsd = prices.reduce((a, b) => a + b, 0) / prices.length;
    }

    let priceChangeUsd: number | null = null;
    let priceChangePct: number | null = null;

    if (
      pricedAsc.length >= 2 &&
      firstPriced?.unitPriceUsd &&
      latestPriced?.unitPriceUsd
    ) {
      repeatedProductsCount += 1;
      priceChangeUsd = latestPriced.unitPriceUsd - firstPriced.unitPriceUsd;
      priceChangePct =
        ((latestPriced.unitPriceUsd - firstPriced.unitPriceUsd) /
          firstPriced.unitPriceUsd) *
        100;

      sumFirstUsd += firstPriced.unitPriceUsd;
      sumLatestUsd += latestPriced.unitPriceUsd;

      if (priceChangePct > 1.5) risingCount += 1;
      else if (priceChangePct < -1.5) fallingCount += 1;
      else stableCount += 1;
    }

    // Comparativa por comercio (excluye 'Sin tienda')
    const byStore = new Map<string, PriceObservation[]>();
    for (const o of pricedAsc) {
      if (!o.storeName || o.storeName === 'Sin tienda') continue;
      const arr = byStore.get(o.storeName) || [];
      arr.push(o);
      byStore.set(o.storeName, arr);
    }

    const storeComparison: StorePriceComparison[] = [];
    if (byStore.size >= 2) {
      for (const [sName, sObs] of byStore.entries()) {
        const last = sObs[sObs.length - 1];
        const prices = sObs.map((o) => o.unitPriceUsd as number);
        storeComparison.push({
          storeName: sName,
          lastPriceUsd: last.unitPriceUsd as number,
          lastPriceVes: last.unitPriceVes,
          avgPriceUsd: prices.reduce((a, b) => a + b, 0) / prices.length,
          minPriceUsd: Math.min(...prices),
          count: sObs.length,
          lastDate: last.date,
        });
      }
      storeComparison.sort((a, b) => a.lastPriceUsd - b.lastPriceUsd);
    }

    const cheapestStoreName =
      storeComparison.length >= 2 ? storeComparison[0].storeName : null;
    const potentialStoreSavingsUsd =
      storeComparison.length >= 2
        ? storeComparison[storeComparison.length - 1].lastPriceUsd -
          storeComparison[0].lastPriceUsd
        : null;

    if (potentialStoreSavingsUsd !== null && potentialStoreSavingsUsd > 0.05) {
      multiStoreSavingsCount += 1;
    }

    products.push({
      productKey,
      displayName: latestObs.productName,
      observations: [...sortedAsc].reverse(), // Más recientes primero para mostrar en lista
      pricedObservations: pricedAsc,
      totalPurchaseCount: sortedAsc.length,
      pricedCount: pricedAsc.length,
      hasMissingPrices: sortedAsc.some((o) => !o.hasPrice),
      latestObservation: latestObs,
      firstPricedObservation: firstPriced,
      latestPricedObservation: latestPriced,
      minPriceUsd,
      maxPriceUsd,
      avgPriceUsd,
      priceChangeUsd,
      priceChangePct,
      storeComparison,
      cheapestStoreName,
      potentialStoreSavingsUsd,
    });
  }

  // Ordenar por compra más reciente por defecto
  products.sort((a, b) => {
    if (a.latestObservation.date !== b.latestObservation.date) {
      return b.latestObservation.date.localeCompare(a.latestObservation.date);
    }
    return b.latestObservation.sortTimestamp - a.latestObservation.sortTimestamp;
  });

  const personalInflationPct =
    repeatedProductsCount > 0 && sumFirstUsd > 0
      ? ((sumLatestUsd - sumFirstUsd) / sumFirstUsd) * 100
      : null;

  const risingProducts = products
    .filter((p) => p.priceChangePct !== null && p.priceChangePct > 0.5)
    .sort((a, b) => (b.priceChangePct || 0) - (a.priceChangePct || 0));

  const fallingProducts = products
    .filter((p) => p.priceChangePct !== null && p.priceChangePct < -0.5)
    .sort((a, b) => (a.priceChangePct || 0) - (b.priceChangePct || 0));

  return {
    products,
    totalTrackedProducts: products.length,
    totalObservations: observations.length,
    repeatedProductsCount,
    personalInflationPct,
    risingCount,
    fallingCount,
    stableCount,
    topRiser: risingProducts[0] || null,
    topDropper: fallingProducts[0] || null,
    multiStoreSavingsCount,
    knownStores: Array.from(storeSet).sort((a, b) => a.localeCompare(b)),
  };
}

/**
 * Edita el nombre y/o precio unitario de UNA observación puntual
 * SIN alterar el débito real de la transacción/billetera.
 */
export function editarObservacionPrecioEnAppData(
  appData: AppDataSchema,
  observation: PriceObservation,
  updates: {
    name: string;
    unitPrice: number | null;
    storeName?: string;
  }
): AppDataSchema {
  const cleanName = updates.name.trim();
  if (!cleanName) return appData;

  const cleanPrice =
    updates.unitPrice !== null &&
    Number.isFinite(updates.unitPrice) &&
    updates.unitPrice > 0
      ? Number(updates.unitPrice.toFixed(2))
      : null;

  if (observation.sourceType === 'transaction_item') {
    const nextTxns = (appData.transactions || []).map((txn: Transaction) => {
      if (txn.id !== observation.sourceParentId) return txn;
      const nextItems: TransactionPurchasedItem[] = (txn.purchasedItems || []).map(
        (it) =>
          it.id === observation.itemId
            ? {
                ...it,
                name: cleanName,
                unitPrice: cleanPrice,
              }
            : it
      );
      const nextStore =
        updates.storeName !== undefined
          ? updates.storeName.trim() || undefined
          : txn.storeName;
      return {
        ...txn,
        storeName: nextStore,
        purchasedItems: nextItems,
      };
    });
    return {
      ...appData,
      transactions: nextTxns,
    };
  }

  // market_item
  const nextLists = (appData.marketLists || []).map((list: MarketList) => {
    if (list.id !== observation.sourceParentId) return list;
    const nextItems: MarketItem[] = (list.items || []).map((it) => {
      if (it.id !== observation.itemId) return it;
      const qty = it.cantidad && it.cantidad > 0 ? it.cantidad : 1;
      return {
        ...it,
        nombre: cleanName,
        montoUnitario: cleanPrice !== null ? cleanPrice : undefined,
        precioRealTotal:
          cleanPrice !== null
            ? Number((cleanPrice * qty).toFixed(2))
            : undefined,
      };
    });
    return {
      ...list,
      items: nextItems,
    };
  });

  return {
    ...appData,
    marketLists: nextLists,
  };
}

/**
 * Renombra / unifica un producto en TODAS sus compras registradas
 * (tanto en compras detalladas como en listas de mercado), sin tocar saldos.
 */
export function renombrarProductoEnAppData(
  appData: AppDataSchema,
  oldProductKey: string,
  newDisplayName: string
): AppDataSchema {
  const cleanTargetName = newDisplayName.trim();
  const targetKey = normalizarClaveProducto(oldProductKey);
  if (!cleanTargetName || !targetKey) return appData;

  const nextTxns = (appData.transactions || []).map((txn) => {
    if (!txn.purchasedItems || txn.purchasedItems.length === 0) return txn;
    let touched = false;
    const nextItems = txn.purchasedItems.map((it) => {
      if (normalizarClaveProducto(it.name || '') === targetKey) {
        touched = true;
        return { ...it, name: cleanTargetName };
      }
      return it;
    });
    return touched ? { ...txn, purchasedItems: nextItems } : txn;
  });

  const nextLists = (appData.marketLists || []).map((list) => {
    if (!list.items || list.items.length === 0) return list;
    let touched = false;
    const nextItems = list.items.map((it) => {
      if (normalizarClaveProducto(it.nombre || '') === targetKey) {
        touched = true;
        return { ...it, nombre: cleanTargetName };
      }
      return it;
    });
    return touched ? { ...list, items: nextItems } : list;
  });

  return {
    ...appData,
    transactions: nextTxns,
    marketLists: nextLists,
  };
}

export interface ProductQuickPriceMatch {
  productName: string;
  unitPriceOriginal: number;
  currency: CurrencyCode;
  unitPriceUsd: number | null;
  unitPriceVes: number | null;
  storeName: string;
  date: string;
  observationsCount: number;
}

/**
 * Busca la referencia de precio más reciente mientras el usuario escribe un artículo
 * dentro del modal de Compra Detallada.
 */
export function buscarUltimoPrecioProducto(
  transactions: Transaction[],
  marketLists: MarketList[] | undefined,
  queryName: string,
  fallbackRate: number | null
): ProductQuickPriceMatch | null {
  const q = normalizarClaveProducto(queryName);
  if (q.length < 3) return null;

  const tempData = {
    transactions,
    marketLists: marketLists || [],
    settings: {
      lastOfficialRate: fallbackRate,
      defaultExchangeRate: fallbackRate,
    },
  } as unknown as AppDataSchema;

  const summary = extraerHistorialPreciosProductos(tempData, fallbackRate);

  // Priorizar coincidencia exacta -> empieza por -> contiene
  let bestProduct: TrackedProductSummary | null = null;
  for (const prod of summary.products) {
    if (prod.pricedObservations.length === 0) continue;
    if (prod.productKey === q) {
      bestProduct = prod;
      break;
    }
    if (!bestProduct && prod.productKey.startsWith(q)) {
      bestProduct = prod;
    }
  }

  if (!bestProduct) {
    bestProduct =
      summary.products.find(
        (p) => p.pricedObservations.length > 0 && p.productKey.includes(q)
      ) || null;
  }

  if (!bestProduct || !bestProduct.latestPricedObservation) return null;

  const latest = bestProduct.latestPricedObservation;
  if (latest.unitPriceOriginal === null || latest.unitPriceOriginal <= 0) {
    return null;
  }

  return {
    productName: bestProduct.displayName,
    unitPriceOriginal: latest.unitPriceOriginal,
    currency: latest.currency,
    unitPriceUsd: latest.unitPriceUsd,
    unitPriceVes: latest.unitPriceVes,
    storeName: latest.storeName,
    date: latest.date,
    observationsCount: bestProduct.pricedCount,
  };
}
