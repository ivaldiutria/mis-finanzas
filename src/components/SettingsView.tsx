import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Compass,
  Database,
  Download,
  FileText,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppDataSchema, ThemeMode } from '../types/finance';
import { createInitialAppData } from '../data/defaultData';
import {
  getThemeOptionById,
  THEME_FAMILIES,
  THEME_OPTIONS,
} from '../data/themes';
import {
  formatearEquivalenciaTasa,
  formatearTasa,
} from '../services/bcvApi';
import {
  calcularAnalisisPoderAdquisitivo,
  calcularEquivalenteUsd,
  formatearNombreMes,
  obtenerFechaLocalIso,
} from '../utils/calculations';
import {
  fusionarRespaldos,
  validarYNormalizarRespaldo,
} from '../utils/storage';
import {
  descargarPlantillaExcelTasas,
  descargarPlantillaJsonTasas,
  formatearFechaDisplayDesdeIso,
  fusionarTasasHistoricasEnHistorial,
  HistoricalRatesImportResult,
  parsearExcelTasasHistoricas,
  parsearJsonTasasHistoricas,
  registrarTasaDelDiaEnHistorial,
} from '../utils/historicalRatesImporter';
import { downloadProjectGuidePdf } from '../utils/projectGuidePdf';
import { PushNotificationSettingsPanel } from './PushNotificationCenter';
import { PWAInstallButton } from './PWAInstallPrompt';
import { User } from '../firebase';

type SettingsTabKey = 'general' | 'appearance' | 'cloud' | 'system';

type ThemeCollectionFilter =
  | 'all'
  | 'new'
  | 'Editorial Lujo'
  | 'Fintech Cristal'
  | 'Arquitectónico'
  | 'Orgánico & Calma'
  | 'Clásico Refinado';

