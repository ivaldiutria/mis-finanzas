import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Edit3,
  History,
  Leaf,
  MapPin,
  Plus,
  Search,
  Send,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  CurrencyCode,
  PlantCareLog,
  PlantCareLogType,
  PlantHealthStatus,
  PlantItem,
  PlantLightLevel,
} from '../types/finance';
import { obtenerFechaLocalIso } from '../utils/calculations';
import {
  addDaysToIsoDate,
  formatPlantShortDate,
  getCareLogTypeLabel,
  getHealthStatusLabel,
  getLightLevelLabel,
  PlantStatusEvaluation,
  postponePlantWatering,
  registerPlantFertilizing,
  registerPlantWatering,
  sortPlantsByUrgency,
} from '../utils/plantsHelper';
import { formatearMonto } from '../services/bcvApi';
import {
  dispatchPushNotification,
  getPushEnvironmentStatus,
  loadPushNotificationConfig,
  PushEnvironmentStatus,
  PushNotificationConfig,
  requestPushNotificationPermission,
  savePushNotificationConfig,
  scanPushReminders,
} from '../services/pushNotifications';

interface PlantsCareViewProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  effectiveConversionRate: number | null;
  locale: 'es-VE' | 'en-US';
  isPrivacyMode?: boolean;
  showToast: (text: string, kind?: 'success' | 'error' | 'info') => void;
  onOpenPushCenter?: () => void;
}

type FilterTab = 'all' | 'watering_due' | 'fertilizing_due' | 'attention';

const LOCATION_PRESETS = [
  'Sala',
  'Balcón',
  'Patio',
  'Habitación',
  'Cocina',
  'Terraza',
];

const WATER_FREQ_PRESETS = [2, 3, 5, 7, 10, 14, 21];
const FERT_FREQ_PRESETS = [15, 30, 45, 60];

