import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CheckSquare,
  ChevronRight,
  Handshake,
  PiggyBank,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  Smartphone,
  X,
} from 'lucide-react';

export type QuickCreateActionKey =
  | 'expense'
  | 'income'
  | 'cashea'
  | 'app_credit'
  | 'subscription'
  | 'itemized_purchase'
  | 'p2p'
  | 'savings'
  | 'personal_loan'
  | 'market_list';

interface QuickCreateLauncherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectAction: (action: QuickCreateActionKey) => void;
}

interface SecondaryOperationItem {
  key: QuickCreateActionKey;
  title: string;
  subtitle: string;
  searchTokens: string;
  icon: React.ReactNode;
  iconAccentClass: string;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const QuickCreateLauncherModal: React.FC<QuickCreateLauncherModalProps> = ({
  isOpen,
  onClose,
  onSelectAction,
}) => {
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const normalizedQuery = normalizeSearch(query);

  const primaryActions = useMemo(
    () => [
      {
        key: 'expense' as QuickCreateActionKey,
        title: 'Gasto o pago normal',
        subtitle: 'Comida, servicio, pago móvil o transferencia',
        searchTokens:
          'gasto pago normal salida compra comida servicio pago movil transferencia tarjeta',
        icon: <ArrowDownLeft className="w-5 h-5" />,
        iconContainerClass:
          'bg-[var(--expense-bg)] text-[var(--expense-color)] border border-[var(--expense-border)]/70',
        hoverBorderClass: 'hover:border-[var(--expense-color)]/60',
        arrowHoverClass: 'group-hover:text-[var(--expense-color)]',
      },
      {
        key: 'income' as QuickCreateActionKey,
        title: 'Ingreso de dinero',
        subtitle: 'Sueldo, cobro, bono o entrada en $ o Bs',
        searchTokens:
          'ingreso dinero entrada sueldo salario cobro bono quincena freelance reembolso',
        icon: <ArrowUpRight className="w-5 h-5" />,
        iconContainerClass:
          'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/25',
        hoverBorderClass: 'hover:border-[var(--income-color)]/60',
        arrowHoverClass: 'group-hover:text-[var(--income-color)]',
      },
    ],
    []
  );

  const leftColumnItems: SecondaryOperationItem[] = useMemo(
    () => [
      {
        key: 'cashea',
        title: 'Compra con Cashea',
        subtitle: 'Inicial y cuotas programadas',
        searchTokens: 'compra cashea financiada inicial cuotas credito tienda',
        icon: <ShoppingBag className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--pink-primary)]',
      },
      {
        key: 'app_credit',
        title: 'Préstamo de App',
        subtitle: 'Ubii, Avila o Krece en cuotas',
        searchTokens: 'prestamo app ubii avila krece credito cuotas financiamiento',
        icon: <Smartphone className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--lavender-accent)]',
      },
      {
        key: 'subscription',
        title: 'Suscripción fija',
        subtitle: 'Netflix, internet o cobro mensual',
        searchTokens:
          'suscripcion fija netflix spotify internet gimnasio mensual recurrente servicio',
        icon: <RefreshCw className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--text-primary)]',
      },
      {
        key: 'itemized_purchase',
        title: 'Compra detallada',
        subtitle: 'Un pago con lista de artículos',
        searchTokens:
          'compra detallada farmatodo locatel desglose lista articulos productos factura',
        icon: <ReceiptText className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--text-primary)]',
      },
    ],
    []
  );

  const rightColumnItems: SecondaryOperationItem[] = useMemo(
    () => [
      {
        key: 'p2p',
        title: 'Operación P2P ($ ⇄ Bs)',
        subtitle: 'Compra o venta de divisas',
        searchTokens: 'operacion p2p cambio divisas dolares bolivares usdt binance tasa',
        icon: <ArrowLeftRight className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--pink-primary)]',
      },
      {
        key: 'savings',
        title: 'Ahorro en USD',
        subtitle: 'Apartar dinero o abonar a meta',
        searchTokens: 'ahorro usd apartar dinero abonar meta fondo reserva',
        icon: <PiggyBank className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--income-color)]',
      },
      {
        key: 'personal_loan',
        title: 'Préstamo personal',
        subtitle: 'Dinero prestado por cobrar',
        searchTokens: 'prestamo personal dinero prestado cobrar deuda amigo familiar',
        icon: <Handshake className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--text-primary)]',
      },
      {
        key: 'market_list',
        title: 'Lista de mercado',
        subtitle: 'Anotar artículos del súper',
        searchTokens: 'lista mercado supermercado super articulos compras comida',
        icon: <CheckSquare className="w-4 h-4" />,
        iconAccentClass: 'text-[var(--lavender-accent)]',
      },
    ],
    []
  );

  const filteredPrimary = useMemo(() => {
    if (!normalizedQuery) return primaryActions;
    return primaryActions.filter((item) =>
      normalizeSearch(`${item.title} ${item.subtitle} ${item.searchTokens}`).includes(
        normalizedQuery
      )
    );
  }, [primaryActions, normalizedQuery]);

  const filteredLeft = useMemo(() => {
    if (!normalizedQuery) return leftColumnItems;
    return leftColumnItems.filter((item) =>
      normalizeSearch(`${item.title} ${item.subtitle} ${item.searchTokens}`).includes(
        normalizedQuery
      )
    );
  }, [leftColumnItems, normalizedQuery]);

  const filteredRight = useMemo(() => {
    if (!normalizedQuery) return rightColumnItems;
    return rightColumnItems.filter((item) =>
      normalizeSearch(`${item.title} ${item.subtitle} ${item.searchTokens}`).includes(
        normalizedQuery
      )
    );
  }, [rightColumnItems, normalizedQuery]);

  const totalMatches =
    filteredPrimary.length + filteredLeft.length + filteredRight.length;

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-launcher-title"
        className="w-full max-w-[780px] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-[20px] shadow-2xl flex flex-col overflow-hidden my-auto max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera limpia */}
        <header className="px-6 sm:px-7 pt-6 pb-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="quick-launcher-title"
              className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--text-primary)] leading-snug"
            >
              ¿Qué deseas registrar hoy?
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)] mt-1">
              Elige una operación rápida o busca entre tus herramientas financieras.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)]"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Cuerpo scrollable */}
        <div className="px-6 sm:px-7 py-5 sm:py-6 flex flex-col gap-6 overflow-y-auto">
          {/* Buscador instantáneo */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--text-secondary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar operación: Cashea, P2P, suscripción, mercado..."
              aria-label="Buscar tipo de registro"
              className="w-full pl-11 pr-10 py-2.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/65 focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Limpiar búsqueda"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {totalMatches === 0 ? (
            <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-6 py-10 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                No encontramos operaciones para &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Prueba buscando gasto, ingreso, Cashea, P2P, ahorro o mercado.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-1 inline-flex items-center px-4 py-2 rounded-full text-xs font-semibold bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] transition-colors"
              >
                Ver todas las operaciones
              </button>
            </div>
          ) : (
            <>
              {/* Sección 1: Uso frecuente (2 tarjetas principales) */}
              {filteredPrimary.length > 0 && (
                <section className="flex flex-col gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Uso frecuente
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {filteredPrimary.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onSelectAction(item.key)}
                        className={`group text-left bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex items-center justify-between gap-3.5 hover:bg-[var(--surface-hover)] ${item.hoverBorderClass} transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)]`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span
                            className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${item.iconContainerClass}`}
                          >
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[15px] font-semibold text-[var(--text-primary)] leading-tight">
                              {item.title}
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-snug">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-4 h-4 text-[var(--text-secondary)] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${item.arrowHoverClass}`}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Sección 2: Operaciones secundarias en 2 columnas limpias con divisores */}
              {(filteredLeft.length > 0 || filteredRight.length > 0) && (
                <section className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                  {/* Columna 1: Cuotas, fijos y detalle */}
                  {filteredLeft.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Cuotas, fijos y detalle
                      </span>
                      <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-1.5 flex flex-col divide-y divide-[var(--border-divider)]">
                        {filteredLeft.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onSelectAction(item.key)}
                            className="group w-full text-left flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 ${item.iconAccentClass}`}
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                                  {item.title}
                                </div>
                                <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                            <ChevronRight
                              className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] shrink-0 transition-colors"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Columna 2: Cambios, ahorros y otros */}
                  {filteredRight.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Cambios, ahorros y otros
                      </span>
                      <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-1.5 flex flex-col divide-y divide-[var(--border-divider)]">
                        {filteredRight.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onSelectAction(item.key)}
                            className="group w-full text-left flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-[var(--surface-hover)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)]"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 ${item.iconAccentClass}`}
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[14px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                                  {item.title}
                                </div>
                                <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>
                            <ChevronRight
                              className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] shrink-0 transition-colors"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
