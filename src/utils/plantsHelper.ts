import {
  PlantCareLog,
  PlantCareLogType,
  PlantHealthStatus,
  PlantItem,
  PlantLightLevel,
} from '../types/finance';
import { obtenerFechaLocalIso } from './calculations';

export type PlantCareUrgency = 'overdue' | 'today' | 'upcoming' | 'ok' | 'none';

export interface PlantStatusEvaluation {
  plant: PlantItem;
  daysUntilWatering: number;
  wateringUrgency: Exclude<PlantCareUrgency, 'none'>;
  daysUntilFertilizing: number | null;
  fertilizingUrgency: PlantCareUrgency;
  isDueTodayOrOverdue: boolean;
  urgencyScore: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoUtcMidnight(isoDate: string): number {
  if (!ISO_DATE_RE.test(isoDate)) {
    const today = obtenerFechaLocalIso();
    const [y, m, d] = today.split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const baseMs = parseIsoUtcMidnight(isoDate);
  const safeDays = Number.isFinite(days) ? Math.round(days) : 0;
  const next = new Date(baseMs + safeDays * 86400000);
  const yyyy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const fromMs = parseIsoUtcMidnight(fromIso);
  const toMs = parseIsoUtcMidnight(toIso);
  return Math.round((toMs - fromMs) / 86400000);
}

export function formatPlantShortDate(isoDate: string | null | undefined): string {
  if (!isoDate || !ISO_DATE_RE.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function getLightLevelLabel(level: PlantLightLevel): string {
  switch (level) {
    case 'full_sun':
      return 'Sol directo';
    case 'indirect_light':
      return 'Luz indirecta';
    case 'partial_shade':
      return 'Semisombra / Sombra';
    default:
      return 'Luz indirecta';
  }
}

export function getHealthStatusLabel(status: PlantHealthStatus): string {
  switch (status) {
    case 'healthy':
      return 'Saludable';
    case 'attention':
      return 'Necesita atención';
    case 'recovering':
      return 'En recuperación';
    default:
      return 'Saludable';
  }
}

export function getCareLogTypeLabel(type: PlantCareLogType): string {
  switch (type) {
    case 'water':
      return 'Riego';
    case 'fertilize':
      return 'Abono / Fertilizante';
    case 'prune':
      return 'Poda / Limpieza';
    case 'repot':
      return 'Cambio de maceta';
    case 'expense':
      return 'Inversión / Insumo';
    case 'note':
    default:
      return 'Observación';
  }
}

export function evaluatePlantStatus(
  plant: PlantItem,
  todayIso: string = obtenerFechaLocalIso()
): PlantStatusEvaluation {
  const daysUntilWatering = diffCalendarDays(todayIso, plant.nextWateringDate);
  let wateringUrgency: Exclude<PlantCareUrgency, 'none'> = 'ok';
  if (daysUntilWatering < 0) {
    wateringUrgency = 'overdue';
  } else if (daysUntilWatering === 0) {
    wateringUrgency = 'today';
  } else if (daysUntilWatering === 1) {
    wateringUrgency = 'upcoming';
  }

  let daysUntilFertilizing: number | null = null;
  let fertilizingUrgency: PlantCareUrgency = 'none';

  if (
    plant.fertilizingFrequencyDays &&
    plant.fertilizingFrequencyDays > 0 &&
    plant.nextFertilizingDate
  ) {
    daysUntilFertilizing = diffCalendarDays(todayIso, plant.nextFertilizingDate);
    if (daysUntilFertilizing < 0) {
      fertilizingUrgency = 'overdue';
    } else if (daysUntilFertilizing === 0) {
      fertilizingUrgency = 'today';
    } else if (daysUntilFertilizing <= 2) {
      fertilizingUrgency = 'upcoming';
    } else {
      fertilizingUrgency = 'ok';
    }
  }

  const isDueTodayOrOverdue =
    wateringUrgency === 'overdue' ||
    wateringUrgency === 'today' ||
    fertilizingUrgency === 'overdue' ||
    fertilizingUrgency === 'today';

  // Prioridad de ordenamiento: menor puntaje = aparece más arriba
  let urgencyScore = daysUntilWatering * 10;
  if (wateringUrgency === 'overdue') {
    urgencyScore = -1000 + daysUntilWatering * 10;
  } else if (wateringUrgency === 'today') {
    urgencyScore = -500;
  } else if (fertilizingUrgency === 'overdue' || fertilizingUrgency === 'today') {
    urgencyScore = -250;
  }
  if (plant.healthStatus === 'attention') {
    urgencyScore -= 5;
  }

  return {
    plant,
    daysUntilWatering,
    wateringUrgency,
    daysUntilFertilizing,
    fertilizingUrgency,
    isDueTodayOrOverdue,
    urgencyScore,
  };
}

export function sortPlantsByUrgency(
  plants: PlantItem[],
  todayIso: string = obtenerFechaLocalIso()
): PlantStatusEvaluation[] {
  return plants
    .map((p) => evaluatePlantStatus(p, todayIso))
    .sort((a, b) => {
      if (a.urgencyScore !== b.urgencyScore) {
        return a.urgencyScore - b.urgencyScore;
      }
      return a.plant.name.localeCompare(b.plant.name, 'es');
    });
}

export function registerPlantWatering(
  plant: PlantItem,
  dateIso: string = obtenerFechaLocalIso(),
  notes?: string
): PlantItem {
  const freq = Math.max(1, Math.round(plant.wateringFrequencyDays || 1));
  const nextDate = addDaysToIsoDate(dateIso, freq);
  const newLog: PlantCareLog = {
    id: `plog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: dateIso,
    type: 'water',
    notes: notes?.trim() || 'Riego completado',
    createdAt: new Date().toISOString(),
  };
  return {
    ...plant,
    lastWateredDate: dateIso,
    nextWateringDate: nextDate,
    logs: [newLog, ...(plant.logs || [])].slice(0, 60),
    updatedAt: new Date().toISOString(),
  };
}

export function postponePlantWatering(
  plant: PlantItem,
  extraDays: number,
  todayIso: string = obtenerFechaLocalIso(),
  notes?: string
): PlantItem {
  const safeDays = Math.max(1, Math.round(extraDays));
  const baseDate =
    diffCalendarDays(todayIso, plant.nextWateringDate) >= 0
      ? plant.nextWateringDate
      : todayIso;
  const nextDate = addDaysToIsoDate(baseDate, safeDays);
  const newLog: PlantCareLog = {
    id: `plog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: todayIso,
    type: 'note',
    notes:
      notes?.trim() ||
      `Riego pospuesto +${safeDays} ${safeDays === 1 ? 'día' : 'días'} (sustrato aún húmedo)`,
    createdAt: new Date().toISOString(),
  };
  return {
    ...plant,
    nextWateringDate: nextDate,
    logs: [newLog, ...(plant.logs || [])].slice(0, 60),
    updatedAt: new Date().toISOString(),
  };
}

export function registerPlantFertilizing(
  plant: PlantItem,
  dateIso: string = obtenerFechaLocalIso(),
  notes?: string
): PlantItem {
  const freq =
    plant.fertilizingFrequencyDays && plant.fertilizingFrequencyDays > 0
      ? Math.round(plant.fertilizingFrequencyDays)
      : null;
  const nextDate = freq ? addDaysToIsoDate(dateIso, freq) : null;
  const label = plant.fertilizerType?.trim()
    ? `Abonado con ${plant.fertilizerType.trim()}`
    : 'Abono / fertilizante aplicado';
  const newLog: PlantCareLog = {
    id: `plog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    date: dateIso,
    type: 'fertilize',
    notes: notes?.trim() || label,
    createdAt: new Date().toISOString(),
  };
  return {
    ...plant,
    lastFertilizedDate: dateIso,
    nextFertilizingDate: nextDate,
    logs: [newLog, ...(plant.logs || [])].slice(0, 60),
    updatedAt: new Date().toISOString(),
  };
}