export const PlantsCareView: React.FC<PlantsCareViewProps> = ({
  appData,
  setAppData,
  effectiveConversionRate,
  locale,
  isPrivacyMode = false,
  showToast,
  onOpenPushCenter,
}) => {
  const todayIso = obtenerFechaLocalIso();
  const activeRate =
    effectiveConversionRate ||
    appData.settings.lastOfficialRate ||
    appData.settings.defaultExchangeRate ||
    450;

  const plants = useMemo(() => appData.plants || [], [appData.plants]);

  const evaluations = useMemo<PlantStatusEvaluation[]>(
    () => sortPlantsByUrgency(plants, todayIso),
    [plants, todayIso]
  );

  // Filtros de la vista
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [expandedDetailsIds, setExpandedDetailsIds] = useState<Record<string, boolean>>({});

  // Modal de creación / edición de mata
  const [plantModalOpen, setPlantModalOpen] = useState<boolean>(false);
  const [editingPlant, setEditingPlant] = useState<PlantItem | null>(null);

  const [nameInput, setNameInput] = useState<string>('');
  const [speciesInput, setSpeciesInput] = useState<string>('');
  const [locationInput, setLocationInput] = useState<string>('Sala');
  const [lightLevelInput, setLightLevelInput] =
    useState<PlantLightLevel>('indirect_light');
  const [healthStatusInput, setHealthStatusInput] =
    useState<PlantHealthStatus>('healthy');
  const [wateringFreqInput, setWateringFreqInput] = useState<string>('5');
  const [lastWateredInput, setLastWateredInput] = useState<string>(todayIso);
  const [nextWateringInput, setNextWateringInput] = useState<string>(() =>
    addDaysToIsoDate(todayIso, 5)
  );

  const [trackFertilizer, setTrackFertilizer] = useState<boolean>(false);
  const [fertilizerFreqInput, setFertilizerFreqInput] = useState<string>('30');
  const [fertilizerTypeInput, setFertilizerTypeInput] = useState<string>('');
  const [lastFertilizedInput, setLastFertilizedInput] =
    useState<string>(todayIso);
  const [nextFertilizingInput, setNextFertilizingInput] = useState<string>(() =>
    addDaysToIsoDate(todayIso, 30)
  );

  const [substrateInput, setSubstrateInput] = useState<string>('');
  const [careGuideInput, setCareGuideInput] = useState<string>('');
  const [acquiredDateInput, setAcquiredDateInput] = useState<string>('');
  const [initialInvestAmountInput, setInitialInvestAmountInput] =
    useState<string>('');
  const [initialInvestCurrency, setInitialInvestCurrency] =
    useState<CurrencyCode>('USD');
  const [notifyWateringInput, setNotifyWateringInput] = useState<boolean>(true);
  const [plantReminderTimeInput, setPlantReminderTimeInput] = useState<string>('');

  // Configuración de Notificaciones Push para Mis Matas
  const [pushConfig, setPushConfig] = useState<PushNotificationConfig>(() =>
    loadPushNotificationConfig()
  );
  const [pushEnvStatus, setPushEnvStatus] = useState<PushEnvironmentStatus>({
    notificationSupported: true,
    serviceWorkerSupported: true,
    permission: 'default',
    serviceWorkerReady: false,
    periodicSyncSupported: false,
  });
  const [sendingPlantPush, setSendingPlantPush] = useState<boolean>(false);
  const [showNotifConfig, setShowNotifConfig] = useState<boolean>(false);

  const refreshPushStatus = async () => {
    const status = await getPushEnvironmentStatus();
    setPushEnvStatus(status);
    setPushConfig(loadPushNotificationConfig());
  };

  useEffect(() => {
    refreshPushStatus();
    const handleUpdated = () => {
      setPushConfig(loadPushNotificationConfig());
      getPushEnvironmentStatus().then(setPushEnvStatus);
    };
    window.addEventListener('push-config-updated', handleUpdated);
    return () => window.removeEventListener('push-config-updated', handleUpdated);
  }, []);

  const plantPushReminders = useMemo(
    () =>
      scanPushReminders(appData, pushConfig, todayIso).filter(
        (r) => r.kind === 'plant_care'
      ),
    [appData, pushConfig, todayIso]
  );

  const isPlantsPushActive = pushConfig.enabled && pushConfig.notifyPlants;

  const updatePlantPushConfig = (patch: Partial<PushNotificationConfig>) => {
    const next = { ...pushConfig, ...patch };
    savePushNotificationConfig(next);
    setPushConfig(next);
    window.dispatchEvent(new Event('push-config-updated'));
  };

  const handleTogglePlantsPush = async () => {
    const nextEnabled = !isPlantsPushActive;
    updatePlantPushConfig({
      enabled: nextEnabled ? true : pushConfig.enabled,
      notifyPlants: nextEnabled,
    });
    if (nextEnabled && pushEnvStatus.permission !== 'granted') {
      const res = await requestPushNotificationPermission();
      await refreshPushStatus();
      showToast(
        res.message,
        res.permission === 'granted' ? 'success' : 'info'
      );
    } else {
      showToast(
        nextEnabled
          ? 'Notificaciones de riego activadas.'
          : 'Notificaciones de riego silenciadas.',
        'info'
      );
    }
  };

  const handleRequestPlantPermission = async () => {
    const res = await requestPushNotificationPermission();
    await refreshPushStatus();
    showToast(
      res.message,
      res.permission === 'granted' ? 'success' : 'info'
    );
  };

  const handleTestPlantPush = async () => {
    setSendingPlantPush(true);
    try {
      if (pushEnvStatus.permission !== 'granted') {
        await requestPushNotificationPermission();
        await refreshPushStatus();
      }
      if (plantPushReminders.length > 0) {
        const first = plantPushReminders[0];
        const res = await dispatchPushNotification({
          title: first.title,
          body: first.body,
          section: 'plants',
          itemId: first.parentId,
          kind: 'plant_care',
          dueDate: first.dueDate,
          tag: `plant-manual-${first.id}-${Date.now()}`,
        });
        showToast(
          res.channel === 'in-app-fallback'
            ? `${first.title} — ${first.body}`
            : `Notificación enviada: "${first.title}"`,
          'success'
        );
      } else {
        const nextPlantEv = evaluations[0];
        const demoTitle = nextPlantEv
          ? `Recordatorio de riego: ${nextPlantEv.plant.name}`
          : 'Recordatorio de riego activo';
        const demoBody = nextPlantEv
          ? `Próximo riego el ${formatPlantShortDate(nextPlantEv.plant.nextWateringDate)} · Ubicación: ${nextPlantEv.plant.location}.`
          : 'Cuando toque regar o abonar alguna de tus matas recibirás un aviso aquí.';
        const res = await dispatchPushNotification({
          title: demoTitle,
          body: demoBody,
          section: 'plants',
          kind: 'plant_care',
          tag: `plant-test-${Date.now()}`,
        });
        showToast(
          res.channel === 'in-app-fallback'
            ? `${demoTitle} — ${demoBody}`
            : 'Notificación de prueba enviada correctamente.',
          'success'
        );
      }
    } finally {
      setSendingPlantPush(false);
    }
  };

  const handleToggleSinglePlantNotify = (plant: PlantItem) => {
    const nextVal = plant.notifyWatering === false;
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === plant.id
          ? { ...p, notifyWatering: nextVal, updatedAt: new Date().toISOString() }
          : p
      ),
    }));
    showToast(
      nextVal
        ? `Avisos de riego activados para "${plant.name}".`
        : `Avisos de riego silenciados para "${plant.name}".`,
      'info'
    );
  };

  // Modal de registrar evento / abono / gasto en una mata
  const [logModalPlant, setLogModalPlant] = useState<PlantItem | null>(null);
  const [logTypeInput, setLogTypeInput] = useState<PlantCareLogType>('fertilize');
  const [logDateInput, setLogDateInput] = useState<string>(todayIso);
  const [logNotesInput, setLogNotesInput] = useState<string>('');
  const [logCostAmountInput, setLogCostAmountInput] = useState<string>('');
  const [logCostCurrency, setLogCostCurrency] = useState<CurrencyCode>('USD');

  const uniqueLocations = useMemo(() => {
    const set = new Set<string>();
    for (const p of plants) {
      if (p.location?.trim()) set.add(p.location.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [plants]);

  const summary = useMemo(() => {
    let wateringDueCount = 0;
    let fertilizingDueCount = 0;
    let attentionCount = 0;
    let totalInvestmentUsd = 0;

    for (const ev of evaluations) {
      if (
        ev.wateringUrgency === 'overdue' ||
        ev.wateringUrgency === 'today'
      ) {
        wateringDueCount += 1;
      }
      if (
        ev.fertilizingUrgency === 'overdue' ||
        ev.fertilizingUrgency === 'today'
      ) {
        fertilizingDueCount += 1;
      }
      if (ev.plant.healthStatus !== 'healthy') {
        attentionCount += 1;
      }
      totalInvestmentUsd += ev.plant.estimatedInvestmentUsd || 0;
    }

    return {
      total: evaluations.length,
      wateringDueCount,
      fertilizingDueCount,
      attentionCount,
      totalInvestmentUsd: Number(totalInvestmentUsd.toFixed(2)),
    };
  }, [evaluations]);

  const filteredEvaluations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluations.filter((ev) => {
      if (
        locationFilter !== 'all' &&
        ev.plant.location.trim() !== locationFilter
      ) {
        return false;
      }
      if (filterTab === 'watering_due') {
        if (
          ev.wateringUrgency !== 'overdue' &&
          ev.wateringUrgency !== 'today'
        ) {
          return false;
        }
      } else if (filterTab === 'fertilizing_due') {
        if (
          ev.fertilizingUrgency !== 'overdue' &&
          ev.fertilizingUrgency !== 'today'
        ) {
          return false;
        }
      } else if (filterTab === 'attention') {
        if (ev.plant.healthStatus === 'healthy') {
          return false;
        }
      }

      if (q) {
        const hay = [
          ev.plant.name,
          ev.plant.species || '',
          ev.plant.location,
          ev.plant.careGuide,
          ev.plant.substrate || '',
          ev.plant.fertilizerType || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluations, filterTab, locationFilter, searchQuery]);

  const formatMoneySafe = (usdVal: number) => {
    if (isPrivacyMode) return '••••';
    return formatearMonto(usdVal, 'USD', locale);
  };

  const openCreateModal = () => {
    setEditingPlant(null);
    setNameInput('');
    setSpeciesInput('');
    setLocationInput('Sala');
    setLightLevelInput('indirect_light');
    setHealthStatusInput('healthy');
    setWateringFreqInput('5');
    setLastWateredInput(todayIso);
    setNextWateringInput(addDaysToIsoDate(todayIso, 5));
    setTrackFertilizer(false);
    setFertilizerFreqInput('30');
    setFertilizerTypeInput('');
    setLastFertilizedInput(todayIso);
    setNextFertilizingInput(addDaysToIsoDate(todayIso, 30));
    setSubstrateInput('');
    setCareGuideInput('');
    setAcquiredDateInput('');
    setInitialInvestAmountInput('');
    setInitialInvestCurrency('USD');
    setNotifyWateringInput(true);
    setPlantReminderTimeInput('');
    setPlantModalOpen(true);
  };

  const openEditModal = (plant: PlantItem) => {
    setEditingPlant(plant);
    setNameInput(plant.name);
    setSpeciesInput(plant.species || '');
    setLocationInput(plant.location || 'Sala');
    setLightLevelInput(plant.lightLevel || 'indirect_light');
    setHealthStatusInput(plant.healthStatus || 'healthy');
    setWateringFreqInput(String(plant.wateringFrequencyDays || 5));
    setLastWateredInput(plant.lastWateredDate || todayIso);
    setNextWateringInput(plant.nextWateringDate || todayIso);

    const hasFert = Boolean(
      plant.fertilizingFrequencyDays && plant.fertilizingFrequencyDays > 0
    );
    setTrackFertilizer(hasFert);
    setFertilizerFreqInput(String(plant.fertilizingFrequencyDays || 30));
    setFertilizerTypeInput(plant.fertilizerType || '');
    setLastFertilizedInput(plant.lastFertilizedDate || todayIso);
    setNextFertilizingInput(
      plant.nextFertilizingDate ||
        addDaysToIsoDate(plant.lastFertilizedDate || todayIso, 30)
    );

    setSubstrateInput(plant.substrate || '');
    setCareGuideInput(plant.careGuide || '');
    setAcquiredDateInput(plant.acquiredDate || '');
    setInitialInvestAmountInput(
      plant.estimatedInvestmentUsd && plant.estimatedInvestmentUsd > 0
        ? String(plant.estimatedInvestmentUsd)
        : ''
    );
    setInitialInvestCurrency('USD');
    setNotifyWateringInput(plant.notifyWatering !== false);
    setPlantReminderTimeInput(plant.reminderTime || '');
    setPlantModalOpen(true);
  };

  const handleWateringScheduleFieldChange = (
    nextFreqStr: string,
    nextLastDate: string
  ) => {
    const freqNum = Math.max(1, Math.min(365, Math.round(Number(nextFreqStr) || 1)));
    setNextWateringInput(addDaysToIsoDate(nextLastDate || todayIso, freqNum));
  };

  const handleFertilizingScheduleFieldChange = (
    nextFreqStr: string,
    nextLastDate: string
  ) => {
    const freqNum = Math.max(1, Math.min(365, Math.round(Number(nextFreqStr) || 30)));
    setNextFertilizingInput(addDaysToIsoDate(nextLastDate || todayIso, freqNum));
  };

  const handleSavePlant = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      showToast('Escribe el nombre de la mata.', 'error');
      return;
    }

    const wateringFreq = Math.max(
      1,
      Math.min(365, Math.round(Number(wateringFreqInput) || 1))
    );

    const fertFreq = trackFertilizer
      ? Math.max(1, Math.min(365, Math.round(Number(fertilizerFreqInput) || 30)))
      : null;

    const rawInv = Number(initialInvestAmountInput.replace(',', '.'));
    let investmentUsd = 0;
    if (Number.isFinite(rawInv) && rawInv > 0) {
      investmentUsd =
        initialInvestCurrency === 'VES'
          ? activeRate > 0
            ? Number((rawInv / activeRate).toFixed(2))
            : 0
          : Number(rawInv.toFixed(2));
    }

    const nowIso = new Date().toISOString();

    if (editingPlant) {
      const updatedPlant: PlantItem = {
        ...editingPlant,
        name: trimmedName,
        species: speciesInput.trim() || undefined,
        location: locationInput.trim() || 'Hogar',
        lightLevel: lightLevelInput,
        healthStatus: healthStatusInput,
        wateringFrequencyDays: wateringFreq,
        lastWateredDate: lastWateredInput || todayIso,
        nextWateringDate:
          nextWateringInput ||
          addDaysToIsoDate(lastWateredInput || todayIso, wateringFreq),
        fertilizingFrequencyDays: fertFreq,
        lastFertilizedDate: trackFertilizer ? lastFertilizedInput || todayIso : null,
        nextFertilizingDate: trackFertilizer
          ? nextFertilizingInput ||
            addDaysToIsoDate(lastFertilizedInput || todayIso, fertFreq || 30)
          : null,
        fertilizerType: trackFertilizer
          ? fertilizerTypeInput.trim() || undefined
          : undefined,
        substrate: substrateInput.trim() || undefined,
        careGuide: careGuideInput.trim(),
        acquiredDate: acquiredDateInput || null,
        estimatedInvestmentUsd: investmentUsd,
        notifyWatering: notifyWateringInput,
        reminderTime:
          notifyWateringInput &&
          /^([01]\d|2[0-3]):([0-5]\d)$/.test(plantReminderTimeInput)
            ? plantReminderTimeInput
            : undefined,
        updatedAt: nowIso,
      };

      setAppData((prev) => ({
        ...prev,
        plants: (prev.plants || []).map((p) =>
          p.id === editingPlant.id ? updatedPlant : p
        ),
      }));
      showToast(`"${updatedPlant.name}" actualizada correctamente.`, 'success');
    } else {
      const initialLogs: PlantCareLog[] = [
        {
          id: `plog_${Date.now()}_init`,
          date: lastWateredInput || todayIso,
          type: 'water',
          notes: 'Registro inicial de riego',
          createdAt: nowIso,
        },
      ];
      if (investmentUsd > 0) {
        initialLogs.unshift({
          id: `plog_${Date.now()}_inv`,
          date: acquiredDateInput || todayIso,
          type: 'expense',
          notes: 'Inversión inicial (mata / maceta / insumos)',
          costUsd: investmentUsd,
          costOriginalAmount: Number(rawInv.toFixed(2)),
          costCurrency: initialInvestCurrency,
          createdAt: nowIso,
        });
      }

      const newPlant: PlantItem = {
        id: `plant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmedName,
        species: speciesInput.trim() || undefined,
        location: locationInput.trim() || 'Hogar',
        lightLevel: lightLevelInput,
        healthStatus: healthStatusInput,
        wateringFrequencyDays: wateringFreq,
        lastWateredDate: lastWateredInput || todayIso,
        nextWateringDate:
          nextWateringInput ||
          addDaysToIsoDate(lastWateredInput || todayIso, wateringFreq),
        fertilizingFrequencyDays: fertFreq,
        lastFertilizedDate: trackFertilizer ? lastFertilizedInput || todayIso : null,
        nextFertilizingDate: trackFertilizer
          ? nextFertilizingInput ||
            addDaysToIsoDate(lastFertilizedInput || todayIso, fertFreq || 30)
          : null,
        fertilizerType: trackFertilizer
          ? fertilizerTypeInput.trim() || undefined
          : undefined,
        substrate: substrateInput.trim() || undefined,
        careGuide: careGuideInput.trim(),
        acquiredDate: acquiredDateInput || null,
        estimatedInvestmentUsd: investmentUsd,
        notifyWatering: notifyWateringInput,
        reminderTime:
          notifyWateringInput &&
          /^([01]\d|2[0-3]):([0-5]\d)$/.test(plantReminderTimeInput)
            ? plantReminderTimeInput
            : undefined,
        logs: initialLogs,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setAppData((prev) => ({
        ...prev,
        plants: [newPlant, ...(prev.plants || [])],
      }));
      showToast(`"${newPlant.name}" agregada a Mis Matas.`, 'success');
    }

    setPlantModalOpen(false);
  };

  const handleQuickWater = (plant: PlantItem) => {
    const updated = registerPlantWatering(plant, todayIso);
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === plant.id ? updated : p
      ),
    }));
    showToast(
      `Riego registrado en "${plant.name}". Próximo riego: ${formatPlantShortDate(updated.nextWateringDate)}.`,
      'success'
    );
  };

  const handlePostponeWater = (plant: PlantItem, extraDays: number) => {
    const updated = postponePlantWatering(plant, extraDays, todayIso);
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === plant.id ? updated : p
      ),
    }));
    showToast(
      `Riego de "${plant.name}" pospuesto al ${formatPlantShortDate(updated.nextWateringDate)}.`,
      'info'
    );
  };

  const handleQuickFertilize = (plant: PlantItem) => {
    const updated = registerPlantFertilizing(plant, todayIso);
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === plant.id ? updated : p
      ),
    }));
    showToast(
      updated.nextFertilizingDate
        ? `Abono registrado en "${plant.name}". Próximo: ${formatPlantShortDate(updated.nextFertilizingDate)}.`
        : `Abono registrado en "${plant.name}".`,
      'success'
    );
  };

  const handleDeletePlant = (plant: PlantItem) => {
    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).filter((p) => p.id !== plant.id),
    }));
    showToast(`"${plant.name}" eliminada de Mis Matas.`, 'info');
  };

  const openLogModal = (
    plant: PlantItem,
    defaultType: PlantCareLogType = 'fertilize'
  ) => {
    setLogModalPlant(plant);
    setLogTypeInput(defaultType);
    setLogDateInput(todayIso);
    setLogNotesInput('');
    setLogCostAmountInput('');
    setLogCostCurrency('USD');
  };

  const handleSaveCareLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModalPlant) return;

    const rawCost = Number(logCostAmountInput.replace(',', '.'));
    const hasValidCost = Number.isFinite(rawCost) && rawCost > 0;
    const costUsd = hasValidCost
      ? logCostCurrency === 'VES'
        ? activeRate > 0
          ? Number((rawCost / activeRate).toFixed(2))
          : 0
        : Number(rawCost.toFixed(2))
      : null;

    const entryDate = logDateInput || todayIso;

    let nextPlant: PlantItem = { ...logModalPlant };

    if (logTypeInput === 'water') {
      nextPlant = registerPlantWatering(
        nextPlant,
        entryDate,
        logNotesInput.trim() || undefined
      );
      if (costUsd && costUsd > 0 && nextPlant.logs[0]) {
        nextPlant.logs[0] = {
          ...nextPlant.logs[0],
          costUsd,
          costOriginalAmount: Number(rawCost.toFixed(2)),
          costCurrency: logCostCurrency,
        };
      }
    } else if (logTypeInput === 'fertilize') {
      nextPlant = registerPlantFertilizing(
        nextPlant,
        entryDate,
        logNotesInput.trim() || undefined
      );
      if (costUsd && costUsd > 0 && nextPlant.logs[0]) {
        nextPlant.logs[0] = {
          ...nextPlant.logs[0],
          costUsd,
          costOriginalAmount: Number(rawCost.toFixed(2)),
          costCurrency: logCostCurrency,
        };
      }
    } else {
      const newLog: PlantCareLog = {
        id: `plog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: entryDate,
        type: logTypeInput,
        notes:
          logNotesInput.trim() || getCareLogTypeLabel(logTypeInput),
        costUsd,
        costOriginalAmount: hasValidCost ? Number(rawCost.toFixed(2)) : null,
        costCurrency: hasValidCost ? logCostCurrency : null,
        createdAt: new Date().toISOString(),
      };
      nextPlant = {
        ...nextPlant,
        logs: [newLog, ...(nextPlant.logs || [])].slice(0, 60),
        updatedAt: new Date().toISOString(),
      };
    }

    if (costUsd && costUsd > 0) {
      nextPlant.estimatedInvestmentUsd = Number(
        ((nextPlant.estimatedInvestmentUsd || 0) + costUsd).toFixed(2)
      );
    }

    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === logModalPlant.id ? nextPlant : p
      ),
    }));

    showToast(
      `Registro guardado en "${logModalPlant.name}".`,
      'success'
    );
    setLogModalPlant(null);
  };

  const handleDeleteLog = (plant: PlantItem, log: PlantCareLog) => {
    const remainingLogs = (plant.logs || []).filter((l) => l.id !== log.id);
    const nextInv =
      log.costUsd && log.costUsd > 0
        ? Math.max(
            0,
            Number(((plant.estimatedInvestmentUsd || 0) - log.costUsd).toFixed(2))
          )
        : plant.estimatedInvestmentUsd || 0;

    setAppData((prev) => ({
      ...prev,
      plants: (prev.plants || []).map((p) =>
        p.id === plant.id
          ? {
              ...p,
              logs: remainingLogs,
              estimatedInvestmentUsd: nextInv,
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
    showToast('Entrada eliminada de la bitácora.', 'info');
  };

  const toggleDetails = (plantId: string) => {
    setExpandedDetailsIds((prev) => ({
      ...prev,
      [plantId]: !prev[plantId],
    }));
  };

  const renderWateringUrgencyLabel = (ev: PlantStatusEvaluation) => {
    if (ev.wateringUrgency === 'overdue') {
      const days = Math.abs(ev.daysUntilWatering);
      return {
        text: `Atrasada ${days} ${days === 1 ? 'día' : 'días'}`,
        colorClass: 'text-[var(--expense-color)]',
      };
    }
    if (ev.wateringUrgency === 'today') {
      return {
        text: 'Toca regar hoy',
        colorClass: 'text-[var(--warning-color)]',
      };
    }
    if (ev.wateringUrgency === 'upcoming') {
      return {
        text: 'Toca mañana',
        colorClass: 'text-[var(--pink-primary)]',
      };
    }
    return {
      text: `En ${ev.daysUntilWatering} días`,
      colorClass: 'text-[var(--income-color)]',
    };
  };

  const renderFertilizingLabel = (ev: PlantStatusEvaluation) => {
    if (ev.fertilizingUrgency === 'none' || ev.daysUntilFertilizing === null) {
      return null;
    }
    if (ev.fertilizingUrgency === 'overdue') {
      const days = Math.abs(ev.daysUntilFertilizing);
      return {
        text: `Abono atrasado ${days}d`,
        colorClass: 'text-[var(--expense-color)]',
      };
    }
    if (ev.fertilizingUrgency === 'today') {
      return {
        text: 'Toca abonar hoy',
        colorClass: 'text-[var(--warning-color)]',
      };
    }
    if (ev.fertilizingUrgency === 'upcoming') {
      return {
        text:
          ev.daysUntilFertilizing === 1
            ? 'Abono mañana'
            : `Abono en ${ev.daysUntilFertilizing}d`,
        colorClass: 'text-[var(--pink-primary)]',
      };
    }
    return {
      text: `Abono en ${ev.daysUntilFertilizing}d`,
      colorClass: 'text-[var(--text-secondary)]',
    };
  };

  return (
    <div className="space-y-6">
      {/* Cabecera */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface-subtle)] p-5 sm:p-6 rounded-2xl border border-[var(--border-hairline)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Sprout className="w-6 h-6 text-[var(--income-color)] shrink-0" />
            <h1 className="text-2xl font-semibold text-[var(--text-primary)] tracking-tight">
              Mis Matas y Jardín
            </h1>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Control de riegos, abono, guía de cuidados y bitácora del hogar sin alterar tus saldos financieros.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Agregar mata</span>
        </button>
      </div>

      {/* Franja de 4 métricas limpias */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Total de matas</span>
            <Leaf className="w-4 h-4 text-[var(--income-color)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {summary.total}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {uniqueLocations.length}{' '}
            {uniqueLocations.length === 1 ? 'ubicación' : 'ubicaciones'}
          </div>
        </div>

        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Por regar hoy</span>
            <Droplets
              className={`w-4 h-4 ${
                summary.wateringDueCount > 0
                  ? 'text-[var(--warning-color)]'
                  : 'text-[var(--income-color)]'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-bold font-mono-tabular ${
              summary.wateringDueCount > 0
                ? 'text-[var(--warning-color)]'
                : 'text-[var(--income-color)]'
            }`}
          >
            {summary.wateringDueCount}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {summary.wateringDueCount === 0
              ? 'Todas al día con el agua'
              : 'Incluye atrasadas y de hoy'}
          </div>
        </div>

        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Abonos pendientes</span>
            <Sparkles className="w-4 h-4 text-[var(--pink-primary)]" />
          </div>
          <div
            className={`text-2xl font-bold font-mono-tabular ${
              summary.fertilizingDueCount > 0
                ? 'text-[var(--pink-primary)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {summary.fertilizingDueCount}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            {summary.attentionCount > 0
              ? `${summary.attentionCount} en observación`
              : 'Todas saludables'}
          </div>
        </div>

        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Inversión en jardín</span>
            <Sprout className="w-4 h-4 text-[var(--text-secondary)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
            {formatMoneySafe(summary.totalInvestmentUsd)}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Opcional · No afecta billeteras
          </div>
        </div>
      </div>

      {/* Barra de configuración de notificaciones de riego */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isPlantsPushActive
                  ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {isPlantsPushActive ? (
                <BellRing className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Recordatorios de riego y abono
                </span>
                <span
                  className={`text-[11px] font-medium ${
                    isPlantsPushActive
                      ? 'text-[var(--income-color)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {isPlantsPushActive
                    ? `Activos · ${
                        pushConfig.plantDaysBefore === 0
                          ? 'Mismo día'
                          : `${pushConfig.plantDaysBefore}d antes`
                      } a las ${pushConfig.plantReminderTime || '08:00'}`
                    : 'Silenciados'}
                </span>
                {plantPushReminders.length > 0 && isPlantsPushActive && (
                  <span className="text-[11px] font-mono-tabular font-semibold text-[var(--warning-color)]">
                    · {plantPushReminders.length}{' '}
                    {plantPushReminders.length === 1
                      ? 'aviso pendiente'
                      : 'avisos pendientes'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {pushEnvStatus.permission === 'granted'
                  ? 'Notificaciones del dispositivo autorizadas y sincronizadas con la campana superior.'
                  : pushEnvStatus.permission === 'denied'
                    ? 'Permiso del navegador bloqueado; recibirás los avisos en la app y en la campana.'
                    : 'Autoriza las notificaciones para recibir avisos cuando toque regar tus matas.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {pushEnvStatus.permission !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestPlantPermission}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--lavender-accent)] text-white hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Autorizar</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePlantsPush}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                isPlantsPushActive
                  ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                  : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
              }`}
            >
              {isPlantsPushActive ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Activas</span>
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Activar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowNotifConfig((v) => !v)}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Configurar</span>
              {showNotifConfig ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {showNotifConfig && (
          <div className="px-4 sm:px-5 py-3.5 bg-[var(--surface-subtle)] border-t border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Avisar:
                </span>
                <select
                  value={pushConfig.plantDaysBefore}
                  onChange={(e) => {
                    const days = Number(e.target.value);
                    updatePlantPushConfig({ plantDaysBefore: days });
                    showToast(
                      days === 0
                        ? 'Avisos de riego configurados para el mismo día.'
                        : `Avisos de riego configurados ${days} día(s) antes.`,
                      'success'
                    );
                  }}
                  aria-label="Cuándo notificar riego"
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-input)] text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                >
                  <option value={0}>Mismo día</option>
                  <option value={1}>1 día antes</option>
                  <option value={2}>2 días antes</option>
                  <option value={3}>3 días antes</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Hora:
                </span>
                <input
                  type="time"
                  value={pushConfig.plantReminderTime || '08:00'}
                  onChange={(e) =>
                    updatePlantPushConfig({
                      plantReminderTime: e.target.value || '08:00',
                    })
                  }
                  aria-label="Hora preferida de recordatorio de riego"
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-input)] text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </label>

              <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-medium text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={pushConfig.plantNotifyFertilizing}
                  onChange={(e) =>
                    updatePlantPushConfig({
                      plantNotifyFertilizing: e.target.checked,
                    })
                  }
                  className="rounded accent-[var(--pink-primary)]"
                />
                <span>Avisar también abono</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestPlantPush}
                disabled={sendingPlantPush}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {sendingPlantPush
                    ? 'Enviando...'
                    : plantPushReminders.length > 0
                      ? 'Notificar ahora'
                      : 'Probar aviso'}
                </span>
              </button>

              {onOpenPushCenter && (
                <button
                  type="button"
                  onClick={onOpenPushCenter}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
                >
                  Ver centro de avisos
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Barra de filtros y búsqueda */}
      {plants.length > 0 && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--surface)] p-3.5 rounded-2xl border border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
            {(
              [
                { id: 'all', label: `Todas (${summary.total})` },
                {
                  id: 'watering_due',
                  label: `Por regar (${summary.wateringDueCount})`,
                },
                {
                  id: 'fertilizing_due',
                  label: `Abono (${summary.fertilizingDueCount})`,
                },
                {
                  id: 'attention',
                  label: `Atención (${summary.attentionCount})`,
                },
              ] as { id: FilterTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterTab === tab.id
                    ? 'bg-[var(--pink-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            {uniqueLocations.length > 1 && (
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                aria-label="Filtrar por ubicación"
                className="px-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
              >
                <option value="all">Todas las ubicaciones</option>
                {uniqueLocations.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            )}

            <div className="relative min-w-[210px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar mata, cuidado, abono..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Estado vacío vs Listado de matas */}
      {plants.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center mx-auto text-[var(--income-color)]">
            <Sprout className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Tu rincón de matas está vacío
            </h2>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Agrega tu primera planta con su frecuencia de riego, tipo de luz, cuidados y seguimiento opcional de abono. La app calculará cuándo te toca regarla y las urgentes subirán solas arriba.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar primera mata</span>
          </button>
        </div>
      ) : filteredEvaluations.length === 0 ? (
        <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            No hay matas que coincidan con este filtro.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilterTab('all');
              setLocationFilter('all');
              setSearchQuery('');
            }}
            className="text-xs font-semibold text-[var(--pink-primary)] hover:underline cursor-pointer"
          >
            Mostrar todas las matas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredEvaluations.map((ev) => {
            const { plant } = ev;
            const waterBadge = renderWateringUrgencyLabel(ev);
            const fertBadge = renderFertilizingLabel(ev);
            const isExpanded = Boolean(expandedDetailsIds[plant.id]);

            return (
              <article
                key={plant.id}
                className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl flex flex-col justify-between overflow-hidden"
              >
                {/* Bloque principal de la ficha */}
                <div className="p-5 space-y-3.5">
                  {/* Título y acciones rápidas de edición */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
                          {plant.name}
                        </h2>
                        {plant.species && (
                          <span className="text-xs italic text-[var(--text-secondary)] truncate">
                            {plant.species}
                          </span>
                        )}
                      </div>

                      {/* Metadatos limpios sin píldoras */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span>{plant.location}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Sun className="w-3 h-3 shrink-0" />
                          <span>{getLightLevelLabel(plant.lightLevel)}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            plant.healthStatus === 'healthy'
                              ? 'text-[var(--income-color)]'
                              : plant.healthStatus === 'attention'
                                ? 'text-[var(--expense-color)]'
                                : 'text-[var(--warning-color)]'
                          }`}
                        >
                          {plant.healthStatus === 'healthy' ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                          )}
                          <span>{getHealthStatusLabel(plant.healthStatus)}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSinglePlantNotify(plant)}
                        title={
                          plant.notifyWatering === false
                            ? 'Activar recordatorio de riego para esta mata'
                            : plant.reminderTime
                              ? `Recordatorio activo (${plant.reminderTime}) · Clic para silenciar`
                              : 'Recordatorio activo · Clic para silenciar'
                        }
                        aria-label={
                          plant.notifyWatering === false
                            ? `Activar notificaciones de ${plant.name}`
                            : `Silenciar notificaciones de ${plant.name}`
                        }
                        className={`p-2 rounded-xl transition-colors cursor-pointer ${
                          plant.notifyWatering === false
                            ? 'text-[var(--text-secondary)]/50 hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                            : 'text-[var(--income-color)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        {plant.notifyWatering === false ? (
                          <BellOff className="w-4 h-4" />
                        ) : (
                          <BellRing className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(plant)}
                        title="Editar ficha de mata"
                        aria-label={`Editar ${plant.name}`}
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlant(plant)}
                        title="Eliminar mata"
                        aria-label={`Eliminar ${plant.name}`}
                        className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Línea divisoria: Riego y Abono */}
                  <div className="pt-3 border-t border-[var(--border-divider)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {/* Riego */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-secondary)] inline-flex items-center gap-1">
                          <Droplets className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                          <span>Riego cada {plant.wateringFrequencyDays}d</span>
                        </span>
                        <span className={`font-semibold font-mono-tabular ${waterBadge.colorClass}`}>
                          {waterBadge.text}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] flex items-center justify-between gap-2">
                        <span>Últ: {formatPlantShortDate(plant.lastWateredDate)}</span>
                        <span className="text-[var(--text-primary)] font-medium">
                          Próx: {formatPlantShortDate(plant.nextWateringDate)}
                        </span>
                      </div>
                    </div>

                    {/* Abono / Fertilizante */}
                    <div className="space-y-1 sm:border-l sm:border-[var(--border-divider)] sm:pl-3">
                      {fertBadge ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)] inline-flex items-center gap-1 truncate">
                              <Sparkles className="w-3.5 h-3.5 text-[var(--income-color)] shrink-0" />
                              <span className="truncate">
                                {plant.fertilizerType
                                  ? plant.fertilizerType
                                  : `Abono c/${plant.fertilizingFrequencyDays}d`}
                              </span>
                            </span>
                            <span className={`font-semibold font-mono-tabular shrink-0 ${fertBadge.colorClass}`}>
                              {fertBadge.text}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] flex items-center justify-between gap-2">
                            <span>
                              Últ: {formatPlantShortDate(plant.lastFertilizedDate)}
                            </span>
                            <span className="text-[var(--text-primary)] font-medium">
                              Próx: {formatPlantShortDate(plant.nextFertilizingDate)}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="text-[11px] text-[var(--text-secondary)] flex flex-col justify-center h-full">
                          <span>Sin calendario de abono</span>
                          {plant.estimatedInvestmentUsd &&
                          plant.estimatedInvestmentUsd > 0 ? (
                            <span className="font-mono-tabular text-[var(--text-primary)] font-medium mt-0.5">
                              Invertido: {formatMoneySafe(plant.estimatedInvestmentUsd)}
                            </span>
                          ) : (
                            <span className="opacity-75">
                              Puedes registrarlo en "+ Evento"
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Guía rápida de cuidados (resumen visible) */}
                  {(plant.careGuide || plant.substrate) && (
                    <div className="pt-2.5 border-t border-[var(--border-divider)] text-xs space-y-1">
                      {plant.substrate && (
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          <strong className="text-[var(--text-primary)] font-medium">
                            Sustrato:
                          </strong>{' '}
                          {plant.substrate}
                        </div>
                      )}
                      {plant.careGuide && (
                        <p className="text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                          {plant.careGuide}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Acciones rápidas en 1 clic */}
                  <div className="pt-2.5 border-t border-[var(--border-divider)] flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickWater(plant)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        ev.wateringUrgency === 'overdue' ||
                        ev.wateringUrgency === 'today'
                          ? 'bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white'
                          : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      <Droplets className="w-3.5 h-3.5" />
                      <span>Regar hoy</span>
                    </button>

                    {(ev.wateringUrgency === 'overdue' ||
                      ev.wateringUrgency === 'today' ||
                      ev.wateringUrgency === 'upcoming') && (
                      <div className="inline-flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => handlePostponeWater(plant, 1)}
                          title="Posponer riego 1 día si la tierra sigue húmeda"
                          className="px-2.5 py-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          +1d
                        </button>
                        <span className="h-4 w-px bg-[var(--border-hairline)]" />
                        <button
                          type="button"
                          onClick={() => handlePostponeWater(plant, 2)}
                          title="Posponer riego 2 días si llovió o sigue húmeda"
                          className="px-2.5 py-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          +2d
                        </button>
                      </div>
                    )}

                    {plant.fertilizingFrequencyDays &&
                      plant.fertilizingFrequencyDays > 0 && (
                        <button
                          type="button"
                          onClick={() => handleQuickFertilize(plant)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            ev.fertilizingUrgency === 'overdue' ||
                            ev.fertilizingUrgency === 'today'
                              ? 'bg-[var(--income-color)] text-white hover:opacity-90'
                              : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Abonar hoy</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => openLogModal(plant, 'fertilize')}
                      className="px-3 py-2 rounded-xl text-xs font-medium bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
                      <span>Evento / Gasto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleDetails(plant.id)}
                      className="ml-auto px-2.5 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Bitácora ({plant.logs?.length || 0})</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Sección expandible: guía completa + historial / gastos */}
                {isExpanded && (
                  <div className="px-5 py-4 bg-[var(--surface-subtle)] border-t border-[var(--border-hairline)] space-y-3 text-xs">
                    {plant.careGuide && (
                      <div className="space-y-1">
                        <span className="font-semibold text-[var(--text-primary)] block">
                          Guía completa de cuidados
                        </span>
                        <p className="text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                          {plant.careGuide}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-divider)]">
                      <span>
                        {plant.acquiredDate
                          ? `En casa desde ${formatPlantShortDate(plant.acquiredDate)}`
                          : 'Bitácora reciente'}
                      </span>
                      <span className="font-mono-tabular">
                        Inversión acumulada:{' '}
                        <strong className="text-[var(--text-primary)]">
                          {formatMoneySafe(plant.estimatedInvestmentUsd || 0)}
                        </strong>
                      </span>
                    </div>

                    {(plant.logs || []).length === 0 ? (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Aún no hay registros en la bitácora de esta mata.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border-divider)]">
                        {(plant.logs || []).slice(0, 8).map((log) => (
                          <li
                            key={log.id}
                            className="py-2 flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                  {formatPlantShortDate(log.date)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-[var(--pink-primary)]">
                                  {getCareLogTypeLabel(log.type)}
                                </span>
                                {log.costUsd && log.costUsd > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                      {formatMoneySafe(log.costUsd)}
                                    </span>
                                  </>
                                )}
                              </div>
                              {log.notes && (
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  {log.notes}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteLog(plant, log)}
                              title="Eliminar registro"
                              aria-label="Eliminar registro de bitácora"
                              className="p-1 text-[var(--text-secondary)] hover:text-[var(--expense-color)] transition-colors shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Crear o Editar Mata */}
      {plantModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setPlantModalOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2.5">
                <Sprout className="w-5 h-5 text-[var(--income-color)]" />
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {editingPlant
                      ? `Editar: ${editingPlant.name}`
                      : 'Agregar nueva mata'}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Define frecuencia de riego, luz, cuidados y abono opcional.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPlantModalOpen(false)}
                aria-label="Cerrar modal"
                className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSavePlant}
              className="p-6 space-y-5 max-h-[80vh] overflow-y-auto text-xs"
            >
              {/* Nombre y Especie */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Nombre de la mata *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Ej. Monstera, Lengua de suegra, Helecho"
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Especie o apodo (opcional)
                  </label>
                  <input
                    type="text"
                    value={speciesInput}
                    onChange={(e) => setSpeciesInput(e.target.value)}
                    placeholder="Ej. Monstera deliciosa / La consentida"
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>

              {/* Ubicación, Luz y Estado */}
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Ubicación en casa *
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {LOCATION_PRESETS.map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setLocationInput(loc)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          locationInput === loc
                            ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {loc}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={locationInput}
                    onChange={(e) => setLocationInput(e.target.value)}
                    placeholder="O escribe otra ubicación..."
                    className="w-full px-3.5 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">
                      Nivel de luz
                    </label>
                    <select
                      value={lightLevelInput}
                      onChange={(e) =>
                        setLightLevelInput(e.target.value as PlantLightLevel)
                      }
                      className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    >
                      <option value="full_sun">Sol directo</option>
                      <option value="indirect_light">Luz indirecta</option>
                      <option value="partial_shade">Semisombra / Sombra</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">
                      Estado actual
                    </label>
                    <select
                      value={healthStatusInput}
                      onChange={(e) =>
                        setHealthStatusInput(
                          e.target.value as PlantHealthStatus
                        )
                      }
                      className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    >
                      <option value="healthy">Saludable</option>
                      <option value="attention">Necesita atención</option>
                      <option value="recovering">En recuperación</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Calendario de Riego */}
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-[var(--pink-primary)]" />
                    <span>Frecuencia y calendario de riego</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {WATER_FREQ_PRESETS.map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => {
                          const dStr = String(days);
                          setWateringFreqInput(dStr);
                          handleWateringScheduleFieldChange(
                            dStr,
                            lastWateredInput
                          );
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-mono-tabular font-medium border transition-colors cursor-pointer ${
                          Number(wateringFreqInput) === days
                            ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                            : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                        }`}
                      >
                        {days}d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Cada cuántos días *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="365"
                      required
                      value={wateringFreqInput}
                      onChange={(e) => {
                        setWateringFreqInput(e.target.value);
                        handleWateringScheduleFieldChange(
                          e.target.value,
                          lastWateredInput
                        );
                      }}
                      className="w-full px-3 py-2 font-mono-tabular font-bold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Último riego
                    </label>
                    <input
                      type="date"
                      value={lastWateredInput}
                      onChange={(e) => {
                        setLastWateredInput(e.target.value);
                        handleWateringScheduleFieldChange(
                          wateringFreqInput,
                          e.target.value
                        );
                      }}
                      className="w-full px-3 py-2 font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Próximo riego
                    </label>
                    <input
                      type="date"
                      value={nextWateringInput}
                      onChange={(e) => setNextWateringInput(e.target.value)}
                      className="w-full px-3 py-2 font-mono-tabular font-semibold bg-[var(--surface)] text-[var(--pink-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>
                </div>

                {/* Preferencia individual de notificación */}
                <div className="pt-2.5 border-t border-[var(--border-divider)] flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={notifyWateringInput}
                      onChange={(e) => setNotifyWateringInput(e.target.checked)}
                      className="w-4 h-4 accent-[var(--pink-primary)] cursor-pointer"
                    />
                    <span>Avisarme cuando toque regar esta mata</span>
                  </label>

                  {notifyWateringInput && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span>Hora (opc.):</span>
                      <input
                        type="time"
                        value={plantReminderTimeInput}
                        onChange={(e) => setPlantReminderTimeInput(e.target.value)}
                        title="Si lo dejas vacío usa la hora general de Mis Matas"
                        className="px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-input)] text-xs font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Seguimiento opcional de Abono / Fertilizante */}
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[var(--income-color)]" />
                    <span>Llevar calendario de abono / fertilizante</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={trackFertilizer}
                    onChange={(e) => setTrackFertilizer(e.target.checked)}
                    className="w-4 h-4 accent-[var(--pink-primary)] cursor-pointer"
                  />
                </label>

                {trackFertilizer && (
                  <div className="space-y-3 pt-2 border-t border-[var(--border-divider)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Frecuencia rápida de abonado:
                      </span>
                      <div className="flex items-center gap-1">
                        {FERT_FREQ_PRESETS.map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              const dStr = String(days);
                              setFertilizerFreqInput(dStr);
                              handleFertilizingScheduleFieldChange(
                                dStr,
                                lastFertilizedInput
                              );
                            }}
                            className={`px-2 py-1 rounded-lg text-[11px] font-mono-tabular font-medium border transition-colors cursor-pointer ${
                              Number(fertilizerFreqInput) === days
                                ? 'bg-[var(--income-color)] text-white border-[var(--income-color)]'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            {days}d
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                          Tipo de abono / fertilizante
                        </label>
                        <input
                          type="text"
                          value={fertilizerTypeInput}
                          onChange={(e) =>
                            setFertilizerTypeInput(e.target.value)
                          }
                          placeholder="Ej. Humus de lombriz, NPK 20-20-20"
                          className="w-full px-3 py-2 bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                          Cada cuántos días abonar
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="365"
                          value={fertilizerFreqInput}
                          onChange={(e) => {
                            setFertilizerFreqInput(e.target.value);
                            handleFertilizingScheduleFieldChange(
                              e.target.value,
                              lastFertilizedInput
                            );
                          }}
                          className="w-full px-3 py-2 font-mono-tabular font-bold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                          Último abono
                        </label>
                        <input
                          type="date"
                          value={lastFertilizedInput}
                          onChange={(e) => {
                            setLastFertilizedInput(e.target.value);
                            handleFertilizingScheduleFieldChange(
                              fertilizerFreqInput,
                              e.target.value
                            );
                          }}
                          className="w-full px-3 py-2 font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                          Próximo abono
                        </label>
                        <input
                          type="date"
                          value={nextFertilizingInput}
                          onChange={(e) =>
                            setNextFertilizingInput(e.target.value)
                          }
                          className="w-full px-3 py-2 font-mono-tabular font-semibold bg-[var(--surface)] text-[var(--income-color)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Guía de cuidados y sustrato */}
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Sustrato / drenaje recomendado (opcional)
                  </label>
                  <input
                    type="text"
                    value={substrateInput}
                    onChange={(e) => setSubstrateInput(e.target.value)}
                    placeholder="Ej. Tierra negra + perlita + fibra de coco (buen drenaje)"
                    className="w-full px-3.5 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    ¿Cómo debe cuidarse? (guía personal)
                  </label>
                  <textarea
                    rows={3}
                    value={careGuideInput}
                    onChange={(e) => setCareGuideInput(e.target.value)}
                    placeholder="Ej. Regar solo cuando los primeros 2 cm de tierra estén secos. Pulverizar hojas 1 vez a la semana. No dejar agua estancada en el plato."
                    className="w-full px-3.5 py-2.5 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)] leading-relaxed"
                  />
                </div>
              </div>

              {/* Fecha de adquisición e inversión opcional */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-divider)]">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Fecha llegada / compra (opc.)
                  </label>
                  <input
                    type="date"
                    value={acquiredDateInput}
                    onChange={(e) => setAcquiredDateInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                    Inversión estimada en esta mata (opcional, no toca tus saldos)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={initialInvestAmountInput}
                      onChange={(e) =>
                        setInitialInvestAmountInput(e.target.value)
                      }
                      placeholder="0.00"
                      className="flex-1 px-3 py-2 font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                    <select
                      value={initialInvestCurrency}
                      onChange={(e) =>
                        setInitialInvestCurrency(e.target.value as CurrencyCode)
                      }
                      disabled={Boolean(editingPlant)}
                      className="px-3 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none disabled:opacity-60"
                    >
                      <option value="USD">USD</option>
                      {!editingPlant && <option value="VES">Bs</option>}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-divider)]">
                <button
                  type="button"
                  onClick={() => setPlantModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingPlant ? 'Guardar cambios' : 'Guardar mata'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar evento / abono / poda / gasto */}
      {logModalPlant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setLogModalPlant(null)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-md shadow-xl overflow-hidden my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)]">
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Registrar en bitácora: {logModalPlant.name}
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Abono, poda, trasplante, observación o insumo comprado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLogModalPlant(null)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCareLog} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Tipo de evento
                  </label>
                  <select
                    value={logTypeInput}
                    onChange={(e) =>
                      setLogTypeInput(e.target.value as PlantCareLogType)
                    }
                    className="w-full px-3 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  >
                    <option value="fertilize">Abono / Fertilizante</option>
                    <option value="water">Riego</option>
                    <option value="prune">Poda / Limpieza</option>
                    <option value="repot">Cambio de maceta</option>
                    <option value="expense">Inversión / Insumo</option>
                    <option value="note">Observación</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[var(--text-primary)] mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={logDateInput}
                    onChange={(e) => setLogDateInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">
                  Detalle o nota
                </label>
                <textarea
                  rows={2}
                  value={logNotesInput}
                  onChange={(e) => setLogNotesInput(e.target.value)}
                  placeholder="Ej. Apliqué humus líquido, maceta de barro 20 cm, hoja nueva..."
                  className="w-full px-3 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">
                  Costo opcional del insumo (solo para historial de jardín)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={logCostAmountInput}
                    onChange={(e) => setLogCostAmountInput(e.target.value)}
                    placeholder="0.00 (opcional)"
                    className="flex-1 px-3 py-2 font-mono-tabular bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <select
                    value={logCostCurrency}
                    onChange={(e) =>
                      setLogCostCurrency(e.target.value as CurrencyCode)
                    }
                    className="px-3 py-2 bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl focus:outline-none"
                  >
                    <option value="USD">USD</option>
                    <option value="VES">Bs</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-divider)]">
                <button
                  type="button"
                  onClick={() => setLogModalPlant(null)}
                  className="px-4 py-2 rounded-xl font-medium text-[var(--text-secondary)] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors cursor-pointer"
                >
                  Guardar registro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
