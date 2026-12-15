import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { AppDataSchema } from '../types/finance';
import {
  extraerHistorialPreciosProductos,
  PriceObservation,
  TrackedProductSummary,
} from '../utils/priceTracker';
import { formatearPorcentaje } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';

interface PriceTrackerToolProps {
  appData: AppDataSchema;
  officialRate: number | null;
  locale: 'es-VE' | 'en-US';
  onEditObservation: (
    observation: PriceObservation,
    updates: { name: string; unitPrice: number | null; storeName?: string }
  ) => void;
  onRenameProductGroup: (oldProductKey: string, newDisplayName: string) => void;
  onRegisterItemizedPurchase: () => void;
}

type FilterMode = 'all' | 'repeated' | 'rising' | 'falling' | 'missing_price';
type SortMode = 'recent' | 'inflation_desc' | 'count_desc' | 'alpha';

export const PriceTrackerTool: React.FC<PriceTrackerToolProps> = ({
  appData,
  officialRate,
  locale,
  onEditObservation,
  onRenameProductGroup,
  onRegisterItemizedPurchase,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // Estado para renombrar/unificar un producto completo
  const [renamingGroupKey, setRenamingGroupKey] = useState<string | null>(null);
  const [renameGroupValue, setRenameGroupValue] = useState<string>('');

  // Estado para editar una observación individual (nombre, precio y comercio)
  const [editingObsId, setEditingObsId] = useState<string | null>(null);
  const [editObsName, setEditObsName] = useState<string>('');
  const [editObsPriceStr, setEditObsPriceStr] = useState<string>('');
  const [editObsStore, setEditObsStore] = useState<string>('');

  const summary = useMemo(
    () => extraerHistorialPreciosProductos(appData, officialRate),
    [appData, officialRate]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = summary.products.filter((prod) => {
      if (filterMode === 'repeated' && prod.pricedCount < 2) return false;
      if (
        filterMode === 'rising' &&
        !(prod.priceChangePct !== null && prod.priceChangePct > 0.5)
      ) {
        return false;
      }
      if (
        filterMode === 'falling' &&
        !(prod.priceChangePct !== null && prod.priceChangePct < -0.5)
      ) {
        return false;
      }
      if (filterMode === 'missing_price' && !prod.hasMissingPrices) return false;

      if (!q) return true;
      if (prod.displayName.toLowerCase().includes(q)) return true;
      return prod.observations.some(
        (obs) =>
          obs.productName.toLowerCase().includes(q) ||
          obs.storeName.toLowerCase().includes(q)
      );
    });

    list = [...list].sort((a, b) => {
      if (sortMode === 'inflation_desc') {
        const av = a.priceChangePct ?? -999999;
        const bv = b.priceChangePct ?? -999999;
        if (bv !== av) return bv - av;
        return b.totalPurchaseCount - a.totalPurchaseCount;
      }
      if (sortMode === 'count_desc') {
        if (b.totalPurchaseCount !== a.totalPurchaseCount) {
          return b.totalPurchaseCount - a.totalPurchaseCount;
        }
        return b.latestObservation.date.localeCompare(a.latestObservation.date);
      }
      if (sortMode === 'alpha') {
        return a.displayName.localeCompare(b.displayName);
      }
      if (a.latestObservation.date !== b.latestObservation.date) {
        return b.latestObservation.date.localeCompare(a.latestObservation.date);
      }
      return b.latestObservation.sortTimestamp - a.latestObservation.sortTimestamp;
    });

    return list;
  }, [summary.products, searchQuery, filterMode, sortMode]);

  const startGroupRename = (prod: TrackedProductSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingObsId(null);
    setRenamingGroupKey(prod.productKey);
    setRenameGroupValue(prod.displayName);
  };

  const commitGroupRename = (oldKey: string) => {
    const clean = renameGroupValue.trim();
    if (!clean) return;
    onRenameProductGroup(oldKey, clean);
    setRenamingGroupKey(null);
    setRenameGroupValue('');
  };

  const startObsEdit = (obs: PriceObservation) => {
    setRenamingGroupKey(null);
    setEditingObsId(obs.id);
    setEditObsName(obs.productName);
    setEditObsPriceStr(
      obs.unitPriceOriginal !== null && obs.unitPriceOriginal > 0
        ? String(obs.unitPriceOriginal)
        : ''
    );
    setEditObsStore(obs.storeName === 'Sin tienda' ? '' : obs.storeName);
  };

  const commitObsEdit = (obs: PriceObservation) => {
    const cleanName = editObsName.trim();
    if (!cleanName) return;
    const rawNum = editObsPriceStr.trim().replace(',', '.');
    const parsedPrice = rawNum ? Number(rawNum) : NaN;
    const unitPrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null;

    onEditObservation(obs, {
      name: cleanName,
      unitPrice,
      storeName:
        obs.sourceType === 'transaction_item' ? editObsStore.trim() : undefined,
    });
    setEditingObsId(null);
  };

  return (
    <div className="bg-[var(--surface)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)] space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </span>
            <h3 className="text-xl font-bold font-editorial text-[var(--text-primary)]">
              Rastreador de Precios e Inflación Personal
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)] max-w-3xl leading-relaxed">
            Compara cuánto han variado los productos de tus compras detalladas y listas de mercado. Puedes editar el nombre y el precio de cualquier registro aquí mismo sin alterar los saldos de tus cuentas.
          </p>
        </div>

        <button
          type="button"
          onClick={onRegisterItemizedPurchase}
          className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Registrar compra detallada</span>
        </button>
      </div>

      {/* KPI Strip con divisores hairline */}
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-divider)]">
        <div className="p-4 space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
            Productos rastreados
          </span>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {summary.totalTrackedProducts}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {summary.totalObservations} registros ({summary.repeatedProductsCount} con 2+ precios)
          </span>
        </div>

        <div className="p-4 space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
            Inflación de tu canasta
          </span>
          <div
            className={`text-2xl font-bold font-mono-tabular ${
              summary.personalInflationPct === null
                ? 'text-[var(--text-secondary)]'
                : summary.personalInflationPct > 1.5
                  ? 'text-[var(--expense-color)]'
                  : summary.personalInflationPct < -1.5
                    ? 'text-[var(--income-color)]'
                    : 'text-[var(--text-primary)]'
            }`}
          >
            {summary.personalInflationPct === null
              ? '—'
              : `${summary.personalInflationPct > 0 ? '+' : ''}${formatearPorcentaje(
                  summary.personalInflationPct,
                  1,
                  locale
                )}`}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {summary.repeatedProductsCount > 0
              ? `${summary.risingCount} subieron · ${summary.fallingCount} bajaron`
              : 'Necesitas 2+ compras del mismo producto'}
          </span>
        </div>

        <div className="p-4 space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
            Mayor subida en USD
          </span>
          {summary.topRiser ? (
            <>
              <div className="text-base font-bold text-[var(--text-primary)] truncate">
                {summary.topRiser.displayName}
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-[var(--expense-color)] inline-flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 shrink-0" />+
                {formatearPorcentaje(summary.topRiser.priceChangePct, 1, locale)}
              </span>
            </>
          ) : (
            <>
              <div className="text-2xl font-bold font-mono-tabular text-[var(--text-secondary)]">
                —
              </div>
              <span className="text-[11px] text-[var(--text-secondary)] block">
                Sin alzas detectadas aún
              </span>
            </>
          )}
        </div>

        <div className="p-4 space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] block">
            Cruce entre tiendas
          </span>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--pink-primary)]">
            {summary.multiStoreSavingsCount}
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] block">
            {summary.multiStoreSavingsCount === 1
              ? 'producto con mejor precio en otra tienda'
              : 'productos con diferencia entre comercios'}
          </span>
        </div>
      </div>

      {/* Estado vacío */}
      {summary.products.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-[var(--border-input)] bg-[var(--surface-subtle)]/30 text-center space-y-3">
          <ShoppingBag className="w-8 h-8 mx-auto text-[var(--pink-primary)] opacity-80" />
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-[var(--text-primary)]">
              Aún no hay productos registrados con desglose
            </h4>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
              Cuando registres una compra detallada (Tipo Farmatodo) o cierres una Lista de Mercado con precios, cada producto aparecerá aquí automáticamente para seguir su evolución.
            </p>
          </div>
          <button
            type="button"
            onClick={onRegisterItemizedPurchase}
            className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap"
          >
            Registrar primera compra detallada
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Barra de búsqueda, filtros y ordenamiento */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar producto o tienda (ej. Shampoo, Farmatodo)..."
                className="w-full pl-9 pr-8 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap p-1 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border-hairline)] gap-1">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'repeated', label: 'Historial (2+)' },
                    { id: 'rising', label: 'Subieron' },
                    { id: 'falling', label: 'Bajaron' },
                    { id: 'missing_price', label: 'Sin precio' },
                  ] as { id: FilterMode; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      filterMode === tab.id
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="px-3 py-1.5 text-xs font-medium bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                aria-label="Ordenar productos"
              >
                <option value="recent">Más recientes</option>
                <option value="inflation_desc">Mayor subida %</option>
                <option value="count_desc">Más comprados</option>
                <option value="alpha">Nombre (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Listado principal con divisores hairline */}
          {filteredProducts.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-secondary)] rounded-2xl border border-[var(--border-hairline)]">
              No hay productos que coincidan con los filtros actuales.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-hairline)] divide-y divide-[var(--border-divider)] overflow-hidden">
              {filteredProducts.map((prod) => {
                const isExpanded = expandedKey === prod.productKey;
                const isRenamingGroup = renamingGroupKey === prod.productKey;
                const latestPriced = prod.latestPricedObservation;

                return (
                  <div key={prod.productKey} className="bg-[var(--surface)]">
                    {/* Fila resumen */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setExpandedKey(isExpanded ? null : prod.productKey)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedKey(isExpanded ? null : prod.productKey);
                        }
                      }}
                      className="w-full px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/50 transition-colors cursor-pointer text-left"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        {isRenamingGroup ? (
                          <div
                            className="flex flex-wrap items-center gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={renameGroupValue}
                              onChange={(e) => setRenameGroupValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitGroupRename(prod.productKey);
                                } else if (e.key === 'Escape') {
                                  setRenamingGroupKey(null);
                                }
                              }}
                              autoFocus
                              placeholder="Nuevo nombre unificado..."
                              className="px-2.5 py-1 text-xs font-semibold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--pink-primary)] rounded-lg focus:outline-none min-w-[200px]"
                            />
                            <button
                              type="button"
                              onClick={() => commitGroupRename(prod.productKey)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Unificar ({prod.totalPurchaseCount})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingGroupKey(null)}
                              className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
                              aria-label="Cancelar renombrado"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--text-primary)]">
                              {prod.displayName}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => startGroupRename(prod, e)}
                              title="Renombrar o unificar este producto en todas sus compras"
                              className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--pink-light)]/60 transition-colors"
                              aria-label={`Renombrar ${prod.displayName}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                              {prod.totalPurchaseCount}{' '}
                              {prod.totalPurchaseCount === 1 ? 'registro' : 'registros'}
                            </span>
                            {prod.hasMissingPrices && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                Falta precio en compra
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span>
                            Último:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {prod.latestObservation.storeName}
                            </strong>{' '}
                            ({prod.latestObservation.date})
                          </span>
                          {prod.cheapestStoreName &&
                            prod.storeComparison.length >= 2 && (
                              <span className="inline-flex items-center gap-1 text-[var(--income-color)] font-semibold">
                                <Store className="w-3 h-3 shrink-0" />
                                <span>
                                  Más barato en {prod.cheapestStoreName} (
                                  {displayMonto(
                                    prod.storeComparison[0].lastPriceUsd,
                                    'USD',
                                    locale
                                  )}
                                  )
                                </span>
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Derecha: Precio actual, variación y botón expandir */}
                      <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                        <div className="text-left md:text-right">
                          {latestPriced?.unitPriceUsd ? (
                            <>
                              <div className="text-sm font-bold font-mono-tabular text-[var(--text-primary)]">
                                {displayMonto(latestPriced.unitPriceUsd, 'USD', locale)}
                              </div>
                              {latestPriced.unitPriceVes && (
                                <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                                  {displayMonto(
                                    latestPriced.unitPriceVes,
                                    'VES',
                                    locale
                                  )}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-xs font-medium text-[var(--text-secondary)]">
                              Sin precio unitario
                            </span>
                          )}
                        </div>

                        <div className="w-24 text-right shrink-0">
                          {prod.priceChangePct !== null ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono-tabular font-bold ${
                                prod.priceChangePct > 1.5
                                  ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                                  : prod.priceChangePct < -1.5
                                    ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {prod.priceChangePct > 1.5 ? (
                                <TrendingUp className="w-3 h-3 shrink-0" />
                              ) : prod.priceChangePct < -1.5 ? (
                                <TrendingDown className="w-3 h-3 shrink-0" />
                              ) : null}
                              <span>
                                {prod.priceChangePct > 0 ? '+' : ''}
                                {formatearPorcentaje(prod.priceChangePct, 1, locale)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              {prod.pricedCount === 1 ? '1 precio' : 'Editar abajo'}
                            </span>
                          )}
                        </div>

                        <span className="p-1 text-[var(--text-secondary)]">
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Detalle expandido: comparativa por tienda + historial editable fila por fila */}
                    {isExpanded && (
                      <div className="px-4 sm:px-5 py-4 bg-[var(--surface-subtle)]/45 border-t border-[var(--border-hairline)] space-y-4">
                        {/* Resumen estadístico del producto */}
                        {prod.pricedCount > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-3 text-xs pb-3 border-b border-[var(--border-divider)]">
                            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono-tabular">
                              <span className="text-[var(--text-secondary)]">
                                Mínimo:{' '}
                                <strong className="text-[var(--income-color)]">
                                  {displayMonto(prod.minPriceUsd, 'USD', locale)}
                                </strong>
                              </span>
                              <span className="text-[var(--text-secondary)]">
                                Promedio:{' '}
                                <strong className="text-[var(--text-primary)]">
                                  {displayMonto(prod.avgPriceUsd, 'USD', locale)}
                                </strong>
                              </span>
                              <span className="text-[var(--text-secondary)]">
                                Máximo:{' '}
                                <strong className="text-[var(--expense-color)]">
                                  {displayMonto(prod.maxPriceUsd, 'USD', locale)}
                                </strong>
                              </span>
                            </div>
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Editar nombre o precio aquí no cambia el total debitado en tu billetera.
                            </span>
                          </div>
                        )}

                        {/* Comparativa entre tiendas */}
                        {prod.storeComparison.length >= 2 && (
                          <div className="space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                              Comparativa por tienda (último precio en USD)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {prod.storeComparison.map((st, idx) => (
                                <div
                                  key={st.storeName}
                                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                                    idx === 0
                                      ? 'bg-[var(--income-bg)]/50 border-[var(--income-color)]/30'
                                      : 'bg-[var(--surface)] border-[var(--border-hairline)]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold text-[var(--text-primary)] truncate">
                                      {st.storeName}
                                    </div>
                                    <div className="text-[10px] text-[var(--text-secondary)]">
                                      {st.count}{' '}
                                      {st.count === 1 ? 'compra' : 'compras'} ·{' '}
                                      {st.lastDate}
                                    </div>
                                  </div>
                                  <div className="text-right font-mono-tabular shrink-0">
                                    <div
                                      className={`font-bold ${
                                        idx === 0
                                          ? 'text-[var(--income-color)]'
                                          : 'text-[var(--text-primary)]'
                                      }`}
                                    >
                                      {displayMonto(st.lastPriceUsd, 'USD', locale)}
                                    </div>
                                    {idx === 0 && (
                                      <span className="text-[10px] font-sans font-semibold text-[var(--income-color)]">
                                        Mejor precio
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tabla de compras individuales con edición directa de nombre y precio */}
                        <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)]">
                                <th className="py-2 px-3">Fecha</th>
                                <th className="py-2 px-3">Nombre registrado</th>
                                <th className="py-2 px-3">Tienda</th>
                                <th className="py-2 px-3 text-right">Cant.</th>
                                <th className="py-2 px-3 text-right">Precio Unitario</th>
                                <th className="py-2 px-3 text-right">Acciones</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-divider)]">
                              {prod.observations.map((obs) => {
                                const isEditingRow = editingObsId === obs.id;

                                if (isEditingRow) {
                                  return (
                                    <tr
                                      key={obs.id}
                                      className="bg-[var(--pink-light)]/20"
                                    >
                                      <td className="py-2.5 px-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                                        {obs.date}
                                      </td>
                                      <td className="py-2.5 px-3">
                                        <input
                                          type="text"
                                          value={editObsName}
                                          onChange={(e) =>
                                            setEditObsName(e.target.value)
                                          }
                                          placeholder="Nombre del producto"
                                          className="w-full min-w-[140px] px-2.5 py-1 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                                        />
                                      </td>
                                      <td className="py-2.5 px-3">
                                        {obs.sourceType === 'transaction_item' ? (
                                          <input
                                            type="text"
                                            value={editObsStore}
                                            onChange={(e) =>
                                              setEditObsStore(e.target.value)
                                            }
                                            placeholder="Tienda (ej. Farmatodo)"
                                            title="Actualiza el comercio de esta factura"
                                            className="w-full min-w-[110px] px-2.5 py-1 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                                          />
                                        ) : (
                                          <span className="text-[var(--text-secondary)]">
                                            {obs.storeName}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                                        x{obs.quantity}
                                      </td>
                                      <td className="py-2.5 px-3 text-right">
                                        <div className="inline-flex items-center gap-1 justify-end">
                                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                                            {obs.currency === 'VES' ? 'Bs' : '$'}
                                          </span>
                                          <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={editObsPriceStr}
                                            onChange={(e) =>
                                              setEditObsPriceStr(e.target.value)
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                commitObsEdit(obs);
                                              } else if (e.key === 'Escape') {
                                                setEditingObsId(null);
                                              }
                                            }}
                                            placeholder="0.00"
                                            className="w-24 px-2 py-1 text-xs font-mono-tabular text-right bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                                          />
                                        </div>
                                      </td>
                                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => commitObsEdit(obs)}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 inline-flex items-center gap-1 whitespace-nowrap"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>Guardar</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingObsId(null)}
                                            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
                                            aria-label="Cancelar edición"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                }

                                return (
                                  <tr
                                    key={obs.id}
                                    className="hover:bg-[var(--surface-subtle)]/60"
                                  >
                                    <td className="py-2 px-3 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                                      {obs.date}
                                    </td>
                                    <td className="py-2 px-3 font-medium text-[var(--text-primary)]">
                                      <div>{obs.productName}</div>
                                      <div className="text-[10px] text-[var(--text-secondary)]">
                                        {obs.sourceType === 'market_item'
                                          ? `Lista: ${obs.parentLabel}`
                                          : obs.parentLabel}
                                      </div>
                                    </td>
                                    <td className="py-2 px-3 text-[var(--text-secondary)]">
                                      {obs.storeName}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                                      x{obs.quantity}
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono-tabular whitespace-nowrap">
                                      {obs.hasPrice && obs.unitPriceOriginal ? (
                                        <div>
                                          <span className="font-semibold text-[var(--text-primary)]">
                                            {obs.unitPriceUsd
                                              ? displayMonto(
                                                  obs.unitPriceUsd,
                                                  'USD',
                                                  locale
                                                )
                                              : displayMonto(
                                                  obs.unitPriceOriginal,
                                                  obs.currency,
                                                  locale
                                                )}
                                          </span>
                                          {obs.unitPriceUsd && obs.unitPriceVes && (
                                            <span className="block text-[10px] text-[var(--text-secondary)]">
                                              {displayMonto(
                                                obs.unitPriceVes,
                                                'VES',
                                                locale
                                              )}
                                            </span>
                                          )}
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => startObsEdit(obs)}
                                          className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
                                        >
                                          + Añadir precio
                                        </button>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => startObsEdit(obs)}
                                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--pink-light)]/50 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        <span>Editar</span>
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
