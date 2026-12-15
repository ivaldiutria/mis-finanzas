import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Gauge,
  GitBranch,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppCredit,
  CreditLimitScope,
  CreditLineLimit,
  CreditPurchase,
} from '../types/finance';
import { formatearMonto } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { obtenerEstadoAbonosCuotaCompra } from '../utils/installmentsController';
import { obtenerEstadoAbonosCuotaCreditoApp } from '../utils/appCreditsController';

export interface PlatformUsageStat {
  key: string;
  platformName: string;
  usedUsd: number;
  totalWithFeesUsd?: number;
  activeCount: number;
}

export interface ComputedCreditLineStat {
  limit: CreditLineLimit;
  displayName: string;
  usedUsd: number;
  totalWithFeesUsd?: number;
  activeCount: number;
  availableUsd: number;
  pct: number;
  isOver: boolean;
  isDanger: boolean;
  isWarning: boolean;
}

export interface UnassignedUsageGroup {
  rawKey: string;
  rawName: string;
  usedUsd: number;
  activeCount: number;
  candidateLimits: CreditLineLimit[];
}

export function normalizePlatformKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function formatCreditLineLabel(
  platformName: string,
  lineName?: string
): string {
  const base = platformName.trim();
  const sub = lineName?.trim();
  return sub ? `${base} · ${sub}` : base;
}

export function getLimitDisplayName(
  limit: Pick<CreditLineLimit, 'platformName' | 'lineName'>
): string {
  return formatCreditLineLabel(limit.platformName, limit.lineName);
}

