import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Briefcase,
  Calculator,
  Calendar,
  CreditCard,
  Download,
  Edit3,
  Copy,
  FolderKanban,
  Heart,
  Layers,
  LayoutDashboard,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Upload,
  Wallet,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Landmark,
  Gift,
  HeartHandshake,
  ShoppingBag,
  Smartphone,
  CheckSquare,
  CalendarClock,
  ArrowLeftRight,
  ArrowRight,
  FileText,
  Printer,
  Shield,
  Utensils,
  Compass,
  Check,
  ChevronDown,
  Star,
  ArrowUp,
  ArrowDown,
  Percent,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Tag,
  Sprout,
  Droplets,
  ListTodo,
} from 'lucide-react';
import {
  AppDataSchema,
  BcvRateResponse,
  Category,
  CategoryType,
  CreditInstallment,
  CreditPurchase,
  CurrencyCode,
  Debt,
  DebtPayment,
  LoanKind,
  MonthlyBudget,
  NavigationSection,
  P2POperation,
  RateHistoryEntry,
  SavingsGoal,
  SavingsMovement,
  TaskItem,
  ThemeMode,
  Transaction,
  TransactionStatus,
  TransactionType,
  WalletAccount,
  WalletKind,
  WishlistItem,
  WishlistPriority,
  WishlistStatus,
} from './types/finance';
import {
  createInitialAppData,
  generateDemoDataset,
  INITIAL_WALLETS,
} from './data/defaultData';
import {
  formatearEquivalenciaTasa,
  formatearMonto,
  formatearPorcentaje,
  formatearTasa,
  obtenerTasaBCV,
} from './services/bcvApi';
import {
  AnalisisPoderAdquisitivoResult,
  calcularAnalisisPoderAdquisitivo,
  calcularDistribucionPorCategoria,
  calcularEquivalenteUsd,
  calcularEstadoDeuda,
  calcularEstadoPresupuestoPorCategoria,
  calcularProgresoMeta,
  calcularPulsoDashboard,
  calcularResumenBilleteras,
  calcularResumenFinanciero,
  calcularResumenPrestamos,
  calcularSaldoProyectado,
  compararRegistrosConHoraRecientesPrimero,
  compararTransaccionesRecientesPrimero,
  esBilleteraEfectivo,
  esTransaccionCompletada,
  formatearNombreMes,
  obtenerFechaEfectivaContableTransaccion,
  obtenerFechaLocalIso,
  obtenerIdCategoriaComisionBancaria,
  obtenerInfoHoraProcesoTransaccion,
  obtenerMesLocalIso,
  obtenerSerieMensual,
  ResumenBilleteraItem,
} from './utils/calculations';
import {
  cargarDatosLocalStorage,
  fusionarRespaldos,
  generarArchivoRespaldoJson,
  guardarDatosLocalStorage,
  guardarUltimaSincNubeMs,
  guardarUltimoCambioLocalMs,
  obtenerUltimaSincNubeMs,
  obtenerUltimoCambioLocalMs,
  StorageService,
  validarYNormalizarRespaldo,
} from './utils/storage';
import {
  formatearFechaDisplayDesdeIso,
  normalizarFechaHistorica,
  obtenerFechaHoraVenezuela,
  obtenerProximoDiaHabilVenezuela,
  obtenerTasaExactaEnHistorial,
  obtenerTasaPorFecha,
  registrarTasaDelDiaEnHistorial,
  sumarDiasIso,
} from './utils/historicalRatesImporter';
import {
  BudgetComparisonChart,
  CategoryDonutChart,
  IncomeVsExpenseBarChart,
  MonthlyBalanceLineChart,
} from './components/ChartsView';
import {
  TransactionModal,
  PresetTransactionValues,
} from './components/TransactionModal';
import { GoalModal, SavingsModal } from './components/SavingsAndGoalsModals';
import { WishlistModal } from './components/WishlistModal';
import { WishlistView } from './components/WishlistView';
import { StatisticsModuleView } from './components/StatisticsView';
import { UsdToVesHelper } from './components/UsdToVesHelper';
import { CoupleFinanceView } from './components/CoupleFinanceView';
import { ImportSharedExpensesModal } from './components/ImportSharedExpensesModal';
import {
  InstallmentsModuleView,
  PayInstallmentModal,
} from './components/InstallmentsModuleView';
import {
  calcularResumenComprasACuotas,
  PayInstallmentInput,
  registrarPagoCuotaEnAppData,
} from './utils/installmentsController';
import {
  P2PExchangeView,
  SettleP2PModal,
} from './components/P2PExchangeView';
import {
  calcularResumenP2P,
  liquidarOperacionP2P,
  SettleP2POperationInput,
} from './utils/p2pController';
import {
  OfflineIndicator,
  PWAInstallButton,
} from './components/PWAInstallPrompt';
import { SubscriptionsModuleView } from './components/SubscriptionsModuleView';
import {
  AppCreditsDashboardWidget,
  AppCreditsModuleView,
} from './components/AppCreditsModuleView';
import {
  MarketDashboardWidget,
  MarketListView,
} from './components/MarketListView';
import { QuickPaymentFeeCalculator } from './components/QuickPaymentFeeCalculator';
import { TransferNetCalculatorTool } from './components/TransferNetCalculatorTool';
import { HistoricalRateCalendarTool } from './components/HistoricalRateCalendarTool';
import {
  PushNotificationBellButton,
  PushNotificationModal,
} from './components/PushNotificationCenter';
import { SettingsView } from './components/SettingsView';
import { TransactionsModuleView } from './components/MovementsView';
import { THEME_OPTIONS } from './data/themes';
import {
  getPushEnvironmentStatus,
  loadPushNotificationConfig,
  PushNotificationConfig,
  scanPushReminders,
  syncAndDispatchDueReminders,
} from './services/pushNotifications';
import { WalletsModuleView } from './components/WalletsModuleView';
import { MonthlyReportPdfView } from './components/MonthlyReportPdfView';
import { AssetVaultView } from './components/AssetVaultView';
import { RomanceBudgetView } from './components/RomanceBudgetView';
import { YearlyWrappedModal } from './components/YearlyWrappedModal';
import {
  TrophyRoomContent,
  TrophyRoomModal,
} from './components/TrophyRoomModal';
import { WeeklyMenuPlannerView } from './components/WeeklyMenuPlannerView';
import { PlantsCareView } from './components/PlantsCareView';
import {
  formatPlantShortDate,
  registerPlantWatering,
  sortPlantsByUrgency,
} from './utils/plantsHelper';
import { TasksView } from './components/TasksView';
import {
  formatShortSpanishDate,
  getDaysDiffFromToday,
  getTasksDueTodayOrOverdue,
  toggleCompleteTask,
} from './utils/tasksHelper';
import { GuidedTourOverlay } from './components/GuidedTourOverlay';
import { UpcomingPaymentsView } from './components/UpcomingPaymentsView';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
  User,
} from './firebase';
import {
  CloudVaultSnapshot,
  buildVaultSlices,
  ensureUserProfile,
  fetchCloudVaultSnapshot,
  hasSubstantialLocalData,
  subscribeCloudVault,
  syncSlicesToFirestore,
} from './services/cloudSync';
import {
  CloudAccountModal,
  CloudSyncConflictInfo,
  CloudSyncConflictModal,
} from './components/CloudSyncModals';
import { usePrivacyMode } from './contexts/PrivacyContext';
import { PriceTrackerTool } from './components/PriceTrackerTool';
import {
  editarObservacionPrecioEnAppData,
  PriceObservation,
  renombrarProductoEnAppData,
} from './utils/priceTracker';

export { THEME_OPTIONS };

export function App() {
  const { isPrivacyMode, togglePrivacyMode, displayMonto } = usePrivacyMode();
  const [appData, setAppData] = useState<AppDataSchema>(() =>
    cargarDatosLocalStorage()
  );
  const [activeSection, setActiveSection] =
    useState<NavigationSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [favoriteSections, setFavoriteSections] = useState<NavigationSection[]>(
    () => {
      try {
        const raw = localStorage.getItem('mis_finanzas_sidebar_favorites_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed as NavigationSection[];
          }
        }
      } catch {
        // ignore storage read error
      }
      return ['movements', 'wallets', 'installments'];
    }
  );
  const [favoritesModalOpen, setFavoritesModalOpen] = useState(false);
  const [favoritesSearch, setFavoritesSearch] = useState('');

  const isInitialFavMountRef = useRef<boolean>(true);
  const skipFavStampRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem(
        'mis_finanzas_sidebar_favorites_v1',
        JSON.stringify(favoriteSections)
      );
    } catch {
      // ignore storage write error
    }
    if (isInitialFavMountRef.current) {
      isInitialFavMountRef.current = false;
      return;
    }
    if (skipFavStampRef.current) {
      skipFavStampRef.current = false;
      return;
    }
    guardarUltimoCambioLocalMs(Date.now());
  }, [favoriteSections]);

  const toggleFavoriteSection = (sectionId: NavigationSection) => {
    setFavoriteSections((prev) =>
      prev.includes(sectionId)
        ? prev.filter((id) => id !== sectionId)
        : [...prev, sectionId]
    );
  };

  const moveFavoriteSection = (
    sectionId: NavigationSection,
    direction: 'up' | 'down'
  ) => {
    setFavoriteSections((prev) => {
      const idx = prev.indexOf(sectionId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const currentTheme: ThemeMode = appData.settings.themeMode || 'rose';

  // Sincronizar el atributo data-theme y la clase .dark en document.documentElement
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
    document.documentElement.classList.toggle(
      'dark',
      currentTheme.startsWith('dark')
    );
  }, [currentTheme]);

  // Periodo seleccionado en Dashboard y Presupuesto (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    obtenerMesLocalIso()
  );

  // Estado de la consulta manual a la API del BCV
  const [rateLoading, setRateLoading] = useState<boolean>(false);
  const [rateStatusMsg, setRateStatusMsg] = useState<string>(() =>
    appData.settings.lastOfficialRate
      ? 'Usando última tasa guardada · Pulsa «Actualizar tasa» para consultar BCV'
      : 'Pulsa «Actualizar tasa» cuando desees consultar el BCV'
  );
  const [rateFetchError, setRateFetchError] = useState<string | null>(null);

  // Notificaciones discretas en la interfaz
  const [toast, setToast] = useState<{
    text: string;
    kind: 'success' | 'error' | 'info';
  } | null>(null);

  const showToast = (
    text: string,
    kind: 'success' | 'error' | 'info' = 'success'
  ) => {
    setToast({ text, kind });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const isInitialLocalMountRef = useRef<boolean>(true);
  const skipLocalStampRef = useRef<boolean>(false);

  // Guardar automáticamente en localStorage y registrar marca temporal solo ante cambios locales reales
  useEffect(() => {
    guardarDatosLocalStorage(appData);
    if (isInitialLocalMountRef.current) {
      isInitialLocalMountRef.current = false;
      return;
    }
    if (skipLocalStampRef.current) {
      skipLocalStampRef.current = false;
      return;
    }
    guardarUltimoCambioLocalMs(Date.now());
  }, [appData]);

  // =========================================================================
  // SINCRONIZACIÓN EN LA NUBE (FIREBASE AUTH + FIRESTORE MULTIDISPOSITIVO)
  // =========================================================================
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'idle' | 'syncing' | 'synced' | 'error'
  >('idle');
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(
    null
  );
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [cloudAuthBusy, setCloudAuthBusy] = useState<boolean>(false);
  const [cloudAccountModalOpen, setCloudAccountModalOpen] =
    useState<boolean>(false);
  const [cloudConflictState, setCloudConflictState] = useState<{
    snapshot: CloudVaultSnapshot;
    info: CloudSyncConflictInfo;
  } | null>(null);
  const [cloudBootstrapped, setCloudBootstrapped] = useState<boolean>(false);

  const cloudReadyToPushRef = useRef<boolean>(false);
  const cloudSliceHashesRef = useRef<Map<string, string>>(new Map());
  const cloudSliceKeysRef = useRef<Set<string>>(new Set());
  const appDataRef = useRef<AppDataSchema>(appData);
  const favoriteSectionsRef = useRef<NavigationSection[]>(favoriteSections);
  const isApplyingRemoteRef = useRef<boolean>(false);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const cloudUnsubscribeRef = useRef<(() => void) | null>(null);
  const userInitiatedSignInRef = useRef<boolean>(false);

  useEffect(() => {
    appDataRef.current = appData;
  }, [appData]);

  useEffect(() => {
    favoriteSectionsRef.current = favoriteSections;
  }, [favoriteSections]);

  const formatSyncDateTime = (ms: number = Date.now()) =>
    new Date(ms).toLocaleString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const attachCloudListener = (uid: string) => {
    if (cloudUnsubscribeRef.current) {
      cloudUnsubscribeRef.current();
      cloudUnsubscribeRef.current = null;
    }
    cloudUnsubscribeRef.current = subscribeCloudVault(
      uid,
      (remoteSnap) => {
        if (!cloudReadyToPushRef.current || remoteSnap.isEmpty) return;

        // Verificar si realmente cambió algún slice respecto a nuestro último estado sincronizado
        let hasDiff =
          remoteSnap.sliceHashes.size !== cloudSliceHashesRef.current.size;
        if (!hasDiff) {
          for (const [k, h] of remoteSnap.sliceHashes.entries()) {
            if (cloudSliceHashesRef.current.get(k) !== h) {
              hasDiff = true;
              break;
            }
          }
        }
        if (!hasDiff) return;

        cloudSliceHashesRef.current = remoteSnap.sliceHashes;
        cloudSliceKeysRef.current = remoteSnap.sliceKeys;

        if (remoteSnap.appData) {
          const remoteMs = remoteSnap.latestUpdatedAtMs || Date.now();
          isApplyingRemoteRef.current = true;
          skipLocalStampRef.current = true;
          setAppData(remoteSnap.appData);
          if (remoteSnap.favoriteSections) {
            skipFavStampRef.current = true;
            setFavoriteSections(remoteSnap.favoriteSections);
          }
          guardarUltimoCambioLocalMs(remoteMs);
          guardarUltimaSincNubeMs(remoteMs);
          setCloudSyncStatus('synced');
          setCloudLastSyncedAt(formatSyncDateTime(remoteMs));
        }
      },
      (err) => {
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'Error de sincronización en tiempo real.'
        );
      }
    );
  };

  useEffect(() => {
    testFirestoreConnection();

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (cloudUnsubscribeRef.current) {
        cloudUnsubscribeRef.current();
        cloudUnsubscribeRef.current = null;
      }
      cloudReadyToPushRef.current = false;

      if (!user) {
        setCloudUser(null);
        setCloudSyncStatus('idle');
        setCloudLastSyncedAt(null);
        setCloudSyncError(null);
        setCloudConflictState(null);
        setCloudBootstrapped(true);
        cloudSliceHashesRef.current = new Map();
        cloudSliceKeysRef.current = new Set();
        return;
      }

      if (!user.emailVerified) {
        setCloudSyncStatus('error');
        setCloudSyncError(
          'Tu cuenta de Google debe tener el correo verificado para sincronizar.'
        );
        setCloudBootstrapped(true);
        await signOutFirebase();
        return;
      }

      setCloudUser(user);
      setCloudSyncStatus('syncing');
      setCloudSyncError(null);
      setCloudBootstrapped(false);

      try {
        await ensureUserProfile(user, appDataRef.current.schemaVersion);
        const cloudSnap = await fetchCloudVaultSnapshot(user.uid);

        if (cloudSnap.isEmpty) {
          const uploadRes = await syncSlicesToFirestore(
            user.uid,
            appDataRef.current,
            favoriteSectionsRef.current,
            new Map(),
            new Set()
          );
          const nowMs = Date.now();
          cloudSliceHashesRef.current = uploadRes.nextHashes;
          cloudSliceKeysRef.current = uploadRes.nextKeys;
          guardarUltimaSincNubeMs(nowMs);
          if (obtenerUltimoCambioLocalMs() === 0) {
            guardarUltimoCambioLocalMs(nowMs);
          }
          cloudReadyToPushRef.current = true;
          setCloudBootstrapped(true);
          attachCloudListener(user.uid);
          setCloudSyncStatus('synced');
          setCloudLastSyncedAt(formatSyncDateTime(nowMs));
          if (userInitiatedSignInRef.current) {
            userInitiatedSignInRef.current = false;
            showToast(
              'Nube activada: tus datos locales se respaldaron en tu cuenta.',
              'success'
            );
          }
          return;
        }

        const cloudUpdatedAtMs = cloudSnap.latestUpdatedAtMs || 0;
        const localUpdatedAtMs = obtenerUltimoCambioLocalMs();

        // Comparar estado local actual vs nube (usando hashes canónicos e incluyendo versión normalizada)
        const localSlices = buildVaultSlices(
          appDataRef.current,
          favoriteSectionsRef.current
        );
        let matchesCloud = localSlices.size === cloudSnap.sliceHashes.size;
        if (matchesCloud) {
          for (const [k, s] of localSlices.entries()) {
            if (cloudSnap.sliceHashes.get(k) !== s.hash) {
              matchesCloud = false;
              break;
            }
          }
        }
        if (!matchesCloud && cloudSnap.appData) {
          const normalizedCloudSlices = buildVaultSlices(
            cloudSnap.appData,
            cloudSnap.favoriteSections ?? favoriteSectionsRef.current
          );
          let matchesNormalizedCloud =
            localSlices.size === normalizedCloudSlices.size;
          if (matchesNormalizedCloud) {
            for (const [k, s] of localSlices.entries()) {
              if (normalizedCloudSlices.get(k)?.hash !== s.hash) {
                matchesNormalizedCloud = false;
                break;
              }
            }
          }
          if (matchesNormalizedCloud) {
            matchesCloud = true;
          }
        }

        if (matchesCloud) {
          const syncRefMs = cloudUpdatedAtMs || localUpdatedAtMs || Date.now();
          cloudSliceHashesRef.current = cloudSnap.sliceHashes;
          cloudSliceKeysRef.current = cloudSnap.sliceKeys;
          guardarUltimaSincNubeMs(syncRefMs);
          if (localUpdatedAtMs === 0) {
            guardarUltimoCambioLocalMs(syncRefMs);
          }
          cloudReadyToPushRef.current = true;
          setCloudBootstrapped(true);
          attachCloudListener(user.uid);
          setCloudSyncStatus('synced');
          setCloudLastSyncedAt(formatSyncDateTime(syncRefMs));
          userInitiatedSignInRef.current = false;
          return;
        }

        const localHasRealData = hasSubstantialLocalData(appDataRef.current);
        const isFirstManualSignInOnUnstampedDevice =
          userInitiatedSignInRef.current &&
          localUpdatedAtMs === 0 &&
          localHasRealData &&
          cloudUpdatedAtMs > 0;

        // Si los datos locales tienen una fecha y hora más reciente que la nube, subirlos automáticamente
        if (localUpdatedAtMs > cloudUpdatedAtMs) {
          const uploadRes = await syncSlicesToFirestore(
            user.uid,
            appDataRef.current,
            favoriteSectionsRef.current,
            cloudSnap.sliceHashes,
            cloudSnap.sliceKeys
          );
          const syncedMs = Date.now();
          cloudSliceHashesRef.current = uploadRes.nextHashes;
          cloudSliceKeysRef.current = uploadRes.nextKeys;
          guardarUltimaSincNubeMs(syncedMs);
          guardarUltimoCambioLocalMs(syncedMs);
          cloudReadyToPushRef.current = true;
          setCloudBootstrapped(true);
          attachCloudListener(user.uid);
          setCloudSyncStatus('synced');
          setCloudLastSyncedAt(formatSyncDateTime(syncedMs));
          userInitiatedSignInRef.current = false;
          showToast(
            `Cambios locales más recientes subidos automáticamente a la nube (${formatSyncDateTime(localUpdatedAtMs)}).`,
            'success'
          );
          return;
        }

        // Si no es un primer inicio manual con datos locales sin fecha, usar la nube automáticamente cuando sea más reciente o igual
        if (
          cloudSnap.appData &&
          !isFirstManualSignInOnUnstampedDevice &&
          (!localHasRealData || cloudUpdatedAtMs >= localUpdatedAtMs)
        ) {
          const resolvedCloudMs = cloudUpdatedAtMs || Date.now();
          isApplyingRemoteRef.current = true;
          skipLocalStampRef.current = true;
          cloudSliceHashesRef.current = cloudSnap.sliceHashes;
          cloudSliceKeysRef.current = cloudSnap.sliceKeys;
          setAppData(cloudSnap.appData);
          if (cloudSnap.favoriteSections) {
            skipFavStampRef.current = true;
            setFavoriteSections(cloudSnap.favoriteSections);
          }
          guardarUltimoCambioLocalMs(resolvedCloudMs);
          guardarUltimaSincNubeMs(resolvedCloudMs);
          cloudReadyToPushRef.current = true;
          setCloudBootstrapped(true);
          attachCloudListener(user.uid);
          setCloudSyncStatus('synced');
          setCloudLastSyncedAt(formatSyncDateTime(resolvedCloudMs));
          const wasManualSignIn = userInitiatedSignInRef.current;
          userInitiatedSignInRef.current = false;
          showToast(
            !localHasRealData
              ? 'Datos descargados automáticamente desde tu nube.'
              : `Sincronizado automáticamente con tu respaldo más reciente en la nube (${formatSyncDateTime(resolvedCloudMs)}).`,
            wasManualSignIn ? 'success' : 'info'
          );
          return;
        }

        // Únicamente preguntar en un primer inicio de sesión manual sobre un navegador con datos locales sin fecha previa
        userInitiatedSignInRef.current = false;
        setCloudSyncStatus('idle');
        setCloudBootstrapped(true);
        setCloudConflictState({
          snapshot: cloudSnap,
          info: {
            cloudTxnCount: cloudSnap.appData?.transactions.length || 0,
            cloudWalletCount: cloudSnap.appData?.wallets.length || 0,
            localTxnCount: appDataRef.current.transactions.length,
            localWalletCount: appDataRef.current.wallets.length,
            cloudUpdatedAtMs,
            localUpdatedAtMs: localUpdatedAtMs || obtenerUltimaSincNubeMs(),
          },
        });
      } catch (err) {
        setCloudBootstrapped(true);
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con Firestore.'
        );
      }
    });

    return () => {
      unsubAuth();
      if (cloudUnsubscribeRef.current) {
        cloudUnsubscribeRef.current();
        cloudUnsubscribeRef.current = null;
      }
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, []);

  // Auto-sincronización incremental con debounce cuando cambian appData o favoritos
  useEffect(() => {
    if (!cloudUser || !cloudReadyToPushRef.current) return;
    if (isApplyingRemoteRef.current) {
      isApplyingRemoteRef.current = false;
      return;
    }

    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }

    cloudSyncTimerRef.current = window.setTimeout(async () => {
      if (!cloudUser || !cloudReadyToPushRef.current) return;
      try {
        setCloudSyncStatus('syncing');
        const res = await syncSlicesToFirestore(
          cloudUser.uid,
          appDataRef.current,
          favoriteSectionsRef.current,
          cloudSliceHashesRef.current,
          cloudSliceKeysRef.current
        );
        cloudSliceHashesRef.current = res.nextHashes;
        cloudSliceKeysRef.current = res.nextKeys;
        setCloudSyncStatus('synced');
        setCloudSyncError(null);
        if (res.writtenCount > 0 || res.deletedCount > 0) {
          const nowMs = Date.now();
          guardarUltimaSincNubeMs(nowMs);
          setCloudLastSyncedAt(formatSyncDateTime(nowMs));
        }
      } catch (err) {
        setCloudSyncStatus('error');
        setCloudSyncError(
          err instanceof Error
            ? err.message
            : 'Error al guardar cambios en la nube.'
        );
      }
    }, 700);
  }, [appData, favoriteSections, cloudUser]);

  const handleCloudSignIn = async () => {
    setCloudAuthBusy(true);
    setCloudSyncError(null);
    userInitiatedSignInRef.current = true;
    try {
      await signInWithGooglePopup();
      setCloudAccountModalOpen(false);
    } catch (err) {
      userInitiatedSignInRef.current = false;
      const msg =
        err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      setCloudSyncError(msg);
      showToast('No se pudo completar el inicio de sesión con Google.', 'error');
    } finally {
      setCloudAuthBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setCloudAuthBusy(true);
    try {
      cloudReadyToPushRef.current = false;
      await signOutFirebase();
      setCloudAccountModalOpen(false);
      showToast(
        'Sesión cerrada. Tus datos siguen guardados localmente en este navegador.',
        'info'
      );
    } finally {
      setCloudAuthBusy(false);
    }
  };

  const handleForceCloudSyncNow = async () => {
    if (!cloudUser || !cloudReadyToPushRef.current) return;
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);
    try {
      const res = await syncSlicesToFirestore(
        cloudUser.uid,
        appDataRef.current,
        favoriteSectionsRef.current,
        cloudSliceHashesRef.current,
        cloudSliceKeysRef.current
      );
      const nowMs = Date.now();
      cloudSliceHashesRef.current = res.nextHashes;
      cloudSliceKeysRef.current = res.nextKeys;
      guardarUltimaSincNubeMs(nowMs);
      setCloudSyncStatus('synced');
      setCloudLastSyncedAt(formatSyncDateTime(nowMs));
      showToast('Sincronización con la nube completada.', 'success');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(
        err instanceof Error ? err.message : 'Error al sincronizar.'
      );
    }
  };

  const handleResolveCloudConflict = async (
    choice: 'cloud' | 'local' | 'merge'
  ) => {
    if (!cloudUser || !cloudConflictState) return;
    const { snapshot } = cloudConflictState;
    setCloudAuthBusy(true);
    setCloudSyncStatus('syncing');
    setCloudSyncError(null);

    try {
      if (choice === 'cloud' && snapshot.appData) {
        const cloudMs = snapshot.latestUpdatedAtMs || Date.now();
        isApplyingRemoteRef.current = true;
        skipLocalStampRef.current = true;
        cloudSliceHashesRef.current = snapshot.sliceHashes;
        cloudSliceKeysRef.current = snapshot.sliceKeys;
        setAppData(snapshot.appData);
        if (snapshot.favoriteSections) {
          skipFavStampRef.current = true;
          setFavoriteSections(snapshot.favoriteSections);
        }
        guardarUltimoCambioLocalMs(cloudMs);
        guardarUltimaSincNubeMs(cloudMs);
        cloudReadyToPushRef.current = true;
        attachCloudListener(cloudUser.uid);
        setCloudConflictState(null);
        setCloudSyncStatus('synced');
        setCloudLastSyncedAt(formatSyncDateTime(cloudMs));
        showToast('Se cargaron los datos de tu nube.', 'success');
      } else if (choice === 'local') {
        const res = await syncSlicesToFirestore(
          cloudUser.uid,
          appDataRef.current,
          favoriteSectionsRef.current,
          new Map(),
          snapshot.sliceKeys
        );
        const nowMs = Date.now();
        cloudSliceHashesRef.current = res.nextHashes;
        cloudSliceKeysRef.current = res.nextKeys;
        guardarUltimaSincNubeMs(nowMs);
        guardarUltimoCambioLocalMs(nowMs);
        cloudReadyToPushRef.current = true;
        attachCloudListener(cloudUser.uid);
        setCloudConflictState(null);
        setCloudSyncStatus('synced');
        setCloudLastSyncedAt(formatSyncDateTime(nowMs));
        showToast('Se subieron tus datos locales a la nube.', 'success');
      } else if (choice === 'merge' && snapshot.appData) {
        const mergedData = fusionarRespaldos(
          snapshot.appData,
          appDataRef.current
        );
        const mergedFavs = Array.from(
          new Set([
            ...(snapshot.favoriteSections || []),
            ...favoriteSectionsRef.current,
          ])
        );
        isApplyingRemoteRef.current = true;
        skipLocalStampRef.current = true;
        setAppData(mergedData);
        skipFavStampRef.current = true;
        setFavoriteSections(mergedFavs);

        const res = await syncSlicesToFirestore(
          cloudUser.uid,
          mergedData,
          mergedFavs,
          snapshot.sliceHashes,
          snapshot.sliceKeys
        );
        const nowMs = Date.now();
        cloudSliceHashesRef.current = res.nextHashes;
        cloudSliceKeysRef.current = res.nextKeys;
        guardarUltimaSincNubeMs(nowMs);
        guardarUltimoCambioLocalMs(nowMs);
        cloudReadyToPushRef.current = true;
        attachCloudListener(cloudUser.uid);
        setCloudConflictState(null);
        setCloudSyncStatus('synced');
        setCloudLastSyncedAt(formatSyncDateTime(nowMs));
        showToast(
          'Datos locales y de la nube fusionados correctamente.',
          'success'
        );
      }
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(
        err instanceof Error ? err.message : 'Error resolviendo sincronización.'
      );
    } finally {
      setCloudAuthBusy(false);
    }
  };

  // Modales de Movimientos, Ahorros y Metas
  const [txnModalOpen, setTxnModalOpen] = useState(false);
  const [txnModalInitialType, setTxnModalInitialType] =
    useState<TransactionType>('expense');
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);

  const [savingsModalOpen, setSavingsModalOpen] = useState(false);
  const [editingSavings, setEditingSavings] = useState<SavingsMovement | null>(
    null
  );

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);

  // Modal y estados de Lista de Deseos (Wishlist)
  const [wishlistModalOpen, setWishlistModalOpen] = useState(false);
  const [editingWish, setEditingWish] = useState<WishlistItem | null>(null);
  const [presetTxnValues, setPresetTxnValues] =
    useState<PresetTransactionValues | null>(null);
  const [pendingWishlistPurchase, setPendingWishlistPurchase] =
    useState<WishlistItem | null>(null);

  // Modal de Importación de Gastos Compartidos (JSON de Finanzas en Pareja)
  const [importSharedModalOpen, setImportSharedModalOpen] = useState(false);

  // Modal de Cápsula del Tiempo Financiera (Estilo Spotify Wrapped)
  const [wrappedModalOpen, setWrappedModalOpen] = useState(false);

  // Modal Lanzador Universal "+ Nuevo" (¿Qué deseas hacer o registrar?)
  const [quickCreateModalOpen, setQuickCreateModalOpen] = useState(false);
  const [moduleAutoOpenTrigger, setModuleAutoOpenTrigger] = useState(0);

  // Modal y Motor de Evaluación de Sala de Trofeos y Logros (Gamificación)
  const [trophyModalOpen, setTrophyModalOpen] = useState(false);
  const achievementsEvaluation = useMemo(
    () => StorageService.checkAchievements(appData),
    [appData, activeSection]
  );

  // Ejecutar checkAchievements() al cargar el Dashboard y persistir los IDs desbloqueados
  useEffect(() => {
    if (activeSection === 'dashboard') {
      StorageService.checkAchievements(appData);
    }
  }, [activeSection, appData]);

  // Tour Guiado / Onboarding Interactivo (inicia automáticamente si es la primera vez)
  const [guidedTourOpen, setGuidedTourOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!StorageService.getHasSeenTutorial()) {
      const timer = window.setTimeout(() => {
        setActiveSection('dashboard');
        setGuidedTourOpen(true);
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const handleStartGuidedTour = () => {
    setMobileMenuOpen(false);
    setActiveSection('dashboard');
    setGuidedTourOpen(true);
  };

  // Centro de Notificaciones Push (PWA Service Worker: Créditos de Apps + Suscripciones)
  const [pushCenterOpen, setPushCenterOpen] = useState(false);
  const [pushConfig, setPushConfig] = useState<PushNotificationConfig>(() =>
    loadPushNotificationConfig()
  );
  const [pushPermission, setPushPermission] = useState<string>('default');

  const activePushReminders = useMemo(
    () => scanPushReminders(appData, pushConfig),
    [appData, pushConfig]
  );

  // Escuchar cambios en la configuración Push y mensajes desde el Service Worker de la PWA
  useEffect(() => {
    getPushEnvironmentStatus().then((st) => setPushPermission(st.permission));

    // Soporte de navegación por parámetro ?section=app_credits, subscriptions, plants o tasks al abrir desde Push
    const params = new URLSearchParams(window.location.search);
    const requestedSection = params.get('section');
    if (
      requestedSection === 'app_credits' ||
      requestedSection === 'subscriptions' ||
      requestedSection === 'plants' ||
      requestedSection === 'tasks'
    ) {
      setActiveSection(requestedSection);
    }

    const handlePushConfigUpdated = () => {
      setPushConfig(loadPushNotificationConfig());
      getPushEnvironmentStatus().then((st) => setPushPermission(st.permission));
    };
    window.addEventListener('push-config-updated', handlePushConfigUpdated);

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'SW_NOTIFICATION_CLICK' && msg.section) {
        setActiveSection(msg.section as NavigationSection);
        setPushCenterOpen(false);
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener(
        'message',
        handleServiceWorkerMessage
      );
    }

    return () => {
      window.removeEventListener(
        'push-config-updated',
        handlePushConfigUpdated
      );
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener(
          'message',
          handleServiceWorkerMessage
        );
      }
    };
  }, []);

  // Sincronizar vencimientos y recordatorios (incluyendo riego de matas) con el Service Worker y disparar avisos en hora
  useEffect(() => {
    const runSync = () => {
      syncAndDispatchDueReminders(appData, { config: pushConfig }).then(
        (res) => {
          if (
            res.dispatchedCount > 0 &&
            res.lastResult?.channel === 'in-app-fallback'
          ) {
            showToast(
              `${res.lastResult.title} — ${res.lastResult.body}`,
              'info'
            );
          }
        }
      );
    };
    const timer = setTimeout(runSync, 1200);
    const intervalId = setInterval(runSync, 60 * 1000);
    return () => {
      clearTimeout(timer);
      clearInterval(intervalId);
    };
  }, [
    appData.appCredits,
    appData.subscriptions,
    appData.plants,
    appData.tasks,
    pushConfig,
  ]);

  // Modal de pago directo de cuota desde el Dashboard
  const [dashboardPayingInstallment, setDashboardPayingInstallment] = useState<{
    purchase: CreditPurchase;
    installment: CreditInstallment;
  } | null>(null);

  // Modal de liquidación directa P2P desde el Dashboard
  const [dashboardSettlingP2P, setDashboardSettlingP2P] =
    useState<P2POperation | null>(null);

  // Confirmación de eliminación genérica
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Filtros compartidos / de módulos
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterYear, setFilterYear] = useState<string>(() =>
    obtenerFechaLocalIso().slice(0, 4)
  );
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<'all' | CurrencyCode>(
    'all'
  );
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | TransactionStatus>('all');
  const [filterWallets, setFilterWallets] = useState<string[]>([]);
  const [filterExpenseKind, setFilterExpenseKind] = useState<
    'all' | 'fixed' | 'variable' | 'recurring'
  >('all');
  const [sortBy, setSortBy] = useState<
    'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
  >('date_desc');
  const [dateRangeStart, setDateRangeStart] = useState<string>('');
  const [dateRangeEnd, setDateRangeEnd] = useState<string>('');

  // Modal de decisión cuando el BCV actualiza la tasa en la tarde (>= 17:00 VET) o con fecha valor futura
  const [bcvRatePrompt, setBcvRatePrompt] = useState<{
    resultado: BcvRateResponse;
    todayIso: string;
    todayRateExisting: number | null;
    targetNextDate: string;
    tomorrowIso: string;
    nextBusinessDayIso: string;
    caracasTimeStr: string;
    fetchedAtIso: string;
  } | null>(null);

  // Promover automáticamente la tasa programada cuando llega la fecha destino (ej. al abrir al día siguiente)
  useEffect(() => {
    const pendingRate = appData.settings.pendingOfficialRate;
    const pendingDate = appData.settings.pendingOfficialRateDate;
    if (!pendingRate || pendingRate <= 0 || !pendingDate) return;
    // Esperar a que termine la verificación inicial de autenticación/nube para no pisar marcas temporales locales antes de sincronizar
    if (!cloudBootstrapped) return;

    const todayCaracasIso = obtenerFechaHoraVenezuela().isoDate;
    if (todayCaracasIso >= pendingDate) {
      setAppData((prev) => {
        if (
          !prev.settings.pendingOfficialRate ||
          !prev.settings.pendingOfficialRateDate ||
          todayCaracasIso < prev.settings.pendingOfficialRateDate
        ) {
          return prev;
        }
        const promotedRate = prev.settings.pendingOfficialRate;
        const promotedDateIso = prev.settings.pendingOfficialRateDate;
        const updatedHistory = registrarTasaDelDiaEnHistorial(
          prev.rateHistory || [],
          promotedDateIso,
          promotedRate,
          'bcv',
          prev.settings.lastOfficialRateTime || '08:00:00',
          false
        );
        return {
          ...prev,
          settings: {
            ...prev.settings,
            lastOfficialRate: promotedRate,
            lastOfficialRateDate: formatearFechaDisplayDesdeIso(promotedDateIso),
            pendingOfficialRate: null,
            pendingOfficialRateDate: null,
          },
          rateHistory: updatedHistory,
        };
      });
    }
  }, [
    appData.settings.pendingOfficialRate,
    appData.settings.pendingOfficialRateDate,
    cloudBootstrapped,
  ]);

  const applyBcvRateImmediately = (
    resultado: BcvRateResponse,
    todayCaracasIso: string,
    nowIso: string,
    manualTrigger: boolean
  ) => {
    const apiFechaIso = normalizarFechaHistorica(resultado.fecha);
    setAppData((prev) => {
      let updatedHistory = registrarTasaDelDiaEnHistorial(
        prev.rateHistory || [],
        todayCaracasIso,
        resultado.tasa,
        'bcv',
        resultado.hora || '12:00:00',
        true
      );
      if (apiFechaIso && apiFechaIso !== todayCaracasIso) {
        updatedHistory = registrarTasaDelDiaEnHistorial(
          updatedHistory,
          apiFechaIso,
          resultado.tasa,
          'bcv',
          resultado.hora || '12:00:00',
          true
        );
      }

      return {
        ...prev,
        settings: {
          ...prev.settings,
          lastOfficialRate: resultado.tasa,
          lastOfficialRateDate:
            resultado.fecha || formatearFechaDisplayDesdeIso(todayCaracasIso),
          lastOfficialRateTime: resultado.hora,
          lastOfficialRateUpdatedAt: resultado.fechaActualizacion,
          lastSuccessfulFetchAt: nowIso,
          pendingOfficialRate: null,
          pendingOfficialRateDate: null,
        },
        rateHistory: updatedHistory,
      };
    });

    setRateStatusMsg('Tasa oficial actualizada desde BCV');
    if (manualTrigger) {
      showToast(
        `Tasa oficial BCV actualizada: 1 USD = ${formatearTasa(resultado.tasa, appData.settings.numberFormatLocale)} Bs`,
        'success'
      );
    }
  };

  const handleConfirmBcvNextDay = () => {
    if (!bcvRatePrompt) return;
    const {
      resultado,
      todayIso,
      todayRateExisting,
      targetNextDate,
      fetchedAtIso,
    } = bcvRatePrompt;
    const safeTargetDate = targetNextDate || sumarDiasIso(todayIso, 1);

    setAppData((prev) => {
      let updatedHistory = prev.rateHistory || [];
      // Proteger y asegurar que la tasa vigente de hoy quede fijada en el historial del día de hoy
      if (todayRateExisting && todayRateExisting > 0) {
        updatedHistory = registrarTasaDelDiaEnHistorial(
          updatedHistory,
          todayIso,
          todayRateExisting,
          'bcv',
          prev.settings.lastOfficialRateTime || '12:00:00',
          false
        );
      }
      // Guardar la nueva tasa vespertina del BCV para la fecha destino elegida (ej. mañana / próximo día hábil)
      updatedHistory = registrarTasaDelDiaEnHistorial(
        updatedHistory,
        safeTargetDate,
        resultado.tasa,
        'bcv',
        resultado.hora || '17:00:00',
        true
      );

      return {
        ...prev,
        settings: {
          ...prev.settings,
          lastOfficialRate:
            todayRateExisting && todayRateExisting > 0
              ? todayRateExisting
              : prev.settings.lastOfficialRate,
          lastOfficialRateDate:
            prev.settings.lastOfficialRateDate ||
            formatearFechaDisplayDesdeIso(todayIso),
          lastSuccessfulFetchAt: fetchedAtIso,
          pendingOfficialRate: resultado.tasa,
          pendingOfficialRateDate: safeTargetDate,
        },
        rateHistory: updatedHistory,
      };
    });

    setRateStatusMsg(
      `Hoy vigente: ${formatearTasa(todayRateExisting || appData.settings.lastOfficialRate, appData.settings.numberFormatLocale)} Bs · Próxima (${formatearFechaDisplayDesdeIso(safeTargetDate)}): ${formatearTasa(resultado.tasa, appData.settings.numberFormatLocale)} Bs`
    );
    showToast(
      `Guardada para el ${formatearFechaDisplayDesdeIso(safeTargetDate)} (${formatearTasa(resultado.tasa, appData.settings.numberFormatLocale)} Bs). Hoy se mantiene en ${formatearTasa(todayRateExisting || appData.settings.lastOfficialRate, appData.settings.numberFormatLocale)} Bs.`,
      'success'
    );
    setBcvRatePrompt(null);
  };

  const handleConfirmBcvApplyToday = () => {
    if (!bcvRatePrompt) return;
    const { resultado, todayIso, fetchedAtIso } = bcvRatePrompt;
    setBcvRatePrompt(null);
    applyBcvRateImmediately(resultado, todayIso, fetchedAtIso, true);
  };

  // Consulta manual de la tasa oficial BCV (únicamente al pulsar el botón «Actualizar tasa»)
  const actualizarTasaOficial = async (manualTrigger = true) => {
    if (rateLoading) return;
    setRateLoading(true);
    setRateFetchError(null);
    setRateStatusMsg('Consultando tasa oficial del BCV...');

    try {
      const resultado = await obtenerTasaBCV();
      const nowIso = new Date().toISOString();
      const caracasNow = obtenerFechaHoraVenezuela();
      const todayCaracasIso = caracasNow.isoDate || obtenerFechaLocalIso();
      const apiFechaIso = normalizarFechaHistorica(resultado.fecha);
      const isAfter5Pm = caracasNow.hour >= 17;
      const apiPointsToFuture = Boolean(
        apiFechaIso && apiFechaIso > todayCaracasIso
      );

      const existingTodayEntry = obtenerTasaExactaEnHistorial(
        todayCaracasIso,
        appData.rateHistory
      );
      const prevActiveRate =
        existingTodayEntry?.rate ??
        (appData.settings.lastOfficialRate &&
        appData.settings.lastOfficialRate > 0
          ? appData.settings.lastOfficialRate
          : null);

      const rateChanged =
        prevActiveRate !== null &&
        Math.abs(resultado.tasa - prevActiveRate) >= 0.005;

      // Opción 2: Si ya hay tasa distinta para hoy y es >= 17:00 VET (o el BCV trae fecha futura), preguntar cómo aplicarla
      if (manualTrigger && rateChanged && (isAfter5Pm || apiPointsToFuture)) {
        const tomorrowIso = sumarDiasIso(todayCaracasIso, 1);
        const nextBusinessDayIso =
          obtenerProximoDiaHabilVenezuela(todayCaracasIso);
        const defaultTarget =
          apiPointsToFuture && apiFechaIso ? apiFechaIso : nextBusinessDayIso;

        setRateStatusMsg('Nueva tasa BCV vespertina detectada · Esperando confirmación');
        setBcvRatePrompt({
          resultado,
          todayIso: todayCaracasIso,
          todayRateExisting: prevActiveRate,
          targetNextDate: defaultTarget,
          tomorrowIso,
          nextBusinessDayIso,
          caracasTimeStr: caracasNow.timeStr.slice(0, 5),
          fetchedAtIso: nowIso,
        });
        return;
      }

      applyBcvRateImmediately(resultado, todayCaracasIso, nowIso, manualTrigger);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar la tasa oficial.';
      setRateFetchError('No se pudo actualizar la tasa oficial');
      setRateStatusMsg(
        appData.settings.lastOfficialRate
          ? 'No se pudo actualizar la tasa oficial · Usando última tasa válida guardada'
          : 'No se pudo actualizar la tasa oficial · Puedes definir una tasa manual'
      );
      if (manualTrigger) {
        showToast(msg, 'error');
      }
    } finally {
      setRateLoading(false);
    }
  };

  const locale = appData.settings.numberFormatLocale || 'es-VE';
  const officialRate = appData.settings.lastOfficialRate;
  const effectiveConversionRate =
    (appData.settings.preferManualRateByDefault &&
      appData.settings.defaultExchangeRate) ||
    officialRate ||
    appData.settings.defaultExchangeRate ||
    null;

  // Cuenta seleccionada y controles de vista limpia en el Dashboard
  const [dashboardSelectedWalletId, setDashboardSelectedWalletId] =
    useState<string>('');
  const [showDashboardDetailedBreakdown, setShowDashboardDetailedBreakdown] =
    useState<boolean>(false);
  const [dashboardBottomTab, setDashboardBottomTab] = useState<
    'movements' | 'wallets' | 'charts'
  >('movements');

  // Estado de la Calculadora Rápida USD ⇄ Bs (ventana emergente)
  const [calcModalOpen, setCalcModalOpen] = useState<boolean>(false);
  const [calcRateSource, setCalcRateSource] = useState<'bcv' | 'custom'>(() =>
    officialRate ? 'bcv' : 'custom'
  );
  const [calcCustomRateStr, setCalcCustomRateStr] = useState<string>(() =>
    officialRate
      ? Number(officialRate).toFixed(2)
      : appData.settings.defaultExchangeRate
        ? Number(appData.settings.defaultExchangeRate).toFixed(2)
        : ''
  );
  const [calcUsdInput, setCalcUsdInput] = useState<string>('50');
  const [calcVesInput, setCalcVesInput] = useState<string>(() => {
    const r = officialRate || appData.settings.defaultExchangeRate || 0;
    return r > 0 ? (50 * r).toFixed(2) : '';
  });
  const [calcLastEdited, setCalcLastEdited] = useState<'USD' | 'VES'>('USD');
  const [calcLookupDate, setCalcLookupDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [calcLookupHint, setCalcLookupHint] = useState<string | null>(null);

  const parseCalcNum = (raw: string): number => {
    const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return NaN;
    return Number(cleaned);
  };

  const activeCalculatorRate = useMemo(() => {
    if (calcRateSource === 'bcv' && officialRate && officialRate > 0) {
      return officialRate;
    }
    const customNum = parseCalcNum(calcCustomRateStr);
    return Number.isFinite(customNum) && customNum > 0 ? customNum : null;
  }, [calcRateSource, officialRate, calcCustomRateStr]);

  // Si se actualiza la tasa oficial BCV y la calculadora está en modo 'bcv', sincronizar
  useEffect(() => {
    if (calcRateSource === 'bcv' && officialRate && officialRate > 0) {
      setCalcCustomRateStr(Number(officialRate).toFixed(2));
      if (calcLastEdited === 'USD') {
        const u = parseCalcNum(calcUsdInput);
        if (Number.isFinite(u) && u >= 0) {
          setCalcVesInput((u * officialRate).toFixed(2));
        }
      } else {
        const v = parseCalcNum(calcVesInput);
        if (Number.isFinite(v) && v >= 0) {
          setCalcUsdInput((v / officialRate).toFixed(2));
        }
      }
    }
  }, [officialRate, calcRateSource]);

  const handleCalcUsdChange = (rawVal: string) => {
    setCalcLastEdited('USD');
    setCalcUsdInput(rawVal);
    const num = parseCalcNum(rawVal);
    if (!rawVal.trim() || !Number.isFinite(num)) {
      setCalcVesInput('');
      return;
    }
    if (activeCalculatorRate && activeCalculatorRate > 0) {
      setCalcVesInput((num * activeCalculatorRate).toFixed(2));
    }
  };

  const handleCalcVesChange = (rawVal: string) => {
    setCalcLastEdited('VES');
    setCalcVesInput(rawVal);
    const num = parseCalcNum(rawVal);
    if (!rawVal.trim() || !Number.isFinite(num)) {
      setCalcUsdInput('');
      return;
    }
    if (activeCalculatorRate && activeCalculatorRate > 0) {
      setCalcUsdInput((num / activeCalculatorRate).toFixed(2));
    }
  };

  const handleCalcRateChange = (newRateRaw: string, mode: 'bcv' | 'custom') => {
    setCalcRateSource(mode);
    setCalcCustomRateStr(newRateRaw);
    const r =
      mode === 'bcv' && officialRate ? officialRate : parseCalcNum(newRateRaw);
    if (!r || !Number.isFinite(r) || r <= 0) return;

    if (calcLastEdited === 'USD') {
      const u = parseCalcNum(calcUsdInput);
      if (Number.isFinite(u) && calcUsdInput.trim() !== '') {
        setCalcVesInput((u * r).toFixed(2));
      }
    } else {
      const v = parseCalcNum(calcVesInput);
      if (Number.isFinite(v) && calcVesInput.trim() !== '') {
        setCalcUsdInput((v / r).toFixed(2));
      }
    }
  };

  const handleCalcDateChange = (nextDateIso: string) => {
    setCalcLookupDate(nextDateIso);
    const lookup = obtenerTasaPorFecha(
      nextDateIso,
      appData.rateHistory,
      officialRate || appData.settings.defaultExchangeRate,
      appData.transactions
    );
    if (lookup.rate && lookup.rate > 0) {
      const roundedStr = lookup.rate.toFixed(2);
      handleCalcRateChange(roundedStr, 'custom');
      setCalcLookupHint(`${lookup.sourceLabel}: ${roundedStr} Bs/$`);
    } else {
      setCalcLookupHint('Sin tasa registrada para esa fecha');
    }
  };

  const handleSaveRateForCalcDate = () => {
    const r = activeCalculatorRate;
    if (!r || r <= 0 || !calcLookupDate) return;
    setAppData((prev) => ({
      ...prev,
      rateHistory: registrarTasaDelDiaEnHistorial(
        prev.rateHistory || [],
        calcLookupDate,
        r,
        'manual',
        '12:00:00',
        true
      ),
    }));
    setCalcLookupHint(
      `Tasa guardada para el ${calcLookupDate}: ${r.toFixed(2)} Bs/$`
    );
    showToast(
      `Tasa de ${r.toFixed(2)} Bs/$ guardada para el día ${calcLookupDate}.`,
      'success'
    );
  };

  // Modal rápido para pasar dinero a una Cuenta de Gastos / Uso de Otra Persona (Familiar / Mamá):
  // Permite elegir entre:
  // 1) 'from_my_wallet': Pasar desde una de mis billeteras (ej. Mercantil Bs), debitando de mi cuenta (+ comisión opcional) y sumando a Mamá.
  // 2) 'external_direct': Ingreso directo sin descontar de mis cuentas (ej. depósito de la empresa directo a esa tarjeta).
  const [thirdPartyReloadWallet, setThirdPartyReloadWallet] =
    useState<WalletAccount | null>(null);
  const [tpFundingMode, setTpFundingMode] = useState<
    'from_my_wallet' | 'external_direct'
  >('from_my_wallet');
  const [tpSourceWalletId, setTpSourceWalletId] = useState<string>('');
  const [tpFeeMode, setTpFeeMode] = useState<
    'none' | 'pago_movil' | 'transferencia'
  >('none');
  const [tpReloadAmountStr, setTpReloadAmountStr] = useState<string>('');
  const [tpReloadCurrency, setTpReloadCurrency] = useState<CurrencyCode>('VES');
  const [tpReloadRateSource, setTpReloadRateSource] = useState<'bcv' | 'manual'>('bcv');
  const [tpReloadCustomRateStr, setTpReloadCustomRateStr] = useState<string>('');
  const [tpReloadDate, setTpReloadDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [tpReloadCategoryId, setTpReloadCategoryId] = useState<string>('cat_exp_other');
  const [tpReloadNotes, setTpReloadNotes] = useState<string>('');

  const openThirdPartyReloadModal = (wallet: WalletAccount) => {
    const isPassThrough = Boolean(wallet.isPassThroughAccount);
    setThirdPartyReloadWallet(wallet);
    setTpReloadAmountStr('');
    const targetCurr: CurrencyCode = wallet.currency === 'VES' ? 'VES' : 'USD';
    setTpReloadCurrency(targetCurr);

    // Pre-seleccionar billetera personal (priorizando Mercantil en Bs, luego cualquier cuenta personal activa)
    const personalCandidates = (appData.wallets || []).filter(
      (w) =>
        w.active &&
        !w.isThirdPartyExpenseAccount &&
        !w.isPassThroughAccount &&
        !w.isCreditCard &&
        w.type !== 'credit_card' &&
        w.id !== wallet.id
    );
    const mercantilVes = personalCandidates.find(
      (w) =>
        w.currency === 'VES' &&
        ((w.banco || '').toLowerCase().includes('mercantil') ||
          w.name.toLowerCase().includes('mercantil'))
    );
    const sameCurrWallet = personalCandidates.find(
      (w) => w.currency === targetCurr
    );
    const defaultSrc =
      mercantilVes || sameCurrWallet || personalCandidates[0] || null;
    setTpSourceWalletId(defaultSrc?.id || '');
    // Para cuentas de terceros / dinero de paso (ej. amigos con Avila/Ubii), iniciar en "Depósito directo"
    setTpFundingMode(
      isPassThrough
        ? 'external_direct'
        : defaultSrc
          ? 'from_my_wallet'
          : 'external_direct'
    );
    setTpFeeMode('none');

    const prefManual =
      appData.settings.preferManualRateByDefault &&
      appData.settings.defaultExchangeRate;
    setTpReloadRateSource(prefManual ? 'manual' : 'bcv');
    setTpReloadCustomRateStr(
      Number(
        appData.settings.defaultExchangeRate ||
          officialRate ||
          effectiveConversionRate ||
          450
      ).toFixed(2)
    );
    setTpReloadDate(obtenerFechaLocalIso());
    const famCat =
      appData.categories.find(
        (c) =>
          c.type === 'expense' &&
          c.active &&
          (c.name.toLowerCase().includes('familia') ||
            c.name.toLowerCase().includes('hogar') ||
            c.name.toLowerCase().includes('mam'))
      ) ||
      appData.categories.find((c) => c.type === 'expense' && c.active);
    setTpReloadCategoryId(famCat?.id || 'cat_exp_other');
    setTpReloadNotes('');
  };

  const handleSaveThirdPartyReload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!thirdPartyReloadWallet) return;
    const rawAmt = Number(tpReloadAmountStr.replace(',', '.'));
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      showToast('Ingresa un monto válido mayor a cero.', 'error');
      return;
    }

    const sourceWalletObj =
      tpFundingMode === 'from_my_wallet' && tpSourceWalletId
        ? (appData.wallets || []).find((w) => w.id === tpSourceWalletId) || null
        : null;

    if (tpFundingMode === 'from_my_wallet' && !sourceWalletObj) {
      showToast(
        'Selecciona de cuál de tus billeteras (ej. Mercantil) sale el dinero, o cambia a "Ingreso directo".',
        'error'
      );
      return;
    }

    const fallbackRate =
      officialRate ||
      appData.settings.defaultExchangeRate ||
      effectiveConversionRate ||
      450;
    const parsedManualRate = Number(tpReloadCustomRateStr.replace(',', '.'));
    const resolvedTpRate =
      tpReloadRateSource === 'bcv' && officialRate && officialRate > 0
        ? officialRate
        : Number.isFinite(parsedManualRate) && parsedManualRate > 0
          ? parsedManualRate
          : fallbackRate;
    const chosenRate =
      resolvedTpRate && Number.isFinite(resolvedTpRate) && resolvedTpRate > 0
        ? Number(resolvedTpRate.toFixed(2))
        : null;

    const amountUsd =
      tpReloadCurrency === 'VES'
        ? chosenRate && chosenRate > 0
          ? Number((rawAmt / chosenRate).toFixed(6))
          : 0
        : Number(rawAmt.toFixed(6));

    const beneficiaryLabel =
      thirdPartyReloadWallet.beneficiaryName || thirdPartyReloadWallet.name;

    const txnId = `txn_tp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const dateVal = tpReloadDate || obtenerFechaLocalIso();

    // Calcular comisión bancaria opcional si sale de una billetera propia en Bs
    let computedFee = 0;
    let feeTxn: Transaction | null = null;
    if (
      sourceWalletObj &&
      sourceWalletObj.currency === 'VES' &&
      tpFeeMode !== 'none'
    ) {
      if (tpFeeMode === 'pago_movil') {
        const pct =
          sourceWalletObj.comisionPagoMovil != null
            ? sourceWalletObj.comisionPagoMovil
            : 0.3;
        const rawFee = (rawAmt * pct) / 100;
        computedFee = Number(Math.max(14, rawFee).toFixed(2));
      } else if (tpFeeMode === 'transferencia') {
        const trTipo =
          sourceWalletObj.comisionTransferenciaTipo ||
          (sourceWalletObj.isBonusCard ? 'percent' : 'fixed_ves');
        if (trTipo === 'percent') {
          const pct =
            sourceWalletObj.comisionTransferencia != null
              ? sourceWalletObj.comisionTransferencia
              : 1.5;
          computedFee = Number(((rawAmt * pct) / 100).toFixed(2));
        } else {
          const fixedBs =
            sourceWalletObj.comisionTransferencia != null &&
            sourceWalletObj.comisionTransferencia >= 1
              ? sourceWalletObj.comisionTransferencia
              : 54;
          computedFee = Number(fixedBs.toFixed(2));
        }
      }

      if (computedFee > 0) {
        const feeCategoryId = obtenerIdCategoriaComisionBancaria(
          appData.categories
        );

        const rateForFee = chosenRate || fallbackRate;
        const feeUsd =
          rateForFee > 0 ? Number((computedFee / rateForFee).toFixed(6)) : 0;
        const nowIso = new Date().toISOString();

        feeTxn = {
          id: `txn_tpfee_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: dateVal,
          createdAt: nowIso,
          processedAt: nowIso,
          type: 'expense',
          status: 'completed',
          walletId: sourceWalletObj.id,
          parentTransactionId: txnId,
          description: `Comisión ${tpFeeMode === 'pago_movil' ? 'Pago Móvil' : 'Transferencia'}: Envío a ${beneficiaryLabel}`,
          categoryId: feeCategoryId,
          amount: computedFee,
          currency: 'VES',
          exchangeRate: rateForFee,
          amountUsd: feeUsd,
          exchangeRateSource: tpReloadRateSource,
          paymentMethod:
            tpFeeMode === 'pago_movil' ? 'Pago Móvil' : 'Transferencia',
          expenseType: 'variable',
          isRecurring: false,
          notes: `Comisión bancaria descontada de ${sourceWalletObj.name} al pasar dinero a ${thirdPartyReloadWallet.name}`,
        };
      }
    }

    const isPassThroughTarget = Boolean(
      thirdPartyReloadWallet.isPassThroughAccount
    );
    const nowIsoMain = new Date().toISOString();
    const newTxn: Transaction = {
      id: txnId,
      date: dateVal,
      createdAt: nowIsoMain,
      processedAt: nowIsoMain,
      // Para cuentas de terceros / dinero de paso en depósito directo (ej. Avila/Ubii), se registra como ingreso aislado
      // con isPassThroughThirdParty: true para que NUNCA altere ingresos ni gastos personales.
      type: isPassThroughTarget && !sourceWalletObj ? 'income' : 'expense',
      status: 'completed',
      walletId: sourceWalletObj ? sourceWalletObj.id : thirdPartyReloadWallet.id,
      thirdPartyTargetWalletId:
        isPassThroughTarget && !sourceWalletObj
          ? undefined
          : thirdPartyReloadWallet.id,
      isThirdPartyAllowance: isPassThroughTarget ? false : true,
      isPassThroughThirdParty: isPassThroughTarget ? true : undefined,
      isInterbankTransfer: computedFee > 0,
      interbankFeeType:
        computedFee > 0 && tpFeeMode !== 'none' ? tpFeeMode : undefined,
      interbankFeeAmount: computedFee > 0 ? computedFee : undefined,
      interbankFeeTxnId: feeTxn?.id,
      description: tpReloadNotes.trim()
        ? `${tpReloadNotes.trim()} (${beneficiaryLabel})`
        : sourceWalletObj
          ? `Pasado a ${beneficiaryLabel} desde ${sourceWalletObj.name}`
          : isPassThroughTarget
            ? `Depósito directo a ${beneficiaryLabel}`
            : `Depósito directo en cuenta de ${beneficiaryLabel}`,
      categoryId: isPassThroughTarget
        ? 'cat_exp_other'
        : tpReloadCategoryId || 'cat_exp_other',
      amount: Number(rawAmt.toFixed(2)),
      currency: tpReloadCurrency,
      exchangeRate: chosenRate,
      amountUsd,
      exchangeRateSource: chosenRate != null ? tpReloadRateSource : 'none',
      paymentMethod: sourceWalletObj
        ? tpFeeMode === 'pago_movil'
          ? `Pago Móvil (${sourceWalletObj.name} → ${thirdPartyReloadWallet.name})`
          : `Transferencia (${sourceWalletObj.name} → ${thirdPartyReloadWallet.name})`
        : isPassThroughTarget
          ? `Depósito directo de terceros (${thirdPartyReloadWallet.name})`
          : `Depósito directo (${thirdPartyReloadWallet.name})`,
      expenseType: 'variable',
      isRecurring: false,
      notes:
        tpReloadNotes.trim() ||
        (sourceWalletObj
          ? `Dinero pasado desde ${sourceWalletObj.name} a ${thirdPartyReloadWallet.name}`
          : isPassThroughTarget
            ? `Depósito directo en cuenta de terceros sin afectar tus ingresos ni gastos (${thirdPartyReloadWallet.name})`
            : `Ingreso/depósito directo sin descontar de mis cuentas (${thirdPartyReloadWallet.name})`),
    };

    setAppData((prev) => ({
      ...prev,
      transactions: feeTxn
        ? [feeTxn, newTxn, ...prev.transactions]
        : [newTxn, ...prev.transactions],
    }));

    if (sourceWalletObj) {
      showToast(
        `Se debitaron -${formatearMonto(rawAmt + computedFee, tpReloadCurrency, locale)} de "${sourceWalletObj.name}" y se acreditaron +${formatearMonto(rawAmt, tpReloadCurrency, locale)} (≈ ${formatearMonto(amountUsd, 'USD', locale)}) en "${thirdPartyReloadWallet.name}".`,
        'success'
      );
    } else if (isPassThroughTarget) {
      showToast(
        `Depósito directo registrado: +${formatearMonto(rawAmt, tpReloadCurrency, locale)} (≈ ${formatearMonto(amountUsd, 'USD', locale)}) en "${thirdPartyReloadWallet.name}" (aislado de tus ingresos y gastos).`,
        'success'
      );
    } else {
      showToast(
        `Ingreso directo registrado: +${formatearMonto(rawAmt, tpReloadCurrency, locale)} (≈ ${formatearMonto(amountUsd, 'USD', locale)}) en "${thirdPartyReloadWallet.name}" (sin descontar de tus cuentas).`,
        'success'
      );
    }
    setThirdPartyReloadWallet(null);
  };

  // Modal especializado para Tarjeta de Bonos / Todoticket Integral (Opción 1: Recibir Bono + Pasar/Vaciar a mi Banco con comisión en % o Bs)
  const [bonusCardModalWallet, setBonusCardModalWallet] =
    useState<WalletAccount | null>(null);
  const [bonusCardTab, setBonusCardTab] = useState<
    'load_bonus' | 'transfer_to_bank'
  >('transfer_to_bank');
  // Estados Tab 1: Cargar Bono Recibido
  const [bonusLoadAmountStr, setBonusLoadAmountStr] = useState<string>('');
  const [bonusLoadRateSource, setBonusLoadRateSource] = useState<
    'bcv' | 'manual'
  >('bcv');
  const [bonusLoadCustomRateStr, setBonusLoadCustomRateStr] =
    useState<string>('');
  const [bonusLoadDate, setBonusLoadDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [bonusLoadNotes, setBonusLoadNotes] = useState<string>(
    'Bono Empresa / Todoticket Integral'
  );
  // Estados Tab 2: Pasar / Vaciar a mi Banco (ej. Mercantil)
  const [bonusDestWalletId, setBonusDestWalletId] = useState<string>('');
  const [bonusTransferAmountStr, setBonusTransferAmountStr] =
    useState<string>('');
  const [bonusFeeType, setBonusFeeType] = useState<'percent' | 'fixed_ves'>(
    'percent'
  );
  const [bonusFeeValueStr, setBonusFeeValueStr] = useState<string>('1.5');
  const [bonusDeductMode, setBonusDeductMode] = useState<
    'deduct_from_amount' | 'add_on_top'
  >('deduct_from_amount');
  const [bonusSaveFeeDefault, setBonusSaveFeeDefault] =
    useState<boolean>(true);
  const [bonusTransferDate, setBonusTransferDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [bonusTransferNotes, setBonusTransferNotes] = useState<string>('');

  const openBonusCardModal = (
    wallet: WalletAccount,
    initialTab: 'load_bonus' | 'transfer_to_bank' = 'transfer_to_bank'
  ) => {
    setBonusCardModalWallet(wallet);
    setBonusCardTab(initialTab);
    setBonusLoadAmountStr('');
    const prefManual =
      appData.settings.preferManualRateByDefault &&
      appData.settings.defaultExchangeRate;
    setBonusLoadRateSource(prefManual ? 'manual' : 'bcv');
    setBonusLoadCustomRateStr(
      Number(
        appData.settings.defaultExchangeRate ||
          officialRate ||
          effectiveConversionRate ||
          450
      ).toFixed(2)
    );
    const today = obtenerFechaLocalIso();
    setBonusLoadDate(today);
    setBonusLoadNotes(`Bono Empresa (${wallet.name})`);

    // Pre-seleccionar banco destino normal (del mismo tipo de moneda, priorizando Mercantil en Bs)
    const srcIsVes = wallet.currency === 'VES';
    const candidateWallets = (appData.wallets || []).filter(
      (w) =>
        w.active &&
        w.id !== wallet.id &&
        !w.isThirdPartyExpenseAccount &&
        !w.isBonusCard &&
        (w.currency === 'VES') === srcIsVes
    );
    const mercantilWallet = candidateWallets.find(
      (w) =>
        w.currency === 'VES' &&
        ((w.banco || '').toLowerCase().includes('mercantil') ||
          w.name.toLowerCase().includes('mercantil'))
    );
    const anyVesBank = candidateWallets.find((w) => w.currency === 'VES');
    const chosenDest =
      mercantilWallet || anyVesBank || candidateWallets[0] || null;
    setBonusDestWalletId(chosenDest?.id || '');

    // Pre-llenar con el saldo disponible actual de la tarjeta Todoticket
    const currentSummary = calcularResumenBilleteras(
      appData,
      selectedMonth
    ).billeteras.find((b) => b.wallet.id === wallet.id);
    const availNominal = currentSummary
      ? wallet.currency === 'VES'
        ? currentSummary.saldoActualVes
        : currentSummary.saldoActualUsd
      : 0;
    setBonusTransferAmountStr(
      availNominal > 0 ? String(Number(availNominal.toFixed(2))) : ''
    );

    const wFeeType = wallet.comisionTransferenciaTipo || 'percent';
    setBonusFeeType(wFeeType);
    const wFeeVal =
      wallet.comisionTransferencia != null
        ? wallet.comisionTransferencia
        : wFeeType === 'percent'
          ? 1.5
          : 54;
    setBonusFeeValueStr(String(wFeeVal));
    setBonusDeductMode('deduct_from_amount');
    setBonusSaveFeeDefault(true);
    setBonusTransferDate(today);
    setBonusTransferNotes(
      chosenDest
        ? `Paso de bono ${wallet.name} a ${chosenDest.name}`
        : `Retiro de bono ${wallet.name}`
    );
  };

  const handleSaveBonusCardLoad = (
    e: React.FormEvent,
    andSwitchToTransfer = false
  ) => {
    e.preventDefault();
    if (!bonusCardModalWallet) return;
    const rawAmt = Number(bonusLoadAmountStr.replace(',', '.'));
    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      showToast('Ingresa el monto del bono recibido mayor a cero.', 'error');
      return;
    }

    const fallbackRate =
      officialRate ||
      appData.settings.defaultExchangeRate ||
      effectiveConversionRate ||
      450;
    const parsedManual = Number(bonusLoadCustomRateStr.replace(',', '.'));
    const isVes = bonusCardModalWallet.currency === 'VES';
    const chosenRate = isVes
      ? bonusLoadRateSource === 'bcv' && officialRate && officialRate > 0
        ? officialRate
        : Number.isFinite(parsedManual) && parsedManual > 0
          ? parsedManual
          : fallbackRate
      : null;

    const amountUsd = isVes
      ? chosenRate && chosenRate > 0
        ? Number((rawAmt / chosenRate).toFixed(6))
        : 0
      : Number(rawAmt.toFixed(6));

    const incCat =
      appData.categories.find(
        (c) =>
          c.type === 'income' &&
          c.active &&
          (c.name.toLowerCase().includes('bono') ||
            c.name.toLowerCase().includes('salario') ||
            c.name.toLowerCase().includes('sueldo') ||
            c.name.toLowerCase().includes('trabajo'))
      ) ||
      appData.categories.find((c) => c.type === 'income' && c.active);

    const nowBonusIso = new Date().toISOString();
    const newIncomeTxn: Transaction = {
      id: `txn_bonus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: bonusLoadDate || obtenerFechaLocalIso(),
      createdAt: nowBonusIso,
      processedAt: nowBonusIso,
      type: 'income',
      status: 'completed',
      walletId: bonusCardModalWallet.id,
      description:
        bonusLoadNotes.trim() || `Bono recibido en ${bonusCardModalWallet.name}`,
      categoryId: incCat?.id || 'cat_inc_salary',
      amount: Number(rawAmt.toFixed(2)),
      currency: bonusCardModalWallet.currency,
      exchangeRate: chosenRate,
      amountUsd,
      exchangeRateSource: isVes ? bonusLoadRateSource : 'none',
      source: 'Empresa / Todoticket',
      paymentMethod: bonusCardModalWallet.name,
      notes:
        bonusLoadNotes.trim() ||
        `Carga de bono en ${bonusCardModalWallet.name}`,
    };

    const nextData: AppDataSchema = {
      ...appData,
      transactions: [newIncomeTxn, ...appData.transactions],
    };
    setAppData(nextData);

    showToast(
      `¡Bono cargado! +${formatearMonto(rawAmt, bonusCardModalWallet.currency, locale)} (≈ ${formatearMonto(amountUsd, 'USD', locale)}) disponibles en "${bonusCardModalWallet.name}".`,
      'success'
    );

    if (andSwitchToTransfer) {
      const updatedSummary = calcularResumenBilleteras(
        nextData,
        selectedMonth
      ).billeteras.find((b) => b.wallet.id === bonusCardModalWallet.id);
      const newAvail = updatedSummary
        ? isVes
          ? updatedSummary.saldoActualVes
          : updatedSummary.saldoActualUsd
        : rawAmt;
      setBonusTransferAmountStr(String(Number(newAvail.toFixed(2))));
      setBonusCardTab('transfer_to_bank');
    } else {
      setBonusCardModalWallet(null);
    }
  };

  const handleExecuteBonusCardTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bonusCardModalWallet) return;
    const destWallet = (appData.wallets || []).find(
      (w) => w.id === bonusDestWalletId
    );
    if (!destWallet) {
      showToast('Selecciona tu banco destino (ej. Mercantil).', 'error');
      return;
    }

    const rawAmount = Number(bonusTransferAmountStr.replace(',', '.'));
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      showToast('Ingresa un monto válido a transferir.', 'error');
      return;
    }

    const feeVal = Math.max(
      0,
      Number(bonusFeeValueStr.replace(',', '.')) || 0
    );
    const computedFee =
      bonusFeeType === 'percent'
        ? Number(((rawAmount * feeVal) / 100).toFixed(2))
        : Number(feeVal.toFixed(2));

    // Si es 'deduct_from_amount' (Vaciar tarjeta):
    // - De Todoticket salen en total `rawAmount` (amountOut de transferencia = rawAmount - computedFee, más el gasto de comisión = computedFee -> Total debitado = rawAmount).
    // - Al banco destino entran `rawAmount - computedFee`.
    // Si es 'add_on_top':
    // - Al banco destino entran `rawAmount`, y de Todoticket salen `rawAmount` (transferencia) + `computedFee` (gasto comisión).
    const netTransferAmount =
      bonusDeductMode === 'deduct_from_amount'
        ? Number((rawAmount - computedFee).toFixed(2))
        : Number(rawAmount.toFixed(2));

    if (netTransferAmount <= 0) {
      showToast(
        'La comisión supera o iguala el monto a transferir. Verifica el porcentaje o monto fijo.',
        'error'
      );
      return;
    }

    const activeRate =
      officialRate ||
      effectiveConversionRate ||
      appData.settings.defaultExchangeRate ||
      450;

    const isSameCurr =
      (bonusCardModalWallet.currency === 'VES') ===
      (destWallet.currency === 'VES');
    const transferRate = isSameCurr ? 1 : activeRate;

    try {
      const { updatedData, transfer } = StorageService.registerWalletTransfer(
        {
          date: bonusTransferDate || obtenerFechaLocalIso(),
          sourceWalletId: bonusCardModalWallet.id,
          destinationWalletId: destWallet.id,
          amountOut: netTransferAmount,
          exchangeRate: transferRate,
          feeAmount: computedFee,
          feeExchangeRateUsd: activeRate,
          notes:
            bonusTransferNotes.trim() ||
            `Paso de bono ${bonusCardModalWallet.name} → ${destWallet.name}`,
        },
        appData
      );

      // Si el usuario marcó guardar esta comisión como predeterminada en la tarjeta Todoticket
      const finalWallets = bonusSaveFeeDefault
        ? (updatedData.wallets || []).map((w) =>
            w.id === bonusCardModalWallet.id
              ? {
                  ...w,
                  comisionTransferenciaTipo: bonusFeeType,
                  comisionTransferencia: feeVal,
                }
              : w
          )
        : updatedData.wallets;

      const finalData: AppDataSchema = {
        ...updatedData,
        wallets: finalWallets,
      };
      StorageService.saveData(finalData);
      setAppData(finalData);

      showToast(
        `Transferencia completada: Entraron +${formatearMonto(transfer.amountIn, destWallet.currency, locale)} a "${destWallet.name}"${
          computedFee > 0
            ? ` y se descontó comisión de ${formatearMonto(computedFee, bonusCardModalWallet.currency, locale)}`
            : ''
        }.`,
        'success'
      );
      setBonusCardModalWallet(null);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la transferencia.',
        'error'
      );
    }
  };

  // Cálculos del Dashboard, Pulso (Saldo Libre + Ritmo), Billeteras y serie de meses
  const resumenMes = useMemo(
    () => calcularResumenFinanciero(appData, selectedMonth),
    [appData, selectedMonth]
  );

  const pulsoDashboard = useMemo(
    () => calcularPulsoDashboard(appData, selectedMonth),
    [appData, selectedMonth]
  );

  const plantsDueTodayList = useMemo(() => {
    const allPlants = appData.plants || [];
    if (allPlants.length === 0) return [];
    return sortPlantsByUrgency(allPlants).filter((ev) => ev.isDueTodayOrOverdue);
  }, [appData.plants]);

  const handleQuickWaterFromDashboard = (plantId: string) => {
    const today = obtenerFechaLocalIso();
    let wateredName = '';
    let nextDateStr = '';
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) => {
        if (p.id !== plantId) return p;
        const updated = registerPlantWatering(p, today);
        wateredName = updated.name;
        nextDateStr = formatPlantShortDate(updated.nextWateringDate);
        return updated;
      }),
    }));
    if (wateredName) {
      showToast(
        `Riego registrado en "${wateredName}". Próximo riego: ${nextDateStr}.`,
        'success'
      );
    }
  };

  const tasksDueTodayList = useMemo(() => {
    const allTasks = appData.tasks || [];
    if (allTasks.length === 0) return [];
    return getTasksDueTodayOrOverdue(allTasks);
  }, [appData.tasks]);

  const handleQuickCompleteTaskFromDashboard = (taskId: string) => {
    const today = obtenerFechaLocalIso();
    let targetTitle = '';
    let rescheduledDate: string | null = null;
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) => {
        if (t.id !== taskId) return t;
        const res = toggleCompleteTask(t, today);
        targetTitle = t.title;
        if (res.wasRescheduled && res.nextDueDate) {
          rescheduledDate = res.nextDueDate;
        }
        return res.updatedTask;
      }),
    }));
    if (targetTitle) {
      showToast(
        rescheduledDate
          ? `"${targetTitle}" completada y reprogramada para ${formatShortSpanishDate(rescheduledDate)}.`
          : `Tarea "${targetTitle}" marcada como completada.`,
        'success'
      );
    }
  };

  const handleRegisterTaskAsExpense = (task: TaskItem) => {
    setEditingTxn(null);
    setPresetTxnValues({
      description: task.title,
      notes: task.notes
        ? `Registrado desde Tareas · ${task.notes}`
        : 'Registrado desde Tareas del Hogar',
      expenseType: 'variable',
    });
    setTxnModalInitialType('expense');
    setTxnModalOpen(true);
  };

  const resumenBilleteras = useMemo(
    () => calcularResumenBilleteras(appData, selectedMonth),
    [appData, selectedMonth]
  );

  const serieSeisMeses = useMemo(
    () => obtenerSerieMensual(appData, selectedMonth, 6),
    [appData, selectedMonth]
  );

  const transaccionesDelMes = useMemo(
    () =>
      appData.transactions.filter((t) => {
        const effectiveDate = esTransaccionCompletada(t)
          ? obtenerFechaEfectivaContableTransaccion(t, appData)
          : t.date;
        return effectiveDate.slice(0, 7) === selectedMonth;
      }),
    [appData, selectedMonth]
  );

  const distribucionGastosMes = useMemo(
    () =>
      calcularDistribucionPorCategoria(
        transaccionesDelMes,
        appData.categories,
        'expense'
      ),
    [transaccionesDelMes, appData.categories]
  );

  const estadoPresupuestoCategorias = useMemo(
    () => calcularEstadoPresupuestoPorCategoria(appData, selectedMonth),
    [appData, selectedMonth]
  );

  const resumenPrestamos = useMemo(
    () => calcularResumenPrestamos(appData.debts),
    [appData.debts]
  );

  // Estado para alternar rápidamente en el widget del Dashboard entre solo billeteras VES o todas las billeteras
  const [dashboardPurchasingPowerScope, setDashboardPurchasingPowerScope] =
    useState<'auto' | 'all_wallets'>('auto');

  const analisisPoderAdquisitivo = useMemo(() => {
    const baseResult = calcularAnalisisPoderAdquisitivo(appData);
    if (
      dashboardPurchasingPowerScope === 'all_wallets' &&
      baseResult.sumaTodasBilleterasBs > 0
    ) {
      return calcularAnalisisPoderAdquisitivo(appData, {
        scope: 'all_wallets',
      });
    }
    return baseResult;
  }, [appData, dashboardPurchasingPowerScope]);

  const comparacionPresupuestoMes = useMemo(() => {
    return estadoPresupuestoCategorias.conLimite
      .map((item) => ({
        categoryId: item.category.id,
        categoryName: item.category.name,
        plannedUsd: item.limitUsd,
        actualUsd: item.spentCompletedUsd,
      }))
      .sort((a, b) => b.plannedUsd - a.plannedUsd);
  }, [estadoPresupuestoCategorias]);

  // Handlers de Movimientos
  const handleSaveTransaction = (txn: Transaction, feeTxn?: Transaction) => {
    setAppData((prev) => {
      const exists = prev.transactions.some((t) => t.id === txn.id);
      let nextTxns = exists
        ? prev.transactions.map((t) => (t.id === txn.id ? txn : t))
        : [txn, ...prev.transactions];

      if (feeTxn) {
        const feeExists = nextTxns.some((t) => t.id === feeTxn.id);
        nextTxns = feeExists
          ? nextTxns.map((t) => (t.id === feeTxn.id ? feeTxn : t))
          : [feeTxn, ...nextTxns];
      }

      let nextWishlist = prev.wishlist || [];
      if (pendingWishlistPurchase) {
        nextWishlist = nextWishlist.map((w) =>
          w.id === pendingWishlistPurchase.id
            ? { ...w, estado: 'Comprado' as const, compradoTransactionId: txn.id }
            : w
        );
      }

      let nextRateHistory = prev.rateHistory || [];
      if (txn.currency === 'VES' && txn.exchangeRate && txn.exchangeRate > 0 && txn.date) {
        nextRateHistory = registrarTasaDelDiaEnHistorial(
          nextRateHistory,
          txn.date,
          txn.exchangeRate,
          txn.exchangeRateSource === 'bcv' ? 'bcv' : 'manual',
          '12:00:00',
          false
        );
      }

      return {
        ...prev,
        transactions: nextTxns,
        wishlist: nextWishlist,
        rateHistory: nextRateHistory,
      };
    });

    if (pendingWishlistPurchase) {
      showToast(
        `¡Felicidades! Has adquirido "${pendingWishlistPurchase.nombre}" y se ha registrado como gasto contable.`,
        'success'
      );
      setPendingWishlistPurchase(null);
      setPresetTxnValues(null);
    } else if (feeTxn) {
      showToast(
        `Gasto registrado y comisión bancaria de ${formatearMonto(feeTxn.amount, feeTxn.currency, locale)} descontada en "Comisiones Bancarias".`,
        'success'
      );
    } else if (txn.alreadyPaidExternally) {
      showToast(
        editingTxn
          ? 'Registro anterior actualizado (sin modificar tus billeteras).'
          : txn.type === 'income'
            ? 'Ingreso anterior registrado (sin modificar el saldo de tus billeteras).'
            : 'Pago anterior registrado (sin modificar el saldo de tus billeteras).',
        'success'
      );
    } else {
      showToast(
        editingTxn
          ? 'Movimiento actualizado correctamente.'
          : 'Movimiento registrado correctamente.',
        'success'
      );
    }
    setEditingTxn(null);
  };

  const handleDuplicateTransaction = (txn: Transaction) => {
    const duplicated: Transaction = {
      ...txn,
      id: `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: obtenerFechaLocalIso(),
      description: `${txn.description} (Copia)`,
    };
    setAppData((prev) => ({
      ...prev,
      transactions: [duplicated, ...prev.transactions],
    }));
    showToast('Movimiento duplicado con fecha de hoy.', 'success');
  };

  const handleToggleTransactionStatus = (txn: Transaction) => {
    const currentStatus = esTransaccionCompletada(txn) ? 'completed' : 'pending';
    const nextStatus: TransactionStatus =
      currentStatus === 'completed' ? 'pending' : 'completed';
    const todayIso = obtenerFechaLocalIso();
    const nowIso = new Date().toISOString();
    const isPaidEarly = nextStatus === 'completed' && txn.date > todayIso;

    setAppData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => {
        if (t.id !== txn.id) return t;
        if (nextStatus === 'completed') {
          const updatedDate = t.date > todayIso ? todayIso : t.date;
          const noteSuffix =
            t.date > todayIso && !(t.notes || '').includes('Vencimiento original')
              ? `(Pagado por adelantado el ${todayIso} · Vencimiento original: ${t.date})`
              : '';
          return {
            ...t,
            status: nextStatus,
            date: updatedDate,
            processedAt: nowIso,
            notes: [t.notes, noteSuffix].filter(Boolean).join(' · '),
          };
        }
        return { ...t, status: nextStatus };
      }),
    }));

    showToast(
      nextStatus === 'completed'
        ? isPaidEarly
          ? `"${txn.description}" marcado como Pagado con fecha efectiva de hoy (${todayIso}) · Vencimiento original ${txn.date}.`
          : `"${txn.description}" marcado como Completado · Afecta el Saldo Actual.`
        : `"${txn.description}" marcado como Pendiente · Solo afecta el Saldo Proyectado.`,
      nextStatus === 'completed' ? 'success' : 'info'
    );
  };

  const handleDeleteTransaction = (txn: Transaction) => {
    setConfirmDialog({
      title: 'Eliminar movimiento',
      message: `¿Confirmas eliminar "${txn.description}" por ${formatearMonto(txn.amount, txn.currency, locale)}? Esta acción recalculará todos tus saldos.`,
      confirmLabel: 'Sí, eliminar',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== txn.id),
        }));
        setConfirmDialog(null);
        showToast('Movimiento eliminado.', 'info');
      },
    });
  };

  // Handlers de Puente Contable y Sincronización con Finanzas en Pareja
  const handleBridgePersonalExpense = (
    personalExpense: Transaction,
    walletName: string
  ) => {
    setAppData((prev) => ({
      ...prev,
      transactions: [personalExpense, ...prev.transactions],
    }));
    showToast(
      `Gasto registrado en Finanzas en Pareja y descontado automáticamente de ${walletName} en tu Balance Personal.`,
      'success'
    );
  };

  const handleRemoveLinkedPersonalTransaction = (txnId: string) => {
    setAppData((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== txnId),
    }));
  };

  const handleConfirmImportSharedExpenses = (
    importedTransactions: Transaction[]
  ) => {
    if (importedTransactions.length === 0) return;
    setAppData((prev) => ({
      ...prev,
      transactions: [...importedTransactions, ...prev.transactions],
    }));
    showToast(
      `¡Se importaron ${importedTransactions.length} gasto(s) compartido(s) como egresos en tus Finanzas Personales!`,
      'success'
    );
  };

  // Handlers de Ahorros y Metas
  const handleSaveSavingsMovement = (mov: SavingsMovement) => {
    setAppData((prev) => {
      const exists = prev.savings.some((s) => s.id === mov.id);
      const nextSavings = exists
        ? prev.savings.map((s) => (s.id === mov.id ? mov : s))
        : [mov, ...prev.savings];

      // Verificar si alguna meta asociada alcanzó el 100%
      const nextGoals = prev.savingsGoals.map((g) => {
        if (g.id === mov.goalId && g.status === 'active') {
          const prog = calcularProgresoMeta(g, nextSavings);
          if (prog.ahorradoUsd >= g.targetAmountUsd) {
            setTimeout(() => {
              showToast(
                `¡Felicidades! Has completado el 100% de tu meta "${g.name}".`,
                'success'
              );
            }, 250);
            return { ...g, status: 'completed' as const };
          }
        }
        return g;
      });

      return {
        ...prev,
        savings: nextSavings,
        savingsGoals: nextGoals,
      };
    });
    showToast('Movimiento de ahorro guardado en USD.', 'success');
    setEditingSavings(null);
  };

  const handleDeleteSavingsMovement = (mov: SavingsMovement) => {
    setConfirmDialog({
      title: 'Eliminar registro de ahorro',
      message: `¿Deseas eliminar "${mov.description}" (${formatearMonto(mov.amountUsd, 'USD', locale)})? Se actualizará tu saldo de ahorro y disponible.`,
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          savings: prev.savings.filter((s) => s.id !== mov.id),
        }));
        setConfirmDialog(null);
        showToast('Movimiento de ahorro eliminado.', 'info');
      },
    });
  };

  const handleSaveGoal = (goal: SavingsGoal) => {
    setAppData((prev) => {
      const exists = prev.savingsGoals.some((g) => g.id === goal.id);
      return {
        ...prev,
        savingsGoals: exists
          ? prev.savingsGoals.map((g) => (g.id === goal.id ? goal : g))
          : [goal, ...prev.savingsGoals],
      };
    });
    showToast('Meta de ahorro guardada.', 'success');
    setEditingGoal(null);
  };

  // Handlers de Lista de Deseos (Wishlist)
  const handleSaveWishlistItem = (wish: WishlistItem) => {
    setAppData((prev) => {
      const curList = prev.wishlist || [];
      const exists = curList.some((w) => w.id === wish.id);
      const nextList = exists
        ? curList.map((w) => (w.id === wish.id ? wish : w))
        : [wish, ...curList];
      return {
        ...prev,
        wishlist: nextList,
      };
    });
    showToast(
      editingWish
        ? `"${wish.nombre}" actualizado correctamente.`
        : `"${wish.nombre}" agregado a tu Lista de Deseos.`,
      'success'
    );
    setWishlistModalOpen(false);
    setEditingWish(null);
  };

  const handleDeleteWishlistItem = (wish: WishlistItem) => {
    setConfirmDialog({
      title: 'Eliminar deseo',
      message: `¿Estás seguro de que deseas eliminar "${wish.nombre}" de tu lista de deseos? Esta acción no se puede deshacer.`,
      confirmLabel: 'Sí, eliminar',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          wishlist: (prev.wishlist || []).filter((w) => w.id !== wish.id),
        }));
        setConfirmDialog(null);
        showToast(`"${wish.nombre}" eliminado de la lista de deseos.`, 'info');
      },
    });
  };

  const handleToggleWishlistStatus = (
    wish: WishlistItem,
    nextStatus: WishlistStatus
  ) => {
    setAppData((prev) => ({
      ...prev,
      wishlist: (prev.wishlist || []).map((w) =>
        w.id === wish.id ? { ...w, estado: nextStatus } : w
      ),
    }));
    showToast(
      nextStatus === 'Comprado'
        ? `¡Listo! "${wish.nombre}" marcado como comprado.`
        : nextStatus === 'Descartado'
          ? `"${wish.nombre}" movido a descartados.`
          : `"${wish.nombre}" devuelto a deseos pendientes.`,
      nextStatus === 'Comprado' ? 'success' : 'info'
    );
  };

  const handleStartBuyWishlistItem = (wish: WishlistItem) => {
    setPendingWishlistPurchase(wish);
    setEditingTxn(null);
    setPresetTxnValues({
      description: wish.nombre,
      amount: wish.costoEstimado,
      currency: wish.moneda,
      categoryId: wish.categoriaId,
      notes: wish.notas
        ? `Comprado desde Lista de Deseos · ${wish.notas}`
        : 'Comprado desde Lista de Deseos',
      expenseType: wish.prioridad === 'Alta' ? 'fixed' : 'variable',
    });
    setTxnModalInitialType('expense');
    setTxnModalOpen(true);
    showToast(
      `Selecciona la cuenta de origen para debitar "${wish.nombre}".`,
      'info'
    );
  };

  // Cargar datos de ejemplo
  const handleLoadDemoData = () => {
    const hasExisting =
      appData.transactions.length > 0 ||
      appData.savings.length > 0 ||
      appData.savingsGoals.length > 0 ||
      (appData.wishlist && appData.wishlist.length > 0);

    const executeLoad = () => {
      const demo = generateDemoDataset(officialRate);
      setAppData((prev) => {
        const nonDemoTxns = prev.transactions.filter((t) => !t.isDemo);
        const nonDemoSav = prev.savings.filter((s) => !s.isDemo);
        const nonDemoGoals = prev.savingsGoals.filter((g) => !g.isDemo);
        const nonDemoBudgets = prev.budgets.filter((b) => !b.isDemo);
        const nonDemoDebts = prev.debts.filter((d) => !d.isDemo);
        const nonDemoWish = (prev.wishlist || []).filter((w) => !w.isDemo);

        return {
          ...prev,
          wallets:
            prev.wallets && prev.wallets.length > 0
              ? prev.wallets
              : INITIAL_WALLETS,
          transactions: [...demo.transactions, ...nonDemoTxns],
          savings: [...demo.savings, ...nonDemoSav],
          savingsGoals: [...demo.savingsGoals, ...nonDemoGoals],
          budgets: [
            ...demo.budgets.filter(
              (db) => !nonDemoBudgets.some((nb) => nb.monthKey === db.monthKey)
            ),
            ...nonDemoBudgets,
          ],
          debts: [...demo.debts, ...nonDemoDebts],
          wishlist: [...demo.wishlist, ...nonDemoWish],
          creditPurchases: prev.creditPurchases || [],
          p2pOperations: prev.p2pOperations || [],
          p2pContacts: prev.p2pContacts || [],
          plants: prev.plants || [],
          tasks: prev.tasks || [],
        };
      });
      setConfirmDialog(null);
      showToast(
        'Datos demostrativos [Ejemplo] cargados correctamente.',
        'success'
      );
    };

    if (hasExisting) {
      setConfirmDialog({
        title: 'Cargar datos demostrativos',
        message:
          'Se incorporarán registros identificados como [Ejemplo] (ingresos, gastos en USD y VES, presupuesto, ahorros y metas) junto a tus datos actuales. ¿Deseas continuar?',
        confirmLabel: 'Sí, cargar datos de ejemplo',
        onConfirm: executeLoad,
      });
    } else {
      executeLoad();
    }
  };

  // Exportar JSON
  const handleExportJson = () => {
    try {
      const jsonStr = generarArchivoRespaldoJson(appData);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const dateStr = obtenerFechaLocalIso();
      link.href = url;
      link.download = `respaldo-mis-finanzas-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('Respaldo JSON descargado correctamente.', 'success');
    } catch (err) {
      showToast('No se pudo generar el archivo de respaldo JSON.', 'error');
    }
  };

  // Cargar JSON rápido desde el icono discreto del panel superior fijado
  const headerJsonInputRef = useRef<HTMLInputElement | null>(null);
  const handleQuickHeaderImportJson = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const parsed = JSON.parse(text);
        const validated = validarYNormalizarRespaldo(parsed);
        setAppData(validated);
        showToast(
          `Respaldo JSON cargado (${validated.transactions.length} movimientos).`,
          'success'
        );
      } catch (err: unknown) {
        showToast(
          err instanceof Error
            ? err.message
            : 'El archivo seleccionado no es un respaldo JSON válido.',
          'error'
        );
      } finally {
        if (headerJsonInputRef.current) {
          headerJsonInputRef.current.value = '';
        }
      }
    };
    reader.readAsText(file);
  };

  const navItems: {
    id: NavigationSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    {
      id: 'upcoming_payments',
      label: 'Agenda de Pagos (Próximos)',
      icon: CalendarClock,
    },
    {
      id: 'trophies',
      label: 'Sala de Trofeos y Logros',
      icon: Award,
    },
    { id: 'movements', label: 'Movimientos', icon: Layers },
    { id: 'incomes', label: 'Mis ingresos', icon: ArrowUpRight },
    { id: 'expenses', label: 'Mis gastos', icon: ArrowDownRight },
    { id: 'categories', label: 'Categorías', icon: FolderKanban },
    { id: 'wallets', label: 'Mis billeteras', icon: Landmark },
    {
      id: 'p2p',
      label: 'Cambios P2P y Cuentas por Cobrar',
      icon: ArrowLeftRight,
    },
    { id: 'budgets', label: 'Presupuesto mensual', icon: Wallet },
    {
      id: 'installments',
      label: 'Compras por Cuota',
      icon: ShoppingBag,
    },
    {
      id: 'app_credits',
      label: 'Créditos de Apps (Ubii / Avila)',
      icon: Smartphone,
    },
    { id: 'debts', label: 'Préstamos', icon: CreditCard },
    {
      id: 'subscriptions',
      label: 'Gestor de Suscripciones',
      icon: RefreshCw,
    },
    { id: 'savings', label: 'Mis ahorros', icon: PiggyBank },
    { id: 'goals', label: 'Metas de ahorro', icon: Target },
    { id: 'wishlist', label: 'Lista de deseos', icon: Gift },
    {
      id: 'market',
      label: 'Lista de Mercado Simple',
      icon: CheckSquare,
    },
    {
      id: 'weekly_menu',
      label: 'Planificador de Menú Semanal',
      icon: Utensils,
    },
    {
      id: 'plants',
      label: 'Mis Matas y Jardín',
      icon: Sprout,
    },
    {
      id: 'tasks',
      label: 'Tareas y Pendientes',
      icon: ListTodo,
    },
    {
      id: 'assets',
      label: 'Bóveda de Garantías (Assets)',
      icon: Shield,
    },
    { id: 'couples', label: 'Finanzas en Pareja', icon: HeartHandshake },
    {
      id: 'romance_fund',
      label: 'Fondo y Ruleta de Citas',
      icon: Heart,
    },
    { id: 'statistics', label: 'Estadísticas e informes', icon: BarChart3 },
    {
      id: 'monthly_report',
      label: 'Estado de Cuenta (PDF)',
      icon: FileText,
    },
    { id: 'tools', label: 'Herramientas (Tools)', icon: Sparkles },
    { id: 'settings', label: 'Configuración y respaldo', icon: Settings },
  ];

  // Organización consolidada en los laterales: agrupa vistas relacionadas en un mismo lugar
  const sidebarHubGroups: {
    groupTitle: string;
    hubs: {
      hubId: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      defaultSection: NavigationSection;
      badge?: string;
      isHighlight?: boolean;
      subSections: {
        id: NavigationSection;
        label: string;
        shortLabel: string;
        icon: React.ComponentType<{ className?: string }>;
      }[];
    }[];
  }[] = [
    {
      groupTitle: 'Principal',
      hubs: [
        {
          hubId: 'hub_dashboard',
          label: 'Dashboard y Agenda',
          icon: LayoutDashboard,
          defaultSection: 'dashboard',
          subSections: [
            {
              id: 'dashboard',
              label: 'Panel Principal (Dashboard)',
              shortLabel: 'Dashboard',
              icon: LayoutDashboard,
            },
            {
              id: 'upcoming_payments',
              label: 'Agenda de Pagos (Próximos Compromisos)',
              shortLabel: 'Agenda de Pagos 📅',
              icon: CalendarClock,
            },
            {
              id: 'trophies',
              label: 'Sala de Trofeos y Logros',
              shortLabel: 'Mis Logros 🏆',
              icon: Award,
            },
          ],
        },
      ],
    },
    {
      groupTitle: 'Cuentas y Movimientos',
      hubs: [
        {
          hubId: 'hub_movements',
          label: 'Movimientos y Categorías',
          icon: Layers,
          defaultSection: 'movements',
          subSections: [
            {
              id: 'movements',
              label: 'Todos los Movimientos',
              shortLabel: 'Movimientos',
              icon: Layers,
            },
            {
              id: 'incomes',
              label: 'Mis Ingresos',
              shortLabel: 'Ingresos',
              icon: ArrowUpRight,
            },
            {
              id: 'expenses',
              label: 'Mis Gastos',
              shortLabel: 'Gastos',
              icon: ArrowDownRight,
            },
            {
              id: 'categories',
              label: 'Categorías',
              shortLabel: 'Categorías',
              icon: FolderKanban,
            },
          ],
        },
        {
          hubId: 'hub_wallets',
          label: 'Billeteras y Cambios P2P',
          icon: Landmark,
          defaultSection: 'wallets',
          subSections: [
            {
              id: 'wallets',
              label: 'Mis Billeteras y Conversor',
              shortLabel: 'Mis Billeteras',
              icon: Landmark,
            },
            {
              id: 'p2p',
              label: 'Cambios P2P y Cuentas por Cobrar',
              shortLabel: 'Cambios P2P / Cobros',
              icon: ArrowLeftRight,
            },
          ],
        },
        {
          hubId: 'hub_budgets',
          label: 'Presupuesto Mensual',
          icon: Wallet,
          defaultSection: 'budgets',
          subSections: [
            {
              id: 'budgets',
              label: 'Presupuesto Mensual',
              shortLabel: 'Presupuesto',
              icon: Wallet,
            },
          ],
        },
      ],
    },
    {
      groupTitle: 'Créditos y Ahorros',
      hubs: [
        {
          hubId: 'hub_credits',
          label: 'Créditos, Cuotas y Deudas',
          icon: Smartphone,
          defaultSection: 'upcoming_payments',
          badge: 'Agenda',
          subSections: [
            {
              id: 'upcoming_payments',
              label: 'Agenda de Pagos Unificada',
              shortLabel: 'Agenda de Pagos 📅',
              icon: CalendarClock,
            },
            {
              id: 'installments',
              label: 'Compras por Cuota (Cashea)',
              shortLabel: 'Compras por Cuota',
              icon: ShoppingBag,
            },
            {
              id: 'app_credits',
              label: 'Créditos de Apps (Ubii / Avila)',
              shortLabel: 'Créditos de Apps',
              icon: Smartphone,
            },
            {
              id: 'debts',
              label: 'Préstamos y Deudas',
              shortLabel: 'Préstamos',
              icon: CreditCard,
            },
            {
              id: 'subscriptions',
              label: 'Gestor de Suscripciones',
              shortLabel: 'Suscripciones',
              icon: RefreshCw,
            },
          ],
        },
        {
          hubId: 'hub_savings',
          label: 'Ahorros, Metas y Deseos',
          icon: PiggyBank,
          defaultSection: 'savings',
          subSections: [
            {
              id: 'savings',
              label: 'Mis Ahorros',
              shortLabel: 'Mis Ahorros',
              icon: PiggyBank,
            },
            {
              id: 'goals',
              label: 'Metas de Ahorro',
              shortLabel: 'Metas de Ahorro',
              icon: Target,
            },
            {
              id: 'wishlist',
              label: 'Lista de Deseos (Wishlist)',
              shortLabel: 'Lista de Deseos',
              icon: Gift,
            },
          ],
        },
      ],
    },
    {
      groupTitle: 'Hogar, Pareja y Reportes',
      hubs: [
        {
          hubId: 'hub_home',
          label: 'Hogar, Tareas y Matas',
          icon: Utensils,
          defaultSection: 'tasks',
          badge: 'Hogar',
          subSections: [
            {
              id: 'tasks',
              label: 'Tareas y Pendientes',
              shortLabel: 'Tareas',
              icon: ListTodo,
            },
            {
              id: 'market',
              label: 'Lista de Mercado Simple',
              shortLabel: 'Lista de Mercado',
              icon: CheckSquare,
            },
            {
              id: 'weekly_menu',
              label: 'Planificador de Menú Semanal',
              shortLabel: 'Menú Semanal',
              icon: Utensils,
            },
            {
              id: 'plants',
              label: 'Mis Matas y Jardín',
              shortLabel: 'Mis Matas',
              icon: Sprout,
            },
            {
              id: 'assets',
              label: 'Bóveda de Garantías (Assets)',
              shortLabel: 'Garantías (Assets)',
              icon: Shield,
            },
          ],
        },
        {
          hubId: 'hub_couples',
          label: 'Pareja y Fondo de Citas',
          icon: HeartHandshake,
          defaultSection: 'couples',
          badge: 'Hub',
          isHighlight: true,
          subSections: [
            {
              id: 'couples',
              label: 'Finanzas en Pareja',
              shortLabel: 'Finanzas en Pareja',
              icon: HeartHandshake,
            },
            {
              id: 'romance_fund',
              label: 'Fondo y Ruleta de Citas',
              shortLabel: 'Fondo y Ruleta de Citas',
              icon: Heart,
            },
          ],
        },
        {
          hubId: 'hub_reports',
          label: 'Estadísticas, PDF y Tools',
          icon: BarChart3,
          defaultSection: 'statistics',
          subSections: [
            {
              id: 'statistics',
              label: 'Estadísticas e Informes',
              shortLabel: 'Estadísticas',
              icon: BarChart3,
            },
            {
              id: 'monthly_report',
              label: 'Estado de Cuenta (PDF)',
              shortLabel: 'Estado de Cuenta PDF',
              icon: FileText,
            },
            {
              id: 'tools',
              label: 'Herramientas y Calculadoras',
              shortLabel: 'Herramientas',
              icon: Sparkles,
            },
          ],
        },
        {
          hubId: 'hub_settings',
          label: 'Configuración y Respaldo',
          icon: Settings,
          defaultSection: 'settings',
          subSections: [
            {
              id: 'settings',
              label: 'Configuración y Respaldo',
              shortLabel: 'Configuración',
              icon: Settings,
            },
          ],
        },
      ],
    },
  ];

  const favoriteNavItems = useMemo(() => {
    const byId = new Map(navItems.map((item) => [item.id, item]));
    return favoriteSections
      .map((id) => byId.get(id))
      .filter(
        (
          item
        ): item is {
          id: NavigationSection;
          label: string;
          icon: React.ComponentType<{ className?: string }>;
        } => Boolean(item)
      );
  }, [favoriteSections]);

  const activeHub = useMemo(() => {
    for (const group of sidebarHubGroups) {
      for (const hub of group.hubs) {
        if (hub.subSections.some((sub) => sub.id === activeSection)) {
          return hub;
        }
      }
    }
    return null;
  }, [activeSection]);

  const getCategoryById = (id: string): Category | undefined =>
    appData.categories.find((c) => c.id === id);

  const getWalletById = (id?: string): WalletAccount | undefined =>
    (appData.wallets || []).find((w) => w.id === id);

  const isMasculineOrDark =
    currentTheme === 'masculine' ||
    currentTheme === 'dark' ||
    currentTheme === 'dark-pro';

  return (
    <div
      data-theme={currentTheme}
      className="min-h-screen flex flex-col lg:flex-row bg-[var(--background)] text-[var(--text-primary)] transition-colors duration-200"
    >
      <OfflineIndicator />
      {/* Menú Lateral Fijo en Escritorio */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[var(--surface-subtle)] border-r border-[var(--border-hairline)] select-none">
        <div className="px-6 py-5 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg?v=2"
              alt="Mis Finanzas"
              className="w-9 h-9 rounded-xl shadow-xs shrink-0 select-none"
            />
            <span className="text-xl font-bold font-editorial tracking-tight text-[var(--text-primary)] truncate">
              {appData.settings.userName || 'Mis Finanzas'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5">
            Gestión financiera personal · Base USD
          </p>
        </div>

        <nav
          id="tour-sidebar-nav"
          className="flex-1 px-3 py-3 space-y-4 overflow-y-auto"
        >
          {/* Sección de Favoritos Personalizables */}
          <div className="space-y-1 pb-3 border-b border-[var(--border-hairline)]">
            <div className="px-3 py-1 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                <span>Favoritos</span>
              </span>
              <button
                type="button"
                onClick={() => setFavoritesModalOpen(true)}
                className="text-[10px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0"
                title="Agregar, quitar o reordenar secciones favoritas"
              >
                + Editar
              </button>
            </div>

            {favoriteNavItems.length === 0 ? (
              <button
                type="button"
                onClick={() => setFavoritesModalOpen(true)}
                className="w-full px-3 py-2 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface)]/60 hover:bg-[var(--surface)] border border-dashed border-[var(--border-hairline)] rounded-xl text-left flex items-center gap-2 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                <span className="truncate">Agregar favoritos</span>
              </button>
            ) : (
              <div className="space-y-0.5">
                {favoriteNavItems.map((fav) => {
                  const FavIcon = fav.icon;
                  const isFavActive = activeSection === fav.id;
                  return (
                    <div
                      key={`fav_${fav.id}`}
                      className={`group flex items-center justify-between gap-1 rounded-xl transition-colors ${
                        isFavActive
                          ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSection(fav.id)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-left"
                      >
                        <FavIcon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{fav.label}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteSection(fav.id);
                        }}
                        title={`Quitar "${fav.label}" de Favoritos`}
                        className={`p-1.5 mr-1 rounded-lg transition-opacity shrink-0 ${
                          isFavActive
                            ? 'text-white/80 hover:text-white opacity-75 hover:opacity-100'
                            : 'text-[var(--text-secondary)] hover:text-[var(--expense-color)] opacity-0 group-hover:opacity-100 focus:opacity-100'
                        }`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {sidebarHubGroups.map((group) => (
            <div key={group.groupTitle} className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] opacity-75">
                {group.groupTitle}
              </div>
              {group.hubs.map((hub) => {
                const Icon = hub.icon;
                const isHubActive = hub.subSections.some(
                  (s) => s.id === activeSection
                );
                return (
                  <div key={hub.hubId} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isHubActive) {
                          setActiveSection(hub.defaultSection);
                        }
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                        isHubActive
                          ? hub.isHighlight
                            ? 'bg-[var(--lavender-accent)] text-white shadow-xs'
                            : 'bg-[var(--pink-primary)] text-white shadow-xs'
                          : hub.isHighlight
                            ? 'bg-[var(--lavender-soft)]/60 text-[var(--lavender-text)] hover:bg-[var(--lavender-soft)] font-semibold'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{hub.label}</span>
                      </span>
                      {hub.badge ? (
                        <span
                          className={`px-1.5 py-0.5 text-[9px] font-bold rounded-full uppercase tracking-wider shrink-0 ${
                            isHubActive
                              ? 'bg-white/20 text-white'
                              : hub.isHighlight
                                ? 'bg-[var(--lavender-accent)] text-white'
                                : 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                          }`}
                        >
                          {hub.badge}
                        </span>
                      ) : hub.subSections.length > 1 ? (
                        <span
                          className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded-md ${
                            isHubActive
                              ? 'bg-white/20 text-white'
                              : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {hub.subSections.length}
                        </span>
                      ) : null}
                    </button>

                    {/* Sub-secciones compactas cuando el grupo está activo */}
                    {isHubActive && hub.subSections.length > 1 && (
                      <div className="pl-5 pr-1 py-0.5 space-y-0.5 border-l-2 border-[var(--pink-primary)]/30 ml-4">
                        {hub.subSections.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = activeSection === sub.id;
                          const isFav = favoriteSections.includes(sub.id);
                          return (
                            <div
                              key={sub.id}
                              className={`group flex items-center justify-between gap-1 rounded-lg transition-colors ${
                                isSubActive
                                  ? 'bg-[var(--pink-light)]/70'
                                  : 'hover:bg-[var(--surface-hover)]/60'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setActiveSection(sub.id)}
                                className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 text-[11px] text-left ${
                                  isSubActive
                                    ? 'font-bold text-[var(--pink-primary)]'
                                    : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{sub.shortLabel}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavoriteSection(sub.id);
                                }}
                                title={
                                  isFav
                                    ? 'Quitar de Favoritos'
                                    : 'Agregar a Favoritos'
                                }
                                className={`p-1 mr-1 rounded transition-opacity shrink-0 ${
                                  isFav
                                    ? 'text-amber-500 opacity-100'
                                    : 'text-[var(--text-secondary)] hover:text-amber-500 opacity-0 group-hover:opacity-100 focus:opacity-100'
                                }`}
                              >
                                <Star
                                  className={`w-3 h-3 ${isFav ? 'fill-amber-500' : ''}`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Contenedor #config-menu con acceso a Mi Wrapped (Historias), Tutorial y PWA */}
        <div id="config-menu" className="px-3 pb-2 space-y-1.5">
          <button
            type="button"
            onClick={() => setWrappedModalOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-[#7C5CFC]/15 via-[#EC4899]/15 to-[#10B981]/15 hover:from-[#7C5CFC]/25 hover:via-[#EC4899]/25 hover:to-[#10B981]/25 text-[var(--text-primary)] border border-[#EC4899]/40 transition-all shadow-2xs"
            title="Ver tu Resumen estilo Spotify Wrapped e Historias de Instagram"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Sparkles className="w-4 h-4 text-[#EC4899] shrink-0" />
              <span className="truncate">Mi Wrapped (Historias)</span>
            </span>
            <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#EC4899]/20 text-[#EC4899]">
              Stories
            </span>
          </button>
          <button
            type="button"
            onClick={handleStartGuidedTour}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--pink-primary)] border border-[var(--border-hairline)] transition-colors shadow-2xs"
            title="Iniciar nuevamente el Tour Guiado paso a paso"
          >
            <span className="flex items-center gap-2.5 truncate">
              <Compass className="w-4 h-4 shrink-0" />
              <span className="truncate">Reproducir Tutorial</span>
            </span>
            <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--pink-light)] text-[var(--pink-primary)]">
              Tour
            </span>
          </button>
          <PWAInstallButton variant="sidebar" />
        </div>

        {/* Resumen compacto de Tasa BCV en el menú lateral */}
        <div className="p-4 m-3 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Dólar oficial BCV</span>
            <button
              type="button"
              onClick={() => actualizarTasaOficial(true)}
              disabled={rateLoading}
              className="text-[var(--pink-primary)] hover:text-[var(--pink-dark)] disabled:opacity-40"
              title="Actualizar tasa BCV"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${rateLoading ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
          <div className="text-sm font-semibold font-mono-tabular text-[var(--text-primary)]">
            {officialRate
              ? formatearEquivalenciaTasa(officialRate, locale)
              : appData.settings.defaultExchangeRate
                ? `1 USD = ${formatearTasa(appData.settings.defaultExchangeRate, locale)} Bs (Manual)`
                : 'Sin tasa consultada'}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {appData.settings.lastOfficialRateDate
              ? `Fecha BCV: ${appData.settings.lastOfficialRateDate}`
              : 'Usa «Actualizar tasa» o tasa manual'}
          </div>
          {appData.settings.pendingOfficialRate &&
            appData.settings.pendingOfficialRateDate && (
              <div className="text-[10px] font-mono-tabular px-2 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                Próx. ({formatearFechaDisplayDesdeIso(appData.settings.pendingOfficialRateDate)}):{' '}
                <strong>{formatearTasa(appData.settings.pendingOfficialRate, locale)} Bs</strong>
              </div>
            )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
          Tus datos financieros se guardan en este navegador. Descarga copias de seguridad periódicamente para evitar perderlos.
        </div>
      </aside>

      {/* Contenedor Principal */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Barra Superior Limpia */}
        <header
          id="tour-header-bar"
          className="app-topbar no-print sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-8 py-3.5 bg-[var(--surface)]/95 backdrop-blur-xs border-b border-[var(--border-hairline)]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] shrink-0"
              aria-label="Abrir menú de navegación"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-lg font-bold font-editorial text-[var(--text-primary)] whitespace-nowrap truncate">
              {navItems.find((n) => n.id === activeSection)?.label ||
                'Mis Finanzas'}
            </span>
            <button
              type="button"
              onClick={() => toggleFavoriteSection(activeSection)}
              title={
                favoriteSections.includes(activeSection)
                  ? 'Quitar esta sección de Favoritos'
                  : 'Fijar esta sección en Favoritos del menú izquierdo'
              }
              className={`p-1.5 rounded-lg transition-colors shrink-0 ${
                favoriteSections.includes(activeSection)
                  ? 'text-amber-500 bg-amber-500/10'
                  : 'text-[var(--text-secondary)] hover:text-amber-500 hover:bg-[var(--surface-subtle)]'
              }`}
              aria-label="Alternar favorito"
            >
              <Star
                className={`w-4 h-4 ${
                  favoriteSections.includes(activeSection)
                    ? 'fill-amber-500'
                    : ''
                }`}
              />
            </button>
          </div>

          {/* Controles esenciales: Tasa del día + Descargar / Cargar JSON + Modo Oscuro + Notificaciones + Nuevo */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCalcModalOpen(true)}
              title={
                appData.settings.lastOfficialRateDate
                  ? `Tasa del día (${appData.settings.lastOfficialRateDate}) · Clic para abrir calculadora`
                  : 'Tasa del día · Clic para abrir calculadora'
              }
              className="px-2.5 py-1.5 rounded-xl text-xs font-mono-tabular text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <span className="hidden sm:inline font-sans text-[11px]">
                Tasa:
              </span>
              <strong className="font-semibold text-[var(--text-primary)]">
                {effectiveConversionRate
                  ? `${formatearTasa(effectiveConversionRate, locale)} Bs`
                  : 'Sin tasa'}
              </strong>
            </button>

            <button
              type="button"
              onClick={() => setCloudAccountModalOpen(true)}
              title={
                cloudUser
                  ? `Nube conectada (${cloudUser.email || 'Google'}) · ${
                      cloudSyncStatus === 'syncing'
                        ? 'Sincronizando...'
                        : cloudSyncStatus === 'error'
                          ? 'Error de sincronización'
                          : 'Al día'
                    }`
                  : 'Conectar sincronización en la nube (Google)'
              }
              aria-label="Sincronización en la nube"
              className={`relative p-2 rounded-xl border border-transparent hover:border-[var(--border-hairline)] transition-colors ${
                cloudUser
                  ? cloudSyncStatus === 'error'
                    ? 'text-[var(--expense-color)] hover:bg-[var(--surface-subtle)]'
                    : 'text-[var(--income-color)] hover:bg-[var(--surface-subtle)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              {cloudUser ? (
                <Cloud
                  className={`w-4 h-4 ${cloudSyncStatus === 'syncing' ? 'animate-pulse' : ''}`}
                />
              ) : (
                <CloudOff className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              title="Descargar respaldo JSON"
              aria-label="Descargar respaldo JSON"
              className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-transparent hover:border-[var(--border-hairline)] transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => headerJsonInputRef.current?.click()}
              title="Cargar respaldo JSON"
              aria-label="Cargar respaldo JSON"
              className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-transparent hover:border-[var(--border-hairline)] transition-colors"
            >
              <Upload className="w-4 h-4" />
            </button>
            <input
              ref={headerJsonInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleQuickHeaderImportJson}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => {
                togglePrivacyMode();
                showToast(
                  isPrivacyMode
                    ? 'Modo privacidad desactivado: montos visibles.'
                    : 'Modo privacidad activado: montos ocultos.',
                  'info'
                );
              }}
              title={
                isPrivacyMode
                  ? 'Mostrar montos y saldos'
                  : 'Ocultar montos y saldos (Modo privacidad)'
              }
              aria-label={
                isPrivacyMode ? 'Mostrar montos' : 'Ocultar montos'
              }
              className={`p-2 rounded-xl border transition-colors ${
                isPrivacyMode
                  ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border-transparent hover:border-[var(--border-hairline)]'
              }`}
            >
              {isPrivacyMode ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const currentOption = THEME_OPTIONS.find(
                  (t) => t.id === currentTheme
                );
                const nextTheme: ThemeMode =
                  currentOption?.pairedId ||
                  (currentTheme.startsWith('dark') ? 'neobank' : 'dark-pro');
                const nextOption = THEME_OPTIONS.find(
                  (t) => t.id === nextTheme
                );
                setAppData((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    themeMode: nextTheme,
                  },
                }));
                showToast(
                  `Tema aplicado: ${nextOption?.label || nextTheme}`,
                  'info'
                );
              }}
              title={
                currentTheme.startsWith('dark')
                  ? 'Cambiar a Modo Claro'
                  : 'Cambiar a Modo Oscuro'
              }
              aria-label="Alternar Modo Claro / Oscuro"
              className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] border border-transparent hover:border-[var(--border-hairline)] transition-colors"
            >
              {currentTheme.startsWith('dark') ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <PushNotificationBellButton
              reminders={activePushReminders}
              config={pushConfig}
              permission={pushPermission}
              onClick={() => setPushCenterOpen(true)}
            />

            <button
              type="button"
              onClick={() => setQuickCreateModalOpen(true)}
              className="ml-1 px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo</span>
            </button>
          </div>
        </header>

        {/* Menú Móvil Desplegable */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] bg-[var(--surface-subtle)] h-full flex flex-col justify-between p-5 overflow-y-auto">
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-[var(--border-hairline)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src="/icon.svg?v=2"
                      alt="Mis Finanzas"
                      className="w-8 h-8 rounded-xl shadow-xs shrink-0"
                    />
                    <span className="text-lg font-bold font-editorial text-[var(--text-primary)] truncate">
                      {appData.settings.userName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="mt-4 space-y-3">
                  {/* Favoritos en menú móvil */}
                  <div className="space-y-1 pb-3 border-b border-[var(--border-hairline)]">
                    <div className="px-3 py-1 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                        <span>Favoritos</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setFavoritesModalOpen(true);
                        }}
                        className="text-[10px] font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap"
                      >
                        + Editar
                      </button>
                    </div>
                    {favoriteNavItems.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setFavoritesModalOpen(true);
                        }}
                        className="w-full px-3 py-2 text-[11px] text-[var(--text-secondary)] border border-dashed border-[var(--border-hairline)] rounded-xl text-left flex items-center gap-2"
                      >
                        <Plus className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                        <span>Agregar secciones favoritas</span>
                      </button>
                    ) : (
                      favoriteNavItems.map((fav) => {
                        const FavIcon = fav.icon;
                        const isFavActive = activeSection === fav.id;
                        return (
                          <button
                            key={`mob_fav_${fav.id}`}
                            type="button"
                            onClick={() => {
                              setActiveSection(fav.id);
                              setMobileMenuOpen(false);
                            }}
                            className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium rounded-xl ${
                              isFavActive
                                ? 'bg-[var(--pink-primary)] text-white'
                                : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            <FavIcon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{fav.label}</span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {sidebarHubGroups.map((group) => (
                    <div key={`mob_${group.groupTitle}`} className="space-y-1">
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] opacity-75">
                        {group.groupTitle}
                      </div>
                      {group.hubs.map((hub) => {
                        const Icon = hub.icon;
                        const isHubActive = hub.subSections.some(
                          (s) => s.id === activeSection
                        );
                        return (
                          <div key={`mob_${hub.hubId}`} className="space-y-1">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSection(hub.defaultSection);
                                if (hub.subSections.length <= 1) {
                                  setMobileMenuOpen(false);
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium rounded-xl ${
                                isHubActive
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                              }`}
                            >
                              <span className="flex items-center gap-3 min-w-0">
                                <Icon className="w-4 h-4 shrink-0" />
                                <span className="truncate">{hub.label}</span>
                              </span>
                              {hub.subSections.length > 1 && (
                                <span
                                  className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded-md ${
                                    isHubActive
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[var(--surface)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {hub.subSections.length}
                                </span>
                              )}
                            </button>
                            {isHubActive && hub.subSections.length > 1 && (
                              <div className="pl-5 pr-1 py-0.5 space-y-0.5 border-l-2 border-[var(--pink-primary)]/30 ml-4">
                                {hub.subSections.map((sub) => {
                                  const SubIcon = sub.icon;
                                  const isSubActive = activeSection === sub.id;
                                  return (
                                    <button
                                      key={`mob_sub_${sub.id}`}
                                      type="button"
                                      onClick={() => {
                                        setActiveSection(sub.id);
                                        setMobileMenuOpen(false);
                                      }}
                                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] ${
                                        isSubActive
                                          ? 'font-bold text-[var(--pink-primary)] bg-[var(--pink-light)]/70'
                                          : 'font-medium text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">
                                        {sub.shortLabel}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </nav>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setWrappedModalOpen(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-[#7C5CFC]/15 via-[#EC4899]/15 to-[#10B981]/15 text-[var(--text-primary)] border border-[#EC4899]/40"
                  >
                    <span className="flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-[#EC4899] shrink-0" />
                      <span>Mi Wrapped (Historias)</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#EC4899]/20 text-[#EC4899]">
                      Stories
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartGuidedTour}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-[var(--surface)] text-[var(--pink-primary)] border border-[var(--border-hairline)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>Reproducir Tutorial</span>
                    </span>
                    <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[var(--pink-light)]">
                      Tour
                    </span>
                  </button>
                  <PWAInstallButton variant="sidebar" />
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]">
                Tus datos financieros se guardan en este navegador. Descarga copias de seguridad periódicamente para evitar perderlos.
              </div>
            </div>
          </div>
        )}

        {/* Notificación Flotante */}
        {toast && (
          <div className="no-print fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl shadow-lg border bg-[var(--surface)] border-[var(--border-hairline)] flex items-center gap-3 text-xs text-[var(--text-primary)]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                toast.kind === 'error'
                  ? 'bg-[var(--expense-color)]'
                  : toast.kind === 'info'
                    ? 'bg-[var(--lavender-accent)]'
                    : 'bg-[var(--income-color)]'
              }`}
            />
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] ml-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Área de Contenido Principal */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto space-y-6">
          {/* Barra unificada de pestañas cuando la sección pertenece a un módulo agrupado */}
          {activeHub && activeHub.subSections.length > 1 && (
            <div className="no-print bg-[var(--surface)] p-2 rounded-2xl border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shadow-2xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeHub.subSections.map((sub) => {
                  const SubIcon = sub.icon;
                  const isCurrent = activeSection === sub.id;
                  return (
                    <button
                      key={`tab_${sub.id}`}
                      type="button"
                      onClick={() => setActiveSection(sub.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all ${
                        isCurrent
                          ? 'bg-[var(--pink-primary)] text-white shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden sm:inline-block px-3 text-[11px] font-medium text-[var(--text-secondary)]">
                {activeHub.label}
              </span>
            </div>
          )}
          {/* ========================================================= */}
          {/* 1. SECCIÓN: DASHBOARD PRINCIPAL                           */}
          {/* ========================================================= */}
          {activeSection === 'dashboard' && (
            <div className="space-y-6">
              {/* 1. CABECERA SIMPLIFICADA DEL DASHBOARD */}
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)]">
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)]">
                    {isMasculineOrDark
                      ? `Panel financiero: ${appData.settings.userName}`
                      : `Hola, bienvenida a ${appData.settings.userName}`}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span>
                      Resumen de{' '}
                      <strong className="text-[var(--text-primary)]">
                        {formatearNombreMes(selectedMonth)}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('upcoming_payments')}
                      className="text-[var(--pink-primary)] font-semibold hover:underline inline-flex items-center gap-1"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Agenda de Pagos</span>
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setTrophyModalOpen(true)}
                      className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium hover:underline inline-flex items-center gap-1"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-500" />
                      <span>
                        Logros ({achievementsEvaluation.unlockedCount}/
                        {achievementsEvaluation.totalCount})
                      </span>
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setWrappedModalOpen(true)}
                      className="text-[#EC4899] font-bold hover:underline inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Mi Wrapped / Historias</span>
                    </button>
                  </div>
                </div>

                <div
                  id="tour-quick-actions"
                  className="flex flex-wrap items-center gap-2"
                >
                  {/* Botón Estilo Spotify Wrapped / Historia de Instagram */}
                  <button
                    type="button"
                    onClick={() => setWrappedModalOpen(true)}
                    title="Abrir tu Resumen Financiero estilo Spotify Wrapped / Historias de Instagram"
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-[#7C5CFC]/20 via-[#EC4899]/20 to-[#10B981]/20 hover:from-[#7C5CFC]/30 hover:via-[#EC4899]/30 hover:to-[#10B981]/30 text-[var(--text-primary)] border border-[#EC4899]/50 transition-all inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#EC4899]" />
                    <span>Mi Wrapped</span>
                  </button>

                  {/* Tasa BCV + Calculadora */}
                  <div
                    id="tour-bcv-rate"
                    className="inline-flex items-center gap-1.5 bg-[var(--surface)] px-3 py-1.5 rounded-xl border border-[var(--border-input)]"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--rose-gold)]">
                      BCV:
                    </span>
                    <span className="text-xs font-bold font-mono-tabular text-[var(--text-primary)]">
                      {officialRate
                        ? `1 $ = ${formatearTasa(officialRate, locale)} Bs`
                        : appData.settings.defaultExchangeRate
                          ? `1 $ = ${formatearTasa(appData.settings.defaultExchangeRate, locale)} Bs`
                          : 'Sin tasa'}
                    </span>
                    <button
                      type="button"
                      onClick={() => actualizarTasaOficial(true)}
                      disabled={rateLoading}
                      title="Actualizar tasa BCV"
                      aria-label="Actualizar tasa BCV"
                      className="p-1 rounded-lg text-[var(--pink-primary)] hover:bg-[var(--pink-light)] transition-colors disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          rateLoading ? 'animate-spin' : ''
                        }`}
                      />
                    </button>
                    <span className="h-3.5 w-px bg-[var(--border-hairline)]" />
                    <button
                      type="button"
                      onClick={() => setCalcModalOpen(true)}
                      title="Abrir calculadora rápida USD ⇄ Bs"
                      aria-label="Abrir calculadora rápida USD a Bs"
                      className="p-1 rounded-lg text-[var(--pink-primary)] hover:bg-[var(--pink-light)] transition-colors"
                    >
                      <Calculator className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Selector de mes */}
                  <div className="flex items-center gap-2 bg-[var(--surface)] px-3 py-1.5 rounded-xl border border-[var(--border-input)]">
                    <Calendar className="w-4 h-4 text-[var(--pink-primary)]" />
                    <label htmlFor="dashboard-month" className="sr-only">
                      Mes y año
                    </label>
                    <input
                      id="dashboard-month"
                      type="month"
                      value={selectedMonth}
                      onChange={(e) => {
                        if (e.target.value) setSelectedMonth(e.target.value);
                      }}
                      className="text-xs font-medium text-[var(--text-primary)] bg-transparent focus:outline-none"
                    />
                  </div>

                  {/* Botón único universal "+ Nuevo" que pregunta qué deseas registrar */}
                  <button
                    type="button"
                    onClick={() => setQuickCreateModalOpen(true)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shadow-xs"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Nuevo</span>
                  </button>
                </div>
              </div>

              {/* 2. FILA PRINCIPAL DE 4 INDICADORES LIMPIOS (Regla de 1 cifra protagonista) */}
              <div id="tour-balance-cards" className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Indicador 1: Disponible Total Consolidado ($ + Bs) */}
                  <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-medium">
                        Disponible total ($ + Bs)
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-[var(--income-color)]" />
                    </div>
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--text-primary)]">
                        {displayMonto(
                          resumenMes.dineroDisponibleEstimadoUsd,
                          'USD',
                          locale
                        )}
                      </div>
                      {effectiveConversionRate && (
                        <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          ≈{' '}
                          {displayMonto(
                            resumenMes.dineroDisponibleEstimadoUsd *
                              effectiveConversionRate,
                            'VES',
                            locale
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Indicador 2: Mis Dólares ($) y Mis Bolívares (Bs) */}
                  <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-medium">
                        Separado por moneda
                      </span>
                      <Landmark className="w-4 h-4 text-[var(--pink-primary)]" />
                    </div>
                    <div className="space-y-1.5 font-mono-tabular">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-sans text-[var(--text-secondary)]">
                          En Dólares ($):
                        </span>
                        <span className="text-base font-bold text-[var(--text-primary)]">
                          {displayMonto(
                            resumenMes.balanceSoloDolaresUsd,
                            'USD',
                            locale
                          )}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[var(--border-divider)]">
                        <span className="text-xs font-sans text-[var(--text-secondary)]">
                          En Bolívares:
                        </span>
                        <div className="text-right">
                          <span className="text-base font-bold text-[var(--pink-primary)]">
                            {displayMonto(
                              resumenMes.balanceSoloBolivaresVes,
                              'VES',
                              locale
                            )}
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)] block">
                            ≈{' '}
                            {displayMonto(
                              effectiveConversionRate &&
                                effectiveConversionRate > 0
                                ? resumenMes.balanceSoloBolivaresVes /
                                    effectiveConversionRate
                                : resumenMes.balanceSoloBolivaresEquivUsd,
                              'USD',
                              locale
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Indicador 3: Ingresos del Mes */}
                  <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-medium">
                        Ingresos de {formatearNombreMes(selectedMonth)}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-[var(--income-color)]" />
                    </div>
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--income-color)]">
                        +{displayMonto(resumenMes.ingresosMesUsd, 'USD', locale)}
                      </div>
                      <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5 flex items-center justify-between">
                        <span>
                          {effectiveConversionRate
                            ? `≈ ${displayMonto(resumenMes.ingresosMesUsd * effectiveConversionRate, 'VES', locale)}`
                            : ''}
                        </span>
                        {resumenMes.ingresosPendientesMesUsd > 0 && (
                          <span className="text-[var(--lavender-accent)]">
                            Pend: +{displayMonto(resumenMes.ingresosPendientesMesUsd, 'USD', locale)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Indicador 4: Gastos del Mes */}
                  <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-medium">
                        Gastos de {formatearNombreMes(selectedMonth)}
                      </span>
                      <ArrowDownRight className="w-4 h-4 text-[var(--expense-color)]" />
                    </div>
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--expense-color)]">
                        -{displayMonto(resumenMes.gastosMesUsd, 'USD', locale)}
                      </div>
                      <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5 flex items-center justify-between">
                        <span>
                          Neto mes:{' '}
                          <strong
                            className={
                              resumenMes.balanceNetoMensualUsd >= 0
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--expense-color)]'
                            }
                          >
                            {resumenMes.balanceNetoMensualUsd >= 0 ? '+' : ''}
                            {displayMonto(
                              resumenMes.balanceNetoMensualUsd,
                              'USD',
                              locale
                            )}
                          </strong>
                        </span>
                        {resumenMes.gastosPendientesMesUsd > 0 && (
                          <span className="text-[var(--warning-color)]">
                            Pend: -{displayMonto(resumenMes.gastosPendientesMesUsd, 'USD', locale)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Botón sutil para desplegar u ocultar los detalles técnicos (Cuentas vs Efectivo, Proyectado y Patrimonio) */}
                <div className="flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() =>
                      setShowDashboardDetailedBreakdown((prev) => !prev)
                    }
                    className="text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>
                      {showDashboardDetailedBreakdown
                        ? '▴ Ocultar desglose detallado (Cuentas, Efectivo, Proyectado y Patrimonio)'
                        : '▾ Ver desglose detallado (Cuentas vs. Efectivo, Proyectado y Patrimonio)'}
                    </span>
                  </button>

                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] hidden sm:inline">
                    Proyectado total:{' '}
                    <strong className="text-[var(--lavender-accent)]">
                      {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
                    </strong>{' '}
                    · Ahorros:{' '}
                    <strong className="text-[var(--rose-gold)]">
                      {displayMonto(resumenMes.totalAhorradoUsd, 'USD', locale)}
                    </strong>
                  </span>
                </div>

                {/* Panel Desplegable de Detalles Técnicos (Oculto por defecto para no abrumar) */}
                {showDashboardDetailedBreakdown && (
                  <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono-tabular">
                    {/* Columna 1: Desglose Dólares */}
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
                      <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
                        Detalle en Dólares (USD)
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          🏦 En Cuentas / Digital:
                        </span>
                        <strong className="text-[var(--text-primary)]">
                          {displayMonto(
                            resumenMes.enCuentasDolaresUsd,
                            'USD',
                            locale
                          )}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          💵 En Efectivo ($):
                        </span>
                        <strong className="text-[var(--income-color)]">
                          {displayMonto(
                            resumenMes.enEfectivoDolaresUsd,
                            'USD',
                            locale
                          )}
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

                    {/* Columna 2: Desglose Bolívares */}
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
                      <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
                        Detalle en Bolívares (Bs)
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          🏦 En Bancos (Bs):
                        </span>
                        <strong className="text-[var(--text-primary)]">
                          {displayMonto(
                            resumenMes.enCuentasBolivaresVes,
                            'VES',
                            locale
                          )}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          💵 En Efectivo (Bs):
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

                    {/* Columna 3: Patrimonio, Ahorros y Proyectado Consolidado */}
                    <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
                      <div className="font-sans font-semibold text-[var(--text-primary)] border-b border-[var(--border-divider)] pb-1.5">
                        Patrimonio y Proyección Global
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          Saldo proyectado total:
                        </span>
                        <strong className="text-[var(--lavender-accent)]">
                          {displayMonto(
                            resumenMes.saldoProyectadoUsd,
                            'USD',
                            locale
                          )}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-sans text-[var(--text-secondary)]">
                          Ahorro acumulado:
                        </span>
                        <strong className="text-[var(--rose-gold)]">
                          {displayMonto(
                            resumenMes.totalAhorradoUsd,
                            'USD',
                            locale
                          )}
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
                  </div>
                )}
              </div>

              {/* 2B. PULSO FINANCIERO DEL MES: SALDO REAL LIBRE + COMPARATIVA Y RITMO DIARIO */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Opción 1: Saldo Real Libre (Disponible - Compromisos pendientes del mes) */}
                <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Saldo real libre hoy
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          pulsoDashboard.saldoRealLibreUsd >= 0
                            ? 'text-[var(--income-color)]'
                            : 'text-[var(--expense-color)]'
                        }`}
                      >
                        {pulsoDashboard.saldoRealLibreUsd >= 0 ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {pulsoDashboard.saldoRealLibreUsd >= 0
                            ? 'Margen cubierto'
                            : 'Compromisos superan disponible'}
                        </span>
                      </span>
                    </div>

                    <div>
                      <div
                        className={`text-2xl sm:text-3xl font-bold font-mono-tabular ${
                          pulsoDashboard.saldoRealLibreUsd >= 0
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--expense-color)]'
                        }`}
                      >
                        {displayMonto(pulsoDashboard.saldoRealLibreUsd, 'USD', locale)}
                      </div>
                      {effectiveConversionRate && (
                        <div className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          ≈{' '}
                          {displayMonto(
                            pulsoDashboard.saldoRealLibreUsd * effectiveConversionRate,
                            'VES',
                            locale
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-[var(--border-divider)] text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Disponible actual:</span>
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {displayMonto(pulsoDashboard.saldoDisponibleUsd, 'USD', locale)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">
                        Compromisos pendientes de {formatearNombreMes(selectedMonth)}:
                      </span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          pulsoDashboard.compromisosMesUsd > 0
                            ? 'text-[var(--expense-color)]'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        -{displayMonto(pulsoDashboard.compromisosMesUsd, 'USD', locale)}
                      </span>
                    </div>

                    {pulsoDashboard.compromisosMesUsd > 0 && (
                      <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {pulsoDashboard.cuotasBnplMesUsd > 0 && (
                          <span>
                            Cuotas BNPL: {displayMonto(pulsoDashboard.cuotasBnplMesUsd, 'USD', locale)}
                          </span>
                        )}
                        {pulsoDashboard.cuotasAppsMesUsd > 0 && (
                          <span>
                            Apps crédito: {displayMonto(pulsoDashboard.cuotasAppsMesUsd, 'USD', locale)}
                          </span>
                        )}
                        {pulsoDashboard.suscripcionesMesUsd > 0 && (
                          <span>
                            Suscripciones: {displayMonto(pulsoDashboard.suscripcionesMesUsd, 'USD', locale)}
                          </span>
                        )}
                        {pulsoDashboard.gastosPendientesMesUsd > 0 && (
                          <span>
                            Gastos pend.: {displayMonto(pulsoDashboard.gastosPendientesMesUsd, 'USD', locale)}
                          </span>
                        )}
                      </div>
                    )}

                    {pulsoDashboard.ingresosPendientesMesUsd > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-secondary)]">
                          Ingresos por cobrar del mes:
                        </span>
                        <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                          +{displayMonto(pulsoDashboard.ingresosPendientesMesUsd, 'USD', locale)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      {pulsoDashboard.compromisosCount === 0
                        ? 'Sin pagos pendientes hasta fin de mes.'
                        : `${pulsoDashboard.compromisosCount} ${pulsoDashboard.compromisosCount === 1 ? 'pago pendiente' : 'pagos pendientes'} en agenda`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('upcoming_payments')}
                      className="text-[var(--pink-primary)] font-semibold hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <span>Ver agenda</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Opción 4: Comparativa al mismo corte vs. mes pasado y Ritmo Diario */}
                <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">
                        Ritmo diario y comparativa
                      </span>
                      <span className="font-mono-tabular text-[var(--text-secondary)]">
                        {pulsoDashboard.diasTranscurridos === 0
                          ? 'Mes futuro'
                          : pulsoDashboard.diasRestantes === 0
                            ? `Mes cerrado (${pulsoDashboard.diasTotalesMes}d)`
                            : `Día ${pulsoDashboard.cutoffDay} de ${pulsoDashboard.diasTotalesMes}`}
                      </span>
                    </div>

                    {pulsoDashboard.diasTranscurridos > 0 ? (
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--text-primary)]">
                            {displayMonto(pulsoDashboard.gastoPromedioDiarioUsd, 'USD', locale)}
                          </span>
                          <span className="text-xs font-medium text-[var(--text-secondary)]">
                            / día gastado en promedio
                          </span>
                        </div>

                        <div className="text-xs mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {pulsoDashboard.variacionGastosCortePct !== null ? (
                            <span
                              className={`font-semibold font-mono-tabular inline-flex items-center gap-1 ${
                                pulsoDashboard.variacionGastosCortePct <= 0
                                  ? 'text-[var(--income-color)]'
                                  : 'text-[var(--expense-color)]'
                              }`}
                            >
                              {pulsoDashboard.variacionGastosCortePct <= 0 ? (
                                <ArrowDown className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowUp className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {pulsoDashboard.variacionGastosCortePct > 0 ? '+' : ''}
                                {formatearPorcentaje(
                                  pulsoDashboard.variacionGastosCortePct,
                                  1,
                                  locale
                                )}{' '}
                                vs. días 1–{pulsoDashboard.cutoffDay} de{' '}
                                {formatearNombreMes(pulsoDashboard.prevMonthKey)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[var(--text-secondary)]">
                              Sin gastos registrados al día {pulsoDashboard.cutoffDay} de{' '}
                              {formatearNombreMes(pulsoDashboard.prevMonthKey)}
                            </span>
                          )}
                          <span className="font-mono-tabular text-[var(--text-secondary)]">
                            ({displayMonto(pulsoDashboard.gastosMesHastaCorteUsd, 'USD', locale)} vs.{' '}
                            {displayMonto(pulsoDashboard.gastosMesAnteriorMismoCorteUsd, 'USD', locale)})
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[var(--text-secondary)] py-2">
                        Aún no inicia el mes seleccionado para calcular el ritmo de gasto diario.
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-3 border-t border-[var(--border-divider)] text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">
                        {pulsoDashboard.diasRestantes > 0
                          ? `Margen diario sugerido (${pulsoDashboard.diasRestantes}d rest.):`
                          : 'Gasto acumulado del mes:'}
                      </span>
                      {pulsoDashboard.margenDiarioSugeridoUsd !== null ? (
                        pulsoDashboard.margenDiarioSugeridoUsd >= 0 ? (
                          <span className="font-mono-tabular font-semibold text-[var(--income-color)]">
                            {displayMonto(pulsoDashboard.margenDiarioSugeridoUsd, 'USD', locale)} / día
                            <span className="font-sans font-normal text-[11px] text-[var(--text-secondary)] ml-1">
                              ({pulsoDashboard.baseMargenTipo === 'budget' ? 'según presupuesto' : 'según ingresos'})
                            </span>
                          </span>
                        ) : (
                          <span className="font-mono-tabular font-semibold text-[var(--expense-color)]">
                            Excedido por{' '}
                            {displayMonto(Math.abs(pulsoDashboard.margenRestanteUsd), 'USD', locale)}
                          </span>
                        )
                      ) : pulsoDashboard.diasRestantes === 0 && pulsoDashboard.diasTranscurridos > 0 ? (
                        <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                          {displayMonto(pulsoDashboard.gastosMesHastaCorteUsd, 'USD', locale)}
                        </span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">
                          Sin presupuesto o ingresos base
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">
                        Ingresos al día {pulsoDashboard.cutoffDay}:
                      </span>
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        +{displayMonto(pulsoDashboard.ingresosMesHastaCorteUsd, 'USD', locale)}
                        {pulsoDashboard.variacionIngresosCortePct !== null && (
                          <span
                            className={`ml-1.5 text-[11px] ${
                              pulsoDashboard.variacionIngresosCortePct >= 0
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--warning-color)]'
                            }`}
                          >
                            ({pulsoDashboard.variacionIngresosCortePct >= 0 ? '+' : ''}
                            {formatearPorcentaje(
                              pulsoDashboard.variacionIngresosCortePct,
                              1,
                              locale
                            )})
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span>
                      Total {formatearNombreMes(pulsoDashboard.prevMonthKey)}:
                    </span>
                    <span className="font-mono-tabular">
                      Gastos -{displayMonto(pulsoDashboard.gastosMesAnteriorTotalUsd, 'USD', locale)} · Ingresos +
                      {displayMonto(pulsoDashboard.ingresosMesAnteriorTotalUsd, 'USD', locale)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Aviso discreto de Matas pendientes por regar o abonar hoy */}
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
                          handleQuickWaterFromDashboard(
                            plantsDueTodayList[0].plant.id
                          )
                        }
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Droplets className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                        <span>Regar {plantsDueTodayList[0].plant.name}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveSection('plants')}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                    >
                      <span>Ver Mis Matas</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Aviso discreto de Tareas pendientes para hoy o atrasadas */}
              {tasksDueTodayList.length > 0 && (() => {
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
                        onClick={() =>
                          handleQuickCompleteTaskFromDashboard(firstTask.id)
                        }
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 whitespace-nowrap max-w-[210px] cursor-pointer"
                        title={`Completar "${firstTask.title}"`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--income-color)] shrink-0" />
                        <span className="truncate">
                          Hecha: {firstTask.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveSection('tasks')}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--pink-primary)] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <span>Ver Tareas</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* 3. MITAD INFERIOR ORGANIZADA POR PESTAÑAS (Movimientos · Consultar Cuenta · Gráficas) */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface)] p-2 rounded-2xl border border-[var(--border-hairline)]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDashboardBottomTab('movements')}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        dashboardBottomTab === 'movements'
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      🕒 Últimos Movimientos
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashboardBottomTab('wallets')}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        dashboardBottomTab === 'wallets'
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      🏦 Consultar una Cuenta
                    </button>
                    <button
                      type="button"
                      onClick={() => setDashboardBottomTab('charts')}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                        dashboardBottomTab === 'charts'
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      📊 Gráficas del Mes
                    </button>
                  </div>

                  {dashboardBottomTab === 'movements' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('movements')}
                      className="px-3 text-xs font-semibold text-[var(--pink-primary)] hover:underline"
                    >
                      Ver historial completo →
                    </button>
                  )}
                  {dashboardBottomTab === 'wallets' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('wallets')}
                      className="px-3 text-xs font-semibold text-[var(--pink-primary)] hover:underline"
                    >
                      Ir al módulo de Billeteras →
                    </button>
                  )}
                  {dashboardBottomTab === 'charts' && (
                    <button
                      type="button"
                      onClick={() => setActiveSection('statistics')}
                      className="px-3 text-xs font-semibold text-[var(--pink-primary)] hover:underline"
                    >
                      Ver más estadísticas →
                    </button>
                  )}
                </div>

                {/* PESTAÑA A: ÚLTIMOS MOVIMIENTOS (LIMPIA Y DIRECTA) */}
                {dashboardBottomTab === 'movements' && (
                  <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
                    {appData.transactions.length === 0 ? (
                      <div className="p-8 text-center space-y-3">
                        <p className="text-sm text-[var(--text-secondary)]">
                          Todavía no hay movimientos registrados.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTxn(null);
                            setPresetTxnValues(null);
                            setTxnModalInitialType('expense');
                            setTxnModalOpen(true);
                          }}
                          className="px-4 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] rounded-xl"
                        >
                          Registrar primer movimiento
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[11px] font-semibold text-[var(--text-secondary)]">
                              <th className="py-3 px-4">Fecha</th>
                              <th className="py-3 px-4">Descripción · Cuenta</th>
                              <th className="py-3 px-4">Estado</th>
                              <th className="py-3 px-4 text-right">Monto</th>
                              <th className="py-3 px-4 text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-divider)] text-xs">
                            {[...appData.transactions]
                              .sort((a, b) =>
                                compararTransaccionesRecientesPrimero(a, b)
                              )
                              .slice(0, 8)
                              .map((txn) => {
                                const cat = getCategoryById(txn.categoryId);
                                const wallet = getWalletById(txn.walletId);
                                const isCompleted =
                                  esTransaccionCompletada(txn);
                                return (
                                  <tr
                                    key={txn.id}
                                    className="hover:bg-[var(--surface-subtle)]/60 transition-colors"
                                  >
                                    <td className="py-3 px-4 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                                      <span className="font-semibold text-[var(--text-primary)]">
                                        {txn.date}
                                      </span>
                                    </td>
                                    <td className="py-3 px-4">
                                      <div className="font-medium text-[var(--text-primary)]">
                                        {txn.description}
                                      </div>
                                      <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5 mt-0.5">
                                        {wallet && (
                                          <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                                            <span
                                              className="w-2 h-2 rounded-full shrink-0"
                                              style={{
                                                backgroundColor: wallet.color,
                                              }}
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
                                                🛍️ {txn.purchasedItems.length} art.
                                              </span>
                                            </>
                                          )}
                                      </div>
                                    </td>
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleToggleTransactionStatus(txn)
                                        }
                                        title="Haz clic para cambiar entre Completado y Pendiente"
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold transition-opacity hover:opacity-80 ${
                                          isCompleted
                                            ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                                            : 'bg-[var(--lavender-soft)] text-[var(--lavender-text)]'
                                        }`}
                                      >
                                        {isCompleted ? (
                                          <>
                                            <CheckCircle2 className="w-3 h-3" />
                                            <span>Completado</span>
                                          </>
                                        ) : (
                                          <>
                                            <Clock className="w-3 h-3" />
                                            <span>Pendiente</span>
                                          </>
                                        )}
                                      </button>
                                    </td>
                                    <td
                                      className={`py-3 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                                        !isCompleted
                                          ? 'text-[var(--text-secondary)]'
                                          : txn.type === 'income'
                                            ? 'text-[var(--income-color)]'
                                            : 'text-[var(--expense-color)]'
                                      }`}
                                    >
                                      <div>
                                        {txn.type === 'income' ? '+' : '-'}
                                        {displayMonto(
                                          txn.amount,
                                          txn.currency,
                                          locale
                                        )}
                                      </div>
                                      <div className="text-[10px] font-normal text-[var(--text-secondary)]">
                                        ≈{' '}
                                        {txn.currency === 'VES'
                                          ? displayMonto(
                                              txn.amountUsd,
                                              'USD',
                                              locale
                                            )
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
                                    <td className="py-3 px-4 text-right whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingTxn(txn);
                                            setTxnModalOpen(true);
                                          }}
                                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
                                          title="Editar"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDeleteTransaction(txn)
                                          }
                                          className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)] rounded-lg"
                                          title="Eliminar"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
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
                  </div>
                )}

                {/* PESTAÑA B: CONSULTAR UNA CUENTA INDIVIDUAL */}
                {dashboardBottomTab === 'wallets' &&
                  (() => {
                    const activeWalletsList =
                      resumenBilleteras.billeteras.filter(
                        (wb) => wb.wallet.active
                      );
                    const selectedWb =
                      activeWalletsList.find(
                        (wb) => wb.wallet.id === dashboardSelectedWalletId
                      ) ||
                      activeWalletsList[0] ||
                      null;
                    const currentIdx = selectedWb
                      ? activeWalletsList.findIndex(
                          (wb) => wb.wallet.id === selectedWb.wallet.id
                        )
                      : -1;

                    const reorderWalletFromDashboard = (
                      draggedId: string,
                      targetId: string
                    ) => {
                      if (!draggedId || !targetId || draggedId === targetId)
                        return;
                      setAppData((prev) => {
                        const list = [...(prev.wallets || INITIAL_WALLETS)].sort(
                          (a, b) => {
                            const oa =
                              typeof a.sortOrder === 'number'
                                ? a.sortOrder
                                : Number.MAX_SAFE_INTEGER;
                            const ob =
                              typeof b.sortOrder === 'number'
                                ? b.sortOrder
                                : Number.MAX_SAFE_INTEGER;
                            return oa - ob;
                          }
                        );
                        const fromIdx = list.findIndex(
                          (w) => w.id === draggedId
                        );
                        const toIdx = list.findIndex((w) => w.id === targetId);
                        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx)
                          return prev;
                        const [moved] = list.splice(fromIdx, 1);
                        list.splice(toIdx, 0, moved);
                        const normalized = list.map((w, idx) => ({
                          ...w,
                          sortOrder: idx,
                        }));
                        return {
                          ...prev,
                          wallets: normalized,
                        };
                      });
                    };

                    return (
                      <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-5">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
                          <div>
                            <h3 className="text-base font-semibold text-[var(--text-primary)]">
                              Selecciona la cuenta que deseas consultar
                            </h3>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                              Mostrando únicamente los datos de la cuenta elegida · Puedes arrastrar las pestañas para ordenarlas.
                            </p>
                          </div>

                          {activeWalletsList.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setActiveSection('wallets')}
                                className="px-3 py-2 text-xs font-semibold rounded-xl bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors"
                                title="Personalizar orden de tus cuentas"
                              >
                                ↕️ Ordenar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeWalletsList.length <= 1) return;
                                  const prevIndex =
                                    (currentIdx - 1 + activeWalletsList.length) %
                                    activeWalletsList.length;
                                  setDashboardSelectedWalletId(
                                    activeWalletsList[prevIndex].wallet.id
                                  );
                                }}
                                className="px-2.5 py-2 text-xs font-semibold rounded-xl bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
                                title="Cuenta anterior"
                              >
                                ◀
                              </button>
                              <select
                                value={selectedWb?.wallet.id || ''}
                                onChange={(e) =>
                                  setDashboardSelectedWalletId(e.target.value)
                                }
                                className="px-3.5 py-2 text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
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
                                    <option
                                      key={wb.wallet.id}
                                      value={wb.wallet.id}
                                    >
                                      {idx + 1}º {wb.wallet.name} ({wb.wallet.currency}) —{' '}
                                      {displayMonto(
                                        bal,
                                        isV ? 'VES' : 'USD',
                                        locale
                                      )}
                                    </option>
                                  );
                                })}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeWalletsList.length <= 1) return;
                                  const nextIndex =
                                    (currentIdx + 1) % activeWalletsList.length;
                                  setDashboardSelectedWalletId(
                                    activeWalletsList[nextIndex].wallet.id
                                  );
                                }}
                                className="px-2.5 py-2 text-xs font-semibold rounded-xl bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]"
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
                              const isSelected =
                                selectedWb?.wallet.id === wb.wallet.id;
                              return (
                                <button
                                  key={wb.wallet.id}
                                  type="button"
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      'text/plain',
                                      wb.wallet.id
                                    );
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                  }}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    const draggedId =
                                      e.dataTransfer.getData('text/plain');
                                    reorderWalletFromDashboard(
                                      draggedId,
                                      wb.wallet.id
                                    );
                                  }}
                                  onClick={() =>
                                    setDashboardSelectedWalletId(wb.wallet.id)
                                  }
                                  title="Haz clic para ver o arrastra para cambiar de posición"
                                  className={`px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-2 shrink-0 border transition-all cursor-grab active:cursor-grabbing ${
                                    isSelected
                                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                                  }`}
                                >
                                  <span
                                    className={`text-[10px] font-bold font-mono-tabular px-1.5 py-0.5 rounded-md ${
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
                              (wb.wallet.banco || '')
                                .toLowerCase()
                                .includes('todoticket') ||
                              wb.wallet.name
                                .toLowerCase()
                                .includes('todoticket');
                            const isCashWallet = esBilleteraEfectivo(wb.wallet);
                            const primaryBalance = isVes
                              ? wb.saldoActualVes
                              : wb.saldoActualUsd;
                            const secondaryBalance = isVes
                              ? effectiveConversionRate &&
                                effectiveConversionRate > 0
                                ? wb.saldoActualVes / effectiveConversionRate
                                : wb.saldoActualUsd
                              : effectiveConversionRate
                                ? wb.saldoActualUsd * effectiveConversionRate
                                : wb.saldoActualVes;

                            const isPassThrough = Boolean(
                              wb.wallet.isPassThroughAccount
                            );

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
                                      onClick={() =>
                                        openThirdPartyReloadModal(wb.wallet)
                                      }
                                      className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white cursor-pointer whitespace-nowrap shrink-0"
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
                                          isVes
                                            ? wb.pasadoMesVes
                                            : wb.pasadoMesUsd,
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
                                      style={{
                                        backgroundColor: wb.wallet.color,
                                      }}
                                    />
                                    <div>
                                      <h4 className="text-base font-bold text-[var(--text-primary)]">
                                        {wb.wallet.name}
                                      </h4>
                                      <span className="text-xs text-[var(--text-secondary)]">
                                        {wb.wallet.currency} ·{' '}
                                        {isCashWallet
                                          ? '💵 Efectivo'
                                          : isBonusWallet
                                            ? '🎟️ Tarjeta de Bonos'
                                            : wb.wallet.banco || '🏦 Cuenta'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {isBonusWallet && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openBonusCardModal(
                                              wb.wallet,
                                              'load_bonus'
                                            )
                                          }
                                          className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]"
                                        >
                                          + Cargar Bono
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openBonusCardModal(
                                              wb.wallet,
                                              'transfer_to_bank'
                                            )
                                          }
                                          className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white"
                                        >
                                          💸 Pasar a Banco
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTxn(null);
                                        setPresetTxnValues({
                                          walletId: wb.wallet.id,
                                          currency: wb.wallet.currency,
                                        });
                                        setTxnModalInitialType('expense');
                                        setTxnModalOpen(true);
                                      }}
                                      className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)]"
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
                    );
                  })()}

                {/* PESTAÑA C: GRÁFICAS DEL MES */}
                {dashboardBottomTab === 'charts' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)]">
                      <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-1">
                        Ingresos frente a gastos por mes
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mb-4">
                        Comparativa en USD de los últimos 6 meses hasta{' '}
                        {formatearNombreMes(selectedMonth)}.
                      </p>
                      <IncomeVsExpenseBarChart
                        serie={serieSeisMeses}
                        locale={locale}
                      />
                    </div>

                    <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)]">
                      <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-1">
                        Distribución de gastos por categoría
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mb-4">
                        Proporción de tus gastos en{' '}
                        {formatearNombreMes(selectedMonth)}.
                      </p>
                      <CategoryDonutChart
                        items={distribucionGastosMes}
                        locale={locale}
                      />
                    </div>

                    <div className="lg:col-span-2 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)]">
                      <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-1">
                        Evolución del balance mensual
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mb-4">
                        Tendencia de tu saldo neto mensual (Ingresos - Gastos en USD).
                      </p>
                      <MonthlyBalanceLineChart
                        serie={serieSeisMeses}
                        locale={locale}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* 1A. SECCIÓN: FINANZAS EN PAREJA (HUB DE PAREJA)           */}
          {/* ========================================================= */}
          {activeSection === 'couples' && (
            <CoupleFinanceView
              userName={appData.settings.userName}
              categories={appData.categories}
              wallets={appData.wallets || INITIAL_WALLETS}
              officialRate={officialRate}
              defaultManualRate={appData.settings.defaultExchangeRate}
              preferManualByDefault={appData.settings.preferManualRateByDefault}
              locale={locale}
              onBridgePersonalExpense={handleBridgePersonalExpense}
              onRemoveLinkedPersonalTransaction={
                handleRemoveLinkedPersonalTransaction
              }
              onOpenImportSharedModal={() => setImportSharedModalOpen(true)}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-AGENDA. SECCIÓN UNIFICADA: AGENDA DE PAGOS Y PRÓXIMOS   */}
          {/* ========================================================= */}
          {activeSection === 'upcoming_payments' && (
            <UpcomingPaymentsView
              data={appData}
              officialRate={officialRate}
              defaultManualRate={appData.settings.defaultExchangeRate}
              preferManualByDefault={appData.settings.preferManualRateByDefault}
              locale={locale}
              onUpdateData={setAppData}
              onNavigate={(sec) => setActiveSection(sec)}
              showToast={showToast}
              onPayPendingTransaction={(txn) => {
                setEditingTxn(txn);
                setPresetTxnValues({ forceCompletedStatus: true });
                setTxnModalInitialType('expense');
                setTxnModalOpen(true);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-BIS. SECCIÓN: COMPRAS A CUOTAS (TIPO CASHEA / BNPL)    */}
          {/* ========================================================= */}
          {activeSection === 'installments' && (
            <InstallmentsModuleView
              appData={appData}
              setAppData={setAppData}
              resumenMes={resumenMes}
              officialRate={officialRate}
              locale={locale}
              showToast={showToast}
              setConfirmDialog={setConfirmDialog}
              autoOpenTrigger={moduleAutoOpenTrigger}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-TER. SECCIÓN: CAMBIOS P2P Y CUENTAS POR COBRAR          */}
          {/* ========================================================= */}
          {activeSection === 'p2p' && (
            <P2PExchangeView
              appData={appData}
              setAppData={setAppData}
              officialRate={officialRate}
              locale={locale}
              showToast={showToast}
              setConfirmDialog={setConfirmDialog}
              autoOpenTrigger={moduleAutoOpenTrigger}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-QUATER. SECCIÓN: GESTOR DE SUSCRIPCIONES               */}
          {/* ========================================================= */}
          {activeSection === 'subscriptions' && (
            <SubscriptionsModuleView
              appData={appData}
              setAppData={setAppData}
              resumenMes={resumenMes}
              selectedMonth={selectedMonth}
              officialRate={officialRate}
              locale={locale}
              showToast={showToast}
              setConfirmDialog={setConfirmDialog}
              onOpenPushCenter={() => setPushCenterOpen(true)}
              autoOpenTrigger={moduleAutoOpenTrigger}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-QUINQUIES. SECCIÓN: CRÉDITOS DE APPS (UBII / AVILA)    */}
          {/* ========================================================= */}
          {activeSection === 'app_credits' && (
            <AppCreditsModuleView
              data={appData}
              activeRate={effectiveConversionRate}
              onUpdateData={setAppData}
              showToast={showToast}
              onOpenPushCenter={() => setPushCenterOpen(true)}
              autoOpenTrigger={moduleAutoOpenTrigger}
            />
          )}

          {/* ========================================================= */}
          {/* 1A-SEXIES. SECCIÓN: LISTA DE MERCADO SIMPLE               */}
          {/* ========================================================= */}
          {activeSection === 'market' && (
            <MarketListView
              data={appData}
              activeRate={effectiveConversionRate}
              onUpdateData={setAppData}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 1B. SECCIÓN: SISTEMA DE BILLETERAS (WALLETS)              */}
          {/* ========================================================= */}
          {activeSection === 'wallets' && (
            <WalletsModuleView
              appData={appData}
              setAppData={setAppData}
              resumenBilleteras={resumenBilleteras.billeteras}
              resumenMes={resumenMes}
              selectedMonth={selectedMonth}
              effectiveConversionRate={effectiveConversionRate}
              locale={locale}
              showToast={showToast}
              onNewTransaction={(walletId, txnType = 'expense') => {
                setEditingTxn(null);
                if (walletId) {
                  const targetW = (appData.wallets || []).find(
                    (w) => w.id === walletId
                  );
                  setPresetTxnValues({
                    walletId,
                    currency: targetW?.currency,
                  });
                } else {
                  setPresetTxnValues(null);
                }
                setTxnModalInitialType(txnType);
                setTxnModalOpen(true);
              }}
              onOpenThirdPartyReload={openThirdPartyReloadModal}
              onOpenBonusCard={openBonusCardModal}
            />
          )}

          {/* ========================================================= */}
          {/* 2, 3 y 4. SECCIONES: INGRESOS, GASTOS Y MOVIMIENTOS       */}
          {/* ========================================================= */}
          {(activeSection === 'incomes' ||
            activeSection === 'expenses' ||
            activeSection === 'movements') && (
            <TransactionsModuleView
              mode={activeSection}
              transactions={appData.transactions}
              categories={appData.categories}
              wallets={appData.wallets || INITIAL_WALLETS}
              effectiveConversionRate={effectiveConversionRate}
              locale={locale}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              filterMonth={filterMonth}
              setFilterMonth={setFilterMonth}
              filterYear={filterYear}
              setFilterYear={setFilterYear}
              filterCategory={filterCategory}
              setFilterCategory={setFilterCategory}
              filterCurrency={filterCurrency}
              setFilterCurrency={setFilterCurrency}
              filterType={filterType}
              setFilterType={setFilterType}
              filterStatus={filterStatus}
              setFilterStatus={setFilterStatus}
              filterWallets={filterWallets}
              setFilterWallets={setFilterWallets}
              filterExpenseKind={filterExpenseKind}
              setFilterExpenseKind={setFilterExpenseKind}
              sortBy={sortBy}
              setSortBy={setSortBy}
              onAdd={(type) => {
                setEditingTxn(null);
                setPresetTxnValues(null);
                setTxnModalInitialType(type);
                setTxnModalOpen(true);
              }}
              onAddItemizedPurchase={() => {
                setEditingTxn(null);
                setPendingWishlistPurchase(null);
                setPresetTxnValues({
                  enableItemizedMode: true,
                  storeName: 'Farmatodo',
                  description: 'Compra en Farmatodo',
                });
                setTxnModalInitialType('expense');
                setTxnModalOpen(true);
              }}
              onEdit={(txn) => {
                setEditingTxn(txn);
                setTxnModalOpen(true);
              }}
              onToggleStatus={handleToggleTransactionStatus}
              onDuplicate={handleDuplicateTransaction}
              onDelete={handleDeleteTransaction}
              onOpenImportSharedModal={() => setImportSharedModalOpen(true)}
            />
          )}

          {/* ========================================================= */}
          {/* 5. SECCIÓN: PRESUPUESTO MENSUAL                           */}
          {/* ========================================================= */}
          {activeSection === 'budgets' && (
            <BudgetsModuleView
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              appData={appData}
              setAppData={setAppData}
              locale={locale}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 6. SECCIÓN: MIS AHORROS                                   */}
          {/* ========================================================= */}
          {activeSection === 'savings' && (
            <SavingsModuleView
              appData={appData}
              resumenMes={resumenMes}
              locale={locale}
              onAddSavings={() => {
                setEditingSavings(null);
                setSavingsModalOpen(true);
              }}
              onEditSavings={(mov) => {
                setEditingSavings(mov);
                setSavingsModalOpen(true);
              }}
              onDeleteSavings={handleDeleteSavingsMovement}
            />
          )}

          {/* ========================================================= */}
          {/* 7. SECCIÓN: METAS DE AHORRO                               */}
          {/* ========================================================= */}
          {activeSection === 'goals' && (
            <GoalsModuleView
              appData={appData}
              setAppData={setAppData}
              locale={locale}
              onAddGoal={() => {
                setEditingGoal(null);
                setGoalModalOpen(true);
              }}
              onEditGoal={(goal) => {
                setEditingGoal(goal);
                setGoalModalOpen(true);
              }}
              onContributeToGoal={() => {
                setEditingSavings(null);
                setSavingsModalOpen(true);
              }}
              setConfirmDialog={setConfirmDialog}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 8. SECCIÓN: DEUDAS Y PAGOS PENDIENTES                     */}
          {/* ========================================================= */}
          {activeSection === 'debts' && (
            <DebtsModuleView
              appData={appData}
              setAppData={setAppData}
              officialRate={officialRate}
              locale={locale}
              setConfirmDialog={setConfirmDialog}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 8B. SECCIÓN: LISTA DE DESEOS (WISHLIST)                   */}
          {/* ========================================================= */}
          {activeSection === 'wishlist' && (
            <WishlistView
              wishlist={appData.wishlist || []}
              categories={appData.categories}
              saldoDisponibleUsd={resumenMes.dineroDisponibleEstimadoUsd}
              officialRate={officialRate}
              defaultManualRate={appData.settings.defaultExchangeRate}
              locale={locale}
              onAddWish={() => {
                setEditingWish(null);
                setWishlistModalOpen(true);
              }}
              onEditWish={(w) => {
                setEditingWish(w);
                setWishlistModalOpen(true);
              }}
              onDeleteWish={handleDeleteWishlistItem}
              onBuyWish={handleStartBuyWishlistItem}
              onToggleStatus={handleToggleWishlistStatus}
            />
          )}

          {/* ========================================================= */}
          {/* 8C. SECCIÓN: HERRAMIENTAS FINANCIERAS (TOOLS)             */}
          {/* ========================================================= */}
          {activeSection === 'tools' && (
            <ToolsModuleView
              appData={appData}
              resumenBilleteras={resumenBilleteras}
              officialRate={officialRate}
              locale={locale}
              onOpenQuickCalculator={() => setCalcModalOpen(true)}
              onNavigateToSection={(sec) => setActiveSection(sec)}
              onSaveWalletFeePct={(walletId, feePct) => {
                setAppData((prev) => ({
                  ...prev,
                  wallets: prev.wallets.map((w) =>
                    w.id === walletId
                      ? {
                          ...w,
                          comisionTransferenciaTipo: 'percent',
                          comisionTransferencia: feePct,
                        }
                      : w
                  ),
                }));
                showToast(
                  `Comisión del ${feePct.toFixed(2)}% guardada en tu billetera.`,
                  'success'
                );
              }}
              onSaveHistoricalRate={(isoDate, rate, source = 'manual') => {
                setAppData((prev) => ({
                  ...prev,
                  rateHistory: registrarTasaDelDiaEnHistorial(
                    prev.rateHistory || [],
                    isoDate,
                    rate,
                    source,
                    '12:00:00',
                    true
                  ),
                }));
                showToast(
                  `Tasa ${formatearTasa(rate, locale)} Bs guardada para ${isoDate}.`,
                  'success'
                );
              }}
              onDeleteHistoricalRate={(isoDate) => {
                setAppData((prev) => ({
                  ...prev,
                  rateHistory: (prev.rateHistory || []).filter((entry) => {
                    const entryIso =
                      normalizarFechaHistorica(entry.fetchedAt) ||
                      normalizarFechaHistorica(entry.apiDate);
                    return entryIso !== isoDate;
                  }),
                }));
                showToast(
                  `Tasa del ${isoDate} eliminada del historial.`,
                  'info'
                );
              }}
              onEditPriceObservation={(observation, updates) => {
                setAppData((prev) =>
                  editarObservacionPrecioEnAppData(prev, observation, updates)
                );
                showToast(
                  `Registro "${updates.name}" actualizado en tu historial de precios.`,
                  'success'
                );
              }}
              onRenameTrackedProductGroup={(oldProductKey, newDisplayName) => {
                setAppData((prev) =>
                  renombrarProductoEnAppData(prev, oldProductKey, newDisplayName)
                );
                showToast(
                  `Producto renombrado y unificado como "${newDisplayName}".`,
                  'success'
                );
              }}
              onRegisterExpense={(preset) => {
                setEditingTxn(null);
                setPendingWishlistPurchase(null);
                setPresetTxnValues(preset);
                setTxnModalInitialType('expense');
                setTxnModalOpen(true);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* 9. SECCIÓN: CATEGORÍAS EDITABLES                          */}
          {/* ========================================================= */}
          {activeSection === 'categories' && (
            <CategoriesModuleView
              appData={appData}
              setAppData={setAppData}
              showToast={showToast}
              locale={locale}
              onRegisterItemizedPurchase={(categoryId) => {
                setEditingTxn(null);
                setPendingWishlistPurchase(null);
                setPresetTxnValues({
                  enableItemizedMode: true,
                  storeName: 'Farmatodo',
                  description: 'Compra en Farmatodo',
                  categoryId,
                });
                setTxnModalInitialType('expense');
                setTxnModalOpen(true);
              }}
              onEditTransaction={(txn) => {
                setEditingTxn(txn);
                setTxnModalOpen(true);
              }}
            />
          )}

          {/* ========================================================= */}
          {/* 10. SECCIÓN: ESTADÍSTICAS E INFORMES                      */}
          {/* ========================================================= */}
          {activeSection === 'statistics' && (
            <StatisticsModuleView
              appData={appData}
              resumenBilleteras={resumenBilleteras.billeteras}
              effectiveRate={effectiveConversionRate ?? 0}
              selectedMonth={selectedMonth}
              dateRangeStart={dateRangeStart}
              setDateRangeStart={setDateRangeStart}
              dateRangeEnd={dateRangeEnd}
              setDateRangeEnd={setDateRangeEnd}
              locale={locale}
              onOpenMonthlyReport={() => setActiveSection('monthly_report')}
            />
          )}

          {/* ========================================================= */}
          {/* 10B. SECCIÓN: GENERADOR DE REPORTE MENSUAL EN PDF         */}
          {/* ========================================================= */}
          {activeSection === 'monthly_report' && (
            <MonthlyReportPdfView
              appData={appData}
              selectedMonth={selectedMonth}
              onChangeMonth={(m) => setSelectedMonth(m)}
              locale={locale}
            />
          )}

          {/* ========================================================= */}
          {/* 10C. SECCIÓN: BÓVEDA DE GARANTÍAS Y MANTENIMIENTO (ASSETS)*/}
          {/* ========================================================= */}
          {activeSection === 'assets' && (
            <AssetVaultView
              appData={appData}
              setAppData={setAppData}
              effectiveConversionRate={effectiveConversionRate}
              locale={locale}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 10D. SECCIÓN: FONDO DE CITAS Y RULETA DE CITAS            */}
          {/* ========================================================= */}
          {activeSection === 'romance_fund' && (
            <RomanceBudgetView
              appData={appData}
              setAppData={setAppData}
              effectiveConversionRate={effectiveConversionRate}
              locale={locale}
              showToast={showToast}
            />
          )}

          {/* ========================================================= */}
          {/* 10E. SECCIÓN: SALA DE TROFEOS Y LOGROS (MIS LOGROS)       */}
          {/* ========================================================= */}
          {activeSection === 'trophies' && (
            <TrophyRoomContent
              appData={appData}
              checkResult={achievementsEvaluation}
              onNavigateToSection={(sec) => setActiveSection(sec)}
            />
          )}

          {/* ========================================================= */}
          {/* 10F. SECCIÓN: PLANIFICADOR DE MENÚ SEMANAL                */}
          {/* ========================================================= */}
          {activeSection === 'weekly_menu' && (
            <WeeklyMenuPlannerView
              appData={appData}
              setAppData={setAppData}
              showToast={showToast}
              onNavigateToSection={(sec) => setActiveSection(sec)}
            />
          )}

          {/* ========================================================= */}
          {/* 10G. SECCIÓN: MIS MATAS Y JARDÍN                          */}
          {/* ========================================================= */}
          {activeSection === 'plants' && (
            <PlantsCareView
              appData={appData}
              setAppData={setAppData}
              effectiveConversionRate={effectiveConversionRate}
              locale={locale}
              isPrivacyMode={isPrivacyMode}
              showToast={showToast}
              onOpenPushCenter={() => setPushCenterOpen(true)}
            />
          )}

          {/* ========================================================= */}
          {/* 10H. SECCIÓN: TAREAS Y PENDIENTES DEL HOGAR               */}
          {/* ========================================================= */}
          {activeSection === 'tasks' && (
            <TasksView
              appData={appData}
              setAppData={setAppData}
              showToast={showToast}
              setConfirmDialog={setConfirmDialog}
              onOpenPushCenter={() => setPushCenterOpen(true)}
              onRegisterTaskAsExpense={handleRegisterTaskAsExpense}
            />
          )}

          {/* ========================================================= */}
          {/* 11. SECCIÓN: CONFIGURACIÓN Y RESPALDO JSON                */}
          {/* ========================================================= */}
          {activeSection === 'settings' && (
            <SettingsView
              appData={appData}
              setAppData={setAppData}
              officialRate={officialRate}
              rateLoading={rateLoading}
              rateStatusMsg={rateStatusMsg}
              onRefreshRate={() => actualizarTasaOficial(true)}
              onExportJson={handleExportJson}
              onLoadDemoData={handleLoadDemoData}
              onReplayTutorial={handleStartGuidedTour}
              setConfirmDialog={setConfirmDialog}
              showToast={showToast}
              locale={locale}
              cloudUser={cloudUser}
              cloudSyncStatus={cloudSyncStatus}
              cloudLastSyncedAt={cloudLastSyncedAt}
              cloudSyncError={cloudSyncError}
              cloudAuthBusy={cloudAuthBusy}
              onCloudSignIn={handleCloudSignIn}
              onCloudSignOut={handleCloudSignOut}
              onForceCloudSync={handleForceCloudSyncNow}
            />
          )}
        </main>
      </div>

      {/* Modales Globales */}
      {/* Modal Universal "+ Nuevo": ¿Qué deseas hacer o registrar hoy? */}
      {quickCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setQuickCreateModalOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del lanzador */}
            <div className="flex items-center justify-between px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  ¿Qué deseas registrar hoy?
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Elige el tipo de operación y te llevaremos directo al formulario correspondiente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickCreateModalOpen(false)}
                className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
                aria-label="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Opciones organizadas por categoría */}
            <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* Grupo 1: Movimientos Diarios */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                  Movimientos diarios ($ o Bs)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setEditingTxn(null);
                      setPendingWishlistPurchase(null);
                      setPresetTxnValues(null);
                      setTxnModalInitialType('income');
                      setTxnModalOpen(true);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--income-color)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--income-bg)] text-[var(--income-color)] flex items-center justify-center">
                        <ArrowUpRight className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--income-color)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Ingreso de dinero
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Sueldo, cobro, bono o entrada en $ o Bs.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setEditingTxn(null);
                      setPendingWishlistPurchase(null);
                      setPresetTxnValues(null);
                      setTxnModalInitialType('expense');
                      setTxnModalOpen(true);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] flex items-center justify-center">
                        <ArrowDownRight className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Gasto o pago normal
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Comida, servicio, pago móvil o transferencia.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setEditingTxn(null);
                      setPendingWishlistPurchase(null);
                      setPresetTxnValues({
                        enableItemizedMode: true,
                        storeName: 'Farmatodo',
                        description: 'Compra en Farmatodo',
                      });
                      setTxnModalInitialType('expense');
                      setTxnModalOpen(true);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--lavender-accent)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--lavender-soft)] text-[var(--lavender-text)] flex items-center justify-center">
                        <ShoppingBag className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--lavender-accent)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Compra detallada
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Tipo Farmatodo: un pago con lista de artículos.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Grupo 2: Cashea, Créditos de Apps y Suscripciones */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                  Cuotas, Préstamos de Apps y Suscripciones
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('installments');
                      setModuleAutoOpenTrigger((n) => n + 1);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                        <ShoppingBag className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Compra con Cashea
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Compra financiada con pago inicial y cuotas.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('app_credits');
                      setModuleAutoOpenTrigger((n) => n + 1);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--lavender-soft)] text-[var(--lavender-text)] flex items-center justify-center">
                        <Smartphone className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Préstamo de App
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Dinero pedido en Ubii, Avila o Krece con cuotas.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('subscriptions');
                      setModuleAutoOpenTrigger((n) => n + 1);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                        <RefreshCw className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)] group-hover:text-[var(--pink-primary)] transition-colors" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Suscripción fija
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Netflix, Spotify, Internet, Gimnasio o cobro mensual.
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Grupo 3: P2P, Préstamos Personales, Ahorros y Mercado */}
              <div className="space-y-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                  Cambios P2P, Préstamos, Ahorros y Mercado
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('p2p');
                      setModuleAutoOpenTrigger((n) => n + 1);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                        <ArrowLeftRight className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Operación P2P
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Compra o venta de divisas ($ ⇄ Bs).
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('debts');
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--lavender-soft)] text-[var(--lavender-text)] flex items-center justify-center">
                        <CreditCard className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Préstamo personal
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Dinero que prestaste a alguien por cobrar.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setEditingSavings(null);
                      setSavingsModalOpen(true);
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--income-bg)] text-[var(--income-color)] flex items-center justify-center">
                        <PiggyBank className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Ahorro en USD
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Apartar dinero o abonar a una meta.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setQuickCreateModalOpen(false);
                      setActiveSection('market');
                    }}
                    className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--pink-primary)] hover:bg-[var(--surface)] text-left transition-all flex flex-col justify-between gap-2 group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                        <CheckSquare className="w-4 h-4" />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[var(--text-primary)]">
                        Lista de mercado
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        Crear o anotar artículos del supermercado.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <TransactionModal
        isOpen={txnModalOpen}
        initialType={txnModalInitialType}
        editingTransaction={editingTxn}
        presetValues={presetTxnValues}
        categories={appData.categories}
        wallets={appData.wallets || INITIAL_WALLETS}
        officialRate={officialRate}
        officialRateDate={appData.settings.lastOfficialRateDate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        preferManualByDefault={appData.settings.preferManualRateByDefault}
        rateHistory={appData.rateHistory}
        existingTransactions={appData.transactions}
        marketLists={appData.marketLists}
        locale={locale}
        onClose={() => {
          setTxnModalOpen(false);
          setEditingTxn(null);
          setPendingWishlistPurchase(null);
          setPresetTxnValues(null);
        }}
        onSave={handleSaveTransaction}
      />

      {/* Modal Directo: Pasar dinero / Depósito directo (Cuenta Familiar o Cuenta de Terceros / Dinero de Paso) */}
      {thirdPartyReloadWallet && (() => {
        const isPassThroughModal = Boolean(
          thirdPartyReloadWallet.isPassThroughAccount
        );
        return (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setThirdPartyReloadWallet(null)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-lg shadow-xl overflow-hidden my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: thirdPartyReloadWallet.color }}
                />
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {isPassThroughModal
                      ? `Depositar en ${thirdPartyReloadWallet.name}`
                      : `Pasar dinero a ${thirdPartyReloadWallet.name}`}
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isPassThroughModal
                      ? `Cuenta de terceros (${thirdPartyReloadWallet.beneficiaryName || 'Dinero de paso'}) · Historial aislado sin alterar tus ingresos ni gastos`
                      : `Uso de ${thirdPartyReloadWallet.beneficiaryName || 'Familiar / Tercero'} · Elige si sale de tu banco o si es depósito directo`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setThirdPartyReloadWallet(null)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveThirdPartyReload} className="p-5 space-y-4">
              {/* Selector de Modalidad */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  ¿De dónde viene este dinero? *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {isPassThroughModal ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTpFundingMode('external_direct');
                          setTpFeeMode('none');
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tpFundingMode === 'external_direct'
                            ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-violet-500/50'
                        }`}
                      >
                        <div className="text-xs font-bold">
                          Depósito directo (Avila / Ubii / Externo)
                        </div>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            tpFundingMode === 'external_direct'
                              ? 'text-white/90'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Préstamo de app o dinero externo directo a esta cuenta. <strong>No descuenta</strong> de tus billeteras.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTpFundingMode('from_my_wallet')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tpFundingMode === 'from_my_wallet'
                            ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                        }`}
                      >
                        <div className="text-xs font-bold">
                          Pasar desde mi cuenta
                        </div>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            tpFundingMode === 'from_my_wallet'
                              ? 'text-white/90'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Sale de una billetera propia (ej. Mercantil) hacia esta cuenta de terceros.
                        </p>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setTpFundingMode('from_my_wallet')}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tpFundingMode === 'from_my_wallet'
                            ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-xs'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <span>Pasar de mi cuenta</span>
                        </div>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            tpFundingMode === 'from_my_wallet'
                              ? 'text-white/90'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Yo le transfiero (ej. desde Mercantil Bs). <strong>Me lo debita a mí</strong> y entra a su cuenta.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTpFundingMode('external_direct');
                          setTpFeeMode('none');
                        }}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tpFundingMode === 'external_direct'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-amber-500/50'
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <span>Depósito directo</span>
                        </div>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            tpFundingMode === 'external_direct'
                              ? 'text-white/90'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Lo deposita la empresa / externo ahí. <strong>No descuenta</strong> de ninguna de mis cuentas.
                        </p>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Si elige "Pasar de mi cuenta": Selector de Billetera Origen + Comisión Bancaria */}
              {tpFundingMode === 'from_my_wallet' ? (
                <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--pink-primary)]/40 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                      ¿De cuál de tus billeteras sale el dinero? (Se te debitará a ti) *
                    </label>
                    <select
                      value={tpSourceWalletId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setTpSourceWalletId(nextId);
                        const found = (appData.wallets || []).find(
                          (w) => w.id === nextId
                        );
                        if (found) {
                          setTpReloadCurrency(
                            found.currency === 'VES' ? 'VES' : 'USD'
                          );
                          if (found.currency !== 'VES') {
                            setTpFeeMode('none');
                          }
                        }
                      }}
                      className="w-full px-3 py-2 text-xs font-semibold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                    >
                      {(appData.wallets || [])
                        .filter(
                          (w) =>
                            w.active &&
                            !w.isThirdPartyExpenseAccount &&
                            !w.isPassThroughAccount &&
                            !w.isCreditCard &&
                            w.type !== 'credit_card' &&
                            w.id !== thirdPartyReloadWallet.id
                        )
                        .sort((a, b) =>
                          a.currency === 'VES' && b.currency !== 'VES'
                            ? -1
                            : a.currency !== 'VES' && b.currency === 'VES'
                              ? 1
                              : 0
                        )
                        .map((w) => {
                          const wb = resumenBilleteras.billeteras.find(
                            (b) => b.wallet.id === w.id
                          );
                          const bal = wb
                            ? w.currency === 'VES'
                              ? wb.saldoActualVes
                              : wb.saldoActualUsd
                            : 0;
                          return (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.currency}) — Disponible:{' '}
                              {formatearMonto(
                                bal,
                                w.currency === 'VES' ? 'VES' : 'USD',
                                locale
                              )}
                            </option>
                          );
                        })}
                    </select>
                  </div>

                  {/* Comisión bancaria si la cuenta origen es en VES */}
                  {(() => {
                    const srcW = (appData.wallets || []).find(
                      (w) => w.id === tpSourceWalletId
                    );
                    if (!srcW || srcW.currency !== 'VES') return null;
                    const amtNum =
                      Number(tpReloadAmountStr.replace(',', '.')) || 0;
                    const pmPct =
                      srcW.comisionPagoMovil != null
                        ? srcW.comisionPagoMovil
                        : 0.3;
                    const trTipo =
                      srcW.comisionTransferenciaTipo ||
                      (srcW.isBonusCard ? 'percent' : 'fixed_ves');
                    const trVal =
                      trTipo === 'percent'
                        ? srcW.comisionTransferencia ?? 1.5
                        : srcW.comisionTransferencia != null &&
                            srcW.comisionTransferencia >= 1
                          ? srcW.comisionTransferencia
                          : 54;
                    const feePreview =
                      tpFeeMode === 'none' || amtNum <= 0
                        ? 0
                        : tpFeeMode === 'pago_movil'
                          ? Number(
                              Math.max(14, (amtNum * pmPct) / 100).toFixed(2)
                            )
                          : trTipo === 'percent'
                            ? Number(((amtNum * trVal) / 100).toFixed(2))
                            : Number(trVal.toFixed(2));

                    return (
                      <div className="space-y-2 pt-2 border-t border-[var(--border-divider)]">
                        <span className="block text-[11px] font-semibold text-[var(--text-primary)]">
                          ¿Medio de envío y comisión bancaria en {srcW.name}?
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTpFeeMode('none')}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              tpFeeMode === 'none'
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            Mismo banco (0 Bs)
                          </button>
                          <button
                            type="button"
                            onClick={() => setTpFeeMode('pago_movil')}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              tpFeeMode === 'pago_movil'
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            📲 Pago Móvil ({pmPct}%)
                          </button>
                          <button
                            type="button"
                            onClick={() => setTpFeeMode('transferencia')}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                              tpFeeMode === 'transferencia'
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            🏦 Transf. ({trTipo === 'percent' ? `${trVal}%` : `${trVal} Bs`})
                          </button>
                        </div>
                        {amtNum > 0 && (
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1">
                            <span className="text-[var(--text-secondary)]">
                              Total a debitar de {srcW.name}:
                            </span>
                            <strong className="text-[var(--expense-color)]">
                              -{formatearMonto(amtNum + feePreview, 'VES', locale)}
                              {feePreview > 0
                                ? ` (incl. ${formatearMonto(feePreview, 'VES', locale)} comisión)`
                                : ''}
                            </strong>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : isPassThroughModal ? (
                <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-violet-500/45 text-[11px] text-[var(--text-primary)] space-y-2.5">
                  <div className="space-y-1">
                    <div className="font-semibold text-violet-600 dark:text-violet-300">
                      Depósito directo en cuenta de terceros
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Se registra directo en el historial de{' '}
                      <strong className="text-[var(--text-primary)]">
                        {thirdPartyReloadWallet.name}
                      </strong>{' '}
                      sin descontar de tus billeteras ni sumar a tus ingresos o gastos personales.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-divider)]">
                    <span className="text-[10px] text-[var(--text-secondary)] mr-0.5">
                      Origen rápido:
                    </span>
                    {[
                      'Préstamo Avila Pay',
                      'Préstamo Ubii App',
                      'Depósito externo',
                    ].map((presetLabel) => (
                      <button
                        key={presetLabel}
                        type="button"
                        onClick={() => setTpReloadNotes(presetLabel)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                          tpReloadNotes === presetLabel
                            ? 'bg-violet-600 text-white border-violet-600'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                        }`}
                      >
                        {presetLabel}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-amber-500/50 text-[11px] text-[var(--text-primary)] space-y-1">
                  <div className="font-bold text-amber-600">
                    Modo Depósito Directo (Empresa / Externo)
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    • Entra directo a <strong className="text-[var(--text-primary)]">{thirdPartyReloadWallet.name}</strong> sin descontar de tu cuenta Mercantil ni de ninguna otra billetera tuya.
                    <br />• Suma a tus <strong className="text-[var(--text-primary)]">Gastos del mes</strong> y al <strong className="text-[var(--text-primary)]">Acumulado Histórico</strong> de esta cuenta con su equivalente en Dólares ($).
                  </p>
                </div>
              )}

              {/* Moneda y Monto */}
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                    Moneda
                  </label>
                  <select
                    value={tpReloadCurrency}
                    onChange={(e) =>
                      setTpReloadCurrency(e.target.value as CurrencyCode)
                    }
                    className="w-full px-3 py-2 text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  >
                    <option value="VES">Bs (VES)</option>
                    <option value="USD">$ (USD)</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                    Monto que pasaste *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono-tabular text-[var(--text-secondary)]">
                      {tpReloadCurrency === 'VES' ? 'Bs' : '$'}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      autoFocus
                      value={tpReloadAmountStr}
                      onChange={(e) => setTpReloadAmountStr(e.target.value)}
                      placeholder={
                        tpReloadCurrency === 'VES' ? 'Ej. 2500.00' : 'Ej. 50.00'
                      }
                      className="w-full pl-9 pr-3 py-2 text-sm font-bold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                </div>
              </div>

              {/* Tasa y Equivalente en vivo */}
              {tpReloadCurrency === 'VES' && (
                <UsdToVesHelper
                  officialRate={officialRate}
                  defaultManualRate={appData.settings.defaultExchangeRate}
                  currentRate={
                    tpReloadRateSource === 'bcv' && officialRate
                      ? officialRate
                      : Number(tpReloadCustomRateStr.replace(',', '.')) ||
                        effectiveConversionRate ||
                        450
                  }
                  rateSource={tpReloadRateSource}
                  locale={locale}
                  compact
                  onApplyVesAmount={(vesStr, usedRate, src) => {
                    setTpReloadAmountStr(vesStr);
                    setTpReloadRateSource(src);
                    if (src === 'manual') {
                      setTpReloadCustomRateStr(String(usedRate));
                    }
                  }}
                />
              )}
              {tpReloadCurrency === 'VES' ? (
                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Tasa para equivalente en USD ($)
                    </span>
                    <div className="inline-flex rounded-lg bg-[var(--surface)] p-0.5 border border-[var(--border-hairline)] text-[10px]">
                      <button
                        type="button"
                        onClick={() => setTpReloadRateSource('bcv')}
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          tpReloadRateSource === 'bcv'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        BCV {officialRate ? `(${formatearTasa(officialRate, locale)})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTpReloadRateSource('manual')}
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          tpReloadRateSource === 'manual'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>

                  {tpReloadRateSource === 'manual' && (
                    <div>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={tpReloadCustomRateStr}
                        onChange={(e) => setTpReloadCustomRateStr(e.target.value)}
                        placeholder="Ej. 450.00"
                        className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs font-mono-tabular pt-1 border-t border-[var(--border-divider)]">
                    <span className="text-[var(--text-secondary)]">
                      Equivalente en Dólares:
                    </span>
                    <strong className="text-[var(--income-color)]">
                      ≈{' '}
                      {(() => {
                        const amt = Number(tpReloadAmountStr.replace(',', '.')) || 0;
                        const r =
                          tpReloadRateSource === 'bcv' && officialRate
                            ? officialRate
                            : Number(tpReloadCustomRateStr.replace(',', '.')) ||
                              effectiveConversionRate ||
                              450;
                        return formatearMonto(r > 0 ? amt / r : 0, 'USD', locale);
                      })()}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      Tasa para registro en Bolívares (Bs)
                    </span>
                    <div className="inline-flex rounded-lg bg-[var(--surface)] p-0.5 border border-[var(--border-hairline)] text-[10px]">
                      <button
                        type="button"
                        onClick={() => setTpReloadRateSource('bcv')}
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          tpReloadRateSource === 'bcv'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        BCV {officialRate ? `(${formatearTasa(officialRate, locale)})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTpReloadRateSource('manual')}
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          tpReloadRateSource === 'manual'
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>

                  {tpReloadRateSource === 'manual' && (
                    <div>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={tpReloadCustomRateStr}
                        onChange={(e) => setTpReloadCustomRateStr(e.target.value)}
                        placeholder="Ej. 600.00"
                        className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs font-mono-tabular pt-1 border-t border-[var(--border-divider)]">
                    <span className="text-[var(--text-secondary)]">
                      Equivalente en Bolívares:
                    </span>
                    <strong className="text-[var(--text-primary)]">
                      ≈{' '}
                      {(() => {
                        const amt = Number(tpReloadAmountStr.replace(',', '.')) || 0;
                        const r =
                          tpReloadRateSource === 'bcv' && officialRate
                            ? officialRate
                            : Number(tpReloadCustomRateStr.replace(',', '.')) ||
                              effectiveConversionRate ||
                              450;
                        return formatearMonto(amt * r, 'VES', locale);
                      })()}
                    </strong>
                  </div>
                </div>
              )}

              <div
                className={`grid gap-2.5 ${
                  isPassThroughModal ? 'grid-cols-1' : 'grid-cols-2'
                }`}
              >
                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                    {isPassThroughModal ? 'Fecha del depósito *' : 'Fecha del envío *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={tpReloadDate}
                    onChange={(e) => setTpReloadDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                  />
                </div>
                {!isPassThroughModal && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                      Categoría de gasto
                    </label>
                    <select
                      value={tpReloadCategoryId}
                      onChange={(e) => setTpReloadCategoryId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                    >
                      {appData.categories
                        .filter((c) => c.type === 'expense' && c.active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  Concepto o nota (opcional)
                </label>
                <input
                  type="text"
                  value={tpReloadNotes}
                  onChange={(e) => setTpReloadNotes(e.target.value)}
                  placeholder={
                    isPassThroughModal
                      ? `Ej. Préstamo Avila Pay / Ubii para ${thirdPartyReloadWallet.beneficiaryName || 'amigo'}...`
                      : `Ej. Mesada / Gastos de ${thirdPartyReloadWallet.beneficiaryName || 'Mamá'}...`
                  }
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setThirdPartyReloadWallet(null)}
                  className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors cursor-pointer"
                >
                  {isPassThroughModal && tpFundingMode === 'external_direct'
                    ? 'Registrar depósito directo'
                    : 'Registrar dinero pasado'}
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Modal Especializado: Tarjeta de Bonos / Todoticket Integral (Opción 1: Cargar Bono + Pasar/Vaciar a mi Banco con comisión en % o Bs) */}
      {bonusCardModalWallet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setBonusCardModalWallet(null)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-lg shadow-xl overflow-hidden my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3.5 h-3.5 rounded-full shrink-0"
                  style={{ backgroundColor: bonusCardModalWallet.color }}
                />
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <span>🎟️ {bonusCardModalWallet.name}</span>
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tarjeta de Bonos / Todoticket Integral · Recibe el bono y pásalo a tu banco
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBonusCardModalWallet(null)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Pestañas: 1) Cargar Bono Recibido vs 2) Pasar / Vaciar a mi Banco */}
            <div className="grid grid-cols-2 gap-1 p-2 bg-[var(--surface-subtle)]/60 border-b border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setBonusCardTab('load_bonus')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
                  bonusCardTab === 'load_bonus'
                    ? 'bg-[var(--pink-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                1. + Cargar Bono Recibido
              </button>
              <button
                type="button"
                onClick={() => setBonusCardTab('transfer_to_bank')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
                  bonusCardTab === 'transfer_to_bank'
                    ? 'bg-[var(--pink-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                2. 💸 Pasar a mi Banco (Mercantil / Otro)
              </button>
            </div>

            {bonusCardTab === 'load_bonus' ? (
              <form
                onSubmit={(e) => handleSaveBonusCardLoad(e, false)}
                className="p-5 space-y-4"
              >
                <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border-2 border-indigo-500/50 text-[11px] text-[var(--text-primary)] space-y-1">
                  <div className="font-bold">
                    Paso 1: Registrar abono de la empresa en {bonusCardModalWallet.name}
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    Registra el monto en Bolívares que te depositaron en Todoticket. Puedes dejarlo disponible en la tarjeta o guardarlo y pasar de inmediato a la pestaña para transferirlo a tu banco normal.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                    Monto del bono recibido ({bonusCardModalWallet.currency}) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono-tabular text-[var(--text-secondary)]">
                      {bonusCardModalWallet.currency === 'VES' ? 'Bs' : '$'}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      autoFocus
                      value={bonusLoadAmountStr}
                      onChange={(e) => setBonusLoadAmountStr(e.target.value)}
                      placeholder="Ej. 3500.00"
                      className="w-full pl-9 pr-3 py-2 text-sm font-bold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                </div>

                {bonusCardModalWallet.currency === 'VES' && (
                  <UsdToVesHelper
                    officialRate={officialRate}
                    defaultManualRate={appData.settings.defaultExchangeRate}
                    currentRate={
                      bonusLoadRateSource === 'bcv' && officialRate
                        ? officialRate
                        : Number(bonusLoadCustomRateStr.replace(',', '.')) ||
                          effectiveConversionRate ||
                          450
                    }
                    rateSource={bonusLoadRateSource}
                    locale={locale}
                    compact
                    onApplyVesAmount={(vesStr, usedRate, src) => {
                      setBonusLoadAmountStr(vesStr);
                      setBonusLoadRateSource(src);
                      if (src === 'manual') {
                        setBonusLoadCustomRateStr(String(usedRate));
                      }
                    }}
                  />
                )}

                {bonusCardModalWallet.currency === 'VES' && (
                  <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        Tasa de referencia USD ($)
                      </span>
                      <div className="inline-flex rounded-lg bg-[var(--surface)] p-0.5 border border-[var(--border-hairline)] text-[10px]">
                        <button
                          type="button"
                          onClick={() => setBonusLoadRateSource('bcv')}
                          className={`px-2 py-0.5 rounded-md font-semibold ${
                            bonusLoadRateSource === 'bcv'
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          BCV{' '}
                          {officialRate
                            ? `(${formatearTasa(officialRate, locale)})`
                            : ''}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBonusLoadRateSource('manual')}
                          className={`px-2 py-0.5 rounded-md font-semibold ${
                            bonusLoadRateSource === 'manual'
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Manual
                        </button>
                      </div>
                    </div>

                    {bonusLoadRateSource === 'manual' && (
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={bonusLoadCustomRateStr}
                        onChange={(e) =>
                          setBonusLoadCustomRateStr(e.target.value)
                        }
                        placeholder="Ej. 450.00"
                        className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                      />
                    )}

                    <div className="flex items-center justify-between text-xs font-mono-tabular pt-1 border-t border-[var(--border-divider)]">
                      <span className="text-[var(--text-secondary)]">
                        Equivalente en Dólares:
                      </span>
                      <strong className="text-[var(--income-color)]">
                        ≈{' '}
                        {(() => {
                          const amt =
                            Number(bonusLoadAmountStr.replace(',', '.')) || 0;
                          const r =
                            bonusLoadRateSource === 'bcv' && officialRate
                              ? officialRate
                              : Number(
                                  bonusLoadCustomRateStr.replace(',', '.')
                                ) ||
                                effectiveConversionRate ||
                                450;
                          return formatearMonto(
                            r > 0 ? amt / r : 0,
                            'USD',
                            locale
                          );
                        })()}
                      </strong>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                      Fecha del abono *
                    </label>
                    <input
                      type="date"
                      required
                      value={bonusLoadDate}
                      onChange={(e) => setBonusLoadDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                      Concepto
                    </label>
                    <input
                      type="text"
                      value={bonusLoadNotes}
                      onChange={(e) => setBonusLoadNotes(e.target.value)}
                      placeholder="Ej. Bono Alimentación / Todoticket"
                      className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setBonusCardModalWallet(null)}
                    className="px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-xl"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] bg-[var(--surface-subtle)] hover:bg-[var(--surface)] border border-[var(--border-hairline)] rounded-xl transition-colors"
                  >
                    Solo guardar bono
                  </button>
                  <button
                    type="button"
                    onClick={(e) =>
                      handleSaveBonusCardLoad(
                        e as unknown as React.FormEvent,
                        true
                      )
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors"
                  >
                    Guardar y pasar a mi banco →
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleExecuteBonusCardTransfer}
                className="p-5 space-y-4"
              >
                {(() => {
                  const currentSummary = resumenBilleteras.billeteras.find(
                    (b) => b.wallet.id === bonusCardModalWallet.id
                  );
                  const availNominal = currentSummary
                    ? bonusCardModalWallet.currency === 'VES'
                      ? currentSummary.saldoActualVes
                      : currentSummary.saldoActualUsd
                    : 0;
                  const rawAmt =
                    Number(bonusTransferAmountStr.replace(',', '.')) || 0;
                  const feeVal = Math.max(
                    0,
                    Number(bonusFeeValueStr.replace(',', '.')) || 0
                  );
                  const computedFee =
                    bonusFeeType === 'percent'
                      ? Number(((rawAmt * feeVal) / 100).toFixed(2))
                      : Number(feeVal.toFixed(2));
                  const netEnteringBank =
                    bonusDeductMode === 'deduct_from_amount'
                      ? Math.max(0, Number((rawAmt - computedFee).toFixed(2)))
                      : Number(rawAmt.toFixed(2));
                  const totalLeavingCard =
                    bonusDeductMode === 'deduct_from_amount'
                      ? Number(rawAmt.toFixed(2))
                      : Number((rawAmt + computedFee).toFixed(2));
                  const activeR =
                    officialRate ||
                    effectiveConversionRate ||
                    appData.settings.defaultExchangeRate ||
                    450;

                  return (
                    <>
                      {/* Saldo disponible en la tarjeta Todoticket */}
                      <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <div>
                          <span className="text-[11px] text-[var(--text-secondary)] block">
                            Saldo disponible en {bonusCardModalWallet.name}:
                          </span>
                          <strong className="text-sm font-bold font-mono-tabular text-[var(--pink-primary)]">
                            {formatearMonto(
                              availNominal,
                              bonusCardModalWallet.currency,
                              locale
                            )}
                          </strong>
                          <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] ml-1.5">
                            (≈{' '}
                            {formatearMonto(
                              bonusCardModalWallet.currency === 'VES'
                                ? activeR > 0
                                  ? availNominal / activeR
                                  : 0
                                : availNominal,
                              'USD',
                              locale
                            )}
                            )
                          </span>
                        </div>
                        {availNominal > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setBonusTransferAmountStr(
                                String(Number(availNominal.toFixed(2)))
                              )
                            }
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-[var(--pink-primary)]/15 text-[var(--pink-primary)] hover:bg-[var(--pink-primary)]/25 transition-colors"
                          >
                            Usar todo el saldo
                          </button>
                        )}
                      </div>

                      {/* Banco destino y Monto */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                            Pasar a mi cuenta bancaria *
                          </label>
                          <select
                            required
                            value={bonusDestWalletId}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              setBonusDestWalletId(nextId);
                              const found = (appData.wallets || []).find(
                                (w) => w.id === nextId
                              );
                              if (found) {
                                setBonusTransferNotes(
                                  `Paso de bono ${bonusCardModalWallet.name} a ${found.name}`
                                );
                              }
                            }}
                            className="w-full px-3 py-2 text-xs font-semibold bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                          >
                            <option value="">Selecciona banco...</option>
                            {(appData.wallets || [])
                              .filter(
                                (w) =>
                                  w.active &&
                                  w.id !== bonusCardModalWallet.id &&
                                  (w.currency === 'VES') ===
                                    (bonusCardModalWallet.currency === 'VES')
                              )
                              .map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.isThirdPartyExpenseAccount
                                    ? `👩‍👧‍👦 ${w.name} (${w.currency} · Familiar)`
                                    : `${w.name} (${w.currency})`}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                            Monto a retirar de Todoticket *
                          </label>
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold font-mono-tabular text-[var(--text-secondary)]">
                              {bonusCardModalWallet.currency === 'VES'
                                ? 'Bs'
                                : '$'}
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              required
                              value={bonusTransferAmountStr}
                              onChange={(e) =>
                                setBonusTransferAmountStr(e.target.value)
                              }
                              placeholder="Ej. 3500.00"
                              className="w-full pl-9 pr-3 py-2 text-sm font-bold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Configuración editable de la comisión de Todoticket (% o Bs fijos) */}
                      <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold text-[var(--text-primary)] block">
                              Comisión de transferencia Todoticket
                            </span>
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              Modifícala en % o en Bs fijos cuando verifiques cuánto te cobró
                            </span>
                          </div>

                          <div className="inline-flex rounded-lg bg-[var(--surface)] p-0.5 border border-[var(--border-hairline)] text-[10px]">
                            <button
                              type="button"
                              onClick={() => setBonusFeeType('percent')}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                                bonusFeeType === 'percent'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              En Porcentaje (%)
                            </button>
                            <button
                              type="button"
                              onClick={() => setBonusFeeType('fixed_ves')}
                              className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                                bonusFeeType === 'fixed_ves'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              Monto Fijo (Bs)
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={bonusFeeValueStr}
                              onChange={(e) =>
                                setBonusFeeValueStr(e.target.value)
                              }
                              placeholder={
                                bonusFeeType === 'percent' ? 'Ej. 1.5' : 'Ej. 54'
                              }
                              className="w-full px-3 py-1.5 pr-10 text-xs font-bold font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--text-secondary)]">
                              {bonusFeeType === 'percent' ? '%' : 'Bs'}
                            </span>
                          </div>

                          <div className="text-xs font-mono-tabular text-right">
                            <span className="text-[var(--text-secondary)]">
                              Comisión calculada:{' '}
                            </span>
                            <strong className="text-[var(--expense-color)]">
                              -{formatearMonto(computedFee, 'VES', locale)}
                            </strong>
                          </div>
                        </div>

                        {/* Modo de descuento de la comisión */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setBonusDeductMode('deduct_from_amount')
                            }
                            className={`p-2 rounded-xl border text-left text-[11px] transition-all ${
                              bonusDeductMode === 'deduct_from_amount'
                                ? 'bg-[var(--pink-primary)]/15 border-[var(--pink-primary)] text-[var(--text-primary)] font-semibold'
                                : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <div className="font-semibold">
                              Vaciar tarjeta (Descontar del monto)
                            </div>
                            <div className="text-[10px] opacity-80">
                              Sale exactamente {formatearMonto(rawAmt, 'VES', locale)} de la tarjeta y entra el neto al banco.
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setBonusDeductMode('add_on_top')}
                            className={`p-2 rounded-xl border text-left text-[11px] transition-all ${
                              bonusDeductMode === 'add_on_top'
                                ? 'bg-[var(--pink-primary)]/15 border-[var(--pink-primary)] text-[var(--text-primary)] font-semibold'
                                : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <div className="font-semibold">
                              Cobrar comisión aparte del monto
                            </div>
                            <div className="text-[10px] opacity-80">
                              Entran {formatearMonto(rawAmt, 'VES', locale)} al banco y se debita monto + comisión.
                            </div>
                          </button>
                        </div>

                        <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={bonusSaveFeeDefault}
                            onChange={(e) =>
                              setBonusSaveFeeDefault(e.target.checked)
                            }
                            className="rounded accent-[var(--pink-primary)]"
                          />
                          <span>
                            Guardar esta comisión ({bonusFeeValueStr || '0'}
                            {bonusFeeType === 'percent' ? '%' : ' Bs'}) como predeterminada en {bonusCardModalWallet.name}
                          </span>
                        </label>
                      </div>

                      {/* Resumen en vivo de la operación */}
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1.5 text-xs font-mono-tabular">
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--text-secondary)]">
                            Sale en total de {bonusCardModalWallet.name}:
                          </span>
                          <strong className="text-[var(--text-primary)]">
                            -{formatearMonto(totalLeavingCard, 'VES', locale)}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[var(--text-secondary)]">
                            Comisión registrada como gasto:
                          </span>
                          <strong className="text-[var(--expense-color)]">
                            -{formatearMonto(computedFee, 'VES', locale)}
                          </strong>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-[var(--border-divider)]">
                          <span className="font-sans font-bold text-[var(--text-primary)]">
                            Entra neto a tu banco destino:
                          </span>
                          <div className="text-right">
                            <strong className="text-sm text-[var(--income-color)] block">
                              +{formatearMonto(netEnteringBank, 'VES', locale)}
                            </strong>
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              ≈{' '}
                              {formatearMonto(
                                activeR > 0 ? netEnteringBank / activeR : 0,
                                'USD',
                                locale
                              )}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                            Fecha de transferencia *
                          </label>
                          <input
                            type="date"
                            required
                            value={bonusTransferDate}
                            onChange={(e) =>
                              setBonusTransferDate(e.target.value)
                            }
                            className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                            Nota (opcional)
                          </label>
                          <input
                            type="text"
                            value={bonusTransferNotes}
                            onChange={(e) =>
                              setBonusTransferNotes(e.target.value)
                            }
                            placeholder="Ej. Paso de bono Todoticket a Mercantil"
                            className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setBonusCardModalWallet(null)}
                          className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-xl"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors"
                        >
                          Confirmar transferencia al banco
                        </button>
                      </div>
                    </>
                  );
                })()}
              </form>
            )}
          </div>
        </div>
      )}

      <WishlistModal
        isOpen={wishlistModalOpen}
        editingWish={editingWish}
        categories={appData.categories}
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        locale={locale}
        onClose={() => {
          setWishlistModalOpen(false);
          setEditingWish(null);
        }}
        onSave={handleSaveWishlistItem}
      />

      <SavingsModal
        isOpen={savingsModalOpen}
        editingMovement={editingSavings}
        categories={appData.categories}
        wallets={appData.wallets || INITIAL_WALLETS}
        goals={appData.savingsGoals}
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        locale={locale}
        onClose={() => {
          setSavingsModalOpen(false);
          setEditingSavings(null);
        }}
        onSave={handleSaveSavingsMovement}
      />

      <GoalModal
        isOpen={goalModalOpen}
        editingGoal={editingGoal}
        onClose={() => {
          setGoalModalOpen(false);
          setEditingGoal(null);
        }}
        onSave={handleSaveGoal}
      />

      <ImportSharedExpensesModal
        isOpen={importSharedModalOpen}
        onClose={() => setImportSharedModalOpen(false)}
        existingTransactions={appData.transactions}
        categories={appData.categories}
        wallets={appData.wallets || INITIAL_WALLETS}
        effectiveRate={effectiveConversionRate}
        locale={locale}
        onConfirmImport={handleConfirmImportSharedExpenses}
      />

      <PayInstallmentModal
        isOpen={Boolean(dashboardPayingInstallment)}
        onClose={() => setDashboardPayingInstallment(null)}
        purchase={dashboardPayingInstallment?.purchase || null}
        installment={dashboardPayingInstallment?.installment || null}
        wallets={appData.wallets || INITIAL_WALLETS}
        officialRate={officialRate}
        defaultManualRate={appData.settings.defaultExchangeRate}
        preferManualByDefault={appData.settings.preferManualRateByDefault}
        rateHistory={appData.rateHistory}
        existingTransactions={appData.transactions}
        locale={locale}
        onConfirmPay={(purchaseId, installmentId, payment: PayInstallmentInput) => {
          setAppData((prev) =>
            registrarPagoCuotaEnAppData(prev, purchaseId, installmentId, payment)
          );
          showToast(
            payment.alreadyPaidExternally
              ? 'Cuota marcada como pagada anteriormente (sin afectar tu balance).'
              : 'Cuota marcada como Pagada desde el Dashboard. Se registró el egreso real en tu billetera.',
            'success'
          );
        }}
      />

      <SettleP2PModal
        isOpen={Boolean(dashboardSettlingP2P)}
        onClose={() => setDashboardSettlingP2P(null)}
        operation={dashboardSettlingP2P}
        wallets={appData.wallets || INITIAL_WALLETS}
        officialRate={officialRate}
        locale={locale}
        onConfirmSettle={(operationId, input: SettleP2POperationInput) => {
          setAppData((prev) =>
            liquidarOperacionP2P(prev, operationId, input, officialRate)
          );
          showToast(
            'Operación liquidada desde el Dashboard. Monto ingresado a tu Saldo Real.',
            'success'
          );
        }}
      />

      {/* Modal Pantalla Completa: Cápsula del Tiempo Financiera (Wrapped) */}
      <YearlyWrappedModal
        isOpen={wrappedModalOpen}
        onClose={() => setWrappedModalOpen(false)}
        appData={appData}
        defaultYear={Number(selectedMonth.slice(0, 4)) || 2026}
        locale={locale}
      />

      {/* Modal Personalizar Favoritos del Menú Lateral */}
      {favoritesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setFavoritesModalOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 bg-[var(--surface-subtle)]/50">
              <div className="flex items-center gap-2.5">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Personalizar Favoritos
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Fija arriba en el menú lateral los módulos que más utilizas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFavoritesModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Lista ordenada actual */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>Tus accesos fijados ({favoriteNavItems.length})</span>
                  {favoriteNavItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFavoriteSections([])}
                      className="text-[var(--expense-color)] hover:underline font-medium"
                    >
                      Vaciar lista
                    </button>
                  )}
                </div>

                {favoriteNavItems.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-3 px-3 rounded-xl bg-[var(--surface-subtle)] border border-dashed border-[var(--border-hairline)]">
                    No has agregado favoritos todavía. Selecciona cualquiera de
                    los módulos de abajo.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 overflow-hidden">
                    {favoriteNavItems.map((fav, idx) => {
                      const FavIcon = fav.icon;
                      return (
                        <div
                          key={`modal_fav_${fav.id}`}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FavIcon className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                            <span className="font-medium text-[var(--text-primary)] truncate">
                              {fav.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveFavoriteSection(fav.id, 'up')}
                              className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-secondary)] disabled:opacity-30"
                              title="Subir"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === favoriteNavItems.length - 1}
                              onClick={() =>
                                moveFavoriteSection(fav.id, 'down')
                              }
                              className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-secondary)] disabled:opacity-30"
                              title="Bajar"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavoriteSection(fav.id)}
                              className="p-1 rounded hover:bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                              title="Quitar de Favoritos"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Catálogo completo para agregar/quitar */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={favoritesSearch}
                    onChange={(e) => setFavoritesSearch(e.target.value)}
                    placeholder="Buscar sección (ej. Compras por Cuota, Billeteras, P2P...)"
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] max-h-60 overflow-y-auto">
                  {navItems
                    .filter((item) => {
                      const q = favoritesSearch.trim().toLowerCase();
                      return !q || item.label.toLowerCase().includes(q);
                    })
                    .map((item) => {
                      const ItemIcon = item.icon;
                      const isPinned = favoriteSections.includes(item.id);
                      return (
                        <button
                          key={`pick_${item.id}`}
                          type="button"
                          onClick={() => toggleFavoriteSection(item.id)}
                          className={`w-full px-3 py-2.5 flex items-center justify-between gap-3 text-left text-xs transition-colors ${
                            isPinned
                              ? 'bg-[var(--pink-light)]/35 text-[var(--text-primary)]'
                              : 'hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <ItemIcon className="w-4 h-4 shrink-0 text-[var(--pink-primary)]" />
                            <span className="truncate font-medium">
                              {item.label}
                            </span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                              isPinned
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isPinned
                                  ? 'fill-amber-500 text-amber-500'
                                  : ''
                              }`}
                            />
                            <span>{isPinned ? 'Fijado' : 'Agregar'}</span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setFavoriteSections(['movements', 'wallets', 'installments'])
                }
                className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Restablecer sugeridos
              </button>
              <button
                type="button"
                onClick={() => {
                  setFavoritesModalOpen(false);
                  setFavoritesSearch('');
                }}
                className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Sala de Trofeos y Logros (Mis Logros) */}
      <TrophyRoomModal
        isOpen={trophyModalOpen}
        onClose={() => setTrophyModalOpen(false)}
        appData={appData}
        checkResult={achievementsEvaluation}
        onNavigateToSection={(sec) => setActiveSection(sec)}
      />

      {/* Tour Guiado / Onboarding Interactivo (Overlay z-40 + Resaltado z-50 + Tooltip Nordic Clean) */}
      <GuidedTourOverlay
        isOpen={guidedTourOpen}
        onClose={() => setGuidedTourOpen(false)}
        onEnsureDashboard={() => setActiveSection('dashboard')}
      />

      {/* Pequeña ventana emergente: Calculadora Rápida USD ⇄ Bs */}
      {calcModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCalcModalOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera de la pequeña ventana */}
            <div className="flex items-center justify-between px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    Calculadora rápida ($ ⇄ Bs)
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Convierte dólares a bolívares y viceversa al instante
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCalcModalOpen(false)}
                className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg transition-colors"
                aria-label="Cerrar calculadora"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Cuerpo de la calculadora */}
            <div className="p-5 space-y-4">
              {/* Consulta rápida de tasa por fecha (Días pasados o JSON cargado) */}
              <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                    <span>Consultar o usar tasa por fecha:</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={calcLookupDate}
                      onChange={(e) => handleCalcDateChange(e.target.value)}
                      className="px-2.5 py-1 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveRateForCalcDate}
                      title="Guardar la tasa escrita abajo para esta fecha en tu historial"
                      className="px-2 py-1 text-[11px] font-semibold rounded-lg bg-[var(--pink-light)] text-[var(--pink-primary)] hover:opacity-90 transition-opacity"
                    >
                      Guardar día
                    </button>
                  </div>
                </div>
                {calcLookupHint && (
                  <p className="text-[11px] font-semibold text-emerald-500">
                    ✓ {calcLookupHint}
                  </p>
                )}
              </div>

              {/* Selección rápida de tasa + Input de tasa personalizada */}
              <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[var(--text-primary)]">
                    Tasa de cálculo (Bs por 1 $)
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={!officialRate}
                      onClick={() =>
                        officialRate &&
                        handleCalcRateChange(String(officialRate), 'bcv')
                      }
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                        calcRateSource === 'bcv' && officialRate
                          ? 'bg-[var(--pink-primary)] text-white'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-input)] disabled:opacity-40'
                      }`}
                    >
                      BCV{officialRate ? ` (${formatearTasa(officialRate, locale)})` : ''}
                    </button>

                    {appData.settings.defaultExchangeRate && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCalcRateChange(
                            String(appData.settings.defaultExchangeRate),
                            'custom'
                          )
                        }
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                          calcRateSource === 'custom' &&
                          Number(calcCustomRateStr) ===
                            appData.settings.defaultExchangeRate
                            ? 'bg-[var(--lavender-accent)] text-white'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-input)]'
                        }`}
                      >
                        Manual ({formatearTasa(appData.settings.defaultExchangeRate, locale)})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setCalcRateSource('custom')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                        calcRateSource === 'custom' &&
                        Number(calcCustomRateStr) !==
                          appData.settings.defaultExchangeRate
                          ? 'bg-[var(--lavender-accent)] text-white'
                          : 'bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-input)]'
                      }`}
                    >
                      Otra tasa
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                    1 $ =
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={calcCustomRateStr}
                    onChange={(e) =>
                      handleCalcRateChange(e.target.value, 'custom')
                    }
                    placeholder="Escribe cualquier tasa en Bs..."
                    className="w-full pl-12 pr-9 py-1.5 text-sm font-semibold font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <span className="absolute right-3 top-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                    Bs
                  </span>
                </div>
              </div>

              {/* Entradas bidireccionales: Dólares ($) y Bolívares (Bs) */}
              <div className="space-y-3">
                {/* Monto en Dólares */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[var(--text-primary)]">
                      Monto en Dólares (USD $)
                    </label>
                    {calcLastEdited === 'USD' && (
                      <span className="text-[10px] font-medium text-[var(--pink-primary)]">
                        Calculando $ → Bs
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-sm font-semibold font-mono-tabular text-[var(--text-secondary)]">
                      $
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={calcUsdInput}
                      onChange={(e) => handleCalcUsdChange(e.target.value)}
                      placeholder="Ej. 50"
                      className={`w-full pl-8 pr-3 py-2 text-base font-semibold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border rounded-xl focus:outline-none ${
                        calcLastEdited === 'USD'
                          ? 'border-[var(--pink-primary)]'
                          : 'border-[var(--border-input)]'
                      }`}
                    />
                  </div>
                </div>

                {/* Separador bidireccional */}
                <div className="flex items-center justify-center">
                  <span className="px-2.5 py-0.5 rounded-lg bg-[var(--pink-light)] text-[var(--pink-primary)] text-xs font-semibold select-none">
                    ⇅ Conversión automática
                  </span>
                </div>

                {/* Monto en Bolívares */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[var(--text-primary)]">
                      Monto en Bolívares (VES Bs)
                    </label>
                    {calcLastEdited === 'VES' && (
                      <span className="text-[10px] font-medium text-[var(--lavender-accent)]">
                        Calculando Bs → $
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-semibold font-mono-tabular text-[var(--text-secondary)]">
                      Bs
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={calcVesInput}
                      onChange={(e) => handleCalcVesChange(e.target.value)}
                      placeholder="Ej. 148000"
                      className={`w-full pl-9 pr-3 py-2 text-base font-semibold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border rounded-xl focus:outline-none ${
                        calcLastEdited === 'VES'
                          ? 'border-[var(--lavender-accent)]'
                          : 'border-[var(--border-input)]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Botones rápidos en USD */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[1, 5, 10, 20, 50, 100].map((presetUsd) => (
                    <button
                      key={presetUsd}
                      type="button"
                      onClick={() => handleCalcUsdChange(String(presetUsd))}
                      className="px-2.5 py-1 text-xs font-mono-tabular font-medium bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-lg transition-colors"
                    >
                      ${presetUsd}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCalcUsdInput('');
                    setCalcVesInput('');
                  }}
                  className="px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--expense-color)] rounded-lg transition-colors"
                >
                  Limpiar
                </button>
              </div>

              {/* Resultado formateado + Copiar */}
              <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-between gap-2">
                {activeCalculatorRate &&
                Number.isFinite(parseCalcNum(calcUsdInput)) &&
                Number.isFinite(parseCalcNum(calcVesInput)) ? (
                  <>
                    <div className="text-xs sm:text-sm font-mono-tabular text-[var(--text-primary)]">
                      {calcLastEdited === 'USD' ? (
                        <>
                          <strong>
                            {formatearMonto(
                              parseCalcNum(calcUsdInput),
                              'USD',
                              locale
                            )}
                          </strong>{' '}
                          ={' '}
                          <strong className="text-[var(--pink-primary)]">
                            {formatearMonto(
                              parseCalcNum(calcVesInput),
                              'VES',
                              locale
                            )}
                          </strong>
                        </>
                      ) : (
                        <>
                          <strong>
                            {formatearMonto(
                              parseCalcNum(calcVesInput),
                              'VES',
                              locale
                            )}
                          </strong>{' '}
                          ={' '}
                          <strong className="text-[var(--lavender-accent)]">
                            {formatearMonto(
                              parseCalcNum(calcUsdInput),
                              'USD',
                              locale
                            )}
                          </strong>
                        </>
                      )}
                      <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        Calculado a {formatearTasa(activeCalculatorRate, locale)} Bs/$
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const textToCopy =
                          calcLastEdited === 'USD'
                            ? `${formatearMonto(parseCalcNum(calcUsdInput), 'USD', locale)} = ${formatearMonto(parseCalcNum(calcVesInput), 'VES', locale)} (Tasa: ${formatearTasa(activeCalculatorRate, locale)} Bs/$)`
                            : `${formatearMonto(parseCalcNum(calcVesInput), 'VES', locale)} = ${formatearMonto(parseCalcNum(calcUsdInput), 'USD', locale)} (Tasa: ${formatearTasa(activeCalculatorRate, locale)} Bs/$)`;
                        navigator.clipboard?.writeText(textToCopy);
                        showToast('Cálculo copiado al portapapeles.', 'info');
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] bg-[var(--surface)] hover:bg-[var(--pink-light)] border border-[var(--border-hairline)] rounded-lg flex items-center gap-1.5 shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-[var(--text-secondary)]">
                    {activeCalculatorRate
                      ? 'Escribe un monto en $ o en Bs para ver el resultado.'
                      : 'Indica una tasa de cambio arriba para calcular.'}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setCalcModalOpen(false);
                    setActiveSection('tools');
                  }}
                  className="text-[11px] font-medium text-[var(--pink-primary)] hover:underline flex items-center gap-1.5"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Simular Pago Móvil vs Transferencia →</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCalcModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Diálogo de Confirmación */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  confirmDialog.danger
                    ? 'text-[var(--expense-color)]'
                    : 'text-[var(--pink-primary)]'
                }`}
              />
              <div>
                <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                  {confirmDialog.message}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] rounded-xl border border-[var(--border-input)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 text-xs font-medium text-white rounded-xl ${
                  confirmDialog.danger
                    ? 'bg-[var(--expense-color)] hover:opacity-90'
                    : 'bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)]'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Opción 2: Decisión ante actualización vespertina BCV (>= 17:00 VET o fecha valor siguiente) */}
      {bcvRatePrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setBcvRatePrompt(null)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-3xl w-full max-w-lg p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                    Nueva tasa BCV detectada ({bcvRatePrompt.caracasTimeStr} VET)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    El BCV suele publicar en la tarde la tasa válida para el siguiente día hábil. Elige si quieres guardarla para mañana o aplicarla desde hoy.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBcvRatePrompt(null)}
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                <span className="text-[11px] text-[var(--text-secondary)] block">
                  Vigente hoy ({formatearFechaDisplayDesdeIso(bcvRatePrompt.todayIso)})
                </span>
                <strong className="text-base font-mono-tabular font-bold text-[var(--text-primary)]">
                  {bcvRatePrompt.todayRateExisting
                    ? `${formatearTasa(bcvRatePrompt.todayRateExisting, locale)} Bs`
                    : '—'}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--pink-light)]/70 border border-[var(--pink-primary)]/35">
                <span className="text-[11px] font-semibold text-[var(--pink-primary)] block">
                  Nueva publicada BCV
                </span>
                <strong className="text-base font-mono-tabular font-bold text-[var(--text-primary)]">
                  {formatearTasa(bcvRatePrompt.resultado.tasa, locale)} Bs
                </strong>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Fecha para guardar la nueva tasa:
                </label>
                <input
                  type="date"
                  value={bcvRatePrompt.targetNextDate}
                  min={bcvRatePrompt.tomorrowIso}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setBcvRatePrompt((prev) =>
                      prev ? { ...prev, targetNextDate: e.target.value } : null
                    );
                  }}
                  className="px-2.5 py-1.5 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>
              {bcvRatePrompt.tomorrowIso !== bcvRatePrompt.nextBusinessDayIso && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[var(--text-secondary)]">Atajos:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setBcvRatePrompt((prev) =>
                        prev ? { ...prev, targetNextDate: prev.tomorrowIso } : null
                      )
                    }
                    className={`px-2 py-0.5 rounded-lg font-semibold border transition-colors ${
                      bcvRatePrompt.targetNextDate === bcvRatePrompt.tomorrowIso
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Mañana ({formatearFechaDisplayDesdeIso(bcvRatePrompt.tomorrowIso)})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBcvRatePrompt((prev) =>
                        prev
                          ? { ...prev, targetNextDate: prev.nextBusinessDayIso }
                          : null
                      )
                    }
                    className={`px-2 py-0.5 rounded-lg font-semibold border transition-colors ${
                      bcvRatePrompt.targetNextDate === bcvRatePrompt.nextBusinessDayIso
                        ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                        : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
                    }`}
                  >
                    Próx. día hábil ({formatearFechaDisplayDesdeIso(bcvRatePrompt.nextBusinessDayIso)})
                  </button>
                </div>
              )}
              <p className="text-[11px] text-[var(--text-secondary)]">
                Si eliges guardarla para el{' '}
                <strong className="font-mono-tabular text-[var(--text-primary)]">
                  {formatearFechaDisplayDesdeIso(bcvRatePrompt.targetNextDate)}
                </strong>
                , hoy se mantendrá en{' '}
                <strong className="font-mono-tabular text-[var(--text-primary)]">
                  {bcvRatePrompt.todayRateExisting
                    ? `${formatearTasa(bcvRatePrompt.todayRateExisting, locale)} Bs`
                    : 'su tasa actual'}
                </strong>{' '}
                y mañana cambiará automáticamente al abrir la app.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmBcvNextDay}
                className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-colors cursor-pointer"
              >
                Guardar para {formatearFechaDisplayDesdeIso(bcvRatePrompt.targetNextDate)} (mantener hoy en{' '}
                {bcvRatePrompt.todayRateExisting
                  ? `${formatearTasa(bcvRatePrompt.todayRateExisting, locale)} Bs`
                  : 'tasa actual'}
                )
              </button>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleConfirmBcvApplyToday}
                  className="py-2 px-3 text-xs font-semibold rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/35 transition-colors cursor-pointer"
                >
                  Usar desde hoy ({formatearFechaDisplayDesdeIso(bcvRatePrompt.todayIso)})
                </button>
                <button
                  type="button"
                  onClick={() => setBcvRatePrompt(null)}
                  className="py-2 px-3 text-xs font-medium rounded-xl border border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal del Centro de Notificaciones Push (Service Worker PWA) */}
      <PushNotificationModal
        isOpen={pushCenterOpen}
        onClose={() => setPushCenterOpen(false)}
        appData={appData}
        locale={locale}
        onNavigateSection={(sec) => setActiveSection(sec)}
        showToast={showToast}
      />

      {/* Modal de Cuenta y Sincronización en la Nube */}
      <CloudAccountModal
        open={cloudAccountModalOpen}
        onClose={() => setCloudAccountModalOpen(false)}
        user={cloudUser}
        syncStatus={cloudSyncStatus}
        lastSyncedAt={cloudLastSyncedAt}
        syncError={cloudSyncError}
        authBusy={cloudAuthBusy}
        onSignIn={handleCloudSignIn}
        onSignOut={handleCloudSignOut}
        onForceSyncNow={handleForceCloudSyncNow}
      />

      {/* Modal de Resolución de Conflictos Nube vs Local */}
      {cloudConflictState && (
        <CloudSyncConflictModal
          open={true}
          userEmail={cloudUser?.email || null}
          info={cloudConflictState.info}
          busy={cloudAuthBusy}
          onUseCloud={() => handleResolveCloudConflict('cloud')}
          onUploadLocal={() => handleResolveCloudConflict('local')}
          onMergeBoth={() => handleResolveCloudConflict('merge')}
          onCancelSignOut={handleCloudSignOut}
        />
      )}
    </div>
  );
}

/* ============================================================================
 * SUBCOMPONENTES DE MÓDULOS
 * ============================================================================ */

/* ============================================================================
 * 5. MÓDULO DE PRESUPUESTO MENSUAL
 * ============================================================================ */
const BudgetsModuleView: React.FC<{
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  locale: 'es-VE' | 'en-US';
  showToast: (t: string, k?: 'success' | 'error' | 'info') => void;
}> = ({
  selectedMonth,
  setSelectedMonth,
  appData,
  setAppData,
  locale,
  showToast,
}) => {
  const { displayMonto } = usePrivacyMode();
  const expenseCategories = appData.categories.filter(
    (c) => c.type === 'expense' && c.active
  );

  const currentBudget = appData.budgets.find(
    (b) => b.monthKey === selectedMonth
  );

  const [totalLimitStr, setTotalLimitStr] = useState<string>(
    currentBudget ? String(currentBudget.totalLimitUsd) : ''
  );
  const [catLimits, setCatLimits] = useState<Record<string, string>>({});
  const [alertFilter, setAlertFilter] = useState<'all' | 'with_limit' | 'alerts_only'>('all');

  useEffect(() => {
    const found = appData.budgets.find((b) => b.monthKey === selectedMonth);
    setTotalLimitStr(
      found && found.totalLimitUsd > 0 ? String(found.totalLimitUsd) : ''
    );
    const map: Record<string, string> = {};
    for (const cat of appData.categories) {
      if (cat.type !== 'expense') continue;
      const monthSpecific = found?.categoryLimits?.[cat.id];
      if (typeof monthSpecific === 'number' && monthSpecific > 0) {
        map[cat.id] = String(monthSpecific);
      } else if (
        typeof cat.monthlyLimitUsd === 'number' &&
        cat.monthlyLimitUsd > 0
      ) {
        map[cat.id] = String(cat.monthlyLimitUsd);
      }
    }
    setCatLimits(map);
  }, [selectedMonth, appData.budgets, appData.categories]);

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const numericTotal = Number(totalLimitStr.replace(',', '.')) || 0;
    const numericCatLimits: Record<string, number> = {};
    let sumCategories = 0;

    for (const [k, v] of Object.entries(catLimits)) {
      const n = Number(v.replace(',', '.'));
      if (Number.isFinite(n) && n > 0) {
        numericCatLimits[k] = n;
        sumCategories += n;
      }
    }

    const finalTotal = numericTotal > 0 ? numericTotal : sumCategories;

    const newBudget: MonthlyBudget = {
      id: `budget_${selectedMonth}`,
      monthKey: selectedMonth,
      totalLimitUsd: finalTotal,
      categoryLimits: numericCatLimits,
    };

    setAppData((prev) => {
      const exists = prev.budgets.some((b) => b.monthKey === selectedMonth);
      const nextCategories = prev.categories.map((c) => {
        if (c.type !== 'expense') return c;
        const val = numericCatLimits[c.id];
        return {
          ...c,
          monthlyLimitUsd: typeof val === 'number' && val > 0 ? val : 0,
        };
      });
      return {
        ...prev,
        categories: nextCategories,
        budgets: exists
          ? prev.budgets.map((b) =>
              b.monthKey === selectedMonth ? newBudget : b
            )
          : [newBudget, ...prev.budgets],
      };
    });

    showToast(
      `Presupuestos por categoría de ${formatearNombreMes(selectedMonth)} guardados.`,
      'success'
    );
  };

  const estadoPresupuestoCat = useMemo(
    () => calcularEstadoPresupuestoPorCategoria(appData, selectedMonth),
    [appData, selectedMonth]
  );

  const monthExpenses = appData.transactions.filter(
    (t) =>
      t.type === 'expense' &&
      t.date.slice(0, 7) === selectedMonth &&
      esTransaccionCompletada(t)
  );
  const totalSpentUsd = monthExpenses.reduce((acc, t) => acc + t.amountUsd, 0);
  const configuredTotalUsd = currentBudget
    ? currentBudget.totalLimitUsd > 0
      ? currentBudget.totalLimitUsd
      : estadoPresupuestoCat.totalPresupuestadoPorCategoriasUsd
    : estadoPresupuestoCat.totalPresupuestadoPorCategoriasUsd;
  const availableUsd = Math.max(0, configuredTotalUsd - totalSpentUsd);
  const usedPct =
    configuredTotalUsd > 0 ? (totalSpentUsd / configuredTotalUsd) * 100 : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
            Presupuestos mensuales por categoría (USD)
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Define un monto límite mensual para cada categoría, compara el gasto real vs. el presupuesto y recibe alertas cuando superes el 80% o el 100%.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-[var(--surface)] px-3 py-2 rounded-xl border border-[var(--border-input)]">
          <Calendar className="w-4 h-4 text-[var(--pink-primary)]" />
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => e.target.value && setSelectedMonth(e.target.value)}
            className="text-xs font-medium text-[var(--text-primary)] bg-transparent focus:outline-none"
          />
        </div>
      </div>

      {/* Alertas activas de límites por categoría */}
      {estadoPresupuestoCat.enAlerta.length > 0 && (
        <div
          className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            estadoPresupuestoCat.excedidas.length > 0
              ? 'bg-[var(--expense-bg)] border-[var(--expense-border)] text-[var(--expense-text-dark)]'
              : 'bg-amber-500/10 border-amber-500/30 text-[var(--text-primary)]'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                estadoPresupuestoCat.excedidas.length > 0
                  ? 'text-[var(--expense-color)]'
                  : 'text-[var(--warning-color)]'
              }`}
            />
            <div className="text-xs space-y-1">
              <div className="font-semibold">
                {estadoPresupuestoCat.excedidas.length > 0
                  ? `Alerta de límite superado en ${estadoPresupuestoCat.excedidas.length} categoría(s)`
                  : `Aviso preventivo: ${estadoPresupuestoCat.preventivas.length} categoría(s) al 80% o más de su límite`}
              </div>
              <div className="opacity-90">
                {estadoPresupuestoCat.enAlerta
                  .map(
                    (it) =>
                      `${it.category.name}: ${displayMonto(it.spentCompletedUsd, 'USD', locale)} / ${displayMonto(it.limitUsd, 'USD', locale)} (${formatearPorcentaje(it.consumptionPct, 0, locale)})`
                  )
                  .join(' · ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setAlertFilter((prev) =>
                prev === 'alerts_only' ? 'all' : 'alerts_only'
              )
            }
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shrink-0"
          >
            {alertFilter === 'alerts_only'
              ? 'Ver todas las categorías'
              : 'Filtrar en alerta'}
          </button>
        </div>
      )}

      {/* Resumen general del presupuesto del mes */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Presupuesto planificado</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
            {displayMonto(configuredTotalUsd, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Gastado en el mes</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--expense-color)] mt-1">
            {displayMonto(totalSpentUsd, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Disponible del presupuesto</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--income-color)] mt-1">
            {displayMonto(availableUsd, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Porcentaje utilizado</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--lavender-accent)] mt-1">
            {formatearPorcentaje(usedPct, 1, locale)}
          </div>
        </div>
      </div>

      {/* Formulario de configuración y estado por categoría */}
      <form
        onSubmit={handleSaveBudget}
        className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border-hairline)]">
          <div className="w-full sm:max-w-xs">
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Presupuesto mensual total para {formatearNombreMes(selectedMonth)} (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={totalLimitStr}
              onChange={(e) => setTotalLimitStr(e.target.value)}
              placeholder="Opcional (o suma automática de categorías)"
              className="w-full px-3.5 py-2 text-sm font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'with_limit', label: 'Con límite' },
                {
                  id: 'alerts_only',
                  label: `En alerta (${estadoPresupuestoCat.enAlerta.length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAlertFilter(f.id)}
                className={`px-3 py-2 text-xs font-medium rounded-xl transition-colors ${
                  alertFilter === f.id
                    ? 'bg-[var(--lavender-accent)] text-white'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                }`}
              >
                {f.label}
              </button>
            ))}
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap"
            >
              Guardar límites de categorías
            </button>
          </div>
        </div>

        <div>
          <h3 className="text-base font-semibold text-[var(--text-primary)] mb-1">
            Límites mensuales, porcentaje de consumo y alertas por categoría
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mb-4">
            Asigna el monto límite mensual en USD para cada categoría. Se muestra el porcentaje de consumo real y una alerta preventiva al llegar al 80% o roja al superar el 100%.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {expenseCategories
              .filter((cat) => {
                const limitVal =
                  Number((catLimits[cat.id] || '0').replace(',', '.')) || 0;
                const spentCat = monthExpenses
                  .filter((t) => t.categoryId === cat.id)
                  .reduce((acc, t) => acc + t.amountUsd, 0);
                const pctCat = limitVal > 0 ? (spentCat / limitVal) * 100 : 0;
                if (alertFilter === 'with_limit') return limitVal > 0;
                if (alertFilter === 'alerts_only')
                  return limitVal > 0 && pctCat >= 80;
                return true;
              })
              .map((cat) => {
                const limitVal =
                  Number((catLimits[cat.id] || '0').replace(',', '.')) || 0;
                const spentCat = monthExpenses
                  .filter((t) => t.categoryId === cat.id)
                  .reduce((acc, t) => acc + t.amountUsd, 0);
                const remCat = Math.max(0, limitVal - spentCat);
                const exceededCat =
                  limitVal > 0 ? Math.max(0, spentCat - limitVal) : 0;
                const pctCat = limitVal > 0 ? (spentCat / limitVal) * 100 : 0;

                const isExceeded = limitVal > 0 && spentCat > limitVal + 0.001;
                const isWarning = !isExceeded && limitVal > 0 && pctCat >= 80;

                const barColor = isExceeded
                  ? 'var(--expense-color)'
                  : isWarning
                    ? 'var(--warning-color)'
                    : 'var(--income-color)';

                return (
                  <div
                    key={cat.id}
                    className={`p-4 rounded-xl border space-y-3 transition-colors ${
                      isExceeded
                        ? 'bg-[var(--expense-bg)]/35 border-[var(--expense-border)]'
                        : isWarning
                          ? 'bg-amber-500/5 border-amber-500/40'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {cat.name}
                        </span>
                        {limitVal > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono-tabular font-semibold shrink-0 ${
                              isExceeded
                                ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                                : isWarning
                                  ? 'bg-amber-500/15 text-[var(--warning-color)]'
                                  : 'bg-[var(--income-bg)] text-[var(--income-color)]'
                            }`}
                          >
                            {isExceeded
                              ? `¡Límite excedido! (${formatearPorcentaje(pctCat, 0, locale)})`
                              : isWarning
                                ? `Alerta ≥80% (${formatearPorcentaje(pctCat, 0, locale)})`
                                : `${formatearPorcentaje(pctCat, 0, locale)} consumido`}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Límite $:
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={catLimits[cat.id] || ''}
                          onChange={(e) =>
                            setCatLimits((prev) => ({
                              ...prev,
                              [cat.id]: e.target.value,
                            }))
                          }
                          placeholder="0.00"
                          className="w-24 px-2.5 py-1 text-xs font-mono-tabular text-right bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-lg focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                    </div>

                    {limitVal > 0 ? (
                      <>
                        <div className="w-full h-2.5 bg-[var(--surface)] rounded-full overflow-hidden border border-[var(--border-hairline)]">
                          <div
                            style={{
                              width: `${Math.min(100, pctCat)}%`,
                              backgroundColor: barColor,
                            }}
                            className="h-full rounded-full transition-all"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between text-[11px] text-[var(--text-secondary)] font-mono-tabular gap-2">
                          <span>
                            Gasto real:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {displayMonto(spentCat, 'USD', locale)}
                            </strong>{' '}
                            de {displayMonto(limitVal, 'USD', locale)}
                          </span>
                          {exceededCat > 0 ? (
                            <span className="text-[var(--expense-color)] font-semibold">
                              Excedido por +{displayMonto(exceededCat, 'USD', locale)}
                            </span>
                          ) : (
                            <span className="text-[var(--income-color)] font-medium">
                              Disponible: {displayMonto(remCat, 'USD', locale)}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                        <span>
                          Gasto real del mes:{' '}
                          <strong className="text-[var(--text-primary)]">
                            {displayMonto(spentCat, 'USD', locale)}
                          </strong>
                        </span>
                        <span>Sin límite asignado</span>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      </form>

      {/* Histórico de presupuestos anteriores */}
      {appData.budgets.length > 0 && (
        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)]">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Histórico de presupuestos mensuales
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                  <th className="py-3 px-4">Periodo</th>
                  <th className="py-3 px-4 text-right">Presupuesto (USD)</th>
                  <th className="py-3 px-4 text-right">Gasto real (USD)</th>
                  <th className="py-3 px-4 text-right">Disponible / Estado</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-divider)]">
                {[...appData.budgets]
                  .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
                  .map((b) => {
                    const spent = appData.transactions
                      .filter(
                        (t) =>
                          t.type === 'expense' &&
                          t.date.slice(0, 7) === b.monthKey &&
                          esTransaccionCompletada(t)
                      )
                      .reduce((acc, t) => acc + t.amountUsd, 0);
                    const pct =
                      b.totalLimitUsd > 0 ? (spent / b.totalLimitUsd) * 100 : 0;

                    return (
                      <tr key={b.id} className="hover:bg-[var(--surface-subtle)]/50">
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)]">
                          {formatearNombreMes(b.monthKey)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          {displayMonto(b.totalLimitUsd, 'USD', locale)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[var(--expense-color)]">
                          {displayMonto(spent, 'USD', locale)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular">
                          {formatearPorcentaje(pct, 1, locale)} utilizado
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedMonth(b.monthKey)}
                            className="text-[var(--pink-primary)] underline hover:text-[var(--pink-dark)]"
                          >
                            Ver detalle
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
};

/* ============================================================================
 * 6. MÓDULO DE AHORROS PERSONALES
 * ============================================================================ */
const SavingsModuleView: React.FC<{
  appData: AppDataSchema;
  resumenMes: ReturnType<typeof calcularResumenFinanciero>;
  locale: 'es-VE' | 'en-US';
  onAddSavings: () => void;
  onEditSavings: (mov: SavingsMovement) => void;
  onDeleteSavings: (mov: SavingsMovement) => void;
}> = ({
  appData,
  resumenMes,
  locale,
  onAddSavings,
  onEditSavings,
  onDeleteSavings,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [catFilter, setCatFilter] = useState('all');

  // Estados de la calculadora simple de ahorro en el panel lateral derecho
  const [monthlySaveStr, setMonthlySaveStr] = useState<string>('100');
  const [monthsCount, setMonthsCount] = useState<number>(6);

  const monthlySaveAmount = useMemo(() => {
    const parsed = Number(monthlySaveStr.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [monthlySaveStr]);

  const projectedSavedUsd = monthlySaveAmount * monthsCount;
  const projectedWithCurrentSavingsUsd =
    resumenMes.totalAhorradoUsd + projectedSavedUsd;

  const effectiveRate =
    appData.settings.lastOfficialRate ||
    appData.settings.defaultExchangeRate ||
    null;

  const totalDeposits = appData.savings
    .filter((s) => s.type === 'deposit')
    .reduce((a, b) => a + b.amountUsd, 0);
  const totalWithdrawals = appData.savings
    .filter((s) => s.type === 'withdrawal')
    .reduce((a, b) => a + b.amountUsd, 0);

  const filteredSavings = appData.savings
    .filter((s) => catFilter === 'all' || s.categoryId === catFilter)
    .sort((a, b) => compararRegistrosConHoraRecientesPrimero(a, b));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
            Mis ahorros personales (USD)
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Registra aportes, retiros y ajustes justificados. Los aportes trasladan dinero disponible a tu fondo de ahorro sin duplicar ingresos ni gastos.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddSavings}
          className="px-4 py-2.5 text-xs font-medium text-white bg-[var(--lavender-accent)] hover:bg-[var(--lavender-dark)] rounded-xl transition-colors whitespace-nowrap shrink-0"
        >
          + Registrar movimiento de ahorro
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Saldo total ahorrado</span>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--lavender-accent)] mt-1">
            {displayMonto(resumenMes.totalAhorradoUsd, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Total aportes históricos</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--income-color)] mt-1">
            +{displayMonto(totalDeposits, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Total retiros históricos</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--expense-color)] mt-1">
            -{displayMonto(totalWithdrawals, 'USD', locale)}
          </div>
        </div>
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--text-secondary)]">Dinero disponible actual</span>
          <div className="text-xl font-bold font-mono-tabular text-[var(--text-primary)] mt-1">
            {displayMonto(
              resumenMes.dineroDisponibleEstimadoUsd,
              'USD',
              locale
            )}
          </div>
        </div>
      </div>

      {/* Contenedor Principal: Historial a la izquierda y Calculadora de Ahorro a la derecha */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Historial de movimientos de ahorro */}
        <div className="lg:col-span-8 bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Historial de movimientos de ahorro
            </h3>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
            >
              <option value="all">Todas las categorías de ahorro</option>
              {appData.categories
                .filter((c) => c.type === 'savings')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>

          {filteredSavings.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
              Aún no hay movimientos de ahorro registrados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                    <th className="py-3 px-4">Fecha y Hora</th>
                    <th className="py-3 px-4">Descripción y origen</th>
                    <th className="py-3 px-4">Categoría · Meta</th>
                    <th className="py-3 px-4">Tipo</th>
                    <th className="py-3 px-4 text-right">Importe (USD)</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-divider)]">
                  {filteredSavings.map((sav) => {
                    const cat = appData.categories.find(
                      (c) => c.id === sav.categoryId
                    );
                    const goal = appData.savingsGoals.find(
                      (g) => g.id === sav.goalId
                    );
                    const savTime = obtenerInfoHoraProcesoTransaccion(sav, locale);
                    return (
                      <tr key={sav.id} className="hover:bg-[var(--surface-subtle)]/50">
                        <td className="py-3 px-4 font-mono-tabular text-[var(--text-secondary)] whitespace-nowrap">
                          <div className="font-semibold text-[var(--text-primary)]">
                            {sav.date}
                          </div>
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            Hora: {savTime.timeFormatted}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[var(--text-primary)]">
                            {sav.description}
                          </div>
                          {sav.originalCurrency === 'VES' &&
                            sav.originalAmountVes &&
                            sav.exchangeRateUsed && (
                              <div className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                                Convertido desde{' '}
                                {displayMonto(
                                  sav.originalAmountVes,
                                  'VES',
                                  locale
                                )}{' '}
                                a tasa {formatearTasa(sav.exchangeRateUsed, locale)} Bs
                              </div>
                            )}
                        </td>
                        <td className="py-3 px-4 text-[var(--text-secondary)]">
                          <span>{cat?.name || 'Ahorro'}</span>
                          {goal && (
                            <>
                              <span> · </span>
                              <span className="text-[var(--lavender-accent)] font-medium">
                                Meta: {goal.name}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {sav.type === 'deposit' && (
                            <span className="text-[var(--income-color)] font-medium">
                              Aporte (+)
                            </span>
                          )}
                          {sav.type === 'withdrawal' && (
                            <span className="text-[var(--expense-color)] font-medium">
                              Retiro (-)
                            </span>
                          )}
                          {sav.type === 'adjustment' && (
                            <span className="text-[var(--rose-gold)] font-medium">
                              Ajuste ({sav.adjustmentDirection === 'subtract' ? '-' : '+'})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[var(--text-primary)] whitespace-nowrap">
                          {sav.type === 'withdrawal' ||
                          (sav.type === 'adjustment' &&
                            sav.adjustmentDirection === 'subtract')
                            ? '-'
                            : '+'}
                          {displayMonto(sav.amountUsd, 'USD', locale)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onEditSavings(sav)}
                            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            title="Editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSavings(sav)}
                            className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Columna Lateral Derecha: Calculadora Simple de Ahorro por Meses */}
        <aside className="lg:col-span-4 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Calculadora de ahorro
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Escribe cuánto quieres reunir al mes y desliza la barra de meses.
              </p>
            </div>
          </div>

          {/* 1. Tipear el monto mensual */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[var(--text-primary)]">
              Monto a reunir por mes (USD $)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm font-semibold font-mono-tabular text-[var(--text-secondary)]">
                $
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={monthlySaveStr}
                onChange={(e) => setMonthlySaveStr(e.target.value)}
                placeholder="Ej. 100"
                className="w-full pl-8 pr-3 py-2 text-base font-semibold font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[25, 50, 100, 200, 500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMonthlySaveStr(String(preset))}
                  className={`px-2.5 py-1 text-[11px] font-mono-tabular font-medium rounded-lg transition-colors ${
                    monthlySaveAmount === preset
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  ${preset}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Barrita deslizable (slider) para rodar la cantidad de meses */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-primary)]">
                Cantidad de meses
              </label>
              <span className="px-2.5 py-0.5 rounded-lg bg-[var(--lavender-soft)] text-[var(--lavender-text)] text-xs font-bold font-mono-tabular">
                {monthsCount} {monthsCount === 1 ? 'mes' : 'meses'}
              </span>
            </div>

            <input
              type="range"
              min={1}
              max={36}
              step={1}
              value={monthsCount}
              onChange={(e) => setMonthsCount(Number(e.target.value))}
              className="w-full h-2 bg-[var(--surface-subtle)] rounded-lg appearance-none cursor-pointer accent-[var(--pink-primary)]"
            />

            <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[var(--text-secondary)]">
              <span>1 mes</span>
              <span>6m</span>
              <span>12m (1 año)</span>
              <span>24m</span>
              <span>36m</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {[3, 6, 12, 24].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonthsCount(m)}
                  className={`py-1 text-[11px] font-mono-tabular font-medium rounded-lg transition-colors ${
                    monthsCount === m
                      ? 'bg-[var(--lavender-accent)] text-white'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  {m} meses
                </button>
              ))}
            </div>
          </div>

          {/* 3. Resultado del cálculo (Monto × Meses) */}
          <div className="p-4 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
            <div className="space-y-1">
              <span className="text-xs text-[var(--text-secondary)] block">
                En{' '}
                <strong className="text-[var(--text-primary)]">
                  {monthsCount} {monthsCount === 1 ? 'mes' : 'meses'}
                </strong>{' '}
                reunirás:
              </span>
              <div className="text-2xl font-bold font-mono-tabular text-[var(--pink-primary)]">
                {formatearMonto(projectedSavedUsd, 'USD', locale)}
              </div>
              <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                Cálculo: {formatearMonto(monthlySaveAmount, 'USD', locale)} ×{' '}
                {monthsCount} {monthsCount === 1 ? 'mes' : 'meses'}
              </div>
              {effectiveRate && effectiveRate > 0 && projectedSavedUsd > 0 && (
                <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  ≈{' '}
                  {formatearMonto(
                    projectedSavedUsd * effectiveRate,
                    'VES',
                    locale
                  )}
                </div>
              )}
            </div>

            <div className="pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Sumado a tu ahorro actual:
              </span>
              <strong className="font-mono-tabular text-[var(--income-color)]">
                {formatearMonto(projectedWithCurrentSavingsUsd, 'USD', locale)}
              </strong>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

/* ============================================================================
 * 7. MÓDULO DE METAS DE AHORRO
 * ============================================================================ */
const GoalsModuleView: React.FC<{
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  locale: 'es-VE' | 'en-US';
  onAddGoal: () => void;
  onEditGoal: (goal: SavingsGoal) => void;
  onContributeToGoal: () => void;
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
}> = ({
  appData,
  setAppData,
  locale,
  onAddGoal,
  onEditGoal,
  onContributeToGoal,
  setConfirmDialog,
  showToast,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'active' | 'completed' | 'archived'
  >('all');

  const goalsFiltered = appData.savingsGoals.filter(
    (g) => statusFilter === 'all' || g.status === statusFilter
  );

  const toggleGoalStatus = (
    goal: SavingsGoal,
    nextStatus: 'active' | 'completed' | 'archived'
  ) => {
    setAppData((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === goal.id ? { ...g, status: nextStatus } : g
      ),
    }));
    showToast(`Estado de la meta actualizado a ${nextStatus}.`, 'info');
  };

  const handleDeleteGoal = (goal: SavingsGoal) => {
    setConfirmDialog({
      title: 'Eliminar meta de ahorro',
      message: `¿Deseas eliminar la meta "${goal.name}"? Los movimientos de ahorro asociados conservarán su saldo en tu fondo general.`,
      confirmLabel: 'Eliminar meta',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          savingsGoals: prev.savingsGoals.filter((g) => g.id !== goal.id),
          savings: prev.savings.map((s) =>
            s.goalId === goal.id ? { ...s, goalId: null } : s
          ),
        }));
        setConfirmDialog(null);
        showToast('Meta eliminada.', 'info');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
            Metas de ahorro personales
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Visualiza el progreso hacia tus sueños y proyectos. Cada aporte suma desde tus movimientos de ahorro sin duplicar saldos.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onContributeToGoal}
            className="px-4 py-2 text-xs font-medium text-[var(--lavender-text)] bg-[var(--lavender-soft)] hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap"
          >
            + Abonar a una meta
          </button>
          <button
            type="button"
            onClick={onAddGoal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors whitespace-nowrap"
          >
            + Crear meta
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(
          [
            { id: 'all', label: 'Todas' },
            { id: 'active', label: 'Activas' },
            { id: 'completed', label: 'Completadas' },
            { id: 'archived', label: 'Archivadas' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-xl transition-colors ${
              statusFilter === tab.id
                ? 'bg-[var(--pink-primary)] text-white'
                : 'bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {goalsFiltered.length === 0 ? (
        <div className="bg-[var(--surface)] p-10 rounded-2xl border border-[var(--border-hairline)] text-center space-y-3">
          <p className="text-sm text-[var(--text-secondary)]">
            No hay metas de ahorro en esta vista.
          </p>
          <button
            type="button"
            onClick={onAddGoal}
            className="px-4 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] rounded-xl"
          >
            Crear mi primera meta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {goalsFiltered.map((goal) => {
            const prog = calcularProgresoMeta(goal, appData.savings);
            const isCompleted =
              goal.status === 'completed' || prog.porcentaje >= 100;

            return (
              <div
                key={goal.id}
                className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                      {goal.name}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditGoal(goal)}
                        className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        title="Editar meta"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGoal(goal)}
                        className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                        title="Eliminar meta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {goal.description && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {goal.description}
                    </p>
                  )}

                  {isCompleted && (
                    <div className="p-2.5 rounded-xl bg-[var(--income-bg)] border border-[var(--income-color)]/30 text-xs text-[var(--income-color)] flex items-center gap-2">
                      <Award className="w-4 h-4 shrink-0" />
                      <span>¡Meta alcanzada con éxito!</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xl font-bold font-mono-tabular text-[var(--text-primary)]">
                      {displayMonto(prog.ahorradoUsd, 'USD', locale)}
                    </span>
                    <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                      de {displayMonto(goal.targetAmountUsd, 'USD', locale)} (
                      {formatearPorcentaje(prog.porcentaje, 1, locale)})
                    </span>
                  </div>

                  <div className="w-full h-2.5 bg-[var(--pink-light)] rounded-full overflow-hidden">
                    <div
                      style={{
                        width: `${prog.porcentaje}%`,
                        backgroundColor: goal.color || 'var(--pink-primary)',
                      }}
                      className="h-full rounded-full transition-all duration-150"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] pt-1">
                    <span>
                      Restante:{' '}
                      <strong className="font-mono-tabular text-[var(--text-primary)]">
                        {displayMonto(prog.restanteUsd, 'USD', locale)}
                      </strong>
                    </span>
                    {goal.targetDate && (
                      <span>Fecha meta: {goal.targetDate}</span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>
                    Estado:{' '}
                    <strong className="text-[var(--text-primary)]">
                      {goal.status === 'active'
                        ? 'Activa'
                        : goal.status === 'completed'
                          ? 'Completada'
                          : 'Archivada'}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    {goal.status !== 'archived' ? (
                      <button
                        type="button"
                        onClick={() => toggleGoalStatus(goal, 'archived')}
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                      >
                        Archivar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleGoalStatus(goal, 'active')}
                        className="text-[var(--pink-primary)] hover:text-[var(--pink-dark)] underline"
                      >
                        Reactivar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 8. MÓDULO DE PRÉSTAMOS OTORGADOS (Dinero que presté · Cuentas por cobrar)
 * ============================================================================ */
const DebtsModuleView: React.FC<{
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  officialRate: number | null;
  locale: 'es-VE' | 'en-US';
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
}> = ({
  appData,
  setAppData,
  officialRate,
  locale,
  setConfirmDialog,
  showToast,
}) => {
  const { displayMonto } = usePrivacyMode();
  const activeWallets = (appData.wallets || INITIAL_WALLETS).filter(
    (w) => w.active && !w.isThirdPartyExpenseAccount
  );
  const allWallets = appData.wallets || INITIAL_WALLETS;
  const effectiveRate =
    officialRate || appData.settings.defaultExchangeRate || null;

  // Saldos actuales por billetera para mostrar cuánto hay disponible al elegir de qué wallet sale el préstamo
  const resumenBilleteras = useMemo(
    () => calcularResumenBilleteras(appData),
    [appData]
  );
  const getWalletBalanceUsd = (wId: string): number => {
    const found = resumenBilleteras.billeteras.find(
      (b) => b.wallet.id === wId
    );
    return found ? found.saldoActualUsd : 0;
  };

  const todayIso = obtenerFechaLocalIso();

  // Estado del formulario para registrar un nuevo préstamo que yo hice
  const [personName, setPersonName] = useState('');
  const [description, setDescription] = useState('');
  const [sourceWalletId, setSourceWalletId] = useState<string>(
    activeWallets[0]?.id || 'wallet_zelle'
  );
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [amountStr, setAmountStr] = useState('');
  const [rateStr, setRateStr] = useState(
    effectiveRate ? String(effectiveRate) : ''
  );
  const [loanDate, setLoanDate] = useState(todayIso);
  const [dueDate, setDueDate] = useState('');
  const [initialStatus, setInitialStatus] = useState<'pending' | 'paid'>(
    'pending'
  );
  const [deductFromWalletNow, setDeductFromWalletNow] = useState(true);
  const [notes, setNotes] = useState('');

  // Filtros de visualización
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>(
    'all'
  );
  const [walletFilter, setWalletFilter] = useState<string>('all');

  // Modal para registrar cómo y cuándo me pagan un préstamo
  const [payingLoan, setPayingLoan] = useState<Debt | null>(null);
  const [payCurrency, setPayCurrency] = useState<CurrencyCode>('USD');
  const [payAmountStr, setPayAmountStr] = useState('');
  const [payRateStr, setPayRateStr] = useState(
    effectiveRate ? String(effectiveRate) : ''
  );
  const [payDate, setPayDate] = useState(todayIso);
  const [payTargetWalletId, setPayTargetWalletId] = useState<string>(
    activeWallets[0]?.id || 'wallet_zelle'
  );
  const [payMethod, setPayMethod] = useState<string>('Zelle');
  const [payNotes, setPayNotes] = useState<string>('');
  const [recordAsIncomeInWallet, setRecordAsIncomeInWallet] =
    useState<boolean>(true);

  useEffect(() => {
    if (!rateStr && effectiveRate) {
      setRateStr(String(effectiveRate));
    }
    if (!payRateStr && effectiveRate) {
      setPayRateStr(String(effectiveRate));
    }
  }, [effectiveRate, rateStr, payRateStr]);

  const resumenPrestamos = useMemo(
    () => calcularResumenPrestamos(appData.debts),
    [appData.debts]
  );

  const getWalletById = (id?: string) =>
    allWallets.find((w) => w.id === id);

  const handleCreateLoan = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountStr.replace(',', '.'));
    const parsedRate = Number(rateStr.replace(',', '.')) || effectiveRate || 0;
    const rate = currency === 'VES' ? parsedRate : null;

    if (
      !personName.trim() ||
      !description.trim() ||
      !Number.isFinite(amt) ||
      amt <= 0
    ) {
      showToast(
        'Indica a quién le prestaste, el concepto y un monto mayor que cero.',
        'error'
      );
      return;
    }

    if (currency === 'VES' && (!rate || rate <= 0)) {
      showToast(
        'Indica una tasa de cambio válida para el préstamo en bolívares.',
        'error'
      );
      return;
    }

    const totalUsd =
      currency === 'USD' ? amt : calcularEquivalenteUsd(amt, 'VES', rate);

    const selectedWallet = getWalletById(sourceWalletId);
    const shouldCreateDisbursementTxn =
      deductFromWalletNow && initialStatus === 'pending';
    const initialTxnId = shouldCreateDisbursementTxn
      ? `txn_loan_out_${Date.now()}`
      : null;

    const initialPayments: DebtPayment[] =
      initialStatus === 'paid'
        ? [
            {
              id: `pay_init_${Date.now()}`,
              date: loanDate || todayIso,
              amount: amt,
              currency,
              exchangeRate: rate,
              amountUsd: totalUsd,
              walletId: sourceWalletId,
              paymentMethod: selectedWallet?.name || 'Pago directo',
              linkedTransactionId: null,
              notes: 'Registrado inicialmente como préstamo ya cobrado',
            },
          ]
        : [];

    const newLoan: Debt = {
      id: `loan_${Date.now()}`,
      kind: 'receivable',
      creditor: personName.trim(),
      description: description.trim(),
      totalAmount: amt,
      currency,
      exchangeRate: rate,
      totalAmountUsd: totalUsd,
      loanDate: loanDate || todayIso,
      dueDate: dueDate || null,
      walletId: sourceWalletId,
      initialTransactionId: initialTxnId,
      payments: initialPayments,
      notes: notes.trim(),
      status: initialStatus,
    };

    setAppData((prev) => {
      let nextTransactions = prev.transactions;
      if (shouldCreateDisbursementTxn && initialTxnId) {
        const disbursementTxn: Transaction = {
          id: initialTxnId,
          date: loanDate || todayIso,
          type: 'expense',
          status: 'completed',
          walletId: sourceWalletId,
          description: `Préstamo entregado a ${personName.trim()}: ${description.trim()}`,
          categoryId: 'cat_exp_other',
          amount: amt,
          currency,
          exchangeRate: rate,
          amountUsd: totalUsd,
          exchangeRateSource:
            currency === 'USD'
              ? 'none'
              : officialRate && Math.abs((rate || 0) - officialRate) < 0.01
                ? 'bcv'
                : 'manual',
          paymentMethod: selectedWallet?.name || 'Billetera',
          expenseType: 'variable',
          notes: `Dinero sacado de ${selectedWallet?.name || 'billetera'} para préstamo a ${personName.trim()}`,
        };
        nextTransactions = [disbursementTxn, ...prev.transactions];
      }

      return {
        ...prev,
        debts: [newLoan, ...prev.debts],
        transactions: nextTransactions,
      };
    });

    setPersonName('');
    setDescription('');
    setAmountStr('');
    setDueDate('');
    setNotes('');
    setInitialStatus('pending');
    showToast(
      shouldCreateDisbursementTxn
        ? `Préstamo a ${personName.trim()} registrado y descontado de ${selectedWallet?.name || 'tu billetera'}.`
        : `Préstamo a ${personName.trim()} guardado correctamente.`,
      'success'
    );
  };

  const openPaymentModal = (loan: Debt) => {
    const st = calcularEstadoDeuda(loan);
    setPayingLoan(loan);
    setPayCurrency('USD');
    setPayAmountStr(st.pendienteUsd > 0 ? String(st.pendienteUsd) : '');
    setPayRateStr(
      effectiveRate
        ? String(effectiveRate)
        : loan.exchangeRate
          ? String(loan.exchangeRate)
          : ''
    );
    setPayDate(obtenerFechaLocalIso());
    const defaultWallet =
      loan.walletId || activeWallets[0]?.id || 'wallet_zelle';
    setPayTargetWalletId(defaultWallet);
    const wObj = getWalletById(defaultWallet);
    setPayMethod(wObj?.name || 'Zelle');
    setPayNotes('');
    setRecordAsIncomeInWallet(true);
  };

  const handleRegisterPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingLoan) return;

    const rawAmt = Number(payAmountStr.replace(',', '.'));
    const parsedRate =
      Number(payRateStr.replace(',', '.')) || effectiveRate || 0;
    const rate = payCurrency === 'VES' ? parsedRate : null;

    if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
      showToast('Ingresa un monto de pago mayor que cero.', 'error');
      return;
    }

    if (payCurrency === 'VES' && (!rate || rate <= 0)) {
      showToast(
        'Indica una tasa de cambio válida para calcular el equivalente en USD.',
        'error'
      );
      return;
    }

    const amtUsd =
      payCurrency === 'USD'
        ? rawAmt
        : calcularEquivalenteUsd(rawAmt, 'VES', rate);

    const paymentDate = payDate || obtenerFechaLocalIso();
    const linkedTxnId = recordAsIncomeInWallet
      ? `txn_loan_in_${Date.now()}`
      : null;
    const targetWallet = getWalletById(payTargetWalletId);

    const payment: DebtPayment = {
      id: `pay_${Date.now()}`,
      date: paymentDate,
      amount: rawAmt,
      currency: payCurrency,
      exchangeRate: rate,
      amountUsd: amtUsd,
      walletId: payTargetWalletId,
      paymentMethod: payMethod.trim() || targetWallet?.name || 'Abono',
      linkedTransactionId: linkedTxnId,
      notes:
        payNotes.trim() ||
        `Pago recibido de ${payingLoan.creditor} (${payMethod.trim() || targetWallet?.name || 'Directo'})`,
    };

    setAppData((prev) => {
      const nextDebts = prev.debts.map((d) => {
        if (d.id !== payingLoan.id) return d;
        const nextPayments = [...d.payments, payment];
        const totalPaid = nextPayments.reduce((a, b) => a + b.amountUsd, 0);
        return {
          ...d,
          payments: nextPayments,
          status:
            totalPaid >= d.totalAmountUsd - 0.005
              ? ('paid' as const)
              : ('pending' as const),
        };
      });

      let nextTxns = prev.transactions;
      if (recordAsIncomeInWallet && linkedTxnId) {
        const repaymentTxn: Transaction = {
          id: linkedTxnId,
          date: paymentDate,
          type: 'income',
          status: 'completed',
          walletId: payTargetWalletId,
          description: `Cobro de préstamo (${payingLoan.creditor}): ${payingLoan.description}`,
          categoryId: 'cat_inc_other',
          amount: rawAmt,
          currency: payCurrency,
          exchangeRate: rate,
          amountUsd: amtUsd,
          exchangeRateSource:
            payCurrency === 'USD'
              ? 'none'
              : officialRate && Math.abs((rate || 0) - officialRate) < 0.01
                ? 'bcv'
                : 'manual',
          source: payingLoan.creditor,
          paymentMethod: payMethod.trim() || targetWallet?.name || 'Billetera',
          notes:
            payNotes.trim() ||
            `Pago de préstamo recibido de ${payingLoan.creditor} en ${targetWallet?.name || 'billetera'}`,
        };
        nextTxns = [repaymentTxn, ...prev.transactions];
      }

      return {
        ...prev,
        debts: nextDebts,
        transactions: nextTxns,
      };
    });

    setPayingLoan(null);
    setPayAmountStr('');
    showToast(
      recordAsIncomeInWallet
        ? `Pago de ${payingLoan.creditor} registrado y sumado al saldo de ${targetWallet?.name || 'tu billetera'}.`
        : 'Pago registrado en el historial del préstamo.',
      'success'
    );
  };

  const handleDeletePayment = (loan: Debt, payment: DebtPayment) => {
    setAppData((prev) => {
      const nextDebts = prev.debts.map((d) => {
        if (d.id !== loan.id) return d;
        const nextPayments = d.payments.filter((p) => p.id !== payment.id);
        const totalPaid = nextPayments.reduce((a, b) => a + b.amountUsd, 0);
        return {
          ...d,
          payments: nextPayments,
          status:
            totalPaid >= d.totalAmountUsd - 0.005
              ? ('paid' as const)
              : ('pending' as const),
        };
      });

      const nextTxns = payment.linkedTransactionId
        ? prev.transactions.filter((t) => t.id !== payment.linkedTransactionId)
        : prev.transactions;

      return {
        ...prev,
        debts: nextDebts,
        transactions: nextTxns,
      };
    });
    showToast(
      payment.linkedTransactionId
        ? 'Abono eliminado y movimiento revertido de la billetera.'
        : 'Abono eliminado del préstamo.',
      'info'
    );
  };

  const handleToggleLoanStatus = (loan: Debt) => {
    const st = calcularEstadoDeuda(loan);
    const isCurrentlyPaid = loan.status === 'paid' || st.pendienteUsd <= 0.005;

    if (!isCurrentlyPaid) {
      // Abrir el modal de cobro con el monto restante para que elija cómo y a qué billetera le pagaron
      openPaymentModal(loan);
    } else {
      setAppData((prev) => ({
        ...prev,
        debts: prev.debts.map((d) =>
          d.id === loan.id ? { ...d, status: 'pending' } : d
        ),
      }));
      showToast('Préstamo marcado nuevamente como Pendiente.', 'info');
    }
  };

  const filteredLoans = useMemo(() => {
    return appData.debts.filter((d) => {
      const st = calcularEstadoDeuda(d);
      const isPaid = d.status === 'paid' || st.pendienteUsd <= 0.005;
      if (statusFilter === 'pending' && isPaid) return false;
      if (statusFilter === 'paid' && !isPaid) return false;
      if (walletFilter !== 'all' && d.walletId !== walletFilter) return false;
      return true;
    });
  }, [appData.debts, statusFilter, walletFilter]);

  return (
    <div className="space-y-8">
      {/* Cabecera explicativa enfocada en dinero que YO presté */}
      <div className="bg-[var(--surface-subtle)] p-6 rounded-2xl border border-[var(--border-hairline)]">
        <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
          Préstamos otorgados (Dinero que presté)
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Administra a quién le prestaste dinero, de qué billetera (wallet) salió el monto, cuándo se lo prestaste y el registro detallado de cómo y cuándo te lo van pagando.
        </p>
      </div>

      {/* KPIs de Resumen de Préstamos Otorgados */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Pendiente por cobrar (Me deben)
            </span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-[var(--pink-light)] text-[var(--pink-primary)]">
              {resumenPrestamos.porCobrarActivosCount} pendiente(s)
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--pink-primary)]">
            {displayMonto(
              resumenPrestamos.porCobrarPendienteUsd,
              'USD',
              locale
            )}
          </div>
          {effectiveRate && effectiveRate > 0 && (
            <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
              ≈{' '}
              {displayMonto(
                resumenPrestamos.porCobrarPendienteUsd * effectiveRate,
                'VES',
                locale
              )}
            </div>
          )}
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Total cobrado / recuperado
            </span>
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-[var(--income-bg)] text-[var(--income-color)]">
              {resumenPrestamos.porCobrarPagadosCount} pagado(s)
            </span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--income-color)]">
            {displayMonto(
              resumenPrestamos.porCobrarCobradoUsd,
              'USD',
              locale
            )}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Dinero que ya regresó a tus billeteras
          </div>
        </div>

        <div className="bg-[var(--surface)] p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Total prestado acumulado
            </span>
            {resumenPrestamos.vencidosCount > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-[var(--expense-bg)] text-[var(--expense-color)]">
                {resumenPrestamos.vencidosCount} vencido(s)
              </span>
            )}
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {displayMonto(resumenPrestamos.porCobrarTotalUsd, 'USD', locale)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Suma histórica de los préstamos registrados
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Formulario: Registrar nuevo préstamo que hice */}
        <form
          onSubmit={handleCreateLoan}
          className="lg:col-span-5 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-4 h-fit"
        >
          <div>
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Registrar nuevo préstamo
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Anota a quién le prestaste dinero y de cuál billetera salió.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              ¿A quién le prestaste dinero? (Persona) *
            </label>
            <input
              type="text"
              value={personName}
              onChange={(e) => setPersonName(e.target.value)}
              placeholder="Ej. Carlos Pérez, Mariana Gómez, Hermano..."
              required
              className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Motivo o concepto del préstamo *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Préstamo para repuesto, Emergencia, Compra..."
              required
              className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              ¿De qué billetera (wallet) sacaste el dinero? *
            </label>
            <select
              value={sourceWalletId}
              onChange={(e) => setSourceWalletId(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
            >
              {activeWallets.map((w) => {
                const balUsd = getWalletBalanceUsd(w.id);
                return (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.currency}) · Disp:{' '}
                    {formatearMonto(balUsd, 'USD', locale)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Moneda prestada
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              >
                <option value="USD">USD ($)</option>
                <option value="VES">VES (Bs)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Monto prestado *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0.00"
                required
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
          </div>

          {currency === 'VES' && (
            <UsdToVesHelper
              officialRate={officialRate}
              defaultManualRate={appData.settings.defaultExchangeRate}
              currentRate={Number(rateStr.replace(',', '.')) || effectiveRate}
              locale={locale}
              compact
              onApplyVesAmount={(vesStr, usedRate) => {
                setAmountStr(vesStr);
                setRateStr(String(usedRate));
              }}
            />
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-[var(--text-primary)]">
                {currency === 'VES'
                  ? 'Tasa de cambio (Bs/USD) *'
                  : 'Tasa de referencia (Bs/USD)'}
              </label>
              {officialRate && (
                <button
                  type="button"
                  onClick={() => setRateStr(String(officialRate))}
                  className="text-[10px] font-medium text-[var(--pink-primary)] hover:underline"
                >
                  Usar BCV ({formatearTasa(officialRate, locale)})
                </button>
              )}
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={rateStr}
              onChange={(e) => setRateStr(e.target.value)}
              placeholder="Ej. 881.88"
              className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
            />
            {Number(amountStr.replace(',', '.')) > 0 &&
              Number(rateStr.replace(',', '.')) > 0 && (
                <div className="mt-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-[var(--text-secondary)] flex items-center justify-between">
                  <span>
                    {currency === 'VES'
                      ? 'Equivalente prestado en USD:'
                      : 'Equivalente prestado en Bs:'}
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    {currency === 'VES'
                      ? formatearMonto(
                          Number(amountStr.replace(',', '.')) /
                            Number(rateStr.replace(',', '.')),
                          'USD',
                          locale
                        )
                      : formatearMonto(
                          Number(amountStr.replace(',', '.')) *
                            Number(rateStr.replace(',', '.')),
                          'VES',
                          locale
                        )}
                  </strong>
                </div>
              )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                ¿Cuándo lo prestaste?
              </label>
              <input
                type="date"
                value={loanDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setLoanDate(nextDate);
                  const lookup = obtenerTasaPorFecha(
                    nextDate,
                    appData.rateHistory,
                    effectiveRate,
                    appData.transactions
                  );
                  if (lookup.rate && lookup.rate > 0) {
                    setRateStr(String(Number(lookup.rate.toFixed(2))));
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Fecha acordada de pago
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Estado del préstamo
              </label>
              <select
                value={initialStatus}
                onChange={(e) =>
                  setInitialStatus(e.target.value as 'pending' | 'paid')
                }
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              >
                <option value="pending">Pendiente por cobrar</option>
                <option value="paid">Ya pagado / cobrado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Nota adicional
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Paga en 2 partes..."
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
          </div>

          {initialStatus === 'pending' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={deductFromWalletNow}
                onChange={(e) => setDeductFromWalletNow(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[var(--text-primary)] block">
                  Descontar de la billetera seleccionada ({getWalletById(sourceWalletId)?.name})
                </strong>
                Registra automáticamente la salida del dinero en esa billetera para que tu saldo disponible sea exacto.
              </span>
            </label>
          )}

          <button
            type="submit"
            className="w-full py-2.5 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors"
          >
            Guardar préstamo otorgado
          </button>
        </form>

        {/* Listado y administración de préstamos otorgados */}
        <div className="lg:col-span-7 space-y-4">
          {/* Barra de filtros */}
          <div className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${appData.debts.length})` },
                  {
                    id: 'pending',
                    label: `Pendientes (${resumenPrestamos.porCobrarActivosCount})`,
                  },
                  {
                    id: 'paid',
                    label: `Pagados (${resumenPrestamos.porCobrarPagadosCount})`,
                  },
                ] as const
              ).map((stTab) => (
                <button
                  key={stTab.id}
                  type="button"
                  onClick={() => setStatusFilter(stTab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-xl transition-colors ${
                    statusFilter === stTab.id
                      ? 'bg-[var(--pink-primary)] text-white'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {stTab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--text-secondary)]">
                Billetera origen:
              </span>
              <select
                value={walletFilter}
                onChange={(e) => setWalletFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              >
                <option value="all">Todas las billeteras</option>
                {allWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredLoans.length === 0 ? (
            <div className="bg-[var(--surface)] p-10 rounded-2xl border border-[var(--border-hairline)] text-center space-y-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No hay préstamos en esta vista
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Usa el formulario de la izquierda cuando prestes dinero a alguien para llevar el control de qué billetera salió y cómo te lo van pagando.
              </p>
            </div>
          ) : (
            filteredLoans.map((loan) => {
              const st = calcularEstadoDeuda(loan);
              const isPaid =
                loan.status === 'paid' || st.pendienteUsd <= 0.005;
              const isOverdue =
                !isPaid && Boolean(loan.dueDate && loan.dueDate < todayIso);
              const sourceWallet = getWalletById(loan.walletId);
              const progressPct = isPaid ? 100 : st.porcentajePagado;

              return (
                <div
                  key={loan.id}
                  className={`bg-[var(--surface)] p-5 rounded-2xl border space-y-4 transition-colors ${
                    isOverdue
                      ? 'border-[var(--expense-border)]'
                      : 'border-[var(--border-hairline)]'
                  }`}
                >
                  {/* Encabezado: Persona a quien le presté, billetera de donde salió y estado */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--pink-light)] text-[var(--pink-primary)]">
                          Deudor: {loan.creditor}
                        </span>

                        <button
                          type="button"
                          onClick={() => handleToggleLoanStatus(loan)}
                          title="Haz clic para registrar el pago o cambiar estado"
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-semibold transition-opacity hover:opacity-85 ${
                            isPaid
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                              : isOverdue
                                ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                                : 'bg-[var(--lavender-soft)] text-[var(--lavender-text)]'
                          }`}
                        >
                          {isPaid ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Pagado / Cobrado</span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3 h-3" />
                              <span>
                                {isOverdue
                                  ? 'Pendiente · Vencido'
                                  : 'Pendiente por cobrar'}
                              </span>
                            </>
                          )}
                        </button>
                      </div>

                      <h4 className="text-base font-semibold text-[var(--text-primary)]">
                        {loan.description}
                      </h4>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
                        {sourceWallet && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)] bg-[var(--surface-subtle)] px-2.5 py-0.5 rounded-lg border border-[var(--border-hairline)]">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: sourceWallet.color }}
                            />
                            <span>Salió de: {sourceWallet.name}</span>
                          </span>
                        )}
                        {loan.loanDate && (
                          <span>Prestado el: {loan.loanDate}</span>
                        )}
                        {loan.dueDate && (
                          <span
                            className={
                              isOverdue
                                ? 'text-[var(--expense-color)] font-semibold'
                                : ''
                            }
                          >
                            Fecha de pago: {loan.dueDate}
                          </span>
                        )}
                      </div>

                      {loan.notes && (
                        <p className="text-[11px] text-[var(--text-secondary)] italic">
                          Nota: {loan.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDialog({
                          title: 'Eliminar préstamo',
                          message: `¿Deseas eliminar el préstamo a "${loan.creditor}" (${loan.description})?`,
                          confirmLabel: 'Eliminar',
                          danger: true,
                          onConfirm: () => {
                            setAppData((prev) => ({
                              ...prev,
                              debts: prev.debts.filter((d) => d.id !== loan.id),
                            }));
                            setConfirmDialog(null);
                            showToast('Préstamo eliminado.', 'info');
                          },
                        })
                      }
                      className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)] self-end sm:self-start"
                      title="Eliminar préstamo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Barra de progreso de recuperación del préstamo */}
                  <div className="space-y-1.5">
                    <div className="w-full h-2.5 bg-[var(--surface-subtle)] rounded-full overflow-hidden border border-[var(--border-hairline)]">
                      <div
                        style={{ width: `${Math.min(100, progressPct)}%` }}
                        className="h-full bg-[var(--income-color)] rounded-full transition-all"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs font-mono-tabular">
                      <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Monto prestado
                        </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {displayMonto(loan.totalAmountUsd, 'USD', locale)}
                        </span>
                        {loan.currency === 'VES' && (
                          <span className="text-[10px] text-[var(--text-secondary)] block">
                            ({displayMonto(loan.totalAmount, 'VES', locale)})
                          </span>
                        )}
                      </div>

                      <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Me ha pagado ({formatearPorcentaje(progressPct, 0, locale)})
                        </span>
                        <span className="font-semibold text-[var(--income-color)]">
                          {displayMonto(
                            isPaid ? loan.totalAmountUsd : st.pagadoUsd,
                            'USD',
                            locale
                          )}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                        <span className="text-[10px] text-[var(--text-secondary)] block">
                          Falta por cobrar
                        </span>
                        <span
                          className={`font-semibold ${
                            isPaid
                              ? 'text-[var(--text-secondary)]'
                              : 'text-[var(--pink-primary)]'
                          }`}
                        >
                          {displayMonto(
                            isPaid ? 0 : st.pendienteUsd,
                            'USD',
                            locale
                          )}
                        </span>
                        {!isPaid &&
                          effectiveRate &&
                          effectiveRate > 0 &&
                          st.pendienteUsd > 0 && (
                            <span className="text-[10px] text-[var(--text-secondary)] block">
                              ≈{' '}
                              {displayMonto(
                                st.pendienteUsd * effectiveRate,
                                'VES',
                                locale
                              )}
                            </span>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Historial detallado: Cómo y cuándo me lo han ido pagando */}
                  <div className="pt-2 border-t border-[var(--border-divider)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Historial de pagos recibidos ({loan.payments.length})
                      </span>
                      {!isPaid && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openPaymentModal(loan)}
                            className="px-3.5 py-1.5 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors"
                          >
                            + Registrar pago / abono
                          </button>
                        </div>
                      )}
                    </div>

                    {loan.payments.length === 0 ? (
                      <div className="text-[11px] text-[var(--text-secondary)] bg-[var(--surface-subtle)]/60 px-3 py-2 rounded-xl border border-[var(--border-hairline)]">
                        Todavía no se han registrado pagos de {loan.creditor}.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {loan.payments.map((pay) => {
                          const payWallet = getWalletById(pay.walletId);
                          return (
                            <div
                              key={pay.id}
                              className="px-3 py-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                  📅 {pay.date}
                                </span>
                                {pay.paymentMethod && (
                                  <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] font-medium">
                                    Vía: {pay.paymentMethod}
                                  </span>
                                )}
                                {payWallet && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full"
                                      style={{
                                        backgroundColor: payWallet.color,
                                      }}
                                    />
                                    <span>Entró a: {payWallet.name}</span>
                                  </span>
                                )}
                                {pay.notes && (
                                  <span className="text-[var(--text-secondary)]">
                                    · {pay.notes}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <div className="text-right font-mono-tabular">
                                  <span className="font-semibold text-[var(--income-color)]">
                                    +{displayMonto(pay.amountUsd, 'USD', locale)}
                                  </span>
                                  {pay.currency === 'VES' && (
                                    <span className="text-[10px] text-[var(--text-secondary)] ml-1">
                                      ({displayMonto(pay.amount, 'VES', locale)})
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePayment(loan, pay)}
                                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                                  title="Eliminar este pago"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal: Registrar cómo, cuándo y a qué wallet me pagaron */}
      {payingLoan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setPayingLoan(null)}
        >
          <form
            onSubmit={handleRegisterPayment}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--income-bg)] text-[var(--income-color)]">
                  Pago recibido de {payingLoan.creditor}
                </span>
                <h3 className="text-lg font-semibold text-[var(--text-primary)] mt-1">
                  {payingLoan.description}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Saldo pendiente:{' '}
                  <strong className="font-mono-tabular text-[var(--pink-primary)]">
                    {formatearMonto(
                      calcularEstadoDeuda(payingLoan).pendienteUsd,
                      'USD',
                      locale
                    )}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  ¿En qué moneda te pagó?
                </label>
                <select
                  value={payCurrency}
                  onChange={(e) => {
                    const nextCurr = e.target.value as CurrencyCode;
                    setPayCurrency(nextCurr);
                    const pendUsd = calcularEstadoDeuda(payingLoan).pendienteUsd;
                    const r =
                      Number(payRateStr.replace(',', '.')) ||
                      effectiveRate ||
                      0;
                    if (nextCurr === 'VES' && r > 0) {
                      setPayAmountStr((pendUsd * r).toFixed(2));
                    } else if (nextCurr === 'USD') {
                      setPayAmountStr(String(pendUsd));
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                >
                  <option value="USD">Dólares (USD $)</option>
                  <option value="VES">Bolívares (VES Bs)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  Monto recibido ({payCurrency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payAmountStr}
                  onChange={(e) => setPayAmountStr(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
              </div>
            </div>

            {payCurrency === 'VES' && (
              <UsdToVesHelper
                officialRate={officialRate}
                defaultManualRate={appData.settings.defaultExchangeRate}
                currentRate={Number(payRateStr.replace(',', '.')) || effectiveRate}
                locale={locale}
                compact
                onApplyVesAmount={(vesStr, usedRate) => {
                  setPayAmountStr(vesStr);
                  setPayRateStr(String(usedRate));
                }}
              />
            )}

            {payCurrency === 'VES' && (
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  Tasa de cambio aplicada (Bs por 1 $) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={payRateStr}
                  onChange={(e) => setPayRateStr(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
                {Number(payAmountStr.replace(',', '.')) > 0 &&
                  Number(payRateStr.replace(',', '.')) > 0 && (
                    <div className="mt-1 text-xs font-mono-tabular text-[var(--text-secondary)] flex justify-between">
                      <span>Equivalente que abona en USD:</span>
                      <strong className="text-[var(--income-color)]">
                        {formatearMonto(
                          Number(payAmountStr.replace(',', '.')) /
                            Number(payRateStr.replace(',', '.')),
                          'USD',
                          locale
                        )}
                      </strong>
                    </div>
                  )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  ¿Cuándo te pagó? *
                </label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setPayDate(nextDate);
                    const lookup = obtenerTasaPorFecha(
                      nextDate,
                      appData.rateHistory,
                      effectiveRate,
                      appData.transactions
                    );
                    if (lookup.rate && lookup.rate > 0) {
                      const rounded = Number(lookup.rate.toFixed(2));
                      setPayRateStr(String(rounded));
                      if (payCurrency === 'VES' && payingLoan) {
                        const pendUsd = calcularEstadoDeuda(payingLoan).pendienteUsd;
                        if (pendUsd > 0) {
                          setPayAmountStr((pendUsd * rounded).toFixed(2));
                        }
                      }
                    }
                  }}
                  required
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                  ¿Cómo te pagó? (Método) *
                </label>
                <input
                  type="text"
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  placeholder="Ej. Pago Móvil, Zelle, Efectivo..."
                  required
                  className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                ¿A qué billetera (wallet) entró el dinero? *
              </label>
              <select
                value={payTargetWalletId}
                onChange={(e) => {
                  setPayTargetWalletId(e.target.value);
                  const w = getWalletById(e.target.value);
                  if (w) setPayMethod(w.name);
                }}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              >
                {activeWallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Nota del pago (opcional)
              </label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Ej. Pagó la mitad acordada, Referencia #1234..."
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={recordAsIncomeInWallet}
                onChange={(e) => setRecordAsIncomeInWallet(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                <strong className="text-[var(--text-primary)] block">
                  Sumar este dinero al saldo de la billetera ({getWalletById(payTargetWalletId)?.name})
                </strong>
                Crea automáticamente un movimiento de Ingreso Completado en esa billetera para reflejar el dinero que te devolvieron.
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                className="px-4 py-2 text-xs text-[var(--text-secondary)] border border-[var(--border-input)] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl"
              >
                Confirmar pago recibido
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 9. MÓDULO DE CATEGORÍAS EDITABLES (Con límite mensual y protección)
 * ============================================================================ */
const CategoriesModuleView: React.FC<{
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  showToast: (t: string, k?: 'success' | 'error' | 'info') => void;
  locale: 'es-VE' | 'en-US';
  onRegisterItemizedPurchase: (categoryId?: string) => void;
  onEditTransaction: (txn: Transaction) => void;
}> = ({
  appData,
  setAppData,
  showToast,
  locale,
  onRegisterItemizedPurchase,
  onEditTransaction,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [selectedType, setSelectedType] = useState<CategoryType>('expense');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#C86D85');
  const [newMonthlyLimitStr, setNewMonthlyLimitStr] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);

  const [reassignTargetCat, setReassignTargetCat] = useState<Category | null>(
    null
  );
  const [replacementCatId, setReplacementCatId] = useState<string>('');

  const palette = [
    '#C86D85',
    '#1E40AF',
    '#059669',
    '#8A79A6',
    '#B76E79',
    '#D45B72',
    '#0284C7',
    '#C98A3B',
  ];

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const parsedLimit =
      selectedType === 'expense' && newMonthlyLimitStr.trim()
        ? Number(newMonthlyLimitStr.replace(',', '.'))
        : 0;
    const validLimit =
      Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 0;

    if (editingCat) {
      setAppData((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === editingCat.id
            ? {
                ...c,
                name: newName.trim(),
                color: newColor,
                monthlyLimitUsd:
                  c.type === 'expense' ? validLimit : c.monthlyLimitUsd,
              }
            : c
        ),
      }));
      setEditingCat(null);
      setNewName('');
      setNewMonthlyLimitStr('');
      showToast('Categoría actualizada.', 'success');
    } else {
      const created: Category = {
        id: `cat_${selectedType}_${Date.now()}`,
        name: newName.trim(),
        type: selectedType,
        color: newColor,
        icon: 'Tag',
        active: true,
        monthlyLimitUsd: selectedType === 'expense' ? validLimit : undefined,
      };
      setAppData((prev) => ({
        ...prev,
        categories: [...prev.categories, created],
      }));
      setNewName('');
      setNewMonthlyLimitStr('');
      showToast('Categoría creada correctamente.', 'success');
    }
  };

  const countRecordsForCategory = (catId: string): number => {
    const txnCount = appData.transactions.filter(
      (t) => t.categoryId === catId
    ).length;
    const savCount = appData.savings.filter((s) => s.categoryId === catId).length;
    return txnCount + savCount;
  };

  const handleAttemptDeleteCategory = (cat: Category) => {
    const count = countRecordsForCategory(cat.id);
    const sameTypeCats = appData.categories.filter(
      (c) => c.type === cat.type && c.id !== cat.id && c.active
    );

    if (sameTypeCats.length === 0) {
      showToast(
        'Debes mantener al menos una categoría activa de este tipo.',
        'error'
      );
      return;
    }

    if (count > 0) {
      setReassignTargetCat(cat);
      setReplacementCatId(sameTypeCats[0].id);
    } else {
      setAppData((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== cat.id),
      }));
      showToast(`Categoría "${cat.name}" eliminada.`, 'info');
    }
  };

  const handleConfirmReassignAndDelete = () => {
    if (!reassignTargetCat || !replacementCatId) return;
    const oldId = reassignTargetCat.id;

    setAppData((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) =>
        t.categoryId === oldId ? { ...t, categoryId: replacementCatId } : t
      ),
      savings: prev.savings.map((s) =>
        s.categoryId === oldId ? { ...s, categoryId: replacementCatId } : s
      ),
      categories: prev.categories.filter((c) => c.id !== oldId),
    }));

    setReassignTargetCat(null);
    showToast(
      'Movimientos reasignados y categoría eliminada manteniendo la integridad histórica.',
      'success'
    );
  };

  const visibleCategories = appData.categories.filter(
    (c) => c.type === selectedType
  );

  return (
    <div className="space-y-6">
      <div className="bg-[var(--surface-subtle)] p-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
            Administración de categorías y compras detalladas
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Personaliza tus categorías, define límites mensuales en USD y registra o consulta compras con desglose de productos (tipo Farmatodo) por categoría.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRegisterItemizedPurchase(undefined)}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-[var(--pink-primary)] to-[var(--lavender-accent)] hover:opacity-95 rounded-xl transition-opacity inline-flex items-center gap-2 shadow-xs shrink-0 self-start sm:self-auto"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>🛍️ Registrar Compra con Desglose (Ej. Farmatodo)</span>
        </button>
      </div>

      {/* Selector de Tipo de Categoría */}
      <div className="flex items-center gap-2">
        {(
          [
            { id: 'expense', label: 'Categorías de Gastos' },
            { id: 'income', label: 'Categorías de Ingresos' },
            { id: 'savings', label: 'Categorías de Ahorros' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSelectedType(tab.id);
              setEditingCat(null);
              setNewName('');
              setNewMonthlyLimitStr('');
            }}
            className={`px-4 py-2 text-xs font-medium rounded-xl transition-colors ${
              selectedType === tab.id
                ? 'bg-[var(--pink-primary)] text-white'
                : 'bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSaveCategory}
          className="lg:col-span-4 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-4 h-fit"
        >
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            {editingCat ? 'Editar categoría' : 'Nueva categoría'}
          </h3>
          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
              Nombre de la categoría *
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej. Deporte, Tecnología, Mascotas..."
              required
              className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
            />
          </div>

          {selectedType === 'expense' && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Límite de presupuesto mensual (USD, opcional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={newMonthlyLimitStr}
                onChange={(e) => setNewMonthlyLimitStr(e.target.value)}
                placeholder="Ej. 150.00"
                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
              Color complementario
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {palette.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-6 h-6 rounded-full ${
                    newColor === hex
                      ? 'ring-2 ring-offset-2 ring-[var(--text-primary)] scale-110'
                      : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            {editingCat && (
              <button
                type="button"
                onClick={() => {
                  setEditingCat(null);
                  setNewName('');
                  setNewMonthlyLimitStr('');
                }}
                className="px-3 py-2 text-xs text-[var(--text-secondary)] border border-[var(--border-input)] rounded-xl"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              className="flex-1 py-2 text-xs font-medium text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl"
            >
              {editingCat ? 'Guardar cambios' : 'Crear categoría'}
            </button>
          </div>
        </form>

        <div className="lg:col-span-8 bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="divide-y divide-[var(--border-divider)]">
            {visibleCategories.map((cat) => {
              const usedCount = countRecordsForCategory(cat.id);
              const catTransactions = appData.transactions.filter(
                (t) => t.categoryId === cat.id
              );
              const itemizedCount = catTransactions.filter(
                (t) =>
                  (t.purchasedItems && t.purchasedItems.length > 0) ||
                  Boolean(t.storeName)
              ).length;
              const isExpanded = expandedCatId === cat.id;

              return (
                <div key={cat.id} className="transition-colors">
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--surface-subtle)]/50">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium ${
                              cat.active
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] line-through'
                            }`}
                          >
                            {cat.name}
                          </span>
                          {cat.type === 'expense' &&
                            cat.monthlyLimitUsd &&
                            cat.monthlyLimitUsd > 0 && (
                              <span className="px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-mono-tabular text-[var(--pink-primary)] font-semibold">
                                Límite: ${cat.monthlyLimitUsd.toFixed(2)}/mes
                              </span>
                            )}
                          {itemizedCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] text-[10px] font-semibold">
                              🛍️ {itemizedCount} compra(s) con desglose
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-2 mt-0.5">
                          <span>
                            {cat.active ? 'Activa' : 'Desactivada'} · {usedCount}{' '}
                            registros asociados
                          </span>
                          {catTransactions.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCatId(isExpanded ? null : cat.id)
                              }
                              className="text-[var(--pink-primary)] font-semibold underline hover:opacity-80"
                            >
                              {isExpanded
                                ? 'Ocultar movimientos'
                                : 'Ver compras y desglose'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {cat.type === 'expense' && cat.active && (
                        <button
                          type="button"
                          onClick={() => onRegisterItemizedPurchase(cat.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-[var(--pink-primary)] bg-[var(--pink-light)] hover:opacity-90 border border-[var(--pink-primary)]/30 rounded-lg inline-flex items-center gap-1"
                          title="Registrar compra pagada de una vez detallando cada producto comprado en esta categoría"
                        >
                          <ShoppingBag className="w-3 h-3" />
                          <span>+ Compra con desglose</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setNewName(cat.name);
                          setNewColor(cat.color);
                          setNewMonthlyLimitStr(
                            cat.monthlyLimitUsd && cat.monthlyLimitUsd > 0
                              ? String(cat.monthlyLimitUsd)
                              : ''
                          );
                        }}
                        className="px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-lg"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAppData((prev) => ({
                            ...prev,
                            categories: prev.categories.map((c) =>
                              c.id === cat.id ? { ...c, active: !c.active } : c
                            ),
                          }))
                        }
                        className="px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] rounded-lg"
                      >
                        {cat.active ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAttemptDeleteCategory(cat)}
                        className="p-1.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                        title="Eliminar categoría"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Historial desplegable de movimientos y compras con desglose en esta categoría */}
                  {isExpanded && catTransactions.length > 0 && (
                    <div className="px-4 pb-4 pt-1 bg-[var(--surface-subtle)]/60 border-t border-[var(--border-hairline)] space-y-2">
                      <div className="text-[11px] font-semibold text-[var(--text-secondary)] flex items-center justify-between">
                        <span>
                          Últimos movimientos en «{cat.name}» (
                          {catTransactions.length})
                        </span>
                        {cat.type === 'expense' && (
                          <button
                            type="button"
                            onClick={() => onRegisterItemizedPurchase(cat.id)}
                            className="text-[var(--pink-primary)] underline font-semibold"
                          >
                            + Nueva compra tipo Farmatodo aquí
                          </button>
                        )}
                      </div>
                      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                        {catTransactions.slice(0, 15).map((txn) => (
                          <div
                            key={txn.id}
                            className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                                  {txn.date}
                                </span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {txn.description}
                                </span>
                                {txn.storeName && (
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] text-[10px] font-semibold">
                                    🛍️ {txn.storeName}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                                  {displayMonto(
                                    txn.amount,
                                    txn.currency,
                                    locale
                                  )}
                                </span>
                                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                                  (≈{' '}
                                  {displayMonto(txn.amountUsd, 'USD', locale)})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onEditTransaction(txn)}
                                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--pink-primary)]"
                                  title="Editar movimiento o su desglose de artículos"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {txn.purchasedItems &&
                              txn.purchasedItems.length > 0 && (
                                <div className="pt-1.5 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
                                    Compraste:
                                  </span>
                                  {txn.purchasedItems.map((it) => (
                                    <span
                                      key={it.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-primary)]"
                                    >
                                      <strong className="text-[var(--pink-primary)] font-mono-tabular">
                                        {it.quantity}x
                                      </strong>
                                      <span>{it.name}</span>
                                      {it.unitPrice != null &&
                                        it.unitPrice > 0 && (
                                          <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                                            (
                                            {displayMonto(
                                              it.unitPrice * it.quantity,
                                              txn.currency,
                                              locale
                                            )}
                                            )
                                          </span>
                                        )}
                                    </span>
                                  ))}
                                </div>
                              )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Modal de protección de integridad al eliminar categoría con registros */}
      {reassignTargetCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
              Protección de registros históricos
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              La categoría <strong>{reassignTargetCat.name}</strong> tiene{' '}
              <strong>{countRecordsForCategory(reassignTargetCat.id)}</strong>{' '}
              movimientos asociados. Para no dejar referencias rotas, puedes desactivarla o elegir a qué categoría reasignar sus movimientos antes de eliminarla:
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--text-primary)] mb-1">
                Reasignar movimientos a:
              </label>
              <select
                value={replacementCatId}
                onChange={(e) => setReplacementCatId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
              >
                {appData.categories
                  .filter(
                    (c) =>
                      c.type === reassignTargetCat.type &&
                      c.id !== reassignTargetCat.id
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReassignTargetCat(null)}
                className="px-3 py-2 text-xs text-[var(--text-secondary)] border border-[var(--border-input)] rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAppData((prev) => ({
                    ...prev,
                    categories: prev.categories.map((c) =>
                      c.id === reassignTargetCat.id
                        ? { ...c, active: false }
                        : c
                    ),
                  }));
                  setReassignTargetCat(null);
                  showToast(
                    'Categoría desactivada conservando sus movimientos.',
                    'info'
                  );
                }}
                className="px-3 py-2 text-xs text-[var(--lavender-text)] bg-[var(--lavender-soft)] rounded-xl"
              >
                Solo desactivar
              </button>
              <button
                type="button"
                onClick={handleConfirmReassignAndDelete}
                className="px-3 py-2 text-xs text-white bg-[var(--expense-color)] rounded-xl"
              >
                Reasignar y eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};




// ============================================================================
// SUB-COMPONENTE: SECCIÓN DE HERRAMIENTAS FINANCIERAS (TOOLS)
// Selector interactivo donde cada herramienta se abre bajo demanda al elegirla
// ============================================================================
interface ToolsModuleViewProps {
  appData: AppDataSchema;
  resumenBilleteras: {
    billeteras: ResumenBilleteraItem[];
    totalSaldoActualUsd: number;
    totalSaldoProyectadoUsd: number;
  };
  officialRate: number | null;
  locale: 'es-VE' | 'en-US';
  onOpenQuickCalculator: () => void;
  onNavigateToSection: (section: NavigationSection) => void;
  onRegisterExpense: (preset: PresetTransactionValues) => void;
  onSaveWalletFeePct?: (walletId: string, feePct: number) => void;
  onSaveHistoricalRate?: (
    isoDate: string,
    rate: number,
    source?: 'bcv' | 'manual'
  ) => void;
  onDeleteHistoricalRate?: (isoDate: string) => void;
  onEditPriceObservation: (
    observation: PriceObservation,
    updates: { name: string; unitPrice: number | null; storeName?: string }
  ) => void;
  onRenameTrackedProductGroup: (oldProductKey: string, newDisplayName: string) => void;
}

type ToolId =
  | 'price_tracker'
  | 'fee_calc'
  | 'net_transfer_calc'
  | 'rate_calendar'
  | 'implied_rate'
  | 'purchasing_power'
  | 'savings_proj';

const ToolsModuleView: React.FC<ToolsModuleViewProps> = ({
  appData,
  resumenBilleteras,
  officialRate,
  locale,
  onOpenQuickCalculator,
  onNavigateToSection,
  onRegisterExpense,
  onSaveWalletFeePct,
  onSaveHistoricalRate,
  onDeleteHistoricalRate,
  onEditPriceObservation,
  onRenameTrackedProductGroup,
}) => {
  // Ninguna herramienta abierta por defecto: el usuario selecciona cuál abrir
  const [selectedTool, setSelectedTool] = useState<ToolId | null>(null);

  const baseAnalysis = useMemo(
    () => calcularAnalisisPoderAdquisitivo(appData),
    [appData]
  );

  // Modo de saldo en Bs a evaluar: 'ves_wallets' | 'all_wallets' | 'custom'
  const [balanceMode, setBalanceMode] = useState<
    'ves_wallets' | 'all_wallets' | 'custom'
  >(() =>
    baseAnalysis.sumaBilleterasVesBs > 0 ? 'ves_wallets' : 'all_wallets'
  );
  const [customBsAmountStr, setCustomBsAmountStr] = useState<string>(() =>
    baseAnalysis.sumaBsEvaluada > 0
      ? baseAnalysis.sumaBsEvaluada.toFixed(2)
      : '50000'
  );

  // Modo de tasa de hace 30 días: 'monthly_avg' | 'select_month' | 'custom_rate'
  const [rate30dMode, setRate30dMode] = useState<
    'monthly_avg' | 'select_month' | 'custom_rate'
  >('monthly_avg');
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState<string>(
    () => baseAnalysis.mesAnteriorKey
  );
  const [customRate30dStr, setCustomRate30dStr] = useState<string>(() =>
    baseAnalysis.tasaPromedioHace30Dias.toFixed(2)
  );
  const [customCurrentRateStr, setCustomCurrentRateStr] = useState<string>('');

  // Mini simulador rápido de ahorro por meses dentro del hub de Tools
  const [quickSaveMonthlyAmount, setQuickSaveMonthlyAmount] =
    useState<string>('100');
  const [quickSaveMonths, setQuickSaveMonths] = useState<number>(6);

  // Calculadora de Tasa Aplicada / Implícita en un Pago ($ + Bs -> Tasa Bs/$)
  const [impliedUsdStr, setImpliedUsdStr] = useState<string>('200');
  const [impliedVesStr, setImpliedVesStr] = useState<string>(() => {
    const baseR = officialRate || appData.settings.defaultExchangeRate || 450;
    return (200 * baseR).toFixed(2);
  });

  // IDs de billeteras en Bs excluidas manualmente por el usuario dentro del Diagnóstico
  const [excludedVesWalletIds, setExcludedVesWalletIds] = useState<string[]>(
    []
  );

  // Filtrar solo billeteras personales (sin cuentas de amigos ni tarjeta de mamá) y excluir las desmarcadas
  const selectedVesWalletsSumBs = useMemo(() => {
    return baseAnalysis.billeterasVesDetalle
      .filter(
        (item) =>
          !item.wallet.isThirdPartyExpenseAccount &&
          !item.wallet.isPassThroughAccount &&
          !excludedVesWalletIds.includes(item.wallet.id)
      )
      .reduce((acc, item) => acc + item.saldoNominalVes, 0);
  }, [baseAnalysis.billeterasVesDetalle, excludedVesWalletIds]);

  const parseNumberInput = (raw: string): number => {
    const cleaned = raw.replace(/\s+/g, '').replace(',', '.');
    if (!cleaned) return NaN;
    return Number(cleaned);
  };

  const effectiveAnalysis: AnalisisPoderAdquisitivoResult = useMemo(() => {
    let customAmountBs: number | undefined = undefined;
    let scope: 'ves_wallets_only' | 'all_wallets' | undefined = undefined;

    if (balanceMode === 'ves_wallets') {
      scope = 'ves_wallets_only';
      customAmountBs = selectedVesWalletsSumBs;
    } else if (balanceMode === 'all_wallets') {
      scope = 'all_wallets';
      customAmountBs = baseAnalysis.sumaTodasBilleterasBs;
    } else if (balanceMode === 'custom') {
      const parsed = parseNumberInput(customBsAmountStr);
      customAmountBs = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }

    let customPrevMonthRate: number | undefined = undefined;
    if (rate30dMode === 'select_month') {
      const foundMonth = baseAnalysis.tasasPromedioPorMes.find(
        (m) => m.monthKey === selectedHistoryMonth
      );
      if (foundMonth && foundMonth.averageRate > 0) {
        customPrevMonthRate = foundMonth.averageRate;
      }
    } else if (rate30dMode === 'custom_rate') {
      const parsedRate = parseNumberInput(customRate30dStr);
      if (Number.isFinite(parsedRate) && parsedRate > 0) {
        customPrevMonthRate = parsedRate;
      }
    }

    const parsedCurrent = parseNumberInput(customCurrentRateStr);
    const customCurrentRate =
      Number.isFinite(parsedCurrent) && parsedCurrent > 0
        ? parsedCurrent
        : undefined;

    return calcularAnalisisPoderAdquisitivo(appData, {
      customAmountBs,
      customPrevMonthRate,
      customCurrentRate,
      scope,
    });
  }, [
    appData,
    baseAnalysis,
    balanceMode,
    selectedVesWalletsSumBs,
    customBsAmountStr,
    rate30dMode,
    selectedHistoryMonth,
    customRate30dStr,
    customCurrentRateStr,
  ]);

  const parsedQuickSaveAmount = useMemo(() => {
    const n = parseNumberInput(quickSaveMonthlyAmount);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [quickSaveMonthlyAmount]);

  const quickSaveTotal = parsedQuickSaveAmount * quickSaveMonths;

  const toolCatalog: {
    id: ToolId;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ReactNode;
    accentClass: string;
  }[] = [
    {
      id: 'price_tracker',
      title: 'Rastreador de Precios e Inflación',
      subtitle:
        'Compara precios de tus productos entre fechas y tiendas, consulta tu inflación personal y edita nombres o precios directamente.',
      badge: 'Precios y Tiendas',
      icon: <Tag className="w-5 h-5" />,
      accentClass:
        'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/25',
    },
    {
      id: 'fee_calc',
      title: 'Pago Móvil vs. Transferencia',
      subtitle:
        'Compara la comisión bancaria en Bolívares y descubre con cuál método pagas menos antes de transferir.',
      badge: 'Comisiones Bs',
      icon: <ArrowLeftRight className="w-5 h-5" />,
      accentClass:
        'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/25',
    },
    {
      id: 'net_transfer_calc',
      title: 'Retiro y Traspaso con Comisión % (Todoticket)',
      subtitle:
        'Calcula cuánto debes transferir exactamente desde tu tarjeta de bonos o billetera descontando el % de comisión sin pasarte del saldo.',
      badge: 'Bonos & Bancos',
      icon: <Percent className="w-5 h-5" />,
      accentClass:
        'bg-[var(--lavender-soft)] text-[var(--lavender-text)] border-[var(--lavender-accent)]/30',
    },
    {
      id: 'rate_calendar',
      title: 'Calendario de Tasas por Fecha',
      subtitle:
        'Consulta un calendario visual y toca cualquier día para ver la tasa exacta registrada en esa fecha (o saber si no hubo registro).',
      badge: 'Historial Diario',
      icon: <Calendar className="w-5 h-5" />,
      accentClass:
        'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    },
    {
      id: 'implied_rate',
      title: 'Calculadora de Tasa Aplicada ($ y Bs → Tasa)',
      subtitle:
        'Ingresa cuántos dólares eran y cuántos bolívares pagaste o recibiste para saber exactamente a qué tasa te cobraron.',
      badge: '¿A qué tasa fue?',
      icon: <Calculator className="w-5 h-5" />,
      accentClass:
        'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
    },
    {
      id: 'purchasing_power',
      title: 'Diagnóstico de Poder Adquisitivo',
      subtitle:
        'Analiza cuánto valor en USD han conservado o perdido tus Bolívares frente a la tasa promedio de hace 30 días.',
      badge: 'Inflación y Tasas',
      icon: <AlertTriangle className="w-5 h-5" />,
      accentClass:
        'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    },
    {
      id: 'savings_proj',
      title: 'Proyector de Ahorro por Tiempo',
      subtitle:
        'Simula cuánto capital en dólares reunirás ahorrando una cuota fija mensual durante el plazo que elijas.',
      badge: 'Metas en USD',
      icon: <PiggyBank className="w-5 h-5" />,
      accentClass:
        'bg-[var(--lavender-soft)] text-[var(--lavender-text)] border-[var(--lavender-accent)]/30',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Encabezado limpio de Herramientas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-[var(--pink-light)] text-[var(--pink-primary)]">
              Caja de Herramientas
            </span>
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">
            Herramientas y Calculadoras Financieras
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
            Selecciona la herramienta que necesitas utilizar para abrirla en pantalla sin distracciones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedTool !== null && (
            <button
              type="button"
              onClick={() => setSelectedTool(null)}
              className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors"
            >
              ← Ver todas las herramientas
            </button>
          )}
          <button
            type="button"
            onClick={onOpenQuickCalculator}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white transition-colors shadow-xs"
          >
            <Calculator className="w-4 h-4" />
            <span>Conversor Rápido $ ⇄ Bs</span>
          </button>
        </div>
      </div>

      {/* Selector rápido en barra cuando ya hay una herramienta abierta */}
      {selectedTool !== null && (
        <div className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)]">
          {toolCatalog.map((tool) => {
            const isActive = selectedTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setSelectedTool(tool.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                  isActive
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                {tool.icon}
                <span>{tool.title}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* VISTA CATÁLOGO: Tarjetas limpias para elegir y abrir una herramienta a la vez */}
      {selectedTool === null && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {toolCatalog.map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => setSelectedTool(tool.id)}
              className="group bg-[var(--surface)] hover:bg-[var(--surface-subtle)]/70 p-5 rounded-2xl border border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50 text-left transition-all flex flex-col justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${tool.accentClass}`}
                  >
                    {tool.icon}
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                    {tool.badge}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--pink-primary)] transition-colors">
                    {tool.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed mt-1">
                    {tool.subtitle}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-between text-xs font-semibold text-[var(--pink-primary)]">
                <span>Abrir herramienta</span>
                <span className="group-hover:translate-x-1 transition-transform">
                  →
                </span>
              </div>
            </button>
          ))}

          {/* Tarjeta #5: Acceso directo al Conversor Cambiario Rápido USD ⇄ Bs */}
          <button
            type="button"
            onClick={onOpenQuickCalculator}
            className="group md:col-span-2 bg-[var(--surface)] hover:bg-[var(--surface-subtle)]/70 p-5 rounded-2xl border border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50 text-left transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
          >
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/25 flex items-center justify-center shrink-0">
                <Calculator className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--pink-primary)] transition-colors">
                    Conversor Cambiario Rápido USD ⇄ Bolívares
                  </h3>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-mono-tabular font-semibold bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)]">
                    1 USD = {formatearTasa(baseAnalysis.tasaActual, locale)} Bs
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Abre la calculadora flotante para convertir al instante entre Dólares y Bolívares con la tasa BCV o personalizada.
                </p>
              </div>
            </div>
            <span className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] text-white text-xs font-semibold shrink-0 self-start sm:self-auto">
              Abrir conversor →
            </span>
          </button>
        </div>
      )}

      {/* HERRAMIENTA 0: RASTREADOR DE PRECIOS E INFLACIÓN PERSONAL */}
      {selectedTool === 'price_tracker' && (
        <PriceTrackerTool
          appData={appData}
          officialRate={officialRate}
          locale={locale}
          onEditObservation={onEditPriceObservation}
          onRenameProductGroup={onRenameTrackedProductGroup}
          onRegisterItemizedPurchase={() =>
            onRegisterExpense({
              enableItemizedMode: true,
              storeName: 'Farmatodo',
              description: 'Compra en Farmatodo',
            })
          }
        />
      )}

      {/* HERRAMIENTA 1: CALCULADORA RÁPIDA PAGO MÓVIL VS TRANSFERENCIA */}
      {selectedTool === 'fee_calc' && (
        <QuickPaymentFeeCalculator
          wallets={appData.wallets || []}
          walletSummaries={resumenBilleteras.billeteras}
          officialRate={officialRate}
          defaultManualRate={appData.settings.defaultExchangeRate}
          locale={locale}
          onRegisterExpense={onRegisterExpense}
          onNavigateToWallets={() => onNavigateToSection('wallets')}
        />
      )}

      {/* HERRAMIENTA 1B: CALCULADORA DE RETIRO / TRASPASO CON COMISIÓN % (TODOTICKET / BONOS) */}
      {selectedTool === 'net_transfer_calc' && (
        <TransferNetCalculatorTool
          wallets={appData.wallets || []}
          walletSummaries={resumenBilleteras.billeteras}
          officialRate={officialRate}
          defaultManualRate={appData.settings.defaultExchangeRate}
          locale={locale}
          onSaveWalletFeePct={onSaveWalletFeePct}
          onNavigateToWallets={() => onNavigateToSection('wallets')}
        />
      )}

      {/* HERRAMIENTA 1C: CALENDARIO DE TASAS POR FECHA */}
      {selectedTool === 'rate_calendar' && (
        <HistoricalRateCalendarTool
          rateHistory={appData.rateHistory || []}
          activeRate={baseAnalysis.tasaActual}
          locale={locale}
          onSaveRateForDate={onSaveHistoricalRate}
          onDeleteRateForDate={onDeleteHistoricalRate}
        />
      )}

      {/* HERRAMIENTA 2: CALCULADORA DE TASA APLICADA EN UN PAGO ($ + Bs -> ¿A qué tasa me cobraron/pagaron?) */}
      {selectedTool === 'implied_rate' &&
        (() => {
          const usdAmount = parseNumberInput(impliedUsdStr);
          const vesAmount = parseNumberInput(impliedVesStr);
          const validInputs =
            Number.isFinite(usdAmount) &&
            usdAmount > 0 &&
            Number.isFinite(vesAmount) &&
            vesAmount > 0;
          const calculatedRate = validInputs ? vesAmount / usdAmount : 0;

          const bcvRef = officialRate && officialRate > 0 ? officialRate : null;
          const manualRef =
            appData.settings.defaultExchangeRate &&
            appData.settings.defaultExchangeRate > 0
              ? appData.settings.defaultExchangeRate
              : null;

          const diffVsBcvRate =
            validInputs && bcvRef ? calculatedRate - bcvRef : null;
          const pctVsBcv =
            validInputs && bcvRef
              ? ((calculatedRate - bcvRef) / bcvRef) * 100
              : null;
          const expectedVesAtBcv =
            validInputs && bcvRef ? usdAmount * bcvRef : null;
          const diffVesVsBcv =
            validInputs && expectedVesAtBcv !== null
              ? vesAmount - expectedVesAtBcv
              : null;
          const equivUsdAtBcv =
            validInputs && bcvRef ? vesAmount / bcvRef : null;

          return (
            <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Calculator className="w-4 h-4" />
                    </span>
                    <h3 className="text-xl font-bold font-editorial text-[var(--text-primary)]">
                      Calculadora de Tasa Aplicada en un Pago ($ y Bs → Tasa)
                    </h3>
                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-emerald-600 text-white">
                      ¿A qué tasa me pagaron / cobraron?
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] max-w-3xl">
                    Ingresa cuántos <strong>Dólares ($)</strong> eran (ej. $200) y cuántos <strong>Bolívares (Bs)</strong> te pasaron o cobraron para descubrir al instante qué tasa exacta (Bs/$) aplicaron en esa operación.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Entradas: Monto en $ y Monto en Bs */}
                <div className="lg:col-span-6 p-4 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[var(--text-primary)] mb-1.5">
                        Monto acordado en Dólares ($)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-extrabold text-[var(--income-color)]">
                          $
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={impliedUsdStr}
                          onChange={(e) => setImpliedUsdStr(e.target.value)}
                          placeholder="Ej. 200"
                          className="w-full pl-8 pr-3 py-2.5 text-base font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-emerald-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--text-primary)] mb-1.5">
                        Monto pagado / recibido en Bolívares (Bs)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--pink-primary)]">
                          Bs
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={impliedVesStr}
                          onChange={(e) => setImpliedVesStr(e.target.value)}
                          placeholder="Ej. 90000"
                          className="w-full pl-9 pr-3 py-2.5 text-base font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Botones rápidos de montos frecuentes en $ */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Montos rápidos en $:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[10, 20, 50, 100, 200, 500].map((presetUsd) => (
                        <button
                          key={presetUsd}
                          type="button"
                          onClick={() => setImpliedUsdStr(String(presetUsd))}
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold border transition-colors ${
                            Number(impliedUsdStr.replace(',', '.')) ===
                            presetUsd
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          ${presetUsd}
                        </button>
                      ))}
                    </div>
                  </div>

                  {bcvRef && validInputs && (
                    <div className="pt-2 border-t border-[var(--border-divider)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>
                        Si fuera a tasa BCV ({formatearTasa(bcvRef, locale)} Bs/$):
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setImpliedVesStr((usdAmount * bcvRef).toFixed(2))
                        }
                        className="font-mono-tabular font-bold text-[var(--pink-primary)] hover:underline"
                        title="Haz clic para poner este monto en Bs"
                      >
                        Serían {formatearMonto(usdAmount * bcvRef, 'VES', locale)}
                      </button>
                    </div>
                  )}
                </div>

                {/* Resultado: Tasa Calculada y Comparativa */}
                <div className="lg:col-span-6 p-5 rounded-2xl bg-[var(--surface-subtle)] border-2 border-[var(--border-input)] flex flex-col justify-between space-y-4">
                  {validInputs ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block">
                            Tasa exacta aplicada en el pago
                          </span>
                          <div className="text-3xl sm:text-4xl font-extrabold font-mono-tabular text-[var(--text-primary)] mt-1">
                            {formatearTasa(calculatedRate, locale)}{' '}
                            <span className="text-base font-bold text-[var(--income-color)]">
                              Bs / $
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] mt-1 font-mono-tabular">
                            Fórmula: {formatearMonto(vesAmount, 'VES', locale)} ÷{' '}
                            {formatearMonto(usdAmount, 'USD', locale)}
                          </p>
                        </div>

                        {pctVsBcv !== null && (
                          <span
                            className={`px-2.5 py-1 rounded-xl text-xs font-mono-tabular font-bold ${
                              Math.abs(pctVsBcv) < 0.05
                                ? 'bg-emerald-600 text-white'
                                : pctVsBcv > 0
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-sky-600 text-white'
                            }`}
                          >
                            {Math.abs(pctVsBcv) < 0.05
                              ? 'Exactamente Tasa BCV'
                              : `${pctVsBcv > 0 ? '+' : ''}${pctVsBcv.toFixed(2)}% vs BCV`}
                          </span>
                        )}
                      </div>

                      {bcvRef &&
                        diffVsBcvRate !== null &&
                        diffVesVsBcv !== null &&
                        equivUsdAtBcv !== null && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-[var(--border-divider)] text-xs">
                            <div className="p-2.5 rounded-xl bg-[var(--surface)]/80 border border-[var(--border-hairline)]">
                              <span className="text-[10px] text-[var(--text-secondary)] block">
                                Diferencia de tasa vs. BCV (
                                {formatearTasa(bcvRef, locale)}):
                              </span>
                              <strong className="font-mono-tabular text-sm text-[var(--text-primary)]">
                                {diffVsBcvRate >= 0 ? '+' : ''}
                                {formatearTasa(diffVsBcvRate, locale)} Bs por
                                cada $
                              </strong>
                            </div>

                            <div className="p-2.5 rounded-xl bg-[var(--surface)]/80 border border-[var(--border-hairline)]">
                              <span className="text-[10px] text-[var(--text-secondary)] block">
                                Esos Bs a tasa BCV equivalen a:
                              </span>
                              <strong className="font-mono-tabular text-sm text-[var(--text-primary)]">
                                {formatearMonto(equivUsdAtBcv, 'USD', locale)}{' '}
                                <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                                  ({diffVesVsBcv >= 0 ? '+' : ''}
                                  {formatearMonto(diffVesVsBcv, 'VES', locale)})
                                </span>
                              </strong>
                            </div>
                          </div>
                        )}

                      {manualRef && (
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] pt-1">
                          <span>
                            Comparación vs. tu Tasa Manual (
                            {formatearTasa(manualRef, locale)} Bs/$):
                          </span>
                          <strong className="font-mono-tabular text-[var(--text-primary)]">
                            {calculatedRate - manualRef >= 0 ? '+' : ''}
                            {formatearTasa(calculatedRate - manualRef, locale)}{' '}
                            Bs/$ (
                            {(
                              ((calculatedRate - manualRef) / manualRef) *
                              100
                            ).toFixed(2)}
                            %)
                          </strong>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-6 text-xs text-[var(--text-secondary)]">
                      Ingresa un monto mayor a 0 en <strong>Dólares ($)</strong>{' '}
                      y en <strong>Bolívares (Bs)</strong> para ver la tasa
                      exacta que usaron.
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      {/* HERRAMIENTA 3: ALERTA DE PODER ADQUISITIVO */}
      {selectedTool === 'purchasing_power' && (
        <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </span>
                <h3 className="text-xl font-bold font-editorial text-[var(--text-primary)]">
                  Alerta de Poder Adquisitivo
                </h3>
                <span className="px-2.5 py-0.5 text-[11px] font-semibold rounded-md bg-[var(--lavender-soft)] text-[var(--lavender-text)]">
                  Tasa Promedio Mensual
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-3xl">
                Evalúa cuánto poder de compra en dólares han perdido o conservado tus Bolívares comparando la tasa actual frente a la <strong>tasa promedio por mes</strong> de hace 30 días, evitando que picos aislados distorsionen la realidad.
              </p>
            </div>
          </div>

          {/* Tarjeta protagonista con el mensaje dinámico exacto */}
          <div
            className={`p-5 sm:p-6 rounded-2xl border-2 space-y-3 ${
              effectiveAnalysis.porcentajePerdidaValor > 0
                ? 'bg-[var(--expense-bg)]/70 border-[var(--expense-border)]'
                : 'bg-[var(--income-bg)]/60 border-[var(--income-border)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              <span>Diagnóstico dinámico de poder adquisitivo</span>
              <span className="font-mono-tabular">
                Comparativa: Hoy vs. Hace 30 días
              </span>
            </div>

            <p className="text-base sm:text-lg font-medium text-[var(--text-primary)] leading-relaxed">
              «Tus{' '}
              <strong className="font-mono-tabular font-bold text-[var(--text-primary)] underline decoration-[var(--pink-primary)]/50 underline-offset-4">
                {formatearMonto(effectiveAnalysis.sumaBsEvaluada, 'VES', locale)}
              </strong>{' '}
              hoy equivalen a{' '}
              <strong className="font-mono-tabular font-bold text-[var(--pink-primary)]">
                {formatearMonto(
                  effectiveAnalysis.equivalenteHoyUsd,
                  'USD',
                  locale
                )}{' '}
                USD
              </strong>
              , pero hace un mes equivalían a{' '}
              <strong className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {formatearMonto(
                  effectiveAnalysis.equivalenteHaceUnMesUsd,
                  'USD',
                  locale
                )}{' '}
                USD
              </strong>
              .{' '}
              {effectiveAnalysis.porcentajePerdidaValor >= 0 ? (
                <span className="font-bold text-[var(--expense-color)]">
                  Tu dinero ha perdido un{' '}
                  <span className="font-mono-tabular">
                    {formatearPorcentaje(
                      effectiveAnalysis.porcentajePerdidaValor,
                      2,
                      locale
                    )}
                  </span>{' '}
                  de su valor.
                </span>
              ) : (
                <span className="font-bold text-[var(--income-color)]">
                  Tu dinero ha ganado un{' '}
                  <span className="font-mono-tabular">
                    {formatearPorcentaje(
                      Math.abs(effectiveAnalysis.porcentajePerdidaValor),
                      2,
                      locale
                    )}
                  </span>{' '}
                  de su valor.
                </span>
              )}
              »
            </p>
          </div>

          {/* Controles interactivos de la herramienta */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Columna 1: Selección del Saldo en Bolívares */}
            <div className="p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  1. Saldo en Bolívares a evaluar
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Elige si deseas analizar tus billeteras en Bs, el total de tus billeteras expresado en Bs, o simular un monto específico.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setBalanceMode('ves_wallets')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    balanceMode === 'ves_wallets'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Billeteras en Bs (VES)
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1 truncate">
                    {formatearMonto(selectedVesWalletsSumBs, 'VES', locale)}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBalanceMode('all_wallets')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    balanceMode === 'all_wallets'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Todas mis billeteras
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1 truncate">
                    {formatearMonto(
                      baseAnalysis.sumaTodasBilleterasBs,
                      'VES',
                      locale
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setBalanceMode('custom')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    balanceMode === 'custom'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Simular monto en Bs
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1 truncate">
                    Personalizado
                  </div>
                </button>
              </div>

              {balanceMode === 'custom' && (
                <div className="space-y-1.5 pt-1">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Escribe la cantidad en Bolívares (Bs) a evaluar:
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customBsAmountStr}
                    onChange={(e) => setCustomBsAmountStr(e.target.value)}
                    placeholder="Ej: 150000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              )}

              {/* Desglose y selector interactivo de billeteras personales en VES */}
              <div className="pt-2 border-t border-[var(--border-divider)] space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div>
                    <span className="font-semibold text-[var(--text-secondary)] block">
                      Tus billeteras personales en Bolívares (VES):
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      Toca una cuenta para incluirla o excluirla del cálculo (se omiten cuentas de amigos y terceros).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateToSection('wallets')}
                    className="text-[11px] font-medium text-[var(--pink-primary)] hover:underline shrink-0"
                  >
                    Gestionar billeteras →
                  </button>
                </div>
                {baseAnalysis.billeterasVesDetalle.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No tienes billeteras personales configuradas en moneda VES actualmente.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {baseAnalysis.billeterasVesDetalle.map((item) => {
                      const isIncluded = !excludedVesWalletIds.includes(
                        item.wallet.id
                      );
                      return (
                        <button
                          key={item.wallet.id}
                          type="button"
                          onClick={() => {
                            setBalanceMode('ves_wallets');
                            setExcludedVesWalletIds((prev) =>
                              prev.includes(item.wallet.id)
                                ? prev.filter((id) => id !== item.wallet.id)
                                : [...prev, item.wallet.id]
                            );
                          }}
                          className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between text-xs transition-all text-left ${
                            isIncluded
                              ? 'bg-[var(--surface)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/40'
                              : 'bg-[var(--surface)]/40 border-[var(--border-hairline)]/50 opacity-55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isIncluded}
                              readOnly
                              className="w-3.5 h-3.5 rounded accent-[var(--pink-primary)] pointer-events-none shrink-0"
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.wallet.color }}
                            />
                            <span
                              className={`font-medium truncate ${
                                isIncluded
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--text-secondary)] line-through'
                              }`}
                            >
                              {item.wallet.name}
                            </span>
                          </div>
                          <div className="text-right font-mono-tabular shrink-0">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {formatearMonto(
                                item.saldoNominalVes,
                                'VES',
                                locale
                              )}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] ml-2">
                              (
                              {formatearMonto(
                                item.saldoActualUsd,
                                'USD',
                                locale
                              )}
                              )
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Columna 2: Configuración de Tasas (Tasa promedio mensual vs Tasa actual) */}
            <div className="p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  2. Tasa de cambio de hace 30 días (Promedio mensual)
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Usamos el promedio mensual de tus tasas registradas para evitar distorsiones por variaciones bruscas de un solo día.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setRate30dMode('monthly_avg')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    rate30dMode === 'monthly_avg'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Promedio hace 30d
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1">
                    {formatearTasa(baseAnalysis.tasaPromedioHace30Dias, locale)}{' '}
                    Bs
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRate30dMode('select_month')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    rate30dMode === 'select_month'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Elegir mes del historial
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1 truncate">
                    {baseAnalysis.tasasPromedioPorMes.length} mes(es)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRate30dMode('custom_rate')}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    rate30dMode === 'custom_rate'
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--pink-primary)]/50'
                  }`}
                >
                  <div className="text-[11px] font-semibold">
                    Tasa manual / Exacta
                  </div>
                  <div className="text-xs font-mono-tabular font-bold mt-1">
                    {baseAnalysis.tasaExactaHace30Dias
                      ? `${formatearTasa(baseAnalysis.tasaExactaHace30Dias, locale)} Bs`
                      : 'Personalizada'}
                  </div>
                </button>
              </div>

              {baseAnalysis.tasaExactaHace30Dias && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-xs">
                  <span className="text-[var(--text-secondary)]">
                    Tasa exacta registrada hace ~30 días (
                    {baseAnalysis.fechaExactaHace30Dias}):{' '}
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {formatearTasa(baseAnalysis.tasaExactaHace30Dias, locale)}{' '}
                      Bs/USD
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRate30dMode('custom_rate');
                      setCustomRate30dStr(
                        String(baseAnalysis.tasaExactaHace30Dias)
                      );
                    }}
                    className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline shrink-0"
                  >
                    Usar esta tasa exacta
                  </button>
                </div>
              )}

              {rate30dMode === 'select_month' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Selecciona el mes cuyo promedio deseas comparar:
                  </label>
                  <select
                    value={selectedHistoryMonth}
                    onChange={(e) => setSelectedHistoryMonth(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                  >
                    {baseAnalysis.tasasPromedioPorMes.map((m) => (
                      <option key={m.monthKey} value={m.monthKey}>
                        {formatearNombreMes(m.monthKey)} — Promedio:{' '}
                        {formatearTasa(m.averageRate, locale)} Bs/USD (
                        {m.sampleCount} reg.)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {rate30dMode === 'custom_rate' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Tasa de cambio de hace 30 días (Bs por 1 USD):
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customRate30dStr}
                    onChange={(e) => setCustomRate30dStr(e.target.value)}
                    placeholder="Ej: 58.50"
                    className="w-full px-3.5 py-2.5 text-sm font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[var(--border-divider)] space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Tasa actual de referencia (Opcional: déjalo vacío para usar la tasa activa{' '}
                  {formatearTasa(baseAnalysis.tasaActual, locale)} Bs/USD):
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={customCurrentRateStr}
                  onChange={(e) => setCustomCurrentRateStr(e.target.value)}
                  placeholder={`Usando tasa activa: ${formatearTasa(
                    baseAnalysis.tasaActual,
                    locale
                  )} Bs/USD`}
                  className="w-full px-3.5 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>
            </div>
          </div>

          {/* Tabla de Tasas Promedio por Mes */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  Historial de Tasa Promedio por Mes (Anti-distorsión)
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Calculado automáticamente a partir de las tasas de tus movimientos, ahorros, préstamos y consultas BCV de cada mes.
                </p>
              </div>
            </div>

            {baseAnalysis.tasasPromedioPorMes.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                Aún no hay suficientes registros con tasa de cambio por mes.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)]">
                      <th className="py-2.5 px-4">Mes</th>
                      <th className="py-2.5 px-4 text-right">
                        Tasa Promedio Mensual
                      </th>
                      <th className="py-2.5 px-4 text-right">Mínima del mes</th>
                      <th className="py-2.5 px-4 text-right">Máxima del mes</th>
                      <th className="py-2.5 px-4 text-right">Muestras</th>
                      <th className="py-2.5 px-4 text-right">
                        Equivalente de tus Bs
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-divider)]">
                    {baseAnalysis.tasasPromedioPorMes.map((m) => {
                      const eqUsd =
                        m.averageRate > 0
                          ? effectiveAnalysis.sumaBsEvaluada / m.averageRate
                          : 0;
                      const isReferenceMonth =
                        m.monthKey === effectiveAnalysis.mesAnteriorKey;
                      return (
                        <tr
                          key={m.monthKey}
                          className={`hover:bg-[var(--surface-subtle)]/60 ${
                            isReferenceMonth ? 'bg-[var(--pink-light)]/25' : ''
                          }`}
                        >
                          <td className="py-2.5 px-4 font-medium text-[var(--text-primary)]">
                            <span>{formatearNombreMes(m.monthKey)}</span>
                            {isReferenceMonth && (
                              <span className="ml-2 px-1.5 py-0.5 text-[10px] rounded bg-[var(--pink-light)] text-[var(--pink-primary)] font-semibold">
                                Referencia 30 días
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-[var(--pink-primary)]">
                            1 USD = {formatearTasa(m.averageRate, locale)} Bs
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-[var(--text-secondary)]">
                            {formatearTasa(m.minRate, locale)} Bs
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-[var(--text-secondary)]">
                            {formatearTasa(m.maxRate, locale)} Bs
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-[var(--text-secondary)]">
                            {m.sampleCount}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-[var(--text-primary)]">
                            {formatearMonto(eqUsd, 'USD', locale)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* HERRAMIENTA 4: PROYECTOR DE AHORRO POR TIEMPO */}
      {selectedTool === 'savings_proj' && (
        <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
                <PiggyBank className="w-5 h-5" />
              </span>
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  Proyector de Ahorro por Tiempo
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Calcula cuánto reunirás ahorrando un monto fijo mensual durante los meses que elijas.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Monto a reunir por mes (USD)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={quickSaveMonthlyAmount}
                onChange={(e) => setQuickSaveMonthlyAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono-tabular font-bold rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-[var(--text-secondary)]">
                  Plazo de ahorro:
                </span>
                <span className="font-mono-tabular font-bold text-[var(--pink-primary)]">
                  {quickSaveMonths} {quickSaveMonths === 1 ? 'mes' : 'meses'}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={60}
                step={1}
                value={quickSaveMonths}
                onChange={(e) => setQuickSaveMonths(Number(e.target.value))}
                className="w-full accent-[var(--pink-primary)] cursor-pointer mt-2"
              />
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[var(--text-secondary)]">
              En <strong>{quickSaveMonths}</strong>{' '}
              {quickSaveMonths === 1 ? 'mes' : 'meses'} habrás reunido (
              {formatearMonto(parsedQuickSaveAmount, 'USD', locale)} ×{' '}
              {quickSaveMonths}):
            </div>
            <div className="text-2xl font-extrabold font-mono-tabular text-[var(--income-color)]">
              {formatearMonto(quickSaveTotal, 'USD', locale)}
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border-divider)] flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">
              Puedes crear metas de ahorro específicas en el módulo Mis Ahorros
            </span>
            <button
              type="button"
              onClick={() => onNavigateToSection('savings')}
              className="font-semibold text-[var(--pink-primary)] hover:underline"
            >
              Ir a Mis ahorros →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