export interface SettingsViewProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  officialRate: number | null;
  rateLoading: boolean;
  rateStatusMsg: string;
  onRefreshRate: () => void;
  onExportJson: () => void;
  onLoadDemoData: () => void;
  onReplayTutorial: () => void;
  setConfirmDialog: React.Dispatch<
    React.SetStateAction<{
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void;
    } | null>
  >;
  showToast: (t: string, k?: 'success' | 'error' | 'info') => void;
  locale: 'es-VE' | 'en-US';
  cloudUser: User | null;
  cloudSyncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  cloudLastSyncedAt: string | null;
  cloudSyncError: string | null;
  cloudAuthBusy: boolean;
  onCloudSignIn: () => void;
  onCloudSignOut: () => void;
  onForceCloudSync: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  appData,
  setAppData,
  officialRate,
  rateLoading,
  rateStatusMsg,
  onRefreshRate,
  onExportJson,
  onLoadDemoData,
  onReplayTutorial,
  setConfirmDialog,
  showToast,
  locale,
  cloudUser,
  cloudSyncStatus,
  cloudLastSyncedAt,
  cloudSyncError,
  cloudAuthBusy,
  onCloudSignIn,
  onCloudSignOut,
  onForceCloudSync,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabKey>('general');
  const [collectionFilter, setCollectionFilter] =
    useState<ThemeCollectionFilter>('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [userName, setUserName] = useState(appData.settings.userName);
  const [manualRateStr, setManualRateStr] = useState(
    appData.settings.defaultExchangeRate
      ? Number(appData.settings.defaultExchangeRate).toFixed(2)
      : ''
  );
  const [startingBalanceStr, setStartingBalanceStr] = useState(
    String(appData.settings.startingBalanceUsd || 0)
  );
  const [trackingStart, setTrackingStart] = useState(
    appData.settings.trackingStartDate || '2026-01-01'
  );

  // Importar JSON de respaldo completo
  const [pendingImportData, setPendingImportData] =
    useState<AppDataSchema | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Importar tasas históricas
  const ratesFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRatesImport, setPendingRatesImport] =
    useState<HistoricalRatesImportResult | null>(null);
  const [ratesImportFileName, setRatesImportFileName] = useState<string>('');
  const [ratesImportError, setRatesImportError] = useState<string | null>(null);
  const [showJsonFormatGuide, setShowJsonFormatGuide] = useState<boolean>(false);
  const [showRatesHistoryPanel, setShowRatesHistoryPanel] =
    useState<boolean>(false);

  // Confirmación doble para borrar todos los datos
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);

  const purchasingPowerSummary = useMemo(
    () => calcularAnalisisPoderAdquisitivo(appData),
    [appData]
  );

  const activeTheme: ThemeMode = appData.settings.themeMode || 'rose';
  const activeThemeOption = useMemo(
    () => getThemeOptionById(activeTheme),
    [activeTheme]
  );
  const isCurrentDark = activeThemeOption.mode === 'dark';

  const applyTheme = (themeId: ThemeMode) => {
    const opt = getThemeOptionById(themeId);
    setAppData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        themeMode: themeId,
      },
    }));
    showToast(`Tema aplicado: ${opt.label}`, 'info');
  };

  const filteredFamilies = useMemo(() => {
    if (collectionFilter === 'all') return THEME_FAMILIES;
    if (collectionFilter === 'new') {
      return THEME_FAMILIES.filter((f) => f.isNew);
    }
    return THEME_FAMILIES.filter((f) => f.collection === collectionFilter);
  }, [collectionFilter]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const rawManualVal = manualRateStr.trim()
      ? Number(manualRateStr.replace(',', '.'))
      : null;

    if (
      rawManualVal !== null &&
      (!Number.isFinite(rawManualVal) || rawManualVal <= 0)
    ) {
      showToast(
        'La tasa manual alternativa debe ser un número mayor que cero.',
        'error'
      );
      return;
    }
    const manualVal =
      rawManualVal !== null ? Number(rawManualVal.toFixed(2)) : null;

    const startBal = Number(startingBalanceStr.replace(',', '.')) || 0;

    setAppData((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        userName: userName.trim() || 'Mis Finanzas',
        defaultExchangeRate: manualVal,
        startingBalanceUsd: startBal,
        trackingStartDate: trackingStart,
      },
      rateHistory:
        manualVal && manualVal > 0
          ? registrarTasaDelDiaEnHistorial(
              prev.rateHistory || [],
              obtenerFechaLocalIso(),
              manualVal,
              'manual',
              '12:00:00',
              false
            )
          : prev.rateHistory,
    }));

    showToast('Configuración guardada en este navegador.', 'success');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const parsed = JSON.parse(text);
        const validated = validarYNormalizarRespaldo(parsed);
        setPendingImportData(validated);
      } catch (err: unknown) {
        setImportError(
          err instanceof Error
            ? err.message
            : 'El archivo seleccionado no es un respaldo JSON válido.'
        );
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleRatesFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setRatesImportError(null);
    setPendingRatesImport(null);
    const file = e.target.files?.[0];
    if (!file) return;

    setRatesImportFileName(file.name);
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.json')) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = String(reader.result || '');
          const parsedResult = parsearJsonTasasHistoricas(text);
          setPendingRatesImport(parsedResult);
        } catch (err: unknown) {
          setRatesImportError(
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo JSON de tasas históricas.'
          );
        } finally {
          if (ratesFileInputRef.current) ratesFileInputRef.current.value = '';
        }
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const buffer = reader.result as ArrayBuffer;
          const parsedResult = parsearExcelTasasHistoricas(buffer);
          setPendingRatesImport(parsedResult);
        } catch (err: unknown) {
          setRatesImportError(
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo Excel/CSV de tasas históricas.'
          );
        } finally {
          if (ratesFileInputRef.current) ratesFileInputRef.current.value = '';
        }
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const handleRecalculateHistoricalVes = () => {
    const targetRate = officialRate || appData.settings.defaultExchangeRate;
    if (!targetRate || targetRate <= 0) {
      showToast('No hay una tasa válida disponible para recalcular.', 'error');
      return;
    }

    setConfirmDialog({
      title: 'Advertencia: Recalcular registros históricos en VES',
      message: `Por regla contable, los movimientos históricos en bolívares conservan la tasa del día en que se registraron. ¿Confirmas que deseas sobrescribir la tasa de TODOS los movimientos en VES usando la tasa actual (${formatearTasa(targetRate, locale)} Bs/USD)?`,
      confirmLabel: 'Sí, recalcular históricos',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.currency === 'VES'
              ? {
                  ...t,
                  exchangeRate: targetRate,
                  amountUsd: calcularEquivalenteUsd(
                    t.amount,
                    'VES',
                    targetRate
                  ),
                }
              : t
          ),
        }));
        setConfirmDialog(null);
        showToast('Registros históricos en VES recalculados.', 'info');
      },
    });
  };

  const tabs: {
    id: SettingsTabKey;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'general',
      label: 'General y Tasas',
      icon: <Settings className="w-4 h-4" />,
    },
    {
      id: 'appearance',
      label: 'Temas y Estilo',
      icon: <Palette className="w-4 h-4" />,
    },
    {
      id: 'cloud',
      label: 'Nube y Alertas',
      icon: <Cloud className="w-4 h-4" />,
    },
    {
      id: 'system',
      label: 'Respaldos y Sistema',
      icon: <Database className="w-4 h-4" />,
    },
  ];

  const filterChips: { id: ThemeCollectionFilter; label: string }[] = [
    { id: 'all', label: `Todos (${THEME_FAMILIES.length})` },
    { id: 'new', label: 'Nuevos' },
    { id: 'Editorial Lujo', label: 'Editorial Lujo' },
    { id: 'Fintech Cristal', label: 'Fintech' },
    { id: 'Arquitectónico', label: 'Arquitectónico' },
    { id: 'Orgánico & Calma', label: 'Orgánico' },
    { id: 'Clásico Refinado', label: 'Clásicos' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Cabecera serena con resumen limpio y barra de pestañas */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Configuración
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              <span>{appData.settings.userName || 'Mis Finanzas'}</span>
              <span> · Tema {activeThemeOption.shortLabel}</span>
              {officialRate ? (
                <span className="font-mono-tabular">
                  {' '}
                  · BCV {formatearTasa(officialRate, locale)} Bs
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReplayTutorial}
              className="px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-[var(--pink-primary)]" />
              <span>Ver Tutorial</span>
            </button>
          </div>
        </div>

        {/* Navegación por pestañas para evitar saturación */}
        <div className="px-4 sm:px-6 border-t border-[var(--border-divider)] bg-[var(--surface-subtle)]/50 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative px-3.5 py-3 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  isActive
                    ? 'border-[var(--pink-primary)] text-[var(--pink-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =============================================================== */}
      {/* PESTAÑA 1: GENERAL Y TASAS                                     */}
      {/* =============================================================== */}
      {activeTab === 'general' && (
        <form onSubmit={handleSaveSettings} className="space-y-5">
          {/* Bloque 1: Perfil y Contabilidad */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <div className="px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Perfil y Preferencias Contables
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Nombre de tu espacio, formato de números y punto de partida contable
                </p>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Guardar cambios
              </button>
            </div>

            <div className="divide-y divide-[var(--border-divider)]">
              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)] block">
                    Nombre del perfil o espacio
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Se muestra en la barra superior de la aplicación
                  </p>
                </div>
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Mis Finanzas"
                  className="w-full sm:w-64 px-3 py-2 text-xs font-medium bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)] block">
                    Formato numérico preferido
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Separadores de miles y decimales en montos y reportes
                  </p>
                </div>
                <select
                  value={appData.settings.numberFormatLocale}
                  onChange={(e) =>
                    setAppData((prev) => ({
                      ...prev,
                      settings: {
                        ...prev.settings,
                        numberFormatLocale: e.target.value as 'es-VE' | 'en-US',
                      },
                    }))
                  }
                  className="w-full sm:w-64 px-3 py-2 text-xs font-medium bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                >
                  <option value="es-VE">Estándar Venezuela (1.234,56)</option>
                  <option value="en-US">Estándar Internacional (1,234.56)</option>
                </select>
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)] block">
                    Saldo base inicial (USD) y fecha de inicio
                  </label>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Referencia inicial para tus reportes históricos
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-secondary)]">
                      $
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      value={startingBalanceStr}
                      onChange={(e) => setStartingBalanceStr(e.target.value)}
                      className="w-full sm:w-32 pl-7 pr-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                    />
                  </div>
                  <input
                    type="date"
                    value={trackingStart}
                    onChange={(e) => setTrackingStart(e.target.value)}
                    className="w-full sm:w-40 px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bloque 2: Tasas de Cambio */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <div className="px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Tasas de Cambio (BCV y Manual)
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Sincroniza la tasa oficial o define una referencia alternativa predeterminada
              </p>
            </div>

            <div className="divide-y divide-[var(--border-divider)]">
              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Tasa Oficial BCV actual
                    </span>
                    <span className="text-xs font-mono-tabular font-bold text-[var(--pink-primary)]">
                      {officialRate
                        ? formatearEquivalenciaTasa(officialRate, locale)
                        : 'Sin tasa'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Fecha BCV: {appData.settings.lastOfficialRateDate || '—'} ·{' '}
                    {rateStatusMsg}
                  </p>
                  {appData.settings.pendingOfficialRate &&
                    appData.settings.pendingOfficialRateDate && (
                      <p className="text-[11px] font-mono-tabular text-[var(--warning-color)]">
                        Programada para el{' '}
                        <strong>
                          {formatearFechaDisplayDesdeIso(
                            appData.settings.pendingOfficialRateDate
                          )}
                        </strong>
                        :{' '}
                        <strong>
                          {formatearTasa(
                            appData.settings.pendingOfficialRate,
                            locale
                          )}{' '}
                          Bs
                        </strong>{' '}
                        (se activará automáticamente ese día)
                      </p>
                    )}
                </div>
                <button
                  type="button"
                  onClick={onRefreshRate}
                  disabled={rateLoading}
                  className="px-3.5 py-2 text-xs font-semibold text-[var(--pink-primary)] bg-[var(--pink-light)] hover:opacity-90 rounded-xl transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${rateLoading ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {rateLoading ? 'Actualizando...' : 'Actualizar tasa BCV'}
                  </span>
                </button>
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[var(--text-primary)] block">
                    Tasa manual personalizada (Bs/USD)
                  </label>
                  <label className="inline-flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appData.settings.preferManualRateByDefault}
                      onChange={(e) =>
                        setAppData((prev) => ({
                          ...prev,
                          settings: {
                            ...prev.settings,
                            preferManualRateByDefault: e.target.checked,
                          },
                        }))
                      }
                      className="rounded accent-[var(--pink-primary)]"
                    />
                    <span>
                      Usar tasa manual por defecto al registrar movimientos
                    </span>
                  </label>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-64">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={manualRateStr}
                    onChange={(e) => setManualRateStr(e.target.value)}
                    placeholder="Ej. 88.50"
                    className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  />
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)] shrink-0">
                    Bs/$
                  </span>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* =============================================================== */}
      {/* PESTAÑA 2: TEMAS Y ESTILO (GALERÍA DUAL CLARO / OSCURO)         */}
      {/* =============================================================== */}
      {activeTab === 'appearance' && (
        <div className="space-y-4">
          {/* Barra superior de polaridad y filtros */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: activeThemeOption.swatchBg,
                  }}
                >
                  <span
                    className="w-4 h-4 rounded-full"
                    style={{
                      backgroundColor: activeThemeOption.swatchAccent,
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {activeThemeOption.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] truncate">
                    {activeThemeOption.collection} · {activeThemeOption.description}
                  </div>
                </div>
              </div>

              {/* Switch rápido Claro / Oscuro para el tema activo */}
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (isCurrentDark) {
                      applyTheme(activeThemeOption.pairedId);
                    }
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    !isCurrentDark
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Modo Claro</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!isCurrentDark) {
                      applyTheme(activeThemeOption.pairedId);
                    }
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    isCurrentDark
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Modo Oscuro</span>
                </button>
              </div>
            </div>

            {/* Filtros por colección */}
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-[var(--border-divider)]">
              {filterChips.map((chip) => {
                const selected = collectionFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setCollectionFilter(chip.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selected
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Galería de Familias de Temas (Cada tema incluye Claro + Oscuro) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredFamilies.map((family) => {
              const lightOpt = THEME_OPTIONS.find((t) => t.id === family.lightId)!;
              const darkOpt = THEME_OPTIONS.find((t) => t.id === family.darkId)!;
              const isLightActive = activeTheme === family.lightId;
              const isDarkActive = activeTheme === family.darkId;
              const isFamilyActive = isLightActive || isDarkActive;

              return (
                <div
                  key={family.id}
                  className={`bg-[var(--surface)] rounded-2xl border transition-all overflow-hidden flex flex-col justify-between ${
                    isFamilyActive
                      ? 'border-[var(--pink-primary)] ring-1 ring-[var(--pink-primary)]/30'
                      : 'border-[var(--border-hairline)] hover:border-[var(--border-input)]'
                  }`}
                >
                  {/* Mini vista previa dual: Izquierda Claro | Derecha Oscuro */}
                  <button
                    type="button"
                    onClick={() =>
                      applyTheme(isCurrentDark ? family.darkId : family.lightId)
                    }
                    className="w-full text-left group focus:outline-none"
                  >
                    <div className="grid grid-cols-2 h-16 border-b border-[var(--border-divider)]">
                      {/* Mitad Día */}
                      <div
                        className="p-2.5 flex flex-col justify-between"
                        style={{ backgroundColor: lightOpt.swatchBg }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: lightOpt.swatchAccent }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: lightOpt.swatchSecondary }}
                          />
                        </div>
                        <div
                          className="h-5 rounded-md border border-black/8 px-1.5 flex items-center gap-1"
                          style={{ backgroundColor: lightOpt.swatchSurface }}
                        >
                          <span
                            className="w-2 h-2 rounded-xs"
                            style={{ backgroundColor: lightOpt.swatchAccent }}
                          />
                          <span className="h-1.5 w-10 rounded-full bg-black/15" />
                        </div>
                      </div>

                      {/* Mitad Noche */}
                      <div
                        className="p-2.5 flex flex-col justify-between border-l border-black/10"
                        style={{ backgroundColor: darkOpt.swatchBg }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: darkOpt.swatchAccent }}
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: darkOpt.swatchSecondary }}
                          />
                        </div>
                        <div
                          className="h-5 rounded-md border border-white/10 px-1.5 flex items-center gap-1"
                          style={{ backgroundColor: darkOpt.swatchSurface }}
                        >
                          <span
                            className="w-2 h-2 rounded-xs"
                            style={{ backgroundColor: darkOpt.swatchAccent }}
                          />
                          <span className="h-1.5 w-10 rounded-full bg-white/20" />
                        </div>
                      </div>
                    </div>

                    {/* Nombre y descripción */}
                    <div className="px-4 pt-3 pb-2 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {family.name}
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                          {family.isNew ? (
                            <span className="text-[var(--pink-primary)]">
                              Nuevo ·{' '}
                            </span>
                          ) : null}
                          {family.collection}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                        {family.description}
                      </p>
                    </div>
                  </button>

                  {/* Selector directo Claro | Oscuro */}
                  <div className="px-4 pb-3.5 pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyTheme(family.lightId)}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors border ${
                        isLightActive
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      {isLightActive ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Sun className="w-3 h-3" />
                      )}
                      <span>Claro</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyTheme(family.darkId)}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors border ${
                        isDarkActive
                          ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                      }`}
                    >
                      {isDarkActive ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Moon className="w-3 h-3" />
                      )}
                      <span>Oscuro</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =============================================================== */}
      {/* PESTAÑA 3: NUBE, ALERTAS E INSTALACIÓN                          */}
      {/* =============================================================== */}
      {activeTab === 'cloud' && (
        <div className="space-y-5">
          {/* Sincronización en la Nube */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <div className="px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {cloudUser ? (
                  <Cloud className="w-4 h-4 text-[var(--income-color)] shrink-0" />
                ) : (
                  <CloudOff className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                )}
                <div>
                  <h2 className="text-sm font-bold text-[var(--text-primary)]">
                    Sincronización en la Nube (PC y Teléfono)
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Mantén tus movimientos, billeteras y metas respaldados con tu cuenta Google
                  </p>
                </div>
              </div>

              {!cloudUser ? (
                <button
                  type="button"
                  disabled={cloudAuthBusy}
                  onClick={onCloudSignIn}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50 self-start sm:self-auto"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>
                    {cloudAuthBusy ? 'Conectando...' : 'Iniciar sesión con Google'}
                  </span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <button
                    type="button"
                    disabled={cloudSyncStatus === 'syncing' || cloudAuthBusy}
                    onClick={onForceCloudSync}
                    className="px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[var(--pink-primary)] ${
                        cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Sincronizar ahora</span>
                  </button>
                  <button
                    type="button"
                    disabled={cloudAuthBusy}
                    onClick={onCloudSignOut}
                    className="px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--expense-color)] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              )}
            </div>

            <div className="px-6 py-4 space-y-2.5 text-xs">
              {cloudUser ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {cloudUser.photoURL && (
                      <img
                        src={cloudUser.photoURL}
                        alt={cloudUser.displayName || 'Cuenta'}
                        className="w-7 h-7 rounded-full border border-[var(--border-hairline)]"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {cloudUser.displayName || 'Cuenta Google'}
                      </span>{' '}
                      <span className="text-[var(--text-secondary)]">
                        ({cloudUser.email})
                      </span>
                    </div>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    Estado:{' '}
                    <strong
                      className={
                        cloudSyncStatus === 'error'
                          ? 'text-[var(--expense-color)]'
                          : 'text-[var(--income-color)]'
                      }
                    >
                      {cloudSyncStatus === 'syncing'
                        ? 'Sincronizando...'
                        : cloudSyncStatus === 'error'
                          ? 'Error de conexión'
                          : cloudLastSyncedAt
                            ? `Al día (${cloudLastSyncedAt})`
                            : 'Conectado'}
                    </strong>
                  </div>
                </div>
              ) : (
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  Actualmente trabajas en <strong>modo local</strong> (tus datos viven en este navegador). Conecta Google para respaldar automáticamente en la nube.
                </p>
              )}

              {cloudSyncError && (
                <div className="p-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-xs text-[var(--expense-color)]">
                  {cloudSyncError}
                </div>
              )}
            </div>
          </div>

          {/* Notificaciones Push */}
          <PushNotificationSettingsPanel
            appData={appData}
            locale={locale}
            showToast={showToast}
          />

          {/* Instalación PWA */}
          <PWAInstallButton variant="card" />
        </div>
      )}

      {/* =============================================================== */}
      {/* PESTAÑA 4: RESPALDOS, TASAS HISTÓRICAS Y SISTEMA               */}
      {/* =============================================================== */}
      {activeTab === 'system' && (
        <div className="space-y-5">
          {/* Bloque A: Respaldo JSON y Tasas Históricas */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <div className="px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Copias de Seguridad e Historial Cambiario
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Exporta o restaura tus datos en JSON e importa tablas históricas de tasas BCV
              </p>
            </div>

            <div className="divide-y divide-[var(--border-divider)]">
              {/* Exportar / Importar JSON */}
              <div className="px-6 py-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)] block">
                      Copia de seguridad completa (.JSON)
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Descarga todos tus registros o restaura un archivo guardado previamente
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onExportJson}
                      className="py-2 px-3.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="py-2 px-3.5 text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-input)] rounded-xl flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                      <span>Cargar JSON</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </div>
                </div>

                {importError && (
                  <div className="p-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-xs text-[var(--expense-text-dark)]">
                    Error al validar el archivo JSON: {importError}
                  </div>
                )}

                {pendingImportData && (
                  <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--pink-primary)] space-y-3">
                    <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                      Archivo de respaldo validado correctamente
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Contiene {pendingImportData.transactions.length} movimientos,{' '}
                      {pendingImportData.savings.length} registros de ahorro y{' '}
                      {pendingImportData.savingsGoals.length} metas. ¿Cómo deseas restaurarlo?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAppData(pendingImportData);
                          setPendingImportData(null);
                          showToast(
                            'Respaldo restaurado reemplazando los datos anteriores.',
                            'success'
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--pink-primary)] rounded-lg"
                      >
                        Reemplazar datos actuales
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppData((prev) =>
                            fusionarRespaldos(prev, pendingImportData)
                          );
                          setPendingImportData(null);
                          showToast(
                            'Respaldo fusionado sin duplicar registros.',
                            'success'
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--lavender-accent)] rounded-lg"
                      >
                        Fusionar sin duplicados
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingImportData(null)}
                        className="px-3 py-1.5 text-xs text-[var(--text-secondary)] border border-[var(--border-input)] rounded-lg"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Historial de tasas BCV */}
              <div className="px-6 py-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Historial de tasas diarias (JSON / Excel)
                      </span>
                      <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                        · {(appData.rateHistory || []).length} tasas guardadas
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Importa tasas pasadas para autocompletar la cotización exacta al registrar fechas anteriores
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => ratesFileInputRef.current?.click()}
                      className="py-2 px-3.5 text-xs font-semibold text-[var(--pink-primary)] bg-[var(--pink-light)] hover:opacity-90 rounded-xl flex items-center gap-1.5 transition-opacity whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Cargar tasas JSON / Excel</span>
                    </button>
                    <input
                      ref={ratesFileInputRef}
                      type="file"
                      accept=".json,.xls,.xlsx,.csv,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                      onChange={handleRatesFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRatesHistoryPanel((prev) => !prev)}
                      className="py-2 px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl transition-colors whitespace-nowrap"
                    >
                      {showRatesHistoryPanel
                        ? 'Ocultar detalles'
                        : 'Plantillas y meses'}
                    </button>
                  </div>
                </div>

                {ratesImportError && (
                  <div className="p-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-xs text-[var(--expense-text-dark)] flex items-center justify-between gap-2">
                    <span>{ratesImportError}</span>
                    <button
                      type="button"
                      onClick={() => setRatesImportError(null)}
                      className="text-xs font-semibold underline shrink-0"
                    >
                      Cerrar
                    </button>
                  </div>
                )}

                {pendingRatesImport && (
                  <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--pink-primary)] space-y-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--pink-primary)]">
                        Archivo procesado: {ratesImportFileName}
                      </span>
                      <h4 className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
                        {pendingRatesImport.items.length} tasas históricas detectadas ({pendingRatesImport.minDate} a {pendingRatesImport.maxDate})
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAppData((prev) => ({
                            ...prev,
                            rateHistory: fusionarTasasHistoricasEnHistorial(
                              prev.rateHistory || [],
                              pendingRatesImport.items,
                              false
                            ),
                          }));
                          const count = pendingRatesImport.items.length;
                          setPendingRatesImport(null);
                          showToast(
                            `Se fusionaron ${count} tasas históricas correctamente.`,
                            'success'
                          );
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[var(--pink-primary)] rounded-lg"
                      >
                        Fusionar con historial actual
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAppData((prev) => ({
                            ...prev,
                            rateHistory: fusionarTasasHistoricasEnHistorial(
                              prev.rateHistory || [],
                              pendingRatesImport.items,
                              true
                            ),
                          }));
                          const count = pendingRatesImport.items.length;
                          setPendingRatesImport(null);
                          showToast(
                            `Historial reemplazado con ${count} tasas históricas.`,
                            'success'
                          );
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-input)] rounded-lg"
                      >
                        Reemplazar historial
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingRatesImport(null)}
                        className="px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {showRatesHistoryPanel && (
                  <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        Plantillas descargables y meses cargados
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            descargarPlantillaExcelTasas(
                              officialRate ||
                                appData.settings.defaultExchangeRate ||
                                440
                            )
                          }
                          className="py-1.5 px-3 text-xs font-medium text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-input)] rounded-lg flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                          <span>Plantilla Excel (.xlsx)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            descargarPlantillaJsonTasas(
                              officialRate ||
                                appData.settings.defaultExchangeRate ||
                                440
                            )
                          }
                          className="py-1.5 px-3 text-xs font-medium text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-input)] rounded-lg flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                          <span>Plantilla JSON (.json)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowJsonFormatGuide((prev) => !prev)}
                          className="py-1.5 px-3 text-xs font-medium text-[var(--pink-primary)] bg-[var(--pink-light)]/60 rounded-lg"
                        >
                          {showJsonFormatGuide ? 'Ocultar ejemplo' : 'Ver formato'}
                        </button>
                      </div>
                    </div>

                    {showJsonFormatGuide && (
                      <p className="text-[11px] text-[var(--text-secondary)] bg-[var(--surface)] p-3 rounded-lg border border-[var(--border-hairline)]">
                        Tu archivo Excel o JSON solo necesita dos columnas o campos:{' '}
                        <code className="font-mono-tabular text-[var(--pink-primary)]">
                          fecha
                        </code>{' '}
                        (ej. <code className="font-mono-tabular">2026-08-01</code>) y{' '}
                        <code className="font-mono-tabular text-[var(--pink-primary)]">
                          tasa
                        </code>{' '}
                        (ej. <code className="font-mono-tabular">36.62</code>).
                      </p>
                    )}

                    {purchasingPowerSummary.tasasPromedioPorMes.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)]">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)]">
                              <th className="py-2 px-3">Mes</th>
                              <th className="py-2 px-3 text-right">Promedio</th>
                              <th className="py-2 px-3 text-right">Mín / Máx</th>
                              <th className="py-2 px-3 text-right">Registros</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-divider)]">
                            {purchasingPowerSummary.tasasPromedioPorMes
                              .slice(0, 6)
                              .map((m) => (
                                <tr key={m.monthKey}>
                                  <td className="py-1.5 px-3 font-medium text-[var(--text-primary)]">
                                    {formatearNombreMes(m.monthKey)} ({m.monthKey})
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono-tabular font-bold text-[var(--pink-primary)]">
                                    {formatearTasa(m.averageRate, locale)} Bs
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono-tabular text-[var(--text-secondary)]">
                                    {formatearTasa(m.minRate, locale)} /{' '}
                                    {formatearTasa(m.maxRate, locale)} Bs
                                  </td>
                                  <td className="py-1.5 px-3 text-right font-mono-tabular text-[var(--text-primary)]">
                                    {m.sampleCount}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bloque B: Utilidades, Documentación y Zona de Riesgo */}
          <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <div className="px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Mantenimiento y Documentación
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Herramientas de diagnóstico, datos de demostración y restablecimiento
              </p>
            </div>

            <div className="divide-y divide-[var(--border-divider)]">
              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Utilidades de datos y demostración
                  </span>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Carga datos de ejemplo o recalcula movimientos antiguos en Bs a la tasa actual
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRecalculateHistoricalVes}
                    className="py-2 px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-xl transition-colors whitespace-nowrap"
                  >
                    Recalcular históricos VES
                  </button>
                  <button
                    type="button"
                    onClick={onLoadDemoData}
                    className="py-2 px-3.5 text-xs font-semibold text-[var(--lavender-text)] bg-[var(--lavender-soft)] hover:opacity-90 rounded-xl transition-opacity inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Cargar datos de ejemplo</span>
                  </button>
                </div>
              </div>

              <div className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block">
                    Documentación del Proyecto (.PDF)
                  </span>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Guía completa explicando arquitectura, módulos y ejecución independiente
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadProjectGuidePdf();
                    showToast('Guía del proyecto descargada en formato PDF.', 'success');
                  }}
                  className="py-2 px-3.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Descargar Guía PDF</span>
                </button>
              </div>

              {/* Zona de riesgo: Restablecer */}
              <div className="px-6 py-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-[var(--expense-color)] block">
                      Restablecer aplicación de fábrica
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Elimina todos los movimientos, ahorros, metas y cuentas guardadas en este navegador
                    </p>
                  </div>
                  {deleteStep === 0 && (
                    <button
                      type="button"
                      onClick={() => setDeleteStep(1)}
                      className="py-2 px-3.5 text-xs font-semibold text-[var(--expense-color)] bg-[var(--expense-bg)] hover:opacity-90 rounded-xl transition-opacity inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Borrar todos los datos</span>
                    </button>
                  )}
                </div>

                {deleteStep === 1 && (
                  <div className="p-3.5 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] space-y-2.5">
                    <p className="text-xs text-[var(--expense-text-dark)] font-medium">
                      Confirmación 1 de 2: ¿Confirmas que deseas borrar todos tus movimientos, ahorros, metas y presupuestos?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setDeleteStep(2)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--expense-color)] rounded-lg"
                      >
                        Sí, continuar al paso final
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteStep(0)}
                        className="px-3 py-1.5 text-xs text-[var(--text-secondary)] bg-[var(--surface)] rounded-lg border border-[var(--border-input)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {deleteStep === 2 && (
                  <div className="p-3.5 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-color)] space-y-2.5">
                    <p className="text-xs text-[var(--expense-text-dark)] font-bold">
                      Confirmación definitiva (2 de 2): Esta acción eliminará todos los registros guardados. ¿Confirmas el borrado total?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const clean = createInitialAppData();
                          clean.settings.lastOfficialRate = officialRate;
                          clean.settings.lastOfficialRateDate =
                            appData.settings.lastOfficialRateDate;
                          clean.settings.themeMode = appData.settings.themeMode;
                          setAppData(clean);
                          setDeleteStep(0);
                          showToast(
                            'Todos los registros financieros fueron eliminados.',
                            'info'
                          );
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[var(--expense-color)] rounded-lg"
                      >
                        Confirmar borrado definitivo
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteStep(0)}
                        className="px-3 py-1.5 text-xs text-[var(--text-secondary)] bg-[var(--surface)] rounded-lg border border-[var(--border-input)]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