function roundUsd(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function buildInstallmentsPlatformUsage(
  creditPurchases: CreditPurchase[] = []
): PlatformUsageStat[] {
  const map = new Map<string, PlatformUsageStat>();

  for (const purchase of creditPurchases) {
    const rawName = (purchase.storeOrPlatform || 'Otros').trim() || 'Otros';
    const key = normalizePlatformKey(rawName);
    let pendingUsd = 0;

    for (const inst of purchase.installments || []) {
      if (inst.status === 'pending') {
        pendingUsd += obtenerEstadoAbonosCuotaCompra(inst).remainingUsd;
      }
    }

    const existing = map.get(key);
    if (existing) {
      existing.usedUsd = roundUsd(existing.usedUsd + pendingUsd);
      if (purchase.status === 'active' && pendingUsd > 0) {
        existing.activeCount += 1;
      }
    } else {
      map.set(key, {
        key,
        platformName: rawName,
        usedUsd: roundUsd(pendingUsd),
        activeCount: purchase.status === 'active' && pendingUsd > 0 ? 1 : 0,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.usedUsd - a.usedUsd);
}

export function buildAppCreditsPlatformUsage(
  appCredits: AppCredit[] = []
): PlatformUsageStat[] {
  const map = new Map<string, PlatformUsageStat>();

  for (const credit of appCredits) {
    const rawName = (credit.appName || 'App').trim() || 'App';
    const key = normalizePlatformKey(rawName);
    let pendingPrincipalUsd = 0;
    let pendingTotalUsd = 0;

    for (const inst of credit.installments || []) {
      if (inst.status === 'pending') {
        const { remainingUsd } = obtenerEstadoAbonosCuotaCreditoApp(inst);
        const ratioRemaining =
          inst.totalInstallmentAmountUsd > 0
            ? remainingUsd / inst.totalInstallmentAmountUsd
            : 1;
        pendingPrincipalUsd += inst.principalAmountUsd * ratioRemaining;
        pendingTotalUsd += remainingUsd;
      }
    }

    const existing = map.get(key);
    if (existing) {
      existing.usedUsd = roundUsd(existing.usedUsd + pendingPrincipalUsd);
      existing.totalWithFeesUsd = roundUsd(
        (existing.totalWithFeesUsd || 0) + pendingTotalUsd
      );
      if (credit.status === 'active' && pendingTotalUsd > 0) {
        existing.activeCount += 1;
      }
    } else {
      map.set(key, {
        key,
        platformName: rawName,
        usedUsd: roundUsd(pendingPrincipalUsd),
        totalWithFeesUsd: roundUsd(pendingTotalUsd),
        activeCount: credit.status === 'active' && pendingTotalUsd > 0 ? 1 : 0,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => b.usedUsd - a.usedUsd);
}

/**
 * Empareja cada registro (Compra o Crédito de App) con su línea creada exacta:
 * 1. Primero por creditLineId exacto.
 * 2. Luego por nombre completo exacto ("Cashea · Cotidiana").
 * 3. Luego, si existe una sola línea para esa plataforma padre sin sub-línea ("Ubii App"), la asigna ahí.
 */
function resolveRecordToScopedLimit(
  scopedLimits: CreditLineLimit[],
  creditLineId: string | undefined,
  rawPlatformName: string
): CreditLineLimit | undefined {
  if (creditLineId) {
    const byId = scopedLimits.find((l) => l.id === creditLineId);
    if (byId) return byId;
  }

  const rawKey = normalizePlatformKey(rawPlatformName);
  if (!rawKey) return undefined;

  const byDisplay = scopedLimits.find(
    (l) => normalizePlatformKey(getLimitDisplayName(l)) === rawKey
  );
  if (byDisplay) return byDisplay;

  const matchingParent = scopedLimits.filter(
    (l) => normalizePlatformKey(l.platformName) === rawKey
  );
  if (matchingParent.length === 1 && !matchingParent[0].lineName?.trim()) {
    return matchingParent[0];
  }

  return undefined;
}

export function buildScopedLineStats(params: {
  scope: CreditLimitScope;
  creditLineLimits: CreditLineLimit[];
  creditPurchases?: CreditPurchase[];
  appCredits?: AppCredit[];
}): {
  lineStats: ComputedCreditLineStat[];
  unassignedGroups: UnassignedUsageGroup[];
} {
  const {
    scope,
    creditLineLimits,
    creditPurchases = [],
    appCredits = [],
  } = params;
  const scopedLimits = (creditLineLimits || []).filter(
    (lim) => lim.scope === scope
  );

  const usedMap = new Map<string, number>();
  const feesTotalMap = new Map<string, number>();
  const activeCountMap = new Map<string, number>();
  const unassignedMap = new Map<
    string,
    { rawName: string; usedUsd: number; activeCount: number }
  >();

  if (scope === 'installments') {
    for (const purchase of creditPurchases) {
      const rawName = (purchase.storeOrPlatform || 'Otros').trim() || 'Otros';
      let pendingUsd = 0;
      for (const inst of purchase.installments || []) {
        if (inst.status === 'pending') {
          pendingUsd += obtenerEstadoAbonosCuotaCompra(inst).remainingUsd;
        }
      }
      const isActive = purchase.status === 'active' && pendingUsd > 0;
      const matched = resolveRecordToScopedLimit(
        scopedLimits,
        purchase.creditLineId,
        rawName
      );
      if (matched) {
        usedMap.set(matched.id, roundUsd((usedMap.get(matched.id) || 0) + pendingUsd));
        if (isActive) {
          activeCountMap.set(
            matched.id,
            (activeCountMap.get(matched.id) || 0) + 1
          );
        }
      } else if (pendingUsd > 0) {
        const rawKey = normalizePlatformKey(rawName);
        const cur = unassignedMap.get(rawKey);
        if (cur) {
          cur.usedUsd = roundUsd(cur.usedUsd + pendingUsd);
          if (isActive) cur.activeCount += 1;
        } else {
          unassignedMap.set(rawKey, {
            rawName,
            usedUsd: roundUsd(pendingUsd),
            activeCount: isActive ? 1 : 0,
          });
        }
      }
    }
  } else {
    for (const credit of appCredits) {
      const rawName = (credit.appName || 'App').trim() || 'App';
      let pendingPrincipalUsd = 0;
      let pendingTotalUsd = 0;
      for (const inst of credit.installments || []) {
        if (inst.status === 'pending') {
          const { remainingUsd } = obtenerEstadoAbonosCuotaCreditoApp(inst);
          const ratio =
            inst.totalInstallmentAmountUsd > 0
              ? remainingUsd / inst.totalInstallmentAmountUsd
              : 1;
          pendingPrincipalUsd += inst.principalAmountUsd * ratio;
          pendingTotalUsd += remainingUsd;
        }
      }
      const isActive = credit.status === 'active' && pendingTotalUsd > 0;
      const matched = resolveRecordToScopedLimit(
        scopedLimits,
        credit.creditLineId,
        rawName
      );
      if (matched) {
        usedMap.set(
          matched.id,
          roundUsd((usedMap.get(matched.id) || 0) + pendingPrincipalUsd)
        );
        feesTotalMap.set(
          matched.id,
          roundUsd((feesTotalMap.get(matched.id) || 0) + pendingTotalUsd)
        );
        if (isActive) {
          activeCountMap.set(
            matched.id,
            (activeCountMap.get(matched.id) || 0) + 1
          );
        }
      } else if (pendingTotalUsd > 0) {
        const rawKey = normalizePlatformKey(rawName);
        const cur = unassignedMap.get(rawKey);
        if (cur) {
          cur.usedUsd = roundUsd(cur.usedUsd + pendingPrincipalUsd);
          if (isActive) cur.activeCount += 1;
        } else {
          unassignedMap.set(rawKey, {
            rawName,
            usedUsd: roundUsd(pendingPrincipalUsd),
            activeCount: isActive ? 1 : 0,
          });
        }
      }
    }
  }

  const lineStats: ComputedCreditLineStat[] = scopedLimits.map((lim) => {
    const usedUsd = usedMap.get(lim.id) || 0;
    const availableUsd = roundUsd(lim.limitUsd - usedUsd);
    const pct =
      lim.limitUsd > 0 ? Math.round((usedUsd / lim.limitUsd) * 100) : 0;
    const isOver = availableUsd < 0;
    const isDanger = pct >= 90 || isOver;
    const isWarning = !isDanger && pct >= 70;
    return {
      limit: lim,
      displayName: getLimitDisplayName(lim),
      usedUsd,
      totalWithFeesUsd:
        scope === 'app_credits' ? feesTotalMap.get(lim.id) || 0 : undefined,
      activeCount: activeCountMap.get(lim.id) || 0,
      availableUsd,
      pct,
      isOver,
      isDanger,
      isWarning,
    };
  });

  const unassignedGroups: UnassignedUsageGroup[] = Array.from(
    unassignedMap.entries()
  ).map(([rawKey, info]) => {
    const candidateLimits = scopedLimits.filter(
      (l) => normalizePlatformKey(l.platformName) === rawKey
    );
    return {
      rawKey,
      rawName: info.rawName,
      usedUsd: info.usedUsd,
      activeCount: info.activeCount,
      candidateLimits,
    };
  });

  return { lineStats, unassignedGroups };
}

export function findMatchingCreditLimit(
  limits: CreditLineLimit[] = [],
  scope: CreditLimitScope,
  platformOrDisplayName: string,
  selectedCreditLineId?: string
): CreditLineLimit | undefined {
  const scoped = limits.filter((lim) => lim.scope === scope);
  return resolveRecordToScopedLimit(
    scoped,
    selectedCreditLineId,
    platformOrDisplayName
  );
}

interface CreditLimitPanelProps {
  scope: CreditLimitScope;
  creditLineLimits: CreditLineLimit[];
  creditPurchases?: CreditPurchase[];
  appCredits?: AppCredit[];
  suggestedPresets: string[];
  activeRate: number | null;
  locale: string;
  onSaveLimit: (payload: {
    id?: string;
    platformName: string;
    lineName?: string;
    scope: CreditLimitScope;
    limitUsd: number;
    defaultInstallments?: number;
    defaultFrequencyDays?: number;
    notes?: string;
  }) => void;
  onDeleteLimit: (id: string, displayName: string) => void;
  onAssignLegacyPlatform?: (
    rawPlatformName: string,
    targetLimit: CreditLineLimit
  ) => void;
}

const QUICK_LINE_SUB_PRESETS: Record<
  CreditLimitScope,
  Array<{ label: string; platformName: string; lineName?: string; defaultInstallments?: number; defaultFrequencyDays?: number }>
> = {
  installments: [
    { label: 'Cashea · Principal', platformName: 'Cashea', lineName: 'Principal', defaultInstallments: 3 },
    { label: 'Cashea · Cotidiana', platformName: 'Cashea', lineName: 'Cotidiana', defaultInstallments: 3 },
    { label: 'Krece', platformName: 'Krece', defaultInstallments: 4 },
    { label: 'Chollo', platformName: 'Chollo', defaultInstallments: 3 },
  ],
  app_credits: [
    { label: 'Ubii App', platformName: 'Ubii App', defaultInstallments: 4, defaultFrequencyDays: 14 },
    { label: 'Avila Pay', platformName: 'Avila Pay', defaultInstallments: 4, defaultFrequencyDays: 15 },
    { label: 'Krece', platformName: 'Krece', defaultInstallments: 6, defaultFrequencyDays: 14 },
    { label: 'Wepa', platformName: 'Wepa', defaultInstallments: 4, defaultFrequencyDays: 15 },
  ],
};

export const CreditLimitPanel: React.FC<CreditLimitPanelProps> = ({
  scope,
  creditLineLimits,
  creditPurchases = [],
  appCredits = [],
  suggestedPresets,
  activeRate,
  locale,
  onSaveLimit,
  onDeleteLimit,
  onAssignLegacyPlatform,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [platformInput, setPlatformInput] = useState('');
  const [lineNameInput, setLineNameInput] = useState('');
  const [limitUsdInput, setLimitUsdInput] = useState('');
  const [defaultInstallmentsInput, setDefaultInstallmentsInput] = useState('');
  const [defaultFrequencyDaysInput, setDefaultFrequencyDaysInput] = useState('');
  const [notesInput, setNotesInput] = useState('');

  const { lineStats, unassignedGroups } = useMemo(
    () =>
      buildScopedLineStats({
        scope,
        creditLineLimits,
        creditPurchases,
        appCredits,
      }),
    [scope, creditLineLimits, creditPurchases, appCredits]
  );

  const scopedLimits = useMemo(
    () => (creditLineLimits || []).filter((lim) => lim.scope === scope),
    [creditLineLimits, scope]
  );

  const totals = useMemo(() => {
    let totalLimit = 0;
    let totalUsed = 0;
    for (const c of lineStats) {
      totalLimit += c.limit.limitUsd;
      totalUsed += c.usedUsd;
    }
    return {
      totalLimit: roundUsd(totalLimit),
      totalUsed: roundUsd(totalUsed),
      totalAvailable: roundUsd(totalLimit - totalUsed),
    };
  }, [lineStats]);

  const openNewForm = (preset?: {
    platformName?: string;
    lineName?: string;
    defaultInstallments?: number;
    defaultFrequencyDays?: number;
  }) => {
    const pName = preset?.platformName?.trim() || '';
    const lName = preset?.lineName?.trim() || '';
    const existing = pName
      ? scopedLimits.find(
          (lim) =>
            normalizePlatformKey(lim.platformName) === normalizePlatformKey(pName) &&
            normalizePlatformKey(lim.lineName || '') === normalizePlatformKey(lName)
        )
      : undefined;

    if (existing) {
      openEditForm(existing);
      return;
    }

    setEditingId(null);
    setPlatformInput(pName);
    setLineNameInput(lName);
    setLimitUsdInput('');
    setDefaultInstallmentsInput(
      preset?.defaultInstallments ? String(preset.defaultInstallments) : ''
    );
    setDefaultFrequencyDaysInput(
      preset?.defaultFrequencyDays ? String(preset.defaultFrequencyDays) : ''
    );
    setNotesInput('');
    setShowForm(true);
  };

  const openEditForm = (limit: CreditLineLimit) => {
    setEditingId(limit.id);
    setPlatformInput(limit.platformName);
    setLineNameInput(limit.lineName || '');
    setLimitUsdInput(String(limit.limitUsd));
    setDefaultInstallmentsInput(
      limit.defaultInstallments ? String(limit.defaultInstallments) : ''
    );
    setDefaultFrequencyDaysInput(
      limit.defaultFrequencyDays ? String(limit.defaultFrequencyDays) : ''
    );
    setNotesInput(limit.notes || '');
    setShowForm(true);
  };

  const resetAndCloseForm = () => {
    setShowForm(false);
    setEditingId(null);
    setPlatformInput('');
    setLineNameInput('');
    setLimitUsdInput('');
    setDefaultInstallmentsInput('');
    setDefaultFrequencyDaysInput('');
    setNotesInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = platformInput.trim();
    const parsedLimit = Number(limitUsdInput.replace(',', '.'));
    if (!cleanName || !Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      return;
    }
    const parsedInst = Number(defaultInstallmentsInput);
    const parsedFreq = Number(defaultFrequencyDaysInput);

    onSaveLimit({
      id: editingId || undefined,
      platformName: cleanName,
      lineName: lineNameInput.trim() || undefined,
      scope,
      limitUsd: roundUsd(parsedLimit),
      defaultInstallments:
        Number.isFinite(parsedInst) && parsedInst >= 1
          ? Math.min(48, Math.round(parsedInst))
          : undefined,
      defaultFrequencyDays:
        scope === 'app_credits' && Number.isFinite(parsedFreq) && parsedFreq >= 1
          ? Math.min(365, Math.round(parsedFreq))
          : undefined,
      notes: notesInput.trim() || undefined,
    });
    resetAndCloseForm();
  };

  const quickPresets = QUICK_LINE_SUB_PRESETS[scope];
  const fallbackPresets = useMemo(() => {
    const base = new Set(quickPresets.map((q) => normalizePlatformKey(q.platformName)));
    return suggestedPresets.filter((s) => !base.has(normalizePlatformKey(s)));
  }, [quickPresets, suggestedPresets]);

  return (
    <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
      {/* Cabecera compacta */}
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--pink-light)]/50 border border-[var(--pink-primary)]/20 flex items-center justify-center text-[var(--pink-primary)] shrink-0">
            <Gauge className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
              Apps de Crédito y Líneas de Cupo
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              {scope === 'app_credits'
                ? 'Crea tus apps con su cupo aprobado y selecciónalas directo al registrar un crédito.'
                : 'Crea tus plataformas y sub-líneas (ej. Cashea Principal / Cotidiana) con límites independientes.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {lineStats.length > 0 && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular">
              <span className="text-[var(--text-secondary)]">Cupo libre:</span>
              <span
                className={`font-bold ${
                  totals.totalAvailable < 0
                    ? 'text-[var(--expense-color)]'
                    : 'text-[var(--income-color)]'
                }`}
              >
                {displayMonto(totals.totalAvailable, 'USD', locale)}
              </span>
              <span className="text-[var(--text-secondary)]">
                / {displayMonto(totals.totalLimit, 'USD', locale)}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              showForm ? resetAndCloseForm() : openNewForm(quickPresets[0])
            }
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              showForm
                ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)]'
                : 'bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)]'
            }`}
          >
            {showForm ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Cerrar</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva app / línea</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Formulario inline para crear o editar una App / Línea de crédito */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-4 sm:p-5 bg-[var(--surface-subtle)]/55 border-b border-[var(--border-hairline)] space-y-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[var(--text-secondary)] mr-1">
              Plantillas rápidas:
            </span>
            {quickPresets.map((preset) => {
              const active =
                normalizePlatformKey(platformInput) ===
                  normalizePlatformKey(preset.platformName) &&
                normalizePlatformKey(lineNameInput) ===
                  normalizePlatformKey(preset.lineName || '');
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const existing = scopedLimits.find(
                      (l) =>
                        normalizePlatformKey(l.platformName) ===
                          normalizePlatformKey(preset.platformName) &&
                        normalizePlatformKey(l.lineName || '') ===
                          normalizePlatformKey(preset.lineName || '')
                    );
                    if (existing) {
                      openEditForm(existing);
                    } else {
                      setEditingId(null);
                      setPlatformInput(preset.platformName);
                      setLineNameInput(preset.lineName || '');
                      if (preset.defaultInstallments) {
                        setDefaultInstallmentsInput(String(preset.defaultInstallments));
                      }
                      if (preset.defaultFrequencyDays) {
                        setDefaultFrequencyDaysInput(String(preset.defaultFrequencyDays));
                      }
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                      : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {fallbackPresets.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setPlatformInput(p);
                  setLineNameInput('');
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium border bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]"
              >
                {p}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setPlatformInput('');
                setLineNameInput('');
                setLimitUsdInput('');
                setDefaultInstallmentsInput('');
                setDefaultFrequencyDaysInput('');
                setNotesInput('');
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium border border-dashed border-[var(--border-input)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              + Otra app
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                App o Plataforma *
              </label>
              <input
                type="text"
                required
                value={platformInput}
                onChange={(e) => setPlatformInput(e.target.value)}
                placeholder={
                  scope === 'app_credits'
                    ? 'Ej: Ubii App, Avila Pay...'
                    : 'Ej: Cashea, Krece...'
                }
                className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Línea (opcional · ej. Principal / Cotidiana)
              </label>
              <input
                type="text"
                value={lineNameInput}
                onChange={(e) => setLineNameInput(e.target.value)}
                placeholder="Única (vacío) o Principal / Cotidiana"
                className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
              <div className="flex items-center gap-1 mt-1">
                {[
                  { label: 'Única', val: '' },
                  { label: 'Principal', val: 'Principal' },
                  { label: 'Cotidiana', val: 'Cotidiana' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setLineNameInput(opt.val)}
                    className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                      normalizePlatformKey(lineNameInput) ===
                      normalizePlatformKey(opt.val)
                        ? 'bg-[var(--pink-primary)]/15 border-[var(--pink-primary)] text-[var(--pink-primary)] font-semibold'
                        : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Cupo Aprobado (USD) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={limitUsdInput}
                onChange={(e) => setLimitUsdInput(e.target.value)}
                placeholder="Ej: 250.00"
                className="w-full px-3 py-2 text-xs font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>

            {scope === 'app_credits' ? (
              <div className="sm:col-span-2 grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Cuotas
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="48"
                    value={defaultInstallmentsInput}
                    onChange={(e) => setDefaultInstallmentsInput(e.target.value)}
                    placeholder="4"
                    className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Cada (días)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={defaultFrequencyDaysInput}
                    onChange={(e) => setDefaultFrequencyDaysInput(e.target.value)}
                    placeholder="14"
                    className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                </div>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Nota / Nivel (opc.)
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Ej: Nivel 3"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>
            )}

            <div className="sm:col-span-2 sm:pt-[22px]">
              <button
                type="submit"
                className="w-full px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] flex items-center justify-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{editingId ? 'Actualizar' : 'Guardar'}</span>
              </button>
            </div>
          </div>

          {scope === 'app_credits' && (
            <div className="max-w-xs">
              <input
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Nota opcional (ej: Línea Nivel 2 o comisión típica)"
                className="w-full px-3 py-1.5 text-[11px] rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>
          )}
        </form>
      )}

      {/* Tarjetas de apps/líneas creadas o estado inicial limpio */}
      {lineStats.length === 0 ? (
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            Crea aquí tus apps o líneas de crédito (ej. Cashea Principal y Cotidiana) para seleccionarlas al registrar movimientos y controlar su cupo.
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {quickPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => openNewForm(preset)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] transition-colors"
              >
                + {preset.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {lineStats.map((card) => {
              const barPct = Math.min(100, Math.max(0, card.pct));
              const barColor = card.isDanger
                ? 'bg-rose-500'
                : card.isWarning
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
              const availableColor = card.isOver
                ? 'text-rose-500'
                : card.isWarning
                  ? 'text-amber-500'
                  : 'text-emerald-500';

              return (
                <div
                  key={card.limit.id}
                  className={`rounded-xl border p-3.5 bg-[var(--surface-subtle)]/40 space-y-2.5 ${
                    card.isOver
                      ? 'border-rose-500/40'
                      : 'border-[var(--border-hairline)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {card.limit.platformName}
                        </span>
                        {card.limit.lineName && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--pink-light)]/60 text-[var(--pink-primary)] border border-[var(--pink-primary)]/20">
                            {card.limit.lineName}
                          </span>
                        )}
                        {card.isOver ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {card.activeCount > 0
                          ? `${card.activeCount} ${card.activeCount === 1 ? 'activo' : 'activos'}`
                          : 'Sin deuda pendiente'}
                        {card.limit.defaultInstallments
                          ? ` · ${card.limit.defaultInstallments}c${card.limit.defaultFrequencyDays ? `/${card.limit.defaultFrequencyDays}d` : ''}`
                          : ''}
                        {card.limit.notes ? ` · ${card.limit.notes}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openNewForm({
                            platformName: card.limit.platformName,
                            lineName:
                              normalizePlatformKey(card.limit.lineName || '') === 'principal'
                                ? 'Cotidiana'
                                : '',
                          })
                        }
                        className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--surface)]"
                        title={`Agregar otra línea en ${card.limit.platformName}`}
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(card.limit)}
                        className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]"
                        title="Editar cupo"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onDeleteLimit(card.limit.id, card.displayName)
                        }
                        className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-rose-500 hover:bg-[var(--surface)]"
                        title="Eliminar límite"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Métricas: Cupo / Ocupado / Libre */}
                  <div className="grid grid-cols-3 gap-2 pt-0.5 font-mono-tabular">
                    <div>
                      <span className="block text-[10px] text-[var(--text-secondary)]">
                        Límite
                      </span>
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {displayMonto(card.limit.limitUsd, 'USD', locale)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-[var(--text-secondary)]">
                        Ocupado ({card.pct}%)
                      </span>
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {displayMonto(card.usedUsd, 'USD', locale)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[10px] text-[var(--text-secondary)]">
                        {card.isOver ? 'Excedido' : 'Disponible'}
                      </span>
                      <span className={`text-xs font-bold ${availableColor}`}>
                        {card.isOver
                          ? `-${displayMonto(Math.abs(card.availableUsd), 'USD', locale)}`
                          : displayMonto(card.availableUsd, 'USD', locale)}
                      </span>
                    </div>
                  </div>

                  {/* Barra de progreso */}
                  <div className="w-full h-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>

                  {/* Pie informativo: equivalente en Bs y/o total con comisiones */}
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-[var(--text-secondary)] font-mono-tabular">
                    <span>
                      {activeRate && activeRate > 0 && !card.isOver
                        ? `Libre ≈ ${displayMonto(card.availableUsd * activeRate, 'VES', locale)}`
                        : card.isOver
                          ? 'Línea sobregirada'
                          : 'Cupo libre al 100%'}
                    </span>
                    {scope === 'app_credits' &&
                      typeof card.totalWithFeesUsd === 'number' &&
                      card.totalWithFeesUsd > card.usedUsd && (
                        <span>
                          c/ comisiones:{' '}
                          {displayMonto(card.totalWithFeesUsd, 'USD', locale)}
                        </span>
                      )}
                  </div>
                </div>
              );
            })}
          </div>

          {unassignedGroups.length > 0 && (
            <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
              {unassignedGroups.map((group) => (
                <div
                  key={group.rawKey}
                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]"
                >
                  <span>
                    {group.candidateLimits.length > 0 ? (
                      <>
                        Tienes saldo previo bajo <strong>«{group.rawName}»</strong> (
                        <span className="font-mono-tabular">
                          {displayMonto(group.usedUsd, 'USD', locale)}
                        </span>
                        ) sin línea asignada:
                      </>
                    ) : (
                      <>
                        Saldo activo sin app/límite creado:{' '}
                        <strong>{group.rawName}</strong> (
                        <span className="font-mono-tabular">
                          {displayMonto(group.usedUsd, 'USD', locale)}
                        </span>
                        )
                      </>
                    )}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {group.candidateLimits.length > 0 && onAssignLegacyPlatform ? (
                      group.candidateLimits.map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() =>
                            onAssignLegacyPlatform(group.rawName, cand)
                          }
                          className="px-2 py-0.5 rounded-lg bg-[var(--pink-light)]/40 border border-[var(--pink-primary)]/30 text-[var(--pink-primary)] hover:bg-[var(--pink-primary)] hover:text-white transition-colors font-medium"
                        >
                          Asignar a {getLimitDisplayName(cand)}
                        </button>
                      ))
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          openNewForm({ platformName: group.rawName })
                        }
                        className="px-2 py-0.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--pink-primary)] font-mono-tabular"
                      >
                        + Crear cupo {group.rawName}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
