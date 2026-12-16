import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Calculator,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Compass,
  Eye,
  EyeOff,
  Handshake,
  Heart,
  Menu,
  Moon,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Sprout,
  Star,
  Sun,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { NavigationSection } from '../types/finance';
import {
  PushNotificationConfig,
  PushReminderItem,
} from '../services/pushNotifications';
import { PushNotificationBellButton } from './PushNotificationCenter';
import { PWAInstallButton } from './PWAInstallPrompt';

export interface FavoriteNavItem {
  id: NavigationSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface TopNavHeaderProps {
  activeSection: NavigationSection;
  onSelectSection: (section: NavigationSection) => void;
  userName?: string;
  agendaBadgeCount: number;
  favoriteNavItems: FavoriteNavItem[];
  onOpenFavoritesModal: () => void;
  effectiveConversionRate: number | null;
  officialRate: number | null;
  lastOfficialRateDate?: string | null;
  pendingOfficialRate?: number | null;
  pendingOfficialRateDate?: string | null;
  rateLoading: boolean;
  formattedRateShort: string | null;
  formattedOfficialRate: string | null;
  formattedPendingRate: string | null;
  formattedPendingDate: string | null;
  onRefreshOfficialRate: () => void;
  onOpenCalculator: () => void;
  isPrivacyMode: boolean;
  onTogglePrivacy: () => void;
  onOpenQuickCreate: () => void;
  onOpenWrapped: () => void;
  onStartTour: () => void;
  isDarkTheme: boolean;
  onToggleTheme: () => void;
  cloudUserEmail?: string | null;
  isCloudConnected: boolean;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onOpenCloudModal: () => void;
  activePushReminders: PushReminderItem[];
  pushConfig: PushNotificationConfig;
  pushPermission: string;
  onOpenPushCenter: () => void;
  mobileMenuOpen: boolean;
  onSetMobileMenuOpen: (open: boolean) => void;
}

const MOVEMENTS_GROUP: NavigationSection[] = [
  'movements',
  'incomes',
  'expenses',
  'categories',
];
const WALLETS_GROUP: NavigationSection[] = ['wallets', 'p2p'];
const AGENDA_GROUP: NavigationSection[] = [
  'upcoming_payments',
  'installments',
  'app_credits',
  'debts',
  'subscriptions',
];

const SECONDARY_SECTIONS: NavigationSection[] = [
  'budgets',
  'savings',
  'goals',
  'wishlist',
  'trophies',
  'tasks',
  'market',
  'weekly_menu',
  'plants',
  'assets',
  'couples',
  'romance_fund',
  'statistics',
  'monthly_report',
  'tools',
  'settings',
];

const FAVORITE_SHORT_LABELS: Partial<Record<NavigationSection, string>> = {
  upcoming_payments: 'Agenda de Pagos',
  tools: 'Herramientas',
  app_credits: 'Créditos de Apps',
  p2p: 'Cambios P2P',
  trophies: 'Mis logros',
  monthly_report: 'Estado PDF',
  statistics: 'Estadísticas',
  settings: 'Configuración',
};

function getFavoriteIconAccent(id: NavigationSection): string {
  if (id === 'plants' || id === 'savings' || id === 'incomes') {
    return 'text-[var(--income-color)]';
  }
  if (id === 'tools' || id === 'statistics' || id === 'debts') {
    return 'text-[var(--lavender-accent)]';
  }
  if (id === 'couples' || id === 'romance_fund') {
    return 'text-[var(--expense-color)]';
  }
  return 'text-[var(--pink-primary)]';
}

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  activeSection,
  onSelectSection,
  userName,
  agendaBadgeCount,
  favoriteNavItems,
  onOpenFavoritesModal,
  effectiveConversionRate,
  officialRate,
  lastOfficialRateDate,
  pendingOfficialRate,
  pendingOfficialRateDate,
  rateLoading,
  formattedRateShort,
  formattedOfficialRate,
  formattedPendingRate,
  formattedPendingDate,
  onRefreshOfficialRate,
  onOpenCalculator,
  isPrivacyMode,
  onTogglePrivacy,
  onOpenQuickCreate,
  onOpenWrapped,
  onStartTour,
  isDarkTheme,
  onToggleTheme,
  cloudUserEmail,
  isCloudConnected,
  cloudSyncStatus,
  onOpenCloudModal,
  activePushReminders,
  pushConfig,
  pushPermission,
  onOpenPushCenter,
  mobileMenuOpen,
  onSetMobileMenuOpen,
}) => {
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const megaMenuRef = useRef<HTMLDivElement | null>(null);
  const moreTriggerRef = useRef<HTMLButtonElement | null>(null);

  const displayName = userName?.trim() || 'Ivaldi Utria';

  const isDashboardActive = activeSection === 'dashboard';
  const isMovementsActive = MOVEMENTS_GROUP.includes(activeSection);
  const isWalletsActive = WALLETS_GROUP.includes(activeSection);
  const isAgendaActive = AGENDA_GROUP.includes(activeSection);
  const isSecondaryActive = SECONDARY_SECTIONS.includes(activeSection);

  useEffect(() => {
    if (!megaMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMegaMenuOpen(false);
        moreTriggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        megaMenuRef.current?.contains(target) ||
        moreTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setMegaMenuOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [megaMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onSetMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, onSetMobileMenuOpen]);

  const navigateAndClose = (section: NavigationSection) => {
    onSelectSection(section);
    setMegaMenuOpen(false);
    onSetMobileMenuOpen(false);
  };

  const primaryNavButtonClass = (isActive: boolean) =>
    `inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/25'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-transparent'
    }`;

  const menuItemClass = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
      isActive
        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
        : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
    }`;

  const renderUtilityActions = (compact?: boolean) => (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => {
          setMegaMenuOpen(false);
          onSetMobileMenuOpen(false);
          onOpenCloudModal();
        }}
        title={
          isCloudConnected
            ? `Nube conectada (${cloudUserEmail || 'Google'}) · ${
                cloudSyncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : cloudSyncStatus === 'error'
                    ? 'Error de sincronización'
                    : 'Al día'
              }`
            : 'Conectar sincronización en la nube (Google)'
        }
        aria-label="Sincronización en la nube"
        className={`inline-flex items-center justify-center ${
          compact ? 'w-8 h-8' : 'w-8 h-8'
        } rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] transition-colors ${
          isCloudConnected
            ? cloudSyncStatus === 'error'
              ? 'text-[var(--expense-color)]'
              : 'text-[var(--income-color)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        {isCloudConnected ? (
          <Cloud
            className={`w-4 h-4 ${
              cloudSyncStatus === 'syncing' ? 'animate-pulse' : ''
            }`}
          />
        ) : (
          <CloudOff className="w-4 h-4" />
        )}
      </button>

      <button
        type="button"
        onClick={onToggleTheme}
        title={isDarkTheme ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
        aria-label="Alternar Modo Claro / Oscuro"
        className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
      >
        {isDarkTheme ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4" />
        )}
      </button>

      <PushNotificationBellButton
        reminders={activePushReminders}
        config={pushConfig}
        permission={pushPermission}
        onClick={() => {
          setMegaMenuOpen(false);
          onSetMobileMenuOpen(false);
          onOpenPushCenter();
        }}
      />
    </div>
  );

  const renderFavoritesRow = () => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Favoritos fijados
        </span>
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          Acceso en un clic
        </span>
      </div>

      {favoriteNavItems.length === 0 ? (
        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-dashed border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">
            Aún no has fijado accesos rápidos.
          </span>
          <button
            type="button"
            onClick={() => {
              setMegaMenuOpen(false);
              onSetMobileMenuOpen(false);
              onOpenFavoritesModal();
            }}
            className="text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
          >
            Agregar favoritos
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {favoriteNavItems.map((fav) => {
            const FavIcon = fav.icon;
            const isCurrent = activeSection === fav.id;
            const chipLabel = FAVORITE_SHORT_LABELS[fav.id] || fav.label;
            return (
              <button
                key={`fav_chip_${fav.id}`}
                type="button"
                onClick={() => navigateAndClose(fav.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  isCurrent
                    ? 'bg-[var(--pink-light)] border-[var(--pink-primary)]/40 text-[var(--pink-primary)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <FavIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCurrent
                      ? 'text-[var(--pink-primary)]'
                      : getFavoriteIconAccent(fav.id)
                  }`}
                />
                <span>{chipLabel}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderThreeColumns = (isMobile = false) => (
    <div
      className={`grid ${
        isMobile ? 'grid-cols-1 gap-5' : 'grid-cols-1 md:grid-cols-3 gap-5'
      } pt-4 border-t border-[var(--border-hairline)]`}
    >
      {/* Columna 1: Planificación y metas */}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-2.5 mb-1">
          Planificación y metas
        </span>

        <button
          type="button"
          onClick={() => navigateAndClose('budgets')}
          className={menuItemClass(activeSection === 'budgets')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PieChart className="w-[18px] h-[18px] text-[var(--pink-primary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Presupuesto mensual
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Topes por categoría
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('savings')}
          className={menuItemClass(
            ['savings', 'goals', 'wishlist'].includes(activeSection)
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PiggyBank className="w-[18px] h-[18px] text-[var(--income-color)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Ahorros y deseos
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Metas y reservas
              </span>
            </div>
          </div>
          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--surface-hover)] text-[11px] font-semibold font-mono-tabular text-[var(--text-primary)] shrink-0">
            3
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('debts')}
          className={menuItemClass(activeSection === 'debts')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Handshake className="w-[18px] h-[18px] text-[var(--lavender-accent)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Préstamos y deudas
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Por cobrar y pagar
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('trophies')}
          className={menuItemClass(activeSection === 'trophies')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="w-[18px] h-[18px] text-[var(--pink-primary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Mis logros
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Rachas y objetivos
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Columna 2: Hogar y personal */}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-2.5 mb-1">
          Hogar y personal
        </span>

        <button
          type="button"
          onClick={() => navigateAndClose('tasks')}
          className={menuItemClass(
            ['tasks', 'market', 'weekly_menu', 'assets'].includes(activeSection)
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Utensils className="w-[18px] h-[18px] text-[var(--pink-primary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Hogar y tareas
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Lista y mandados
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[var(--surface-hover)] text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] shrink-0">
            HOGAR
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('plants')}
          className={menuItemClass(activeSection === 'plants')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sprout className="w-[18px] h-[18px] text-[var(--income-color)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Mis Matas y Jardín
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Riego y cuidados
              </span>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('couples')}
          className={menuItemClass(
            ['couples', 'romance_fund'].includes(activeSection)
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Heart className="w-[18px] h-[18px] text-[var(--expense-color)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Pareja y citas
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Fondo compartido
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[var(--surface-hover)] text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] shrink-0">
            HUB
          </span>
        </button>
      </div>

      {/* Columna 3: Herramientas y sistema */}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-2.5 mb-1">
          Herramientas y sistema
        </span>

        <button
          type="button"
          onClick={() => navigateAndClose('statistics')}
          className={menuItemClass(
            ['statistics', 'monthly_report', 'tools'].includes(activeSection)
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BarChart3 className="w-[18px] h-[18px] text-[var(--lavender-accent)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Estadísticas y PDF
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Reportes y tools
              </span>
            </div>
          </div>
          <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-[var(--surface-hover)] text-[11px] font-semibold font-mono-tabular text-[var(--text-primary)] shrink-0">
            3
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMegaMenuOpen(false);
            onSetMobileMenuOpen(false);
            onOpenWrapped();
          }}
          className={menuItemClass(false)}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-[18px] h-[18px] text-[var(--pink-primary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Mi Wrapped
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Resumen en historias
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[var(--pink-light)] text-[10px] font-semibold text-[var(--pink-primary)] shrink-0">
            Stories
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMegaMenuOpen(false);
            onSetMobileMenuOpen(false);
            onStartTour();
          }}
          className={menuItemClass(false)}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Reproducir tutorial
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Recorrido guiado
              </span>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-[var(--surface-hover)] text-[10px] font-semibold text-[var(--text-secondary)] shrink-0">
            Tour
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('settings')}
          className={menuItemClass(activeSection === 'settings')}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0" />
            <div className="flex flex-col min-w-0">
              <span className="text-[13px] font-semibold leading-tight truncate">
                Configuración
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                Respaldo y moneda
              </span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  const renderBcvFooter = () => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <div className="flex items-center gap-1.5">
          <span
            className="inline-block w-2 h-2 rounded-full bg-[var(--income-color)] shrink-0"
            aria-hidden="true"
          />
          <span className="text-[var(--text-secondary)] font-medium">
            Dólar oficial BCV:
          </span>
          <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
            {officialRate && formattedOfficialRate
              ? `1 USD = ${formattedOfficialRate}`
              : 'Sin tasa'}
          </span>
        </div>

        <span className="text-[var(--text-secondary)] text-[11px]">
          Fecha BCV: {lastOfficialRateDate || 'Pendiente'}
        </span>

        {pendingOfficialRate &&
          pendingOfficialRate > 0 &&
          pendingOfficialRateDate &&
          formattedPendingRate && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)]">
              Próxima ({formattedPendingDate}): {formattedPendingRate}
            </span>
          )}
      </div>

      <button
        type="button"
        onClick={onRefreshOfficialRate}
        disabled={rateLoading}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] transition-colors disabled:opacity-60"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${rateLoading ? 'animate-spin' : ''}`}
        />
        <span>{rateLoading ? 'Actualizando...' : 'Actualizar tasa'}</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Fondo atenuado cuando el mega-menú flotante está abierto */}
      {megaMenuOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-black/35 backdrop-blur-[1px] transition-opacity hidden lg:block"
          aria-hidden="true"
          onClick={() => setMegaMenuOpen(false)}
        />
      )}

      {/* Barra Superior Fija Única */}
      <header
        id="tour-header-bar"
        className="app-topbar no-print sticky top-0 z-40 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border-hairline)]"
      >
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-2 sm:gap-4 relative">
          {/* Izquierda: Hamburguesa móvil + Logo + 4 Accesos principales + Más */}
          <div className="flex items-center gap-2 sm:gap-5 min-w-0">
            <button
              type="button"
              onClick={() => onSetMobileMenuOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-[var(--border-hairline)] transition-colors shrink-0"
              aria-label="Abrir menú de navegación"
              aria-expanded={mobileMenuOpen}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Logo: Mis Finanzas · Base USD */}
            <button
              type="button"
              onClick={() => navigateAndClose('dashboard')}
              className="flex items-center gap-2.5 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)] shrink-0 group"
            >
              <span className="w-9 h-9 rounded-xl bg-[var(--pink-primary)] text-white flex items-center justify-center shadow-2xs group-hover:bg-[var(--pink-dark)] transition-colors shrink-0">
                <Wallet className="w-[18px] h-[18px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="text-[15px] font-bold tracking-tight text-[var(--text-primary)] leading-tight whitespace-nowrap">
                  Mis Finanzas
                </span>
                <span className="text-[11px] font-medium text-[var(--text-secondary)] leading-tight whitespace-nowrap">
                  Base USD
                </span>
              </span>
            </button>

            {/* Navegación principal (Escritorio) */}
            <nav
              id="tour-sidebar-nav"
              aria-label="Navegación principal"
              className="hidden lg:flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => navigateAndClose('dashboard')}
                className={primaryNavButtonClass(isDashboardActive)}
              >
                Dashboard
              </button>

              <button
                type="button"
                onClick={() => navigateAndClose('movements')}
                className={primaryNavButtonClass(isMovementsActive)}
              >
                Movimientos
              </button>

              <button
                type="button"
                onClick={() => navigateAndClose('wallets')}
                className={primaryNavButtonClass(isWalletsActive)}
              >
                Billeteras
              </button>

              <button
                type="button"
                onClick={() => navigateAndClose('upcoming_payments')}
                className={primaryNavButtonClass(isAgendaActive)}
              >
                <span>Agenda y Cuotas</span>
                {agendaBadgeCount > 0 && (
                  <span
                    role="status"
                    className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-bold font-mono-tabular ${
                      isAgendaActive
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    }`}
                  >
                    {agendaBadgeCount}
                  </span>
                )}
              </button>

              {/* Trigger Mega-menú Más ▾ */}
              <button
                ref={moreTriggerRef}
                id="config-menu"
                type="button"
                aria-expanded={megaMenuOpen}
                aria-controls="more-nav-mega-menu"
                onClick={() => setMegaMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)] ${
                  megaMenuOpen || isSecondaryActive
                    ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/35'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-transparent'
                }`}
              >
                <span>Más</span>
                {megaMenuOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </nav>
          </div>

          {/* Derecha: Indicador BCV + Calculadora + Privacidad + Nuevo movimiento */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Indicador BCV con acceso directo a calculadora */}
            <div
              id="tour-bcv-rate"
              className="flex items-center gap-1.5 pl-2.5 sm:pl-3.5 pr-1 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
              title={
                lastOfficialRateDate
                  ? `Tasa BCV (${lastOfficialRateDate}) · Pulsa para abrir la calculadora`
                  : 'Tasa BCV · Pulsa para abrir la calculadora'
              }
            >
              <span
                className="inline-block w-2 h-2 rounded-full bg-[var(--income-color)] shrink-0"
                aria-hidden="true"
              />
              <span className="hidden sm:inline text-[11px] font-semibold text-[var(--text-secondary)]">
                BCV
              </span>
              <button
                type="button"
                onClick={onOpenCalculator}
                className="font-mono-tabular text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] hover:text-[var(--pink-primary)] transition-colors whitespace-nowrap"
              >
                {effectiveConversionRate && formattedRateShort
                  ? `${formattedRateShort} Bs`
                  : 'Sin tasa'}
              </button>
              <button
                type="button"
                onClick={onOpenCalculator}
                aria-label="Abrir calculadora rápida dólar a bolívar"
                title="Abrir calculadora rápida ($ ⇄ Bs)"
                className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--pink-primary)] hover:bg-[var(--pink-light)] transition-colors shrink-0"
              >
                <Calculator className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Botón de privacidad (ocultar/mostrar saldos) */}
            <button
              type="button"
              onClick={onTogglePrivacy}
              aria-label={isPrivacyMode ? 'Mostrar saldos' : 'Ocultar saldos'}
              title={
                isPrivacyMode
                  ? 'Mostrar montos y saldos'
                  : 'Ocultar montos y saldos (Modo privacidad)'
              }
              className={`inline-flex items-center justify-center w-9 h-9 rounded-full border transition-colors shrink-0 ${
                isPrivacyMode
                  ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {isPrivacyMode ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>

            {/* Botón primario + Nuevo movimiento */}
            <button
              type="button"
              onClick={onOpenQuickCreate}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs sm:text-[13px] font-semibold shadow-2xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Nuevo movimiento</span>
              <span className="md:hidden">Nuevo</span>
            </button>
          </div>

          {/* Mega-menú flotante centrado (Escritorio) */}
          {megaMenuOpen && (
            <div
              ref={megaMenuRef}
              id="more-nav-mega-menu"
              role="dialog"
              aria-label="Menú completo de módulos y herramientas"
              className="hidden lg:flex absolute left-1/2 -translate-x-1/2 top-full mt-2.5 w-[820px] max-w-[calc(100vw-2rem)] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-2xl p-6 z-50 flex-col gap-5"
            >
              {/* Cabecera del perfil + utilidades rápidas + Editar favoritos */}
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[15px] font-bold text-[var(--text-primary)] leading-tight truncate">
                      {displayName}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)] leading-tight truncate">
                      Gestión financiera personal · Base USD
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {renderUtilityActions()}
                  <button
                    type="button"
                    onClick={() => {
                      setMegaMenuOpen(false);
                      onOpenFavoritesModal();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <Star className="w-3.5 h-3.5 text-[var(--pink-primary)] fill-[var(--pink-primary)]" />
                    <span>Editar favoritos</span>
                  </button>
                </div>
              </div>

              {/* Fila de Favoritos fijados */}
              {renderFavoritesRow()}

              {/* Cuadrícula de 3 columnas */}
              {renderThreeColumns(false)}

              {/* Pie del menú con tasa oficial BCV y botón Actualizar tasa */}
              {renderBcvFooter()}
            </div>
          )}
        </div>
      </header>

      {/* Menú Hamburguesa Móvil con los mismos bloques estructurados */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación móvil"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[1px]"
            onClick={() => onSetMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-[350px] max-w-[90vw] bg-[var(--surface)] h-full flex flex-col border-r border-[var(--border-hairline)] shadow-2xl overflow-y-auto">
            {/* Cabecera del perfil móvil */}
            <div className="sticky top-0 z-10 bg-[var(--surface)]/95 backdrop-blur-md px-5 py-4 border-b border-[var(--border-hairline)] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-bold text-[var(--text-primary)] leading-tight truncate">
                      {displayName}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] leading-tight truncate">
                      Base USD · Finanzas personales
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSetMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                {renderUtilityActions(true)}
                <button
                  type="button"
                  onClick={() => {
                    onSetMobileMenuOpen(false);
                    onOpenFavoritesModal();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <Star className="w-3.5 h-3.5 text-[var(--pink-primary)] fill-[var(--pink-primary)]" />
                  <span>Editar favoritos</span>
                </button>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col gap-5">
              {/* Accesos principales */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                  Accesos principales
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navigateAndClose('dashboard')}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left border transition-colors ${
                      isDashboardActive
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/30'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateAndClose('movements')}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left border transition-colors ${
                      isMovementsActive
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/30'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    Movimientos
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateAndClose('wallets')}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left border transition-colors ${
                      isWalletsActive
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/30'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    Billeteras
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateAndClose('upcoming_payments')}
                    className={`px-3 py-2.5 rounded-xl text-xs font-semibold text-left border flex items-center justify-between gap-1.5 transition-colors ${
                      isAgendaActive
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/30'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span className="truncate">Agenda y Cuotas</span>
                    {agendaBadgeCount > 0 && (
                      <span
                        className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold font-mono-tabular shrink-0 ${
                          isAgendaActive
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                        }`}
                      >
                        {agendaBadgeCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>

              {/* Favoritos fijados */}
              {renderFavoritesRow()}

              {/* Bloques de navegación */}
              {renderThreeColumns(true)}

              {/* Instalar PWA si aplica */}
              <PWAInstallButton variant="sidebar" />

              {/* Pie con tasa oficial BCV */}
              <div className="mt-auto pt-2">{renderBcvFooter()}</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
