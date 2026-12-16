import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppCredit,
  AppCreditInstallment,
  AppDataSchema,
  CreditLineLimit,
  CurrencyCode,
} from '../types/finance';
import {
  CreateAppCreditInput,
  DisburseAppCreditInput,
  PayAppCreditInstallmentInput,
  abonarDesembolsoCreditoAppEnAppData,
  actualizarMontoCuotaCreditoAppEnAppData,
  calcularResumenCreditosApp,
  crearCreditoApp,
  eliminarAbonoCuotaCreditoAppEnAppData,
  eliminarCreditoAppEnAppData,
  generarCronogramaCreditoApp,
  obtenerEstadoAbonosCuotaCreditoApp,
  registrarPagoCuotaCreditoAppEnAppData,
  revertirPagoCuotaCreditoAppEnAppData,
} from '../utils/appCreditsController';
import { calcularResumenBilleteras, obtenerFechaLocalIso } from '../utils/calculations';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import { obtenerTasaPorFecha } from '../utils/historicalRatesImporter';
import { loadPushNotificationConfig } from '../services/pushNotifications';
import {
  buildScopedLineStats,
  findMatchingCreditLimit,
  getLimitDisplayName,
  normalizePlatformKey,
} from './CreditLimitPanel';

interface AppCreditsModuleViewProps {
  data: AppDataSchema;
  activeRate: number | null;
  onUpdateData: (updater: (prev: AppDataSchema) => AppDataSchema) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onOpenPushCenter?: () => void;
  autoOpenTrigger?: number;
}

const POPULAR_APPS = [
  { name: 'Ubii App', defaultDays: 14, defaultInstallments: 4 },
  { name: 'Avila Pay', defaultDays: 15, defaultInstallments: 4 },
  { name: 'Krece', defaultDays: 14, defaultInstallments: 6 },
  { name: 'Wepa', defaultDays: 15, defaultInstallments: 4 },
];

function formatDateShort(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export const AppCreditsModuleView: React.FC<AppCreditsModuleViewProps> = ({
  data,
  activeRate,
  onUpdateData,
  showToast,
  onOpenPushCenter,
  autoOpenTrigger,
}) => {
  const todayStr = obtenerFechaLocalIso();
  const locale = data.settings.numberFormatLocale || 'es-VE';
  const { displayMonto } = usePrivacyMode();

  // Estado del formulario de creación de Crédito de App
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    if (autoOpenTrigger && autoOpenTrigger > 0) {
      setShowCreateForm(true);
    }
  }, [autoOpenTrigger]);
  const [appName, setAppName] = useState('Ubii App');
  const [selectedCreditLineId, setSelectedCreditLineId] = useState('');
  const [concept, setConcept] = useState('');
  const [categoryId, setCategoryId] = useState('cat_exp_other');
  const [requestDate, setRequestDate] = useState(todayStr);
  const [requestedAmountInput, setRequestedAmountInput] = useState('100');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [exchangeRateInput, setExchangeRateInput] = useState(
    activeRate && activeRate > 0 ? String(activeRate) : '450'
  );
  const [requestDateRateHint, setRequestDateRateHint] = useState<string | null>(null);
  const [installmentsCount, setInstallmentsCount] = useState(4);
  const [frequencyDays, setFrequencyDays] = useState(15);
  const [feePerInstallmentInput, setFeePerInstallmentInput] = useState('2');
  const [alreadyPaidNumbers, setAlreadyPaidNumbers] = useState<number[]>([]);
  const [customInstallmentInputs, setCustomInstallmentInputs] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState('');

  // Desembolso del préstamo en cuenta/billetera (personal o cuenta de terceros / dinero de paso)
  const personalWallets = useMemo(
    () =>
      (data.wallets ?? []).filter(
        (w) =>
          w.active !== false &&
          !w.isThirdPartyExpenseAccount &&
          !w.isPassThroughAccount
      ),
    [data.wallets]
  );
  const passThroughWallets = useMemo(
    () =>
      (data.wallets ?? []).filter(
        (w) => w.active !== false && Boolean(w.isPassThroughAccount)
      ),
    [data.wallets]
  );
  const activeWallets = useMemo(
    () =>
      (data.wallets ?? []).filter(
        (w) => w.active !== false && !w.isThirdPartyExpenseAccount
      ),
    [data.wallets]
  );
  const defaultVesWallet = useMemo(
    () =>
      personalWallets.find((w) => w.currency === 'VES') ||
      personalWallets[0] ||
      activeWallets[0] ||
      null,
    [personalWallets, activeWallets]
  );

  const [depositDestinationMode, setDepositDestinationMode] = useState<
    'personal_wallet' | 'third_party_direct' | 'none'
  >('personal_wallet');
  const [depositWalletId, setDepositWalletId] = useState<string>(
    () => defaultVesWallet?.id || ''
  );
  const [thirdPartyWalletId, setThirdPartyWalletId] = useState<string>(
    () => passThroughWallets[0]?.id || ''
  );
  const [thirdPartyRecipientName, setThirdPartyRecipientName] =
    useState<string>('');
  const [createReceivableLoanForFriend, setCreateReceivableLoanForFriend] =
    useState<boolean>(true);
  const [loanAmountMode, setLoanAmountMode] = useState<
    'principal_only' | 'total_with_fees'
  >('total_with_fees');
  const [depositCurrency, setDepositCurrency] = useState<CurrencyCode>(
    () => defaultVesWallet?.currency || 'VES'
  );
  const [depositRateInput, setDepositRateInput] = useState<string>(() =>
    activeRate && activeRate > 0 ? String(activeRate) : '450'
  );
  const [depositBankFeePctInput, setDepositBankFeePctInput] = useState<string>('0.5');
  const [depositNetManualInput, setDepositNetManualInput] = useState<string>('');

  useEffect(() => {
    if (activeRate && activeRate > 0) {
      setDepositRateInput(String(activeRate));
    }
  }, [activeRate]);

  const handleQuickCreatePassThroughWallet = () => {
    const cleanFriend = thirdPartyRecipientName.trim() || 'Terceros / Amigos';
    const newId = `wallet_pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newWallet = {
      id: newId,
      name: `Cuenta de Terceros (${cleanFriend})`,
      type: 'other' as const,
      currency: 'VES' as CurrencyCode,
      initialBalanceUsd: 0,
      initialBalanceVes: 0,
      color: '#7C5CFC',
      active: true,
      isPassThroughAccount: true,
      hidePassThroughHistory: false,
      beneficiaryName: cleanFriend,
      notes:
        'Cuenta puente / dinero de terceros que no pasa por mis cuentas personales ni suma ingresos.',
    };
    onUpdateData((prev) => ({
      ...prev,
      wallets: [...(prev.wallets ?? []), newWallet],
    }));
    setThirdPartyWalletId(newId);
    showToast(
      `Cuenta de terceros "${newWallet.name}" creada en Bolívares (no suma a tus ingresos ni a tu saldo disponible).`,
      'success'
    );
  };

  // Filtro de estado
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paid'>('all');

  // Control de listas desplegables abiertas por tarjeta (por defecto abrimos los créditos activos)
  const [expandedCreditIds, setExpandedCreditIds] = useState<Record<string, boolean>>({});

  // Modal de confirmación de pago o abono de cuota
  const [payingTarget, setPayingTarget] = useState<{
    credit: AppCredit;
    installment: AppCreditInstallment;
    initialMode?: 'full' | 'partial';
  } | null>(null);

  // Modal para abonar/pasar el dinero prestado a una cuenta en créditos ya creados
  const [disbursingCredit, setDisbursingCredit] = useState<AppCredit | null>(null);

  // Modal de confirmación de eliminación
  const [deletingCredit, setDeletingCredit] = useState<AppCredit | null>(null);

  // Estado para edición en línea del monto/fecha de una cuota existente
  const [editingInstallment, setEditingInstallment] = useState<{
    creditId: string;
    installmentId: string;
    amountInput: string;
    dueDateInput: string;
  } | null>(null);

  // Estado sincronizado de alertas Push para el botón del encabezado
  const [pushInfo, setPushInfo] = useState(() => {
    const cfg = loadPushNotificationConfig();
    return {
      enabled: cfg.enabled && cfg.notifyAppCredits,
      daysBefore: cfg.appCreditDaysBefore ?? 5,
    };
  });

  useEffect(() => {
    const syncPush = () => {
      const cfg = loadPushNotificationConfig();
      setPushInfo({
        enabled: cfg.enabled && cfg.notifyAppCredits,
        daysBefore: cfg.appCreditDaysBefore ?? 5,
      });
    };
    window.addEventListener('push-config-updated', syncPush);
    return () => window.removeEventListener('push-config-updated', syncPush);
  }, []);

  // Modal para crear / editar App o línea de cupo
  const [showCreditLineModal, setShowCreditLineModal] = useState(false);
  const [editingCreditLineId, setEditingCreditLineId] = useState<string | null>(null);
  const [linePlatformInput, setLinePlatformInput] = useState('');
  const [lineNameInput, setLineNameInput] = useState('');
  const [lineLimitUsdInput, setLineLimitUsdInput] = useState('');
  const [lineDefaultInstallmentsInput, setLineDefaultInstallmentsInput] = useState('4');
  const [lineDefaultFrequencyInput, setLineDefaultFrequencyInput] = useState('15');
  const [lineNotesInput, setLineNotesInput] = useState('');

  const appCredits = data.appCredits ?? [];

  const summary = useMemo(
    () => calcularResumenCreditosApp(appCredits),
    [appCredits]
  );

  const scopedAppLimits = useMemo(
    () =>
      (data.creditLineLimits || []).filter((lim) => lim.scope === 'app_credits'),
    [data.creditLineLimits]
  );

  const { lineStats: scopedLineStats, unassignedGroups } = useMemo(
    () =>
      buildScopedLineStats({
        scope: 'app_credits',
        creditLineLimits: data.creditLineLimits || [],
        appCredits,
      }),
    [data.creditLineLimits, appCredits]
  );

  const openEditCreditLineModal = (limit: CreditLineLimit) => {
    setEditingCreditLineId(limit.id);
    setLinePlatformInput(limit.platformName);
    setLineNameInput(limit.lineName || '');
    setLineLimitUsdInput(String(limit.limitUsd));
    setLineDefaultInstallmentsInput(
      limit.defaultInstallments ? String(limit.defaultInstallments) : ''
    );
    setLineDefaultFrequencyInput(
      limit.defaultFrequencyDays ? String(limit.defaultFrequencyDays) : ''
    );
    setLineNotesInput(limit.notes || '');
    setShowCreditLineModal(true);
  };

  const openNewCreditLineModal = (preset?: {
    platformName?: string;
    lineName?: string;
    defaultInstallments?: number;
    defaultFrequencyDays?: number;
  }) => {
    const pName = preset?.platformName?.trim() || '';
    const lName = preset?.lineName?.trim() || '';
    const existing = pName
      ? scopedAppLimits.find(
          (lim) =>
            normalizePlatformKey(lim.platformName) ===
              normalizePlatformKey(pName) &&
            normalizePlatformKey(lim.lineName || '') ===
              normalizePlatformKey(lName)
        )
      : undefined;

    if (existing) {
      openEditCreditLineModal(existing);
      return;
    }

    setEditingCreditLineId(null);
    setLinePlatformInput(pName);
    setLineNameInput(lName);
    setLineLimitUsdInput('');
    setLineDefaultInstallmentsInput(
      preset?.defaultInstallments ? String(preset.defaultInstallments) : '4'
    );
    setLineDefaultFrequencyInput(
      preset?.defaultFrequencyDays ? String(preset.defaultFrequencyDays) : '15'
    );
    setLineNotesInput('');
    setShowCreditLineModal(true);
  };

  const closeCreditLineModal = () => {
    setShowCreditLineModal(false);
    setEditingCreditLineId(null);
    setLinePlatformInput('');
    setLineNameInput('');
    setLineLimitUsdInput('');
    setLineDefaultInstallmentsInput('4');
    setLineDefaultFrequencyInput('15');
    setLineNotesInput('');
  };

  const handleSubmitCreditLine = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = linePlatformInput.trim();
    const parsedLimit = Number(lineLimitUsdInput.replace(',', '.'));
    if (!cleanName || !Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      showToast(
        'Ingresa el nombre de la app y un cupo válido mayor a 0 USD.',
        'error'
      );
      return;
    }
    const parsedInst = Number(lineDefaultInstallmentsInput);
    const parsedFreq = Number(lineDefaultFrequencyInput);
    handleSaveCreditLimit({
      id: editingCreditLineId || undefined,
      platformName: cleanName,
      lineName: lineNameInput.trim() || undefined,
      scope: 'app_credits',
      limitUsd: Number(parsedLimit.toFixed(2)),
      defaultInstallments:
        Number.isFinite(parsedInst) && parsedInst >= 1
          ? Math.min(48, Math.round(parsedInst))
          : undefined,
      defaultFrequencyDays:
        Number.isFinite(parsedFreq) && parsedFreq >= 1
          ? Math.min(365, Math.round(parsedFreq))
          : undefined,
      notes: lineNotesInput.trim() || undefined,
    });
    closeCreditLineModal();
  };

  const handleSaveCreditLimit = (payload: {
    id?: string;
    platformName: string;
    lineName?: string;
    scope: 'installments' | 'app_credits';
    limitUsd: number;
    defaultInstallments?: number;
    defaultFrequencyDays?: number;
    notes?: string;
  }) => {
    const cleanPlatformKey = normalizePlatformKey(payload.platformName);
    const cleanLineKey = normalizePlatformKey(payload.lineName || '');
    const displayName = getLimitDisplayName(payload);
    const nowIso = new Date().toISOString();
    onUpdateData((prev) => {
      const existingList = prev.creditLineLimits || [];
      const matchIndex = existingList.findIndex(
        (lim) =>
          (payload.id && lim.id === payload.id) ||
          (lim.scope === payload.scope &&
            normalizePlatformKey(lim.platformName) === cleanPlatformKey &&
            normalizePlatformKey(lim.lineName || '') === cleanLineKey)
      );
      if (matchIndex >= 0) {
        const updated = [...existingList];
        updated[matchIndex] = {
          ...updated[matchIndex],
          platformName: payload.platformName,
          lineName: payload.lineName,
          limitUsd: payload.limitUsd,
          defaultInstallments: payload.defaultInstallments,
          defaultFrequencyDays: payload.defaultFrequencyDays,
          notes: payload.notes,
          updatedAt: nowIso,
        };
        return { ...prev, creditLineLimits: updated };
      }
      return {
        ...prev,
        creditLineLimits: [
          ...existingList,
          {
            id: `lim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            platformName: payload.platformName,
            lineName: payload.lineName,
            scope: payload.scope,
            limitUsd: payload.limitUsd,
            defaultInstallments: payload.defaultInstallments,
            defaultFrequencyDays: payload.defaultFrequencyDays,
            notes: payload.notes,
            updatedAt: nowIso,
          },
        ],
      };
    });
    showToast(
      `App / línea "${displayName}" guardada con cupo de ${formatearMonto(payload.limitUsd, 'USD', locale)}.`,
      'success'
    );
  };

  const handleDeleteCreditLimit = (id: string, displayName: string) => {
    onUpdateData((prev) => ({
      ...prev,
      creditLineLimits: (prev.creditLineLimits || []).filter(
        (lim) => lim.id !== id
      ),
    }));
    if (selectedCreditLineId === id) {
      setSelectedCreditLineId('');
    }
    showToast(`App / línea "${displayName}" eliminada.`, 'info');
  };

  const handleAssignLegacyPlatform = (
    rawPlatformName: string,
    targetLimit: CreditLineLimit
  ) => {
    const rawKey = normalizePlatformKey(rawPlatformName);
    const targetDisplay = getLimitDisplayName(targetLimit);
    onUpdateData((prev) => ({
      ...prev,
      appCredits: (prev.appCredits || []).map((ac) => {
        if (
          !ac.creditLineId &&
          normalizePlatformKey(ac.appName || '') === rawKey
        ) {
          return {
            ...ac,
            creditLineId: targetLimit.id,
            appName: targetDisplay,
          };
        }
        return ac;
      }),
    }));
    showToast(
      `Créditos previos de "${rawPlatformName}" asignados a ${targetDisplay}.`,
      'success'
    );
  };

  const walletSummaries = useMemo(
    () => calcularResumenBilleteras(data),
    [data]
  );

  const expenseCategories = useMemo(
    () => data.categories.filter((c) => c.type === 'expense' && c.active !== false),
    [data.categories]
  );

  const parsedCustomInstallmentAmounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const [k, rawVal] of Object.entries(customInstallmentInputs)) {
      const numKey = Number(k);
      const val = Number(rawVal);
      if (numKey >= 1 && rawVal.trim() !== '' && Number.isFinite(val) && val > 0) {
        map[numKey] = val;
      }
    }
    return map;
  }, [customInstallmentInputs]);

  // Vista previa en tiempo real del Motor de Generación de Cuotas
  const livePreviewInstallments = useMemo(() => {
    const reqAmt = Number(requestedAmountInput) || 0;
    const feeAmt = Math.max(0, Number(feePerInstallmentInput) || 0);
    const rate =
      currency === 'VES'
        ? Number(exchangeRateInput) > 0
          ? Number(exchangeRateInput)
          : activeRate || 1
        : null;

    if (reqAmt <= 0 || installmentsCount < 1 || frequencyDays < 1) return [];

    return generarCronogramaCreditoApp({
      requestedAmount: reqAmt,
      currency,
      exchangeRate: rate,
      installmentsCount,
      frequencyDays,
      feePerInstallment: feeAmt,
      requestDate: requestDate || todayStr,
      alreadyPaidInstallmentNumbers: alreadyPaidNumbers,
      customInstallmentAmounts: parsedCustomInstallmentAmounts,
      idPrefix: 'preview',
    });
  }, [
    requestedAmountInput,
    feePerInstallmentInput,
    currency,
    exchangeRateInput,
    activeRate,
    installmentsCount,
    frequencyDays,
    requestDate,
    alreadyPaidNumbers,
    parsedCustomInstallmentAmounts,
    todayStr,
  ]);

  const toggleExpandCredit = (creditId: string) => {
    setExpandedCreditIds((prev) => ({
      ...prev,
      [creditId]: !(prev[creditId] ?? true),
    }));
  };

  const toggleAlreadyPaidNumber = (num: number) => {
    setAlreadyPaidNumbers((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const handleCreateCredit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const requestedAmount = Number(requestedAmountInput);
      const feePerInstallment = Math.max(0, Number(feePerInstallmentInput) || 0);
      const exchangeRate =
        currency === 'VES'
          ? Number(exchangeRateInput) > 0
            ? Number(exchangeRateInput)
            : activeRate
          : null;

      if (!appName.trim()) {
        showToast('Ingresa el nombre de la aplicación (ej. Ubii App, Avila Pay).', 'error');
        return;
      }

      const isPersonalDeposit = depositDestinationMode === 'personal_wallet';
      const isThirdPartyDirect = depositDestinationMode === 'third_party_direct';

      const selectedDepositWallet = isPersonalDeposit
        ? personalWallets.find((w) => w.id === depositWalletId) ||
          activeWallets.find((w) => w.id === depositWalletId)
        : isThirdPartyDirect && thirdPartyWalletId
          ? (data.wallets ?? []).find((w) => w.id === thirdPartyWalletId)
          : undefined;

      const effectiveDepositRate =
        Number(depositRateInput) > 0
          ? Number(depositRateInput)
          : activeRate && activeRate > 0
            ? activeRate
            : exchangeRate;

      if (isPersonalDeposit && !selectedDepositWallet) {
        showToast(
          'Selecciona tu cuenta o billetera personal donde recibes el dinero prestado.',
          'error'
        );
        return;
      }

      if (
        isThirdPartyDirect &&
        !thirdPartyRecipientName.trim() &&
        !selectedDepositWallet
      ) {
        showToast(
          'Escribe el nombre del amigo/tercero o selecciona una Cuenta de Terceros.',
          'error'
        );
        return;
      }

      const parsedBankFeePct = Math.max(0, Number(depositBankFeePctInput) || 0);
      const parsedNetManual =
        depositNetManualInput.trim() !== '' && Number(depositNetManualInput) > 0
          ? Number(depositNetManualInput)
          : null;

      const effectiveRecipientName =
        thirdPartyRecipientName.trim() ||
        selectedDepositWallet?.beneficiaryName ||
        selectedDepositWallet?.name ||
        'Amigo / Tercero';

      const input: CreateAppCreditInput = {
        appName: appName.trim(),
        creditLineId: selectedCreditLineId || undefined,
        concept:
          concept.trim() ||
          (isThirdPartyDirect ? `Préstamo para ${effectiveRecipientName}` : ''),
        categoryId,
        requestDate: requestDate || todayStr,
        requestedAmount,
        currency,
        exchangeRate,
        installmentsCount,
        frequencyDays,
        feePerInstallment,
        alreadyPaidInstallmentNumbers: alreadyPaidNumbers,
        customInstallmentAmounts:
          Object.keys(parsedCustomInstallmentAmounts).length > 0
            ? parsedCustomInstallmentAmounts
            : undefined,
        depositDestinationMode,
        depositToWallet: isPersonalDeposit,
        depositWalletId:
          isPersonalDeposit || isThirdPartyDirect
            ? selectedDepositWallet?.id || null
            : null,
        depositWalletName: selectedDepositWallet?.name,
        depositWalletIsPassThrough: isThirdPartyDirect,
        thirdPartyRecipientName: isThirdPartyDirect
          ? effectiveRecipientName
          : null,
        createReceivableLoanForFriend:
          isThirdPartyDirect && createReceivableLoanForFriend,
        loanAmountMode,
        depositCurrency:
          isPersonalDeposit || isThirdPartyDirect
            ? selectedDepositWallet?.currency || depositCurrency
            : undefined,
        depositExchangeRate:
          isPersonalDeposit || isThirdPartyDirect ? effectiveDepositRate : null,
        depositBankFeePercent:
          isPersonalDeposit || isThirdPartyDirect ? parsedBankFeePct : null,
        depositNetAmountManual:
          isPersonalDeposit || isThirdPartyDirect ? parsedNetManual : null,
        notes,
      };

      const { appCredit, newTransactions, newLoan } = crearCreditoApp(input);

      onUpdateData((prev) => ({
        ...prev,
        appCredits: [appCredit, ...(prev.appCredits ?? [])],
        transactions: [...newTransactions, ...prev.transactions],
        debts: newLoan ? [newLoan, ...(prev.debts ?? [])] : prev.debts,
      }));

      setExpandedCreditIds((prev) => ({ ...prev, [appCredit.id]: true }));
      setShowCreateForm(false);
      setConcept('');
      setAlreadyPaidNumbers([]);
      setCustomInstallmentInputs({});
      setDepositNetManualInput('');
      setThirdPartyRecipientName('');
      setNotes('');

      if (isThirdPartyDirect) {
        showToast(
          newLoan
            ? `Crédito de ${appCredit.appName} registrado directo a ${effectiveRecipientName} (sin sumar ingreso a tus cuentas) + cuenta por cobrar creada en Préstamos.`
            : `Crédito de ${appCredit.appName} registrado directo a ${effectiveRecipientName}. No suma ingreso ni altera tus cuentas personales.`,
          'success'
        );
      } else if (appCredit.depositToWallet && appCredit.depositAmountNominal) {
        const formattedDebo = formatearMonto(
          appCredit.depositAmountNominal,
          appCredit.depositCurrency || 'VES',
          locale
        );
        showToast(
          `Crédito de ${appCredit.appName} registrado y ${formattedDebo} abonados en ${selectedDepositWallet?.name || 'tu cuenta'}.`,
          'success'
        );
      } else {
        showToast(
          `Crédito de ${appCredit.appName} registrado con ${appCredit.installmentsCount} cuotas cada ${appCredit.frequencyDays} días.`,
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al generar el crédito de app.',
        'error'
      );
    }
  };

  const handleConfirmDisburseCredit = (input: DisburseAppCreditInput) => {
    try {
      const targetWallet = data.wallets.find((w) => w.id === input.walletId);
      onUpdateData((prev) => abonarDesembolsoCreditoAppEnAppData(prev, input));
      setDisbursingCredit(null);
      if (input.depositDestinationMode === 'third_party_direct') {
        showToast(
          `Marcado como pasado directo a ${input.thirdPartyRecipientName || targetWallet?.name || 'Cuenta de Tercero'} (no suma ingreso a tus cuentas personales).`,
          'success'
        );
      } else if (input.depositDestinationMode === 'none') {
        showToast(
          'Desembolso desvinculado de tus cuentas personales (no suma ingreso).',
          'info'
        );
      } else {
        showToast(
          `El dinero prestado fue convertido a tasa BCV y abonado en ${
            targetWallet?.name || 'tu cuenta'
          }.`,
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el destino del préstamo.',
        'error'
      );
    }
  };

  const handleConfirmPayInstallment = (input: PayAppCreditInstallmentInput) => {
    try {
      onUpdateData((prev) => registrarPagoCuotaCreditoAppEnAppData(prev, input));
      setPayingTarget(null);
      if (input.paidByThirdPartyDirect) {
        const payer = input.thirdPartyPayerName?.trim() || 'Amigo / Tercero';
        showToast(
          input.isPartialPayment
            ? `Abono directo de ${payer} registrado (sin descontar de tus cuentas).`
            : `Cuota pagada directo a la App por ${payer} (sin descontar de tus cuentas).`,
          'success'
        );
      } else if (input.isPartialPayment) {
        showToast(
          input.alreadyPaidExternally
            ? 'Abono registrado como pagado anteriormente (sin descontar de tus billeteras).'
            : 'Abono a la cuota registrado y descontado de tu Saldo Real.',
          'success'
        );
      } else {
        showToast(
          input.alreadyPaidExternally
            ? 'Cuota marcada como pagada anteriormente (sin descontar de tus billeteras).'
            : 'Pago de cuota confirmado y descontado de tu Saldo Real.',
          'success'
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo registrar el pago o abono de la cuota.',
        'error'
      );
    }
  };

  const handleDeletePartialPayment = (
    creditId: string,
    installmentId: string,
    partialId: string,
    instNumber: number
  ) => {
    onUpdateData((prev) =>
      eliminarAbonoCuotaCreditoAppEnAppData(prev, creditId, installmentId, partialId)
    );
    showToast(`Abono eliminado de la Cuota #${instNumber}.`, 'info');
  };

  const handleRevertInstallment = (creditId: string, installmentId: string, num: number) => {
    onUpdateData((prev) =>
      revertirPagoCuotaCreditoAppEnAppData(prev, creditId, installmentId)
    );
    showToast(`Cuota #${num} revertida a estado pendiente.`, 'info');
  };

  const handleSaveEditedInstallment = (credit: AppCredit, inst: AppCreditInstallment) => {
    if (!editingInstallment) return;
    try {
      const parsedAmt = Number(editingInstallment.amountInput);
      if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
        showToast('Ingresa un monto válido mayor que cero para la cuota.', 'error');
        return;
      }
      onUpdateData((prev) =>
        actualizarMontoCuotaCreditoAppEnAppData(prev, {
          appCreditId: credit.id,
          installmentId: inst.id,
          newTotalAmount: parsedAmt,
          newDueDate: editingInstallment.dueDateInput || inst.dueDate,
        })
      );
      setEditingInstallment(null);
      const sym = credit.currency === 'VES' ? 'Bs. ' : '$';
      showToast(
        `Cuota #${inst.number} actualizada a ${sym}${parsedAmt.toFixed(2)}.`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo actualizar el monto de la cuota.',
        'error'
      );
    }
  };

  const handleDeleteCredit = (credit: AppCredit, deletePaidMovements: boolean) => {
    onUpdateData((prev) =>
      eliminarCreditoAppEnAppData(prev, credit.id, deletePaidMovements)
    );
    setDeletingCredit(null);
    showToast(`Crédito de ${credit.appName} eliminado.`, 'info');
  };

  const filteredCredits = useMemo(() => {
    return appCredits.filter((c) => {
      if (statusFilter === 'active') return c.status === 'active';
      if (statusFilter === 'paid') return c.status === 'paid';
      return true;
    });
  }, [appCredits, statusFilter]);

  const principalPendingPct =
    summary.totalDebtPendingUsd > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              (summary.totalPrincipalPendingUsd / summary.totalDebtPendingUsd) *
                100
            )
          )
        )
      : 0;
  const feesPendingPct =
    summary.totalDebtPendingUsd > 0 ? Math.max(0, 100 - principalPendingPct) : 0;

  const previewCurrencySymbol = currency === 'VES' ? 'Bs. ' : '$';
  const previewTotalAmount =
    currency === 'VES'
      ? livePreviewInstallments.reduce(
          (acc, i) => acc + i.totalInstallmentAmount,
          0
        )
      : livePreviewInstallments.reduce(
          (acc, i) => acc + i.totalInstallmentAmountUsd,
          0
        );
  const previewPerInstallmentPrincipal =
    installmentsCount > 0
      ? (Number(requestedAmountInput) || 0) / installmentsCount
      : 0;
  const previewPerInstallmentFee = Math.max(
    0,
    Number(feePerInstallmentInput) || 0
  );

  return (
    <div className="space-y-6">
      {/* Encabezado limpio (Sin barra duplicada de submódulos) */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight text-balance">
            Créditos de Apps (Ubii / Avila Pay)
          </h1>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl text-pretty">
            Cronogramas cada 14 o 15 días con desglose de capital + comisión,
            cupo disponible y control de destino.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPushCenter && (
            <button
              type="button"
              onClick={onOpenPushCenter}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              <Bell
                className={`h-3.5 w-3.5 ${
                  pushInfo.enabled
                    ? 'text-[var(--income-color)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              />
              <span>Alertas ({pushInfo.daysBefore}d)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--pink-primary)] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[var(--pink-dark)] transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Crédito de App</span>
          </button>
        </div>
      </section>

      {/* 1. Editorial Hero Bento (7 cols Pasivo & Desglose / 5 cols Cupos de Apps) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Izquierda (7 cols): Pasivo Pendiente + Capital vs Comisiones */}
        <article className="lg:col-span-7 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Pasivo pendiente (Saldo proyectado)
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-2xl sm:text-3xl font-bold font-mono-tabular tracking-tight text-[var(--text-primary)]">
                  {displayMonto(summary.totalDebtPendingUsd, 'USD', locale)} USD
                </p>
                <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                  Capital:{' '}
                  {displayMonto(summary.totalPrincipalPendingUsd, 'USD', locale)}{' '}
                  + Comisiones:{' '}
                  {displayMonto(summary.totalFeesPendingUsd, 'USD', locale)}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-4 py-2.5 flex flex-col sm:items-end">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Próximo vencimiento
              </span>
              {summary.nextUpcomingInstallment ? (
                <>
                  <span className="text-sm font-semibold text-[var(--pink-primary)] truncate max-w-[240px]">
                    {summary.nextUpcomingInstallment.credit.appName}
                    {summary.nextUpcomingInstallment.credit.concept
                      ? ` · ${summary.nextUpcomingInstallment.credit.concept}`
                      : ` · Cuota #${summary.nextUpcomingInstallment.installment.number}`}
                  </span>
                  <span className="text-xs font-mono-tabular text-[var(--text-secondary)]">
                    {formatDateShort(
                      summary.nextUpcomingInstallment.installment.dueDate
                    )}{' '}
                    ·{' '}
                    {displayMonto(
                      obtenerEstadoAbonosCuotaCreditoApp(
                        summary.nextUpcomingInstallment.installment
                      ).remainingUsd,
                      'USD',
                      locale
                    )}{' '}
                    USD
                  </span>
                </>
              ) : (
                <>
                  <span className="text-sm font-semibold text-[var(--income-color)]">
                    Todo al día
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    Sin cuotas pendientes
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Barra Capital vs Comisiones + 3 métricas */}
          <div className="flex flex-col gap-3">
            <div className="w-full h-2.5 rounded-full bg-[var(--surface-hover)] overflow-hidden flex gap-0.5">
              {principalPendingPct > 0 && (
                <div
                  className="h-full bg-[var(--lavender-accent)] rounded-l-full transition-all duration-500"
                  style={{ width: `${principalPendingPct}%` }}
                  title={`Capital pendiente: ${displayMonto(
                    summary.totalPrincipalPendingUsd,
                    'USD',
                    locale
                  )}`}
                />
              )}
              {feesPendingPct > 0 && (
                <div
                  className="h-full bg-[var(--pink-primary)] rounded-r-full transition-all duration-500"
                  style={{ width: `${feesPendingPct}%` }}
                  title={`Comisiones pendientes: ${displayMonto(
                    summary.totalFeesPendingUsd,
                    'USD',
                    locale
                  )}`}
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pt-1">
              <div className="flex flex-col">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Créditos activos
                </span>
                <span className="text-base font-semibold font-mono-tabular text-[var(--text-primary)]">
                  {summary.activeCreditsCount} ({summary.pendingInstallmentsCount}{' '}
                  cuotas)
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Total pagado a la fecha
                </span>
                <span className="text-base font-semibold font-mono-tabular text-[var(--income-color)]">
                  {displayMonto(summary.totalPaidUsd, 'USD', locale)} USD
                </span>
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Créditos solventes
                </span>
                <span className="text-base font-semibold font-mono-tabular text-[var(--text-primary)]">
                  {summary.completedCreditsCount} cerrados
                </span>
              </div>
            </div>
          </div>
        </article>

        {/* Derecha (5 cols): Cupos de Apps */}
        <article className="lg:col-span-5 rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] p-5 sm:p-6 flex flex-col justify-between gap-4">
          {scopedLineStats.length > 0 ? (
            <div className="space-y-4 max-h-[250px] overflow-y-auto pr-0.5">
              {scopedLineStats.map((stat, idx) => {
                const freePct = Math.max(0, Math.min(100, 100 - stat.pct));
                const barTone =
                  stat.isOver || stat.isDanger
                    ? 'bg-[var(--expense-color)]'
                    : stat.isWarning
                      ? 'bg-amber-500'
                      : 'bg-[var(--income-color)]';
                const textTone =
                  stat.isOver || stat.isDanger
                    ? 'text-[var(--expense-color)]'
                    : stat.isWarning
                      ? 'text-amber-500'
                      : 'text-[var(--income-color)]';

                return (
                  <div
                    key={stat.limit.id}
                    className={`flex flex-col gap-3 ${
                      idx > 0
                        ? 'pt-4 border-t border-[var(--border-divider)]'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[var(--lavender-accent)]/15 text-[var(--lavender-accent)] flex items-center justify-center shrink-0">
                          <Smartphone className="h-4 w-4" />
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {stat.displayName}
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] truncate">
                            {stat.activeCount} activos
                            {stat.limit.defaultInstallments
                              ? ` · ${stat.limit.defaultInstallments} cuotas`
                              : ''}
                            {stat.limit.defaultFrequencyDays
                              ? ` c/${stat.limit.defaultFrequencyDays} días`
                              : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditCreditLineModal(stat.limit)}
                          title={`Editar cupo de ${stat.displayName}`}
                          className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteCreditLimit(
                              stat.limit.id,
                              stat.displayName
                            )
                          }
                          title={`Eliminar ${stat.displayName}`}
                          className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        {idx === 0 && (
                          <button
                            type="button"
                            onClick={() => openNewCreditLineModal()}
                            className="ml-1 px-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                          >
                            + Nueva app
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Cupo libre
                        </span>
                        <span
                          className={`text-lg sm:text-xl font-bold font-mono-tabular ${textTone}`}
                        >
                          {displayMonto(stat.availableUsd, 'USD', locale)} /{' '}
                          {displayMonto(stat.limit.limitUsd, 'USD', locale)}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barTone}`}
                          style={{ width: `${freePct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                        <span>
                          Ocupado ({stat.pct}%):{' '}
                          {displayMonto(stat.usedUsd, 'USD', locale)} USD
                        </span>
                        <span>
                          c/ comisiones:{' '}
                          {displayMonto(
                            stat.totalWithFeesUsd ?? stat.usedUsd,
                            'USD',
                            locale
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-4 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[var(--lavender-accent)]/15 text-[var(--lavender-accent)] flex items-center justify-center shrink-0">
                    <Smartphone className="h-4 w-4" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      Cupos de Apps
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">
                      Configura tu línea en Ubii, Avila Pay o Krece
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openNewCreditLineModal()}
                  className="px-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors shrink-0"
                >
                  + Nueva app
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_APPS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      openNewCreditLineModal({
                        platformName: preset.name,
                        defaultInstallments: preset.defaultInstallments,
                        defaultFrequencyDays: preset.defaultDays,
                      })
                    }
                    className="px-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--pink-primary)] transition-colors"
                  >
                    + {preset.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {unassignedGroups.length > 0 && (
            <div className="pt-3 border-t border-[var(--border-divider)] space-y-2">
              {unassignedGroups.map((group) => (
                <div
                  key={group.rawKey}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="text-[var(--text-secondary)] font-mono-tabular truncate">
                    Sin cupo: {group.rawName} (
                    {displayMonto(group.usedUsd, 'USD', locale)})
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {scopedAppLimits.length > 0 && (
                      <select
                        aria-label={`Asignar ${group.rawName} a una línea existente`}
                        defaultValue=""
                        onChange={(e) => {
                          const target = scopedAppLimits.find(
                            (lim) => lim.id === e.target.value
                          );
                          if (target) {
                            handleAssignLegacyPlatform(group.rawName, target);
                          }
                        }}
                        className="rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      >
                        <option value="">Asignar a...</option>
                        {scopedAppLimits.map((lim) => (
                          <option key={lim.id} value={lim.id}>
                            {getLimitDisplayName(lim)}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openNewCreditLineModal({ platformName: group.rawName })
                      }
                      className="font-semibold text-[var(--pink-primary)] hover:underline"
                    >
                      + Crear cupo
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* 2. Barra de filtros + Cuadrícula de 2 columnas de Créditos */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filtrar créditos"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]"
          >
            {(['all', 'active', 'paid'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {st === 'all'
                  ? `Todos (${appCredits.length})`
                  : st === 'active'
                    ? `Activos (${summary.activeCreditsCount})`
                    : `Pagados (${summary.completedCreditsCount})`}
              </button>
            ))}
          </div>
          <span className="text-xs text-[var(--text-secondary)]">
            Desglose de capital + comisión por cuota
          </span>
        </div>

        {filteredCredits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface)] p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--lavender-accent)]/15 text-[var(--lavender-accent)]">
              <Smartphone className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
              No tienes créditos de apps registrados en esta vista
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
              Registra tus financiamientos de Ubii App, Avila Pay u otras
              plataformas para llevar el control exacto de capital, comisión por
              cuota y su impacto en tu Saldo Proyectado.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--pink-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--pink-dark)] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar primer crédito
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
            {filteredCredits.map((credit) => {
              const paidCount = credit.installments.filter(
                (i) => i.status === 'paid'
              ).length;
              const totalCount = credit.installments.length;
              const pendingUsd = credit.installments
                .filter((i) => i.status === 'pending')
                .reduce(
                  (sum, i) => sum + obtenerEstadoAbonosCuotaCreditoApp(i).remainingUsd,
                  0
                );
              const totalPaidUsdInCredit = Math.max(
                0,
                credit.totalToPayAmountUsd - pendingUsd
              );
              const progressPct =
                credit.totalToPayAmountUsd > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (totalPaidUsdInCredit / credit.totalToPayAmountUsd) * 100
                      )
                    )
                  : totalCount > 0
                    ? Math.round((paidCount / totalCount) * 100)
                    : 0;
              const isExpanded = expandedCreditIds[credit.id] ?? false;
              const symbol = credit.currency === 'VES' ? 'Bs. ' : '$';

              const depositWallet = credit.depositWalletId
                ? data.wallets.find((w) => w.id === credit.depositWalletId)
                : null;
              const isThirdPartyDirect =
                credit.depositDestinationMode === 'third_party_direct' ||
                Boolean(depositWallet?.isPassThroughAccount);

              return (
                <article
                  key={credit.id}
                  className="rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] p-5 sm:p-6 flex flex-col gap-4 transition-colors"
                >
                  {/* Cabecera de la tarjeta */}
                  <header className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          credit.status === 'paid'
                            ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                            : 'bg-[var(--lavender-accent)]/15 text-[var(--lavender-accent)]'
                        }`}
                      >
                        <Smartphone className="h-5 w-5" />
                      </span>
                      <div className="flex flex-col min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug">
                            {credit.appName}
                            {credit.concept ? ` · ${credit.concept}` : ''}
                          </h2>
                          <span className="px-2.5 py-0.5 rounded-full bg-[var(--pink-light)]/50 text-[var(--pink-primary)] text-[11px] font-semibold">
                            Cada {credit.frequencyDays} días
                          </span>
                          {credit.status === 'paid' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--income-bg)] text-[var(--income-color)] text-[11px] font-semibold">
                              Pagado
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-mono-tabular text-[var(--text-secondary)] mt-0.5">
                          Solicitado {formatDateShort(credit.requestDate)} ·
                          Capital: {symbol}
                          {credit.requestedAmount.toFixed(2)} + Com/cuota:{' '}
                          {symbol}
                          {credit.feePerInstallment.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDeletingCredit(credit)}
                      aria-label="Eliminar crédito"
                      title="Eliminar crédito"
                      className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface-hover)] transition-colors shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </header>

                  {/* Banner de Destino del Dinero */}
                  {isThirdPartyDirect ? (
                    <div className="rounded-xl bg-[var(--lavender-accent)]/10 border border-[var(--lavender-accent)]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-primary)]">
                        Directo a tercero:{' '}
                        <strong className="text-[var(--lavender-accent)]">
                          {credit.thirdPartyRecipientName ||
                            depositWallet?.beneficiaryName ||
                            depositWallet?.name ||
                            'Amigo / Tercero'}
                        </strong>{' '}
                        <span className="text-[var(--text-secondary)]">
                          · Sin ingreso personal
                          {depositWallet ? ` (${depositWallet.name})` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setDisbursingCredit(credit)}
                        className="text-xs font-semibold text-[var(--lavender-accent)] hover:underline shrink-0"
                      >
                        Editar destino
                      </button>
                    </div>
                  ) : credit.depositToWallet && depositWallet ? (
                    (() => {
                      const depCur =
                        credit.depositCurrency || depositWallet.currency || 'VES';
                      const depAmt =
                        credit.depositAmountNominal ??
                        (depCur === 'VES'
                          ? credit.requestedAmountUsd *
                            (credit.depositExchangeRate || activeRate || 450)
                          : credit.requestedAmountUsd);
                      const feeAmt = credit.depositBankFeeAmountNominal ?? 0;
                      const grossAmt = credit.depositGrossAmountNominal ?? depAmt;

                      return (
                        <div className="rounded-xl bg-[var(--income-bg)]/60 border border-[var(--income-color)]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <ArrowDownRight className="h-3.5 w-3.5 text-[var(--income-color)] shrink-0" />
                            <span className="text-[var(--text-primary)]">
                              Recibido en <strong>{depositWallet.name}</strong>:{' '}
                              <strong className="font-mono-tabular text-[var(--income-color)]">
                                +{displayMonto(depAmt, depCur, locale)}
                              </strong>
                              {depCur === 'VES' && credit.depositExchangeRate ? (
                                <span className="text-[11px] text-[var(--text-secondary)] ml-1">
                                  (BCV {formatearTasa(credit.depositExchangeRate, locale)}
                                  {feeAmt > 0
                                    ? ` · Bruto ${displayMonto(grossAmt, depCur, locale)}`
                                    : ''}
                                  )
                                </span>
                              ) : null}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDisbursingCredit(credit)}
                            className="text-xs font-semibold text-[var(--pink-primary)] hover:underline shrink-0"
                          >
                            Editar destino
                          </button>
                        </div>
                      );
                    })()
                  ) : (
                    <div className="rounded-xl bg-[var(--pink-light)]/25 border border-[var(--pink-primary)]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        ¿A dónde fueron los{' '}
                        <span className="font-mono-tabular font-semibold">
                          {displayMonto(credit.requestedAmountUsd, 'USD', locale)}{' '}
                          USD
                        </span>
                        ?
                      </span>
                      <button
                        type="button"
                        onClick={() => setDisbursingCredit(credit)}
                        className="px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] transition-colors shrink-0"
                      >
                        Elegir destino (Mi cuenta o Tercero)
                      </button>
                    </div>
                  )}

                  {/* Progreso y Totales */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {paidCount} de {totalCount} cuotas pagadas ({progressPct}
                        %)
                      </span>
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        Resta: {displayMonto(pendingUsd, 'USD', locale)} USD
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--surface-hover)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          credit.status === 'paid'
                            ? 'bg-[var(--income-color)]'
                            : 'bg-[var(--pink-primary)]'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-3 pt-1">
                      <div className="flex flex-col">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Capital
                        </span>
                        <span className="text-xs font-semibold font-mono-tabular text-[var(--text-primary)]">
                          {symbol}
                          {credit.requestedAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Comisiones
                        </span>
                        <span className="text-xs font-semibold font-mono-tabular text-[var(--text-primary)]">
                          {symbol}
                          {credit.totalFeeAmount.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Total Crédito
                        </span>
                        <span className="text-xs font-bold font-mono-tabular text-[var(--pink-primary)]">
                          {symbol}
                          {credit.totalToPayAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Desglose desplegable de cuotas */}
                  <div className="pt-1 border-t border-[var(--border-divider)]">
                    <button
                      type="button"
                      onClick={() => toggleExpandCredit(credit.id)}
                      className="flex w-full items-center justify-between rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <span className="flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-[var(--pink-primary)]" />
                        Desglose de Cuotas ({paidCount}/{totalCount})
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="mt-2.5 space-y-2">
                        {credit.installments.map((inst) => {
                          const isOverdue =
                            inst.status === 'pending' && inst.dueDate < todayStr;
                          const paidWallet = inst.paidWalletId
                            ? data.wallets.find((w) => w.id === inst.paidWalletId)
                            : null;
                          const isEditingThis =
                            editingInstallment?.creditId === credit.id &&
                            editingInstallment?.installmentId === inst.id;
                          const abonoState =
                            obtenerEstadoAbonosCuotaCreditoApp(inst);
                          const hasPartialAbonos =
                            abonoState.partialPayments.length > 0 &&
                            abonoState.paidInCreditCurrency > 0;

                          return (
                            <div
                              key={inst.id}
                              className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-start ${
                                inst.status === 'paid'
                                  ? 'border-[var(--income-color)]/30 bg-[var(--income-bg)]/45'
                                  : isOverdue
                                    ? 'border-[var(--expense-color)]/40 bg-[var(--expense-bg)]/50'
                                    : hasPartialAbonos
                                      ? 'border-[var(--pink-primary)]/40 bg-[var(--surface-subtle)]'
                                      : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)]'
                              }`}
                            >
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                                    Cuota #{inst.number}
                                  </span>
                                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                                    · Vence {formatDateShort(inst.dueDate)}
                                  </span>
                                  {inst.status === 'paid' ? (
                                    inst.paidByThirdPartyDirect ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lavender-accent)]/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--lavender-accent)]">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Pagó{' '}
                                        {inst.thirdPartyPayerName || 'Tercero'}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--income-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--income-color)]">
                                        <CheckCircle2 className="h-3 w-3" />
                                        {inst.alreadyPaidExternally
                                          ? 'Pagada antes'
                                          : 'Pagada'}
                                      </span>
                                    )
                                  ) : isOverdue ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--expense-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--expense-color)]">
                                      <AlertCircle className="h-3 w-3" />
                                      Vencida
                                    </span>
                                  ) : hasPartialAbonos ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--pink-light)]/60 px-2 py-0.5 text-[10px] font-semibold text-[var(--pink-primary)]">
                                      <Clock className="h-3 w-3" />
                                      Con abono
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-500">
                                      <Clock className="h-3 w-3" />
                                      Pendiente
                                    </span>
                                  )}
                                </div>

                                {isEditingThis ? (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-xl bg-[var(--surface)] p-2 border border-[var(--pink-primary)]/50">
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                                        Monto ({symbol.trim()}):
                                      </span>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        autoFocus
                                        value={editingInstallment.amountInput}
                                        onChange={(e) =>
                                          setEditingInstallment((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  amountInput: e.target.value,
                                                }
                                              : null
                                          )
                                        }
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleSaveEditedInstallment(
                                              credit,
                                              inst
                                            );
                                          } else if (e.key === 'Escape') {
                                            setEditingInstallment(null);
                                          }
                                        }}
                                        className="w-24 rounded-lg border border-[var(--border-input)] bg-[var(--surface-subtle)] px-2 py-1 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                                        Vence:
                                      </span>
                                      <input
                                        type="date"
                                        value={editingInstallment.dueDateInput}
                                        onChange={(e) =>
                                          setEditingInstallment((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  dueDateInput: e.target.value,
                                                }
                                              : null
                                          )
                                        }
                                        className="rounded-lg border border-[var(--border-input)] bg-[var(--surface-subtle)] px-2 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                                      />
                                    </div>
                                    <div className="flex items-center gap-1 ml-auto">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleSaveEditedInstallment(
                                            credit,
                                            inst
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-full bg-[var(--income-color)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90"
                                      >
                                        <Check className="h-3 w-3" />
                                        Guardar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEditingInstallment(null)
                                        }
                                        className="inline-flex items-center justify-center rounded-full border border-[var(--border-input)] bg-[var(--surface-subtle)] p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                                      >
                                        <X className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                                    Cap:{' '}
                                    <strong className="text-[var(--text-primary)]">
                                      {symbol}
                                      {inst.principalAmount.toFixed(2)}
                                    </strong>{' '}
                                    + Com:{' '}
                                    <strong className="text-[var(--text-primary)]">
                                      {symbol}
                                      {inst.feeAmount.toFixed(2)}
                                    </strong>{' '}
                                    ={' '}
                                    <strong className="text-[var(--pink-primary)]">
                                      {symbol}
                                      {inst.totalInstallmentAmount.toFixed(2)}
                                    </strong>
                                    {credit.currency === 'VES'
                                      ? ` (${displayMonto(
                                          inst.totalInstallmentAmountUsd,
                                          'USD',
                                          locale
                                        )})`
                                      : ''}
                                  </p>
                                )}

                                {/* Resumen de abonos parciales */}
                                {inst.status === 'pending' &&
                                  hasPartialAbonos && (
                                    <div className="mt-1.5 rounded-xl bg-[var(--surface)] p-2.5 border border-[var(--border-hairline)] space-y-1.5">
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                                        <span className="font-semibold text-[var(--income-color)]">
                                          Abonado: {symbol}
                                          {abonoState.paidInCreditCurrency.toFixed(
                                            2
                                          )}
                                        </span>
                                        <span className="font-bold text-[var(--pink-primary)]">
                                          Resta: {symbol}
                                          {abonoState.remainingInCreditCurrency.toFixed(
                                            2
                                          )}
                                        </span>
                                      </div>
                                      <div className="space-y-1">
                                        {abonoState.partialPayments.map(
                                          (part, idx) => {
                                            const partWallet = part.walletId
                                              ? data.wallets.find(
                                                  (w) => w.id === part.walletId
                                                )
                                              : null;
                                            return (
                                              <div
                                                key={part.id}
                                                className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)] border-t border-[var(--border-divider)] pt-1"
                                              >
                                                <span>
                                                  Abono #{idx + 1} (
                                                  {formatDateShort(part.date)}):{' '}
                                                  <strong className="font-mono-tabular text-[var(--text-primary)]">
                                                    {symbol}
                                                    {part.amountInCreditCurrency.toFixed(
                                                      2
                                                    )}
                                                  </strong>{' '}
                                                  {part.paidByThirdPartyDirect ? (
                                                    <span className="text-[var(--lavender-accent)] font-semibold">
                                                      (Pagó directo{' '}
                                                      {part.thirdPartyPayerName ||
                                                        'Tercero'}
                                                      )
                                                    </span>
                                                  ) : part.alreadyPaidExternally ? (
                                                    <span className="text-[var(--income-color)] font-semibold">
                                                      (Pagado antes)
                                                    </span>
                                                  ) : (
                                                    <span>
                                                      desde{' '}
                                                      {partWallet?.name ||
                                                        'Billetera'}{' '}
                                                      (
                                                      {displayMonto(
                                                        part.paymentAmountNominal,
                                                        part.paymentCurrency,
                                                        locale
                                                      )}
                                                      )
                                                    </span>
                                                  )}
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleDeletePartialPayment(
                                                      credit.id,
                                                      inst.id,
                                                      part.id,
                                                      inst.number
                                                    )
                                                  }
                                                  title="Eliminar este abono"
                                                  className="rounded-full p-0.5 text-[var(--text-secondary)] hover:text-[var(--expense-color)]"
                                                >
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </div>
                                            );
                                          }
                                        )}
                                      </div>
                                    </div>
                                  )}

                                {inst.status === 'paid' && (
                                  <p className="text-[10px] text-[var(--income-color)]">
                                    {inst.paidByThirdPartyDirect
                                      ? `Pagada el ${formatDateShort(
                                          inst.paidAt || todayStr
                                        )} directo a ${credit.appName} por ${
                                          inst.thirdPartyPayerName || 'Tercero'
                                        }`
                                      : inst.alreadyPaidExternally
                                        ? 'Marcada como pagada previamente'
                                        : `Pagada el ${formatDateShort(
                                            inst.paidAt || todayStr
                                          )} desde ${
                                            paidWallet?.name || 'Billetera'
                                          }`}
                                    {abonoState.partialPayments.length > 1
                                      ? ` · ${abonoState.partialPayments.length} abonos`
                                      : ''}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 self-end sm:self-center shrink-0">
                                {!isEditingThis && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingInstallment({
                                        creditId: credit.id,
                                        installmentId: inst.id,
                                        amountInput:
                                          inst.totalInstallmentAmount.toFixed(2),
                                        dueDateInput: inst.dueDate,
                                      })
                                    }
                                    title="Modificar monto o fecha de esta cuota"
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--pink-primary)] hover:text-[var(--pink-primary)] transition-colors"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>Editar</span>
                                  </button>
                                )}

                                {inst.status === 'pending' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPayingTarget({
                                          credit,
                                          installment: inst,
                                          initialMode: 'partial',
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-full border border-[var(--pink-primary)]/40 bg-[var(--pink-light)]/40 px-2.5 py-1 text-[11px] font-semibold text-[var(--pink-primary)] hover:bg-[var(--pink-primary)] hover:text-white transition-colors"
                                    >
                                      <Plus className="h-3 w-3" />
                                      Abonar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPayingTarget({
                                          credit,
                                          installment: inst,
                                          initialMode: 'full',
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-full bg-[var(--pink-primary)] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[var(--pink-dark)] transition-colors"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      {hasPartialAbonos
                                        ? 'Pagar Restante'
                                        : 'Pagar Cuota'}
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleRevertInstallment(
                                        credit.id,
                                        inst.id,
                                        inst.number
                                      )
                                    }
                                    title="Revertir cuota a pendiente"
                                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] transition-colors"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Revertir
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* MODAL 1: REGISTRAR NUEVO CRÉDITO DE APP (2 Columnas Editorial Stitch) */}
      {/* ===================================================================== */}
      {showCreateForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5"
          onClick={() => setShowCreateForm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-new-app-credit-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[92vh] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <header className="px-5 sm:px-6 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-divider)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex flex-col gap-0.5">
                <h2
                  id="modal-new-app-credit-title"
                  className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]"
                >
                  Registrar Nuevo Crédito de App
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Configura monto, frecuencia y destino del dinero a la izquierda;
                  revisa o ajusta el cronograma a la derecha.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal"
                onClick={() => setShowCreateForm(false)}
                className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* Body 2 Columnas */}
            <form
              onSubmit={handleCreateCredit}
              className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto flex-1"
            >
              {/* Columna Izquierda (7 cols): App, Condiciones y Destino */}
              <div className="lg:col-span-7 p-5 sm:p-6 flex flex-col gap-4 lg:border-r lg:border-[var(--border-divider)]">
                {/* Mis apps y sugeridas */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Mis apps y sugeridas
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {scopedLineStats.map((stat) => {
                      const isSelected =
                        selectedCreditLineId === stat.limit.id ||
                        (!selectedCreditLineId &&
                          normalizePlatformKey(appName) ===
                            normalizePlatformKey(stat.displayName));
                      return (
                        <button
                          key={stat.limit.id}
                          type="button"
                          onClick={() => {
                            setSelectedCreditLineId(stat.limit.id);
                            setAppName(stat.displayName);
                            if (stat.limit.defaultInstallments) {
                              setInstallmentsCount(stat.limit.defaultInstallments);
                            }
                            if (stat.limit.defaultFrequencyDays) {
                              setFrequencyDays(stat.limit.defaultFrequencyDays);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                            isSelected
                              ? 'bg-[var(--income-color)] text-white shadow-xs'
                              : 'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/30 hover:opacity-90'
                          }`}
                        >
                          {stat.displayName} · Libre{' '}
                          {displayMonto(stat.availableUsd, 'USD', locale)}
                        </button>
                      );
                    })}
                    {POPULAR_APPS.filter(
                      (preset) =>
                        !scopedLineStats.some(
                          (s) =>
                            normalizePlatformKey(s.limit.platformName) ===
                            normalizePlatformKey(preset.name)
                        )
                    ).map((preset) => {
                      const isSelected =
                        !selectedCreditLineId &&
                        normalizePlatformKey(appName) ===
                          normalizePlatformKey(preset.name);
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            setSelectedCreditLineId('');
                            setAppName(preset.name);
                            setFrequencyDays(preset.defaultDays);
                            setInstallmentsCount(preset.defaultInstallments);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                            isSelected
                              ? 'bg-[var(--pink-primary)] border-[var(--pink-primary)] text-white shadow-xs'
                              : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {preset.name} ({preset.defaultInstallments}c c/
                          {preset.defaultDays}d)
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fila 1: App, Concepto, Solicitud */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-name"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      App *
                    </label>
                    <input
                      id="app-credit-name"
                      type="text"
                      required
                      value={appName}
                      onChange={(e) => {
                        setAppName(e.target.value);
                        setSelectedCreditLineId('');
                      }}
                      placeholder="Ej. Ubii App, Avila Pay"
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-concept"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Concepto
                    </label>
                    <input
                      id="app-credit-concept"
                      type="text"
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                      placeholder="Ej. Liquidez..."
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-date"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Solicitud *
                    </label>
                    <input
                      id="app-credit-date"
                      type="date"
                      required
                      value={requestDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setRequestDate(nextDate);
                        const lookup = obtenerTasaPorFecha(
                          nextDate,
                          data.rateHistory,
                          activeRate || data.settings.defaultExchangeRate,
                          data.transactions
                        );
                        if (lookup.rate && lookup.rate > 0) {
                          const rounded = Number(lookup.rate.toFixed(2));
                          setExchangeRateInput(String(rounded));
                          setDepositRateInput(String(rounded));
                          setRequestDateRateHint(
                            lookup.exactMatch || lookup.matchedDate
                              ? `${lookup.sourceLabel}: ${rounded.toFixed(2)} Bs/$`
                              : null
                          );
                        } else {
                          setRequestDateRateHint(null);
                        }
                      }}
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                    {requestDateRateHint && (
                      <span className="text-[10px] font-semibold text-[var(--income-color)]">
                        {requestDateRateHint}
                      </span>
                    )}
                  </div>
                </div>

                {/* Fila 2: Moneda, Capital Total, Comisión/cuota */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Moneda
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => setCurrency('USD')}
                        className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
                          currency === 'USD'
                            ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        USD $
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrency('VES');
                          if (activeRate && activeRate > 0) {
                            setExchangeRateInput(String(activeRate));
                          }
                        }}
                        className={`py-1.5 rounded-full text-xs font-semibold transition-colors ${
                          currency === 'VES'
                            ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Bs
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-capital"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Capital Total ({currency === 'VES' ? 'Bs' : '$'}) *
                    </label>
                    <input
                      id="app-credit-capital"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={requestedAmountInput}
                      onChange={(e) => setRequestedAmountInput(e.target.value)}
                      placeholder="100.00"
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-fee"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Comisión / cuota ({currency === 'VES' ? 'Bs' : '$'})
                    </label>
                    <input
                      id="app-credit-fee"
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={feePerInstallmentInput}
                      onChange={(e) => setFeePerInstallmentInput(e.target.value)}
                      placeholder="2.00"
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Alerta preventiva si el usuario escribió un monto grande en USD pensando que era Bs */}
                {currency === 'USD' &&
                  Number(requestedAmountInput) >= 500 &&
                  (activeRate || Number(depositRateInput) || 450) > 1 && (
                    <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-amber-500">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Pusiste $
                          {Number(requestedAmountInput).toLocaleString('es-VE')}{' '}
                          en Dólares (equiv.{' '}
                          {formatearMonto(
                            Number(requestedAmountInput) *
                              (activeRate || Number(depositRateInput) || 450),
                            'VES',
                            locale
                          )}
                          )
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCurrency('VES');
                            if (activeRate && activeRate > 0) {
                              setExchangeRateInput(String(activeRate));
                            }
                          }}
                          className="px-3 py-1 rounded-full bg-amber-500 text-black font-semibold text-[11px] hover:bg-amber-400"
                        >
                          Cambiar moneda a Bs
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const r =
                              activeRate || Number(depositRateInput) || 450;
                            const convertedUsd = Number(
                              (Number(requestedAmountInput) / r).toFixed(2)
                            );
                            setRequestedAmountInput(String(convertedUsd));
                            if (Number(feePerInstallmentInput) > 50) {
                              setFeePerInstallmentInput(
                                String(
                                  Number(
                                    (Number(feePerInstallmentInput) / r).toFixed(
                                      2
                                    )
                                  )
                                )
                              );
                            }
                          }}
                          className="px-3 py-1 rounded-full bg-[var(--surface)] border border-amber-500/40 text-amber-500 font-semibold text-[11px]"
                        >
                          Convertir a USD ($
                          {(
                            Number(requestedAmountInput) /
                            (activeRate || Number(depositRateInput) || 450)
                          ).toFixed(2)}
                          )
                        </button>
                      </div>
                    </div>
                  )}

                {currency === 'VES' && (
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-rate"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Tasa de Cambio Referencial (Bs/USD) *
                    </label>
                    <input
                      id="app-credit-rate"
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      required
                      value={exchangeRateInput}
                      onChange={(e) => setExchangeRateInput(e.target.value)}
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>
                )}

                {/* Fila 3: Cuotas, Frecuencia, Categoría */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-count"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Cuotas *
                    </label>
                    <input
                      id="app-credit-count"
                      type="number"
                      min="1"
                      max="48"
                      required
                      value={installmentsCount}
                      onChange={(e) => {
                        const val = Math.max(
                          1,
                          Math.min(48, Number(e.target.value) || 1)
                        );
                        setInstallmentsCount(val);
                        setAlreadyPaidNumbers((prev) =>
                          prev.filter((n) => n <= val)
                        );
                      }}
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Frecuencia
                    </span>
                    <div className="flex items-center gap-1.5">
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex-1">
                        <button
                          type="button"
                          onClick={() => setFrequencyDays(14)}
                          className={`py-1 rounded-full text-xs font-semibold transition-colors ${
                            frequencyDays === 14
                              ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          14d
                        </button>
                        <button
                          type="button"
                          onClick={() => setFrequencyDays(15)}
                          className={`py-1 rounded-full text-xs font-semibold transition-colors ${
                            frequencyDays === 15
                              ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          15d
                        </button>
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="365"
                        aria-label="Frecuencia personalizada en días"
                        title="Días personalizados"
                        value={frequencyDays}
                        onChange={(e) =>
                          setFrequencyDays(
                            Math.max(
                              1,
                              Math.min(365, Number(e.target.value) || 15)
                            )
                          )
                        }
                        className="w-14 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-2 py-1.5 text-center text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor="app-credit-category"
                      className="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Categoría
                    </label>
                    <select
                      id="app-credit-category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                    >
                      {expenseCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bloque de Destino del Dinero */}
                <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 flex flex-col gap-3">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    ¿A dónde fue el dinero?
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDepositDestinationMode('personal_wallet')
                      }
                      className={`text-left p-2.5 rounded-xl border transition-colors ${
                        depositDestinationMode === 'personal_wallet'
                          ? 'bg-[var(--surface)] border-[var(--pink-primary)] ring-1 ring-[var(--pink-primary)]/40'
                          : 'bg-[var(--surface)]/60 border-[var(--border-hairline)] hover:bg-[var(--surface)]'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[var(--text-primary)] block">
                        A mi cuenta
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Suma al saldo BCV
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDepositDestinationMode('third_party_direct');
                        setDepositNetManualInput('');
                      }}
                      className={`text-left p-2.5 rounded-xl border transition-colors ${
                        depositDestinationMode === 'third_party_direct'
                          ? 'bg-[var(--surface)] border-[var(--lavender-accent)] ring-1 ring-[var(--lavender-accent)]/40'
                          : 'bg-[var(--surface)]/60 border-[var(--border-hairline)] hover:bg-[var(--surface)]'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[var(--text-primary)] block">
                        A tercero / amigo
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Sin ingreso falso
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDepositDestinationMode('none');
                        setDepositNetManualInput('');
                      }}
                      className={`text-left p-2.5 rounded-xl border transition-colors ${
                        depositDestinationMode === 'none'
                          ? 'bg-[var(--surface)] border-[var(--pink-primary)] ring-1 ring-[var(--pink-primary)]/40'
                          : 'bg-[var(--surface)]/60 border-[var(--border-hairline)] hover:bg-[var(--surface)]'
                      }`}
                    >
                      <span className="text-xs font-semibold text-[var(--text-primary)] block">
                        Solo cuotas
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        No toca cuentas
                      </span>
                    </button>
                  </div>

                  {/* Opciones para: A mi cuenta personal */}
                  {depositDestinationMode === 'personal_wallet' &&
                    (() => {
                      const reqNum = Math.max(
                        0,
                        Number(requestedAmountInput) || 0
                      );
                      const rateNum =
                        Number(depositRateInput) > 0
                          ? Number(depositRateInput)
                          : activeRate || 450;
                      const selectedW = personalWallets.find(
                        (w) => w.id === depositWalletId
                      );
                      const targetCur: CurrencyCode =
                        selectedW?.currency || depositCurrency || 'VES';
                      const reqUsd =
                        currency === 'USD'
                          ? reqNum
                          : rateNum > 0
                            ? reqNum / rateNum
                            : 0;
                      const grossNominal = Number(
                        (targetCur === 'VES'
                          ? currency === 'VES'
                            ? reqNum
                            : reqUsd * rateNum
                          : reqUsd
                        ).toFixed(2)
                      );
                      const feePct = Math.max(
                        0,
                        Number(depositBankFeePctInput) || 0
                      );
                      const autoNetNominal = Number(
                        (grossNominal * (1 - feePct / 100)).toFixed(2)
                      );
                      const hasManualNet =
                        depositNetManualInput.trim() !== '' &&
                        Number(depositNetManualInput) > 0;
                      const netNominal = hasManualNet
                        ? Number(Number(depositNetManualInput).toFixed(2))
                        : autoNetNominal;
                      const feeAmountNominal = Math.max(
                        0,
                        Number((grossNominal - netNominal).toFixed(2))
                      );
                      const effectivePct =
                        grossNominal > 0
                          ? Number(
                              ((feeAmountNominal / grossNominal) * 100).toFixed(
                                2
                              )
                            )
                          : 0;

                      return (
                        <div className="space-y-3 pt-1">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-stretch">
                            <select
                              aria-label="Cuenta destino"
                              value={depositWalletId}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                setDepositWalletId(nextId);
                                const found = personalWallets.find(
                                  (w) => w.id === nextId
                                );
                                if (found?.currency) {
                                  setDepositCurrency(found.currency);
                                }
                              }}
                              className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                            >
                              {personalWallets.map((w) => {
                                const wSum = walletSummaries.billeteras.find(
                                  (b) => b.wallet.id === w.id
                                );
                                const balText = wSum
                                  ? w.currency === 'VES'
                                    ? formatearMonto(
                                        wSum.saldoActualVes,
                                        'VES',
                                        locale
                                      )
                                    : formatearMonto(
                                        wSum.saldoActualUsd,
                                        'USD',
                                        locale
                                      )
                                  : '';
                                return (
                                  <option key={w.id} value={w.id}>
                                    {w.name} (
                                    {w.currency === 'VES' ? 'Bs' : 'USD'})
                                    {balText ? ` · ${balText}` : ''}
                                  </option>
                                );
                              })}
                            </select>

                            <div className="rounded-xl bg-[var(--income-bg)] border border-[var(--income-color)]/35 px-3.5 py-2 flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--income-color)]">
                                Neto (-{effectivePct}% banco)
                              </span>
                              <span className="text-sm font-bold font-mono-tabular text-[var(--income-color)]">
                                +{formatearMonto(netNominal, targetCur, locale)}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 border-t border-[var(--border-divider)]">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  Tasa BCV (Bs/$)
                                </label>
                                {activeRate && activeRate > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDepositRateInput(String(activeRate))
                                    }
                                    className="text-[10px] font-semibold text-[var(--pink-primary)] hover:underline"
                                  >
                                    BCV
                                  </button>
                                )}
                              </div>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={depositRateInput}
                                onChange={(e) =>
                                  setDepositRateInput(e.target.value)
                                }
                                className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-1">
                                <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  % Banco
                                </label>
                                <div className="flex items-center gap-0.5">
                                  {['0', '0.3', '0.5', '1'].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => {
                                        setDepositBankFeePctInput(preset);
                                        setDepositNetManualInput('');
                                      }}
                                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                                        depositBankFeePctInput === preset &&
                                        !hasManualNet
                                          ? 'bg-[var(--pink-primary)] text-white'
                                          : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                                      }`}
                                    >
                                      {preset}%
                                    </button>
                                  ))}
                                </div>
                              </div>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="100"
                                value={depositBankFeePctInput}
                                onChange={(e) => {
                                  setDepositBankFeePctInput(e.target.value);
                                  setDepositNetManualInput('');
                                }}
                                className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                                  Neto manual
                                </label>
                                {hasManualNet && (
                                  <button
                                    type="button"
                                    onClick={() => setDepositNetManualInput('')}
                                    className="text-[10px] font-semibold text-[var(--pink-primary)] hover:underline"
                                  >
                                    Auto
                                  </button>
                                )}
                              </div>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={depositNetManualInput}
                                onChange={(e) =>
                                  setDepositNetManualInput(e.target.value)
                                }
                                placeholder={autoNetNominal.toFixed(2)}
                                className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                  {/* Opciones para: A tercero / amigo */}
                  {depositDestinationMode === 'third_party_direct' && (
                    <div className="space-y-3 pt-1 border-t border-[var(--border-divider)]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                            Nombre del amigo / tercero *
                          </label>
                          <input
                            type="text"
                            value={thirdPartyRecipientName}
                            onChange={(e) =>
                              setThirdPartyRecipientName(e.target.value)
                            }
                            placeholder="Ej. Camilo, Carlos..."
                            className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-1">
                            <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                              Cuenta de terceros (opcional)
                            </label>
                            <button
                              type="button"
                              onClick={handleQuickCreatePassThroughWallet}
                              className="text-[10px] font-semibold text-[var(--lavender-accent)] hover:underline"
                            >
                              + Crear rápida
                            </button>
                          </div>
                          <select
                            value={thirdPartyWalletId}
                            onChange={(e) =>
                              setThirdPartyWalletId(e.target.value)
                            }
                            className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                          >
                            <option value="">
                              Sin cuenta en Wallets (no altera saldo)
                            </option>
                            {passThroughWallets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {w.name} ({w.currency})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] p-3 space-y-2">
                        <label className="flex items-start gap-2 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={createReceivableLoanForFriend}
                            onChange={(e) =>
                              setCreateReceivableLoanForFriend(e.target.checked)
                            }
                            className="mt-0.5 rounded accent-[var(--pink-primary)]"
                          />
                          <span>
                            <strong className="text-[var(--text-primary)]">
                              Anotar en «Préstamos» que{' '}
                              {thirdPartyRecipientName.trim() || 'tu amigo'} te
                              debe este monto
                            </strong>
                          </span>
                        </label>

                        {createReceivableLoanForFriend && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-5">
                            <button
                              type="button"
                              onClick={() => setLoanAmountMode('total_with_fees')}
                              className={`text-left rounded-xl p-2 border text-[11px] transition-colors ${
                                loanAmountMode === 'total_with_fees'
                                  ? 'border-[var(--pink-primary)] bg-[var(--pink-light)]/30 font-semibold text-[var(--text-primary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              Capital + comisiones ({previewCurrencySymbol}
                              {(
                                (Number(requestedAmountInput) || 0) +
                                installmentsCount *
                                  (Number(feePerInstallmentInput) || 0)
                              ).toFixed(2)}
                              )
                            </button>
                            <button
                              type="button"
                              onClick={() => setLoanAmountMode('principal_only')}
                              className={`text-left rounded-xl p-2 border text-[11px] transition-colors ${
                                loanAmountMode === 'principal_only'
                                  ? 'border-[var(--pink-primary)] bg-[var(--pink-light)]/30 font-semibold text-[var(--text-primary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              Solo capital ({previewCurrencySymbol}
                              {(Number(requestedAmountInput) || 0).toFixed(2)})
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Columna Derecha (5 cols): Cronograma Autogenerado y Editable */}
              <div className="lg:col-span-5 p-5 sm:p-6 bg-[var(--surface-subtle)]/70 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Cronograma ({installmentsCount} cuotas c/{frequencyDays}d)
                    </h3>
                    <div className="flex items-center gap-2">
                      {Object.keys(customInstallmentInputs).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCustomInstallmentInputs({})}
                          className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                        >
                          Restablecer
                        </button>
                      )}
                      <span className="text-xs font-semibold text-[var(--pink-primary)]">
                        Editable
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Capital {previewCurrencySymbol}
                    {previewPerInstallmentPrincipal.toFixed(2)} + Comisión{' '}
                    {previewCurrencySymbol}
                    {previewPerInstallmentFee.toFixed(2)} por cuota. Haz clic en
                    el estado si alguna ya fue pagada.
                  </p>

                  <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-0.5">
                    {livePreviewInstallments.map((inst) => {
                      const isMarkedPaid = alreadyPaidNumbers.includes(
                        inst.number
                      );
                      const rawCustomValue =
                        customInstallmentInputs[inst.number];
                      const isCustomEdited =
                        rawCustomValue !== undefined &&
                        rawCustomValue.trim() !== '';

                      return (
                        <div
                          key={inst.id}
                          className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 transition-colors ${
                            isMarkedPaid
                              ? 'border-[var(--income-color)]/45 bg-[var(--income-bg)]/50'
                              : 'border-[var(--border-hairline)] bg-[var(--surface)]'
                          }`}
                        >
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                Cuota #{inst.number} (+
                                {inst.number * frequencyDays}d)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleAlreadyPaidNumber(inst.number)
                                }
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                  isMarkedPaid
                                    ? 'bg-[var(--income-color)] text-white'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {isMarkedPaid ? 'Ya pagada' : 'Pendiente'}
                              </button>
                            </div>
                            <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                              Vence: {formatDateShort(inst.dueDate)}
                            </span>
                          </div>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            aria-label={`Monto cuota ${inst.number}`}
                            value={
                              isCustomEdited
                                ? rawCustomValue
                                : inst.totalInstallmentAmount.toFixed(2)
                            }
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setCustomInstallmentInputs((prev) => ({
                                ...prev,
                                [inst.number]: nextVal,
                              }));
                            }}
                            className="w-24 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-input)] px-2.5 py-1.5 text-right font-mono-tabular text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none shrink-0"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pie de Columna Derecha: Cupo, Total Crédito y Botones */}
                <div className="pt-4 border-t border-[var(--border-divider)] flex flex-col gap-3">
                  {(() => {
                    const matchedLimit = findMatchingCreditLimit(
                      data.creditLineLimits || [],
                      'app_credits',
                      appName,
                      selectedCreditLineId || undefined
                    );
                    if (!matchedLimit) return null;
                    const lineStat = scopedLineStats.find(
                      (s) => s.limit.id === matchedLimit.id
                    );
                    const currentUsedUsd = lineStat?.usedUsd || 0;
                    const currentFreeUsd =
                      matchedLimit.limitUsd - currentUsedUsd;
                    const newPendingPrincipalUsd = Number(
                      livePreviewInstallments
                        .filter(
                          (inst) => !alreadyPaidNumbers.includes(inst.number)
                        )
                        .reduce(
                          (acc, inst) => acc + (inst.principalAmountUsd || 0),
                          0
                        )
                        .toFixed(2)
                    );
                    const afterFreeUsd = Number(
                      (currentFreeUsd - newPendingPrincipalUsd).toFixed(2)
                    );
                    const exceeds = afterFreeUsd < 0;

                    return (
                      <div
                        className={`rounded-xl border px-3 py-2 text-[11px] font-mono-tabular flex items-center justify-between gap-2 ${
                          exceeds
                            ? 'bg-[var(--expense-bg)] border-[var(--expense-color)]/35 text-[var(--expense-color)]'
                            : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span className="truncate">
                          Cupo {getLimitDisplayName(matchedLimit)} tras crédito
                        </span>
                        <strong
                          className={
                            exceeds
                              ? 'text-[var(--expense-color)]'
                              : 'text-[var(--income-color)]'
                          }
                        >
                          {formatearMonto(afterFreeUsd, 'USD', locale)}
                        </strong>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Total Crédito (Capital + Com.)
                    </span>
                    <span className="text-xl font-bold font-mono-tabular text-[var(--pink-primary)]">
                      {currency === 'VES'
                        ? formatearMonto(previewTotalAmount, 'VES', locale)
                        : `${formatearMonto(previewTotalAmount, 'USD', locale)} USD`}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowCreateForm(false)}
                      className="px-4 py-2 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--pink-primary)] text-white text-xs font-semibold shadow-sm hover:bg-[var(--pink-dark)] transition-colors"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Guardar crédito</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: CREAR / EDITAR APP O LÍNEA DE CUPO                           */}
      {/* ===================================================================== */}
      {showCreditLineModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={closeCreditLineModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-app-line-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden flex flex-col"
          >
            <header className="px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-divider)] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="modal-app-line-title"
                  className="text-base font-bold text-[var(--text-primary)]"
                >
                  {editingCreditLineId
                    ? 'Editar Cupo de App'
                    : 'Configurar Nueva App o Línea de Cupo'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Controla tu límite disponible y predefine cuotas y frecuencia.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={closeCreditLineModal}
                className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <form
              onSubmit={handleSubmitCreditLine}
              className="p-5 space-y-4"
            >
              {!editingCreditLineId && (
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_APPS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setLinePlatformInput(preset.name);
                        setLineDefaultInstallmentsInput(
                          String(preset.defaultInstallments)
                        );
                        setLineDefaultFrequencyInput(
                          String(preset.defaultDays)
                        );
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                        normalizePlatformKey(linePlatformInput) ===
                        normalizePlatformKey(preset.name)
                          ? 'bg-[var(--pink-primary)] border-[var(--pink-primary)] text-white'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    App *
                  </label>
                  <input
                    type="text"
                    required
                    value={linePlatformInput}
                    onChange={(e) => setLinePlatformInput(e.target.value)}
                    placeholder="Ej. Avila Pay, Ubii App"
                    className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Sub-línea (opcional)
                  </label>
                  <input
                    type="text"
                    value={lineNameInput}
                    onChange={(e) => setLineNameInput(e.target.value)}
                    placeholder="Ej. Principal, Línea 2"
                    className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Cupo Aprobado (USD) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={lineLimitUsdInput}
                    onChange={(e) => setLineLimitUsdInput(e.target.value)}
                    placeholder="160.00"
                    className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular font-semibold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Cuotas default
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="48"
                    value={lineDefaultInstallmentsInput}
                    onChange={(e) =>
                      setLineDefaultInstallmentsInput(e.target.value)
                    }
                    placeholder="4"
                    className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Cada (días)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={lineDefaultFrequencyInput}
                    onChange={(e) =>
                      setLineDefaultFrequencyInput(e.target.value)
                    }
                    placeholder="15"
                    className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm font-mono-tabular text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Nota (opcional)
                </label>
                <input
                  type="text"
                  value={lineNotesInput}
                  onChange={(e) => setLineNotesInput(e.target.value)}
                  placeholder="Ej. Nivel oro, comisión baja..."
                  className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-divider)]">
                <button
                  type="button"
                  onClick={closeCreditLineModal}
                  className="px-4 py-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)]"
                >
                  {editingCreditLineId ? 'Guardar cambios' : 'Guardar cupo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Confirmar Pago o Abono de Cuota */}
      {payingTarget && (
        <PayAppCreditInstallmentModal
          credit={payingTarget.credit}
          installment={payingTarget.installment}
          initialMode={payingTarget.initialMode}
          data={data}
          activeRate={activeRate}
          walletSummaries={walletSummaries}
          onClose={() => setPayingTarget(null)}
          onConfirm={handleConfirmPayInstallment}
        />
      )}

      {/* Modal para Abonar/Pasar el dinero prestado a una cuenta a tasa BCV */}
      {disbursingCredit && (
        <DisburseAppCreditModal
          credit={disbursingCredit}
          data={data}
          activeRate={activeRate}
          walletSummaries={walletSummaries}
          onClose={() => setDisbursingCredit(null)}
          onConfirm={handleConfirmDisburseCredit}
        />
      )}

      {/* Modal para Eliminar Crédito */}
      {deletingCredit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setDeletingCredit(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              Eliminar crédito de {deletingCredit.appName}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Las cuotas pendientes dejarán de restar en tu Saldo Proyectado.
              ¿Qué deseas hacer con las cuotas que ya habías pagado desde tus
              billeteras?
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleDeleteCredit(deletingCredit, false)}
                className="w-full rounded-full bg-[var(--pink-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--pink-dark)] transition-colors"
              >
                Eliminar crédito pero conservar egresos ya pagados
              </button>
              <button
                type="button"
                onClick={() => handleDeleteCredit(deletingCredit, true)}
                className="w-full rounded-full bg-[var(--expense-color)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
              >
                Eliminar crédito y borrar también los pagos realizados
              </button>
              <button
                type="button"
                onClick={() => setDeletingCredit(null)}
                className="w-full rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// WIDGET INTERACTIVO PARA EL DASHBOARD PRINCIPAL (Tarjetas de Progreso + Desplegable)
// ============================================================================

interface AppCreditsDashboardWidgetProps {
  data: AppDataSchema;
  activeRate: number | null;
  onUpdateData: (updater: (prev: AppDataSchema) => AppDataSchema) => void;
  onNavigateToModule: () => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export const AppCreditsDashboardWidget: React.FC<AppCreditsDashboardWidgetProps> = ({
  data,
  activeRate,
  onUpdateData,
  onNavigateToModule,
  showToast,
}) => {
  const locale = data.settings.numberFormatLocale || 'es-VE';
  const { displayMonto } = usePrivacyMode();
  const appCredits = data.appCredits ?? [];
  const activeCredits = useMemo(
    () => appCredits.filter((c) => c.status === 'active'),
    [appCredits]
  );
  const summary = useMemo(
    () => calcularResumenCreditosApp(appCredits),
    [appCredits]
  );
  const walletSummaries = useMemo(
    () => calcularResumenBilleteras(data),
    [data]
  );

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [payingTarget, setPayingTarget] = useState<{
    credit: AppCredit;
    installment: AppCreditInstallment;
  } | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="bg-[var(--surface)] p-6 rounded-2xl border border-[var(--border-hairline)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] shrink-0">
            <Smartphone className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
              Créditos de Apps (Ubii App / Avila Pay)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {summary.activeCreditsCount} activo(s) · Pasivo proyectado:{' '}
              <strong className="font-mono-tabular text-[var(--pink-primary)]">
                {displayMonto(summary.totalDebtPendingUsd, 'USD', locale)}
              </strong>{' '}
              (Capital {displayMonto(summary.totalPrincipalPendingUsd, 'USD', locale)} + Comisión{' '}
              {displayMonto(summary.totalFeesPendingUsd, 'USD', locale)})
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateToModule}
          className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Gestionar Créditos de Apps →</span>
        </button>
      </div>

      {appCredits.length === 0 ? (
        <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="text-[var(--text-secondary)]">
            Registra tus microcréditos de Ubii App, Avila Pay u otras apps con cálculo automático de cuotas cada 14 o 15 días (Capital + Comisión).
          </span>
          <button
            type="button"
            onClick={onNavigateToModule}
            className="px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border-input)] font-semibold text-[var(--pink-primary)] hover:bg-[var(--surface-hover)] shrink-0"
          >
            + Nuevo Crédito de App
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {(activeCredits.length > 0 ? activeCredits : appCredits.slice(0, 2)).map((credit) => {
            const paidCount = credit.installments.filter((i) => i.status === 'paid').length;
            const totalCount = credit.installments.length;
            const pct = totalCount > 0 ? Math.round((paidCount / totalCount) * 100) : 0;
            const isOpen = Boolean(expandedIds[credit.id]);
            const symbol = credit.currency === 'VES' ? 'Bs. ' : '$';
            const pendingInstallments = credit.installments.filter(
              (i) => i.status === 'pending'
            );

            return (
              <div
                key={credit.id}
                className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-editorial text-base font-bold text-[var(--text-primary)]">
                      {credit.appName}
                    </span>
                    {credit.concept && (
                      <span className="ml-2 text-xs text-[var(--text-secondary)]">
                        · {credit.concept}
                      </span>
                    )}
                  </div>
                  <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--pink-primary)] border border-[var(--border-hairline)]">
                    {paidCount} de {totalCount} cuotas pagadas
                  </span>
                </div>

                {/* Barra de progreso */}
                <div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#C86D85] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>Frecuencia: cada {credit.frequencyDays} días</span>
                    <span>
                      Cuota: {symbol}
                      {(
                        credit.requestedAmount / credit.installmentsCount +
                        credit.feePerInstallment
                      ).toFixed(2)}{' '}
                      (Cap. + Com.)
                    </span>
                  </div>
                </div>

                {/* Lista desplegable de cuotas pendientes */}
                <button
                  type="button"
                  onClick={() => toggleExpand(credit.id)}
                  className="flex w-full items-center justify-between rounded-xl bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                >
                  <span>
                    {pendingInstallments.length > 0
                      ? `Desplegar ${pendingInstallments.length} cuota(s) pendiente(s) (Fechas, Capital y Comisión)`
                      : 'Ver desglose de cuotas pagadas'}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 text-[var(--text-secondary)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[var(--text-secondary)]" />
                  )}
                </button>

                {isOpen && (
                  <div className="space-y-1.5 pt-1">
                    {credit.installments.map((inst) => (
                      <div
                        key={inst.id}
                        className="flex items-center justify-between rounded-xl bg-[var(--surface)] px-3 py-2 text-xs border border-[var(--border-hairline)]"
                      >
                        <div>
                          <p className="font-bold text-[var(--text-primary)]">
                            Cuota #{inst.number} · Vence: {formatDateShort(inst.dueDate)}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Capital: {symbol}
                            {inst.principalAmount.toFixed(2)} + Comisión: {symbol}
                            {inst.feeAmount.toFixed(2)} ={' '}
                            <strong className="text-[var(--pink-primary)] font-mono-tabular">
                              {symbol}
                              {inst.totalInstallmentAmount.toFixed(2)}
                            </strong>
                          </p>
                        </div>
                        {inst.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => setPayingTarget({ credit, installment: inst })}
                            className="rounded-lg bg-[var(--pink-primary)] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[var(--pink-dark)]"
                          >
                            Pagar
                          </button>
                        ) : (
                          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                            Pagada
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {payingTarget && (
        <PayAppCreditInstallmentModal
          credit={payingTarget.credit}
          installment={payingTarget.installment}
          data={data}
          activeRate={activeRate}
          walletSummaries={walletSummaries}
          onClose={() => setPayingTarget(null)}
          onConfirm={(input) => {
            try {
              onUpdateData((prev) => registrarPagoCuotaCreditoAppEnAppData(prev, input));
              setPayingTarget(null);
              showToast(
                input.paidByThirdPartyDirect
                  ? `Cuota pagada directo a la App por ${input.thirdPartyPayerName || 'tercero'} (sin descontar de tus cuentas).`
                  : 'Pago de cuota registrado en tu Saldo Real.',
                'success'
              );
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : 'Error al pagar cuota.',
                'error'
              );
            }
          }}
        />
      )}
    </div>
  );
};

// ============================================================================
// MODAL DE CONFIRMACIÓN DE PAGO O ABONO DE CUOTA (MI CUENTA / TERCERO DIRECTO / YA PAGADA ANTES)
// ============================================================================

export interface PayAppCreditInstallmentModalProps {
  credit: AppCredit;
  installment: AppCreditInstallment;
  initialMode?: 'full' | 'partial';
  data: AppDataSchema;
  activeRate: number | null;
  walletSummaries: ReturnType<typeof calcularResumenBilleteras>;
  onClose: () => void;
  onConfirm: (input: PayAppCreditInstallmentInput) => void;
}

export const PayAppCreditInstallmentModal: React.FC<PayAppCreditInstallmentModalProps> = ({
  credit,
  installment,
  initialMode = 'full',
  data,
  activeRate,
  walletSummaries,
  onClose,
  onConfirm,
}) => {
  const todayStr = obtenerFechaLocalIso();
  const locale = data.settings.numberFormatLocale || 'es-VE';
  const activeWallets = data.wallets.filter(
    (w) =>
      w.active !== false &&
      !w.isThirdPartyExpenseAccount &&
      !w.isPassThroughAccount
  );
  const passThroughWallets = data.wallets.filter(
    (w) => w.active !== false && Boolean(w.isPassThroughAccount)
  );
  const abonoState = useMemo(
    () => obtenerEstadoAbonosCuotaCreditoApp(installment),
    [installment]
  );

  // Si el crédito fue sacado para un amigo (depositDestinationMode === 'third_party_direct' o tiene thirdPartyRecipientName),
  // pre-seleccionamos por comodidad el modo "Pagó directo un Amigo / Tercero"
  const [paymentOriginMode, setPaymentOriginMode] = useState<
    'personal_wallet' | 'third_party_direct' | 'already_paid'
  >(() => {
    if (
      credit.depositDestinationMode === 'third_party_direct' ||
      Boolean(credit.thirdPartyRecipientName)
    ) {
      return 'third_party_direct';
    }
    return 'personal_wallet';
  });

  const [thirdPartyPayerName, setThirdPartyPayerName] = useState<string>(
    () => credit.thirdPartyRecipientName || credit.concept || ''
  );
  const [thirdPartyPassThroughWalletId, setThirdPartyPassThroughWalletId] =
    useState<string>(() => {
      if (
        credit.depositWalletId &&
        passThroughWallets.some((w) => w.id === credit.depositWalletId)
      ) {
        return credit.depositWalletId;
      }
      return '';
    });

  // Préstamos por cobrar pendientes en la sección Préstamos (por si quiere descontarlo de la deuda del amigo)
  const pendingReceivableLoans = useMemo(
    () =>
      (data.debts || []).filter(
        (d) => d.kind !== 'payable' && d.status === 'pending'
      ),
    [data.debts]
  );
  const [deductFromLinkedLoan, setDeductFromLinkedLoan] = useState<boolean>(() =>
    Boolean(
      credit.linkedLoanId &&
        pendingReceivableLoans.some((d) => d.id === credit.linkedLoanId)
    )
  );
  const [linkedLoanIdToDeduct, setLinkedLoanIdToDeduct] = useState<string>(() => {
    if (
      credit.linkedLoanId &&
      pendingReceivableLoans.some((d) => d.id === credit.linkedLoanId)
    ) {
      return credit.linkedLoanId;
    }
    return pendingReceivableLoans[0]?.id || '';
  });

  // Cuotas pendientes ordenadas desde la seleccionada (para pagar 1, 2, todas u otro monto en 1 solo movimiento bancario)
  const selectedInstIdx = useMemo(
    () => credit.installments.findIndex((i) => i.id === installment.id),
    [credit.installments, installment.id]
  );

  const orderedPendingInstallments = useMemo(() => {
    const startIdx = selectedInstIdx >= 0 ? selectedInstIdx : 0;
    return [
      ...credit.installments.slice(startIdx).filter((i) => i.status !== 'paid'),
      ...credit.installments.slice(0, startIdx).filter((i) => i.status !== 'paid'),
    ];
  }, [credit.installments, selectedInstIdx]);

  const twoInstallmentsCreditCur = useMemo(() => {
    const slice = orderedPendingInstallments.slice(0, 2);
    return Number(
      slice
        .reduce(
          (sum, i) => sum + obtenerEstadoAbonosCuotaCreditoApp(i).remainingInCreditCurrency,
          0
        )
        .toFixed(2)
    );
  }, [orderedPendingInstallments]);

  const allPendingCreditCur = useMemo(() => {
    return Number(
      orderedPendingInstallments
        .reduce(
          (sum, i) => sum + obtenerEstadoAbonosCuotaCreditoApp(i).remainingInCreditCurrency,
          0
        )
        .toFixed(2)
    );
  }, [orderedPendingInstallments]);

  type AppCreditPreset = 'one' | 'two' | 'all' | 'custom';
  const [paymentPreset, setPaymentPreset] = useState<AppCreditPreset>(
    initialMode === 'partial' ? 'custom' : 'one'
  );

  const [isPartialPayment, setIsPartialPayment] = useState<boolean>(
    initialMode === 'partial'
  );
  const [abonoCreditCurInput, setAbonoCreditCurInput] = useState<string>(() => {
    const half = Math.max(
      0.01,
      Math.round((abonoState.remainingInCreditCurrency / 2) * 100) / 100
    );
    return initialMode === 'partial'
      ? half.toFixed(2)
      : abonoState.remainingInCreditCurrency.toFixed(2);
  });

  const [paidDate, setPaidDate] = useState(todayStr);
  const [walletId, setWalletId] = useState(() => {
    const preferred =
      activeWallets.find((w) => w.currency === 'VES') || activeWallets[0];
    return preferred?.id || 'wallet_zelle';
  });
  const [paymentCurrency, setPaymentCurrency] = useState<CurrencyCode>(() => {
    const preferred =
      activeWallets.find((w) => w.currency === 'VES') || activeWallets[0];
    return preferred?.currency || credit.currency;
  });
  const [rateSource, setRateSource] = useState<'bcv' | 'manual'>('bcv');
  const [matchedDateRate, setMatchedDateRate] = useState<number | null>(null);
  const [paidDateRateHint, setPaidDateRateHint] = useState<string | null>(null);
  const [exchangeRateInput, setExchangeRateInput] = useState(
    activeRate && activeRate > 0
      ? String(activeRate)
      : credit.exchangeRate
        ? String(credit.exchangeRate)
        : '450'
  );

  // Estado para comisión bancaria (Pago Móvil / Transferencia)
  const [interbankFeeType, setInterbankFeeType] = useState<
    'none' | 'pago_movil' | 'transferencia'
  >('none');
  const [transferFeeMode, setTransferFeeMode] = useState<'fixed_ves' | 'percent'>(
    'fixed_ves'
  );
  const [feeValueStr, setFeeValueStr] = useState<string>('0.3');

  const selectedWallet = useMemo(
    () => activeWallets.find((w) => w.id === walletId),
    [activeWallets, walletId]
  );

  const effectiveBcvOrDateRate = matchedDateRate || activeRate;
  const currentRate =
    paymentCurrency === 'VES'
      ? rateSource === 'bcv' && effectiveBcvOrDateRate && effectiveBcvOrDateRate > 0
        ? effectiveBcvOrDateRate
        : Number(exchangeRateInput) || 1
      : null;

  // Monto efectivo en la moneda del crédito que se va a pagar/abonar en esta operación
  const targetCreditCurAmount = useMemo(() => {
    if (paymentPreset === 'one') return abonoState.remainingInCreditCurrency;
    if (paymentPreset === 'two') return twoInstallmentsCreditCur;
    if (paymentPreset === 'all') return allPendingCreditCur;
    return Math.max(
      0,
      Math.min(allPendingCreditCur, Number(abonoCreditCurInput) || 0)
    );
  }, [
    paymentPreset,
    abonoState.remainingInCreditCurrency,
    twoInstallmentsCreditCur,
    allPendingCreditCur,
    abonoCreditCurInput,
  ]);

  const targetUsdAmount =
    credit.currency === 'USD'
      ? targetCreditCurAmount
      : credit.exchangeRate && credit.exchangeRate > 0
        ? Number((targetCreditCurAmount / credit.exchangeRate).toFixed(2))
        : targetCreditCurAmount;

  const paymentAllocationBreakdown = useMemo(() => {
    let rem = targetCreditCurAmount;
    const items: Array<{
      number: number;
      appliedCreditCur: number;
      completes: boolean;
      leftAfterCreditCur: number;
    }> = [];
    for (const inst of orderedPendingInstallments) {
      if (rem <= 0.004) break;
      const st = obtenerEstadoAbonosCuotaCreditoApp(inst);
      if (st.remainingInCreditCurrency <= 0.004) continue;
      const applied = Number(
        Math.min(rem, st.remainingInCreditCurrency).toFixed(2)
      );
      rem = Number(Math.max(0, rem - applied).toFixed(2));
      const completes = applied >= st.remainingInCreditCurrency - 0.009;
      const leftAfter = completes
        ? 0
        : Number(
            Math.max(0, st.remainingInCreditCurrency - applied).toFixed(2)
          );
      items.push({
        number: inst.number,
        appliedCreditCur: completes ? st.remainingInCreditCurrency : applied,
        completes,
        leftAfterCreditCur: leftAfter,
      });
    }
    return items;
  }, [targetCreditCurAmount, orderedPendingInstallments]);

  const computeNominalFromTarget = (
    creditCurAmt: number,
    payCur: CurrencyCode,
    rateVal: number | null
  ) => {
    const usdEq =
      credit.currency === 'USD'
        ? creditCurAmt
        : credit.exchangeRate && credit.exchangeRate > 0
          ? creditCurAmt / credit.exchangeRate
          : creditCurAmt;
    if (payCur === 'USD') {
      return Number(usdEq.toFixed(2));
    }
    if (credit.currency === 'VES') {
      return Number(creditCurAmt.toFixed(2));
    }
    return Number((usdEq * (rateVal || activeRate || 450)).toFixed(2));
  };

  const defaultNominal = computeNominalFromTarget(
    targetCreditCurAmount,
    paymentCurrency,
    currentRate
  );

  const [amountNominalInput, setAmountNominalInput] = useState(
    String(defaultNominal.toFixed(2))
  );
  const [notes, setNotes] = useState('');

  const syncNominalWithAbono = (
    nextCreditCurAmt: number,
    nextPayCur: CurrencyCode = paymentCurrency,
    nextRate: number | null = currentRate
  ) => {
    const computed = computeNominalFromTarget(nextCreditCurAmt, nextPayCur, nextRate);
    setAmountNominalInput(computed.toFixed(2));
  };

  const handleSelectPreset = (preset: AppCreditPreset) => {
    setPaymentPreset(preset);
    if (preset === 'one') {
      setIsPartialPayment(false);
      setAbonoCreditCurInput(abonoState.remainingInCreditCurrency.toFixed(2));
      syncNominalWithAbono(abonoState.remainingInCreditCurrency);
    } else if (preset === 'two') {
      setIsPartialPayment(false);
      setAbonoCreditCurInput(twoInstallmentsCreditCur.toFixed(2));
      syncNominalWithAbono(twoInstallmentsCreditCur);
    } else if (preset === 'all') {
      setIsPartialPayment(false);
      setAbonoCreditCurInput(allPendingCreditCur.toFixed(2));
      syncNominalWithAbono(allPendingCreditCur);
    } else {
      setIsPartialPayment(true);
      const half = Math.max(
        0.01,
        Math.round((abonoState.remainingInCreditCurrency / 2) * 100) / 100
      );
      setAbonoCreditCurInput(half.toFixed(2));
      syncNominalWithAbono(half);
    }
  };

  const handleWalletChange = (newWalletId: string) => {
    setWalletId(newWalletId);
    const w = activeWallets.find((item) => item.id === newWalletId);
    if (w) {
      const nextCur: CurrencyCode = w.currency === 'VES' ? 'VES' : 'USD';
      setPaymentCurrency(nextCur);
      const rate =
        rateSource === 'bcv' && effectiveBcvOrDateRate && effectiveBcvOrDateRate > 0
          ? effectiveBcvOrDateRate
          : Number(exchangeRateInput) || 450;
      syncNominalWithAbono(targetCreditCurAmount, nextCur, rate);
      if (interbankFeeType === 'pago_movil') {
        setFeeValueStr(String(w.comisionPagoMovil ?? 0.3));
      } else if (interbankFeeType === 'transferencia') {
        if (w.isBonusCard) {
          setTransferFeeMode('percent');
          setFeeValueStr(String(w.comisionTransferencia ?? 1.5));
        } else {
          setTransferFeeMode('fixed_ves');
          setFeeValueStr(String(w.comisionTransferencia ?? 54));
        }
      }
    }
  };

  const handleFeeTypeChange = (
    nextType: 'none' | 'pago_movil' | 'transferencia'
  ) => {
    setInterbankFeeType(nextType);
    if (nextType === 'pago_movil') {
      setFeeValueStr(String(selectedWallet?.comisionPagoMovil ?? 0.3));
    } else if (nextType === 'transferencia') {
      if (selectedWallet?.isBonusCard) {
        setTransferFeeMode('percent');
        setFeeValueStr(String(selectedWallet?.comisionTransferencia ?? 1.5));
      } else {
        setTransferFeeMode('fixed_ves');
        setFeeValueStr(String(selectedWallet?.comisionTransferencia ?? 54));
      }
    }
  };

  const parsedNominalAmount = Number(amountNominalInput) || defaultNominal;

  const calculatedFeeAmount = useMemo(() => {
    if (paymentOriginMode !== 'personal_wallet' || interbankFeeType === 'none') return 0;
    const rawVal = Number(feeValueStr.replace(',', '.')) || 0;
    if (rawVal <= 0 || parsedNominalAmount <= 0) return 0;

    if (interbankFeeType === 'pago_movil') {
      const rawFee = Number(((parsedNominalAmount * rawVal) / 100).toFixed(2));
      return paymentCurrency === 'VES' ? Math.max(14, rawFee) : rawFee;
    }

    if (interbankFeeType === 'transferencia') {
      if (transferFeeMode === 'percent') {
        return Number(((parsedNominalAmount * rawVal) / 100).toFixed(2));
      }
      return Number(rawVal.toFixed(2));
    }
    return 0;
  }, [
    paymentOriginMode,
    interbankFeeType,
    feeValueStr,
    parsedNominalAmount,
    paymentCurrency,
    transferFeeMode,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isThirdParty = paymentOriginMode === 'third_party_direct';
    const isAlreadyPaid = paymentOriginMode === 'already_paid';
    const isStrictlyPartial =
      targetCreditCurAmount < abonoState.remainingInCreditCurrency - 0.009;

    onConfirm({
      appCreditId: credit.id,
      installmentId: installment.id,
      paidDate,
      isPartialPayment: isStrictlyPartial,
      abonoAmountInCreditCurrency: targetCreditCurAmount,
      paymentOriginMode,
      alreadyPaidExternally: isAlreadyPaid || isThirdParty,
      paidByThirdPartyDirect: isThirdParty,
      thirdPartyPayerName: isThirdParty
        ? thirdPartyPayerName.trim() ||
          credit.thirdPartyRecipientName ||
          'Amigo / Tercero'
        : null,
      thirdPartyPassThroughWalletId: isThirdParty
        ? thirdPartyPassThroughWalletId || null
        : null,
      deductFromLinkedLoan: isThirdParty && deductFromLinkedLoan,
      linkedLoanIdToDeduct:
        isThirdParty && deductFromLinkedLoan ? linkedLoanIdToDeduct || null : null,
      walletId: paymentOriginMode === 'personal_wallet' ? walletId : null,
      paymentCurrency,
      paymentAmountNominal: parsedNominalAmount,
      exchangeRate: paymentCurrency === 'VES' ? currentRate : null,
      exchangeRateSource: paymentCurrency === 'VES' ? rateSource : 'none',
      interbankFeeType:
        paymentOriginMode === 'personal_wallet' ? interbankFeeType : 'none',
      interbankFeeAmount:
        paymentOriginMode === 'personal_wallet' ? calculatedFeeAmount : 0,
      notes,
    });
  };

  const symbol = credit.currency === 'VES' ? 'Bs. ' : '$';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-[var(--surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Cabecera limpia con icono contextual */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-subtle)]/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/20">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)] leading-tight">
                {paymentPreset === 'all' && orderedPendingInstallments.length > 1
                  ? `Liquidar Total (${orderedPendingInstallments.length} cuotas)`
                  : paymentPreset === 'two' && orderedPendingInstallments.length >= 2
                    ? `Pagar 2 Cuotas (#${orderedPendingInstallments[0].number} y #${orderedPendingInstallments[1].number})`
                    : paymentPreset === 'custom'
                      ? `Pagar Otro Monto · ${credit.appName}`
                      : `Pagar Cuota #${installment.number} de ${credit.installmentsCount}`}
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {credit.appName} · Total crédito pendiente: {symbol}{allPendingCreditCur.toFixed(2)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Selector estilo Cashea: 1 Cuota | 2 Cuotas | Todas | Otro monto */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              ¿Qué monto deseas pagar hoy? (Se registrará como 1 solo movimiento bancario)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl bg-[var(--surface-subtle)] p-1.5 border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => handleSelectPreset('one')}
                className={`rounded-xl px-2.5 py-2 text-left transition-all ${
                  paymentPreset === 'one'
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/60'
                }`}
              >
                <span className="block text-[11px] font-bold leading-tight">
                  1 Cuota (#{installment.number})
                </span>
                <span className="block font-mono-tabular text-[10px] opacity-90 mt-0.5">
                  {symbol}{abonoState.remainingInCreditCurrency.toFixed(2)}
                </span>
              </button>

              {orderedPendingInstallments.length >= 2 && (
                <button
                  type="button"
                  onClick={() => handleSelectPreset('two')}
                  className={`rounded-xl px-2.5 py-2 text-left transition-all ${
                    paymentPreset === 'two'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/60'
                  }`}
                >
                  <span className="block text-[11px] font-bold leading-tight">
                    2 Cuotas
                  </span>
                  <span className="block font-mono-tabular text-[10px] opacity-90 mt-0.5">
                    {symbol}{twoInstallmentsCreditCur.toFixed(2)}
                  </span>
                </button>
              )}

              {orderedPendingInstallments.length >= 2 && (
                <button
                  type="button"
                  onClick={() => handleSelectPreset('all')}
                  className={`rounded-xl px-2.5 py-2 text-left transition-all ${
                    paymentPreset === 'all'
                      ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/60'
                  }`}
                >
                  <span className="block text-[11px] font-bold leading-tight">
                    Todas ({orderedPendingInstallments.length})
                  </span>
                  <span className="block font-mono-tabular text-[10px] opacity-90 mt-0.5">
                    {symbol}{allPendingCreditCur.toFixed(2)}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleSelectPreset('custom')}
                className={`rounded-xl px-2.5 py-2 text-left transition-all ${
                  paymentPreset === 'custom'
                    ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/60'
                }`}
              >
                <span className="block text-[11px] font-bold leading-tight">
                  Otro monto
                </span>
                <span className="block text-[10px] opacity-90 mt-0.5">
                  Abono o adelanto
                </span>
              </button>
            </div>
          </div>

          {/* Selector de Origen del Pago: Mi cuenta | Pagó directo un Amigo | Ya pagada antes */}
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              ¿Desde dónde se realiza este {isPartialPayment ? 'abono' : 'pago'}?
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[var(--surface-subtle)] p-1 border border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setPaymentOriginMode('personal_wallet')}
                className={`rounded-xl py-2 px-2 text-[11px] font-bold transition-all ${
                  paymentOriginMode === 'personal_wallet'
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                🏦 Mi cuenta
              </button>
              <button
                type="button"
                onClick={() => setPaymentOriginMode('third_party_direct')}
                className={`rounded-xl py-2 px-2 text-[11px] font-bold transition-all ${
                  paymentOriginMode === 'third_party_direct'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                🤝 Pagó directo Amigo
              </button>
              <button
                type="button"
                onClick={() => setPaymentOriginMode('already_paid')}
                className={`rounded-xl py-2 px-2 text-[11px] font-bold transition-all ${
                  paymentOriginMode === 'already_paid'
                    ? 'bg-[var(--surface)] text-emerald-500 shadow-xs border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                📋 Ya pagada antes
              </button>
            </div>
          </div>

          {/* Aviso explicativo cuando paga directo un amigo/tercero */}
          {paymentOriginMode === 'third_party_direct' && (
            <div className="rounded-2xl border border-violet-500/35 bg-violet-500/10 p-3 text-xs text-[var(--text-primary)] space-y-1">
              <strong className="text-violet-300 block">
                🛡️ Pago directo a {credit.appName} (Sin pasar por tus cuentas)
              </strong>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Tu amigo o tercero pagó directamente a la App sin usar tus cuentas. No necesitas elegir una cuenta de origen tuya y no se restará nada de tu Saldo Real.
              </p>
            </div>
          )}

          {/* 1. Fecha del pago/abono + Cuenta / Quién pagó (Antes del monto para cargar tasa histórica) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Fecha del {isPartialPayment ? 'abono' : 'pago'} *
              </label>
              <input
                type="date"
                required
                value={paidDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setPaidDate(nextDate);
                  const lookup = obtenerTasaPorFecha(
                    nextDate,
                    data.rateHistory,
                    activeRate || data.settings.defaultExchangeRate,
                    data.transactions
                  );
                  if (lookup.rate && lookup.rate > 0) {
                    const rounded = Number(lookup.rate.toFixed(2));
                    setMatchedDateRate(rounded);
                    setExchangeRateInput(String(rounded));
                    if (paymentCurrency === 'VES') {
                      syncNominalWithAbono(targetCreditCurAmount, 'VES', rounded);
                    }
                    setPaidDateRateHint(
                      lookup.exactMatch || lookup.matchedDate
                        ? `${lookup.sourceLabel}: ${rounded.toFixed(2)} Bs/$`
                        : null
                    );
                  } else {
                    setMatchedDateRate(null);
                    setPaidDateRateHint(null);
                  }
                }}
                className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
              />
              {paidDateRateHint && (
                <p className="mt-1 text-[10px] font-semibold text-emerald-500">
                  ✓ {paidDateRateHint}
                </p>
              )}
            </div>

            {paymentOriginMode === 'personal_wallet' ? (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Cuenta de pago *
                </label>
                <select
                  value={walletId}
                  onChange={(e) => handleWalletChange(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                >
                  {activeWallets.map((w) => {
                    const ws = walletSummaries.billeteras.find((s) => s.wallet.id === w.id);
                    const balText = ws
                      ? w.currency === 'VES'
                        ? formatearMonto(ws.saldoActualVes, 'VES', locale)
                        : formatearMonto(ws.saldoActualUsd, 'USD', locale)
                      : '$0.00';
                    return (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.banco || w.currency}) — Disp: {balText}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : paymentOriginMode === 'third_party_direct' ? (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  ¿Quién pagó directo a {credit.appName}? *
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyPayerName}
                  onChange={(e) => setThirdPartyPayerName(e.target.value)}
                  placeholder="Ej. Carlos, Amigo..."
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Nota opcional
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej. Pagado anteriormente..."
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                />
              </div>
            )}
          </div>

          {/* Opciones adicionales para Pago Directo de Amigo: Cuenta de Terceros opcional y descuento automático de Préstamo por Cobrar */}
          {paymentOriginMode === 'third_party_direct' && (
            <div className="space-y-2.5">
              {passThroughWallets.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Cuenta de Terceros opcional (solo si deseas reflejarlo en Wallets)
                  </label>
                  <select
                    value={thirdPartyPassThroughWalletId}
                    onChange={(e) => setThirdPartyPassThroughWalletId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-violet-500"
                  >
                    <option value="">
                      Sin cuenta de origen (Pagó directo desde su banco a {credit.appName})
                    </option>
                    {passThroughWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        🤝 {w.name} ({w.currency}) — Cuenta de Terceros
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {pendingReceivableLoans.length > 0 && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 p-3 space-y-2">
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={deductFromLinkedLoan}
                      onChange={(e) => setDeductFromLinkedLoan(e.target.checked)}
                      className="mt-0.5 rounded border-[var(--border-input)] text-violet-600"
                    />
                    <div>
                      <span className="font-bold text-[var(--text-primary)]">
                        Descontar este pago de su deuda conmigo en "Préstamos"
                      </span>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Rebaja automáticamente este monto de lo que te debe esa persona (sin sumar ingreso a tus cuentas personales).
                      </p>
                    </div>
                  </label>

                  {deductFromLinkedLoan && (
                    <select
                      value={linkedLoanIdToDeduct}
                      onChange={(e) => setLinkedLoanIdToDeduct(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {pendingReceivableLoans.map((loan) => {
                        const paidSoFar = (loan.payments || []).reduce(
                          (acc, p) => acc + (Number(p.amountUsd) || 0),
                          0
                        );
                        const remUsd = Math.max(0, loan.totalAmountUsd - paidSoFar);
                        return (
                          <option key={loan.id} value={loan.id}>
                            {loan.creditor} — {loan.description} (Resta: {formatearMonto(remUsd, 'USD', locale)})
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Si es Otro monto (Custom): Cuánto se va a pagar/abonar */}
          {paymentPreset === 'custom' && (
            <div className="rounded-2xl border border-[var(--pink-primary)]/40 bg-[var(--surface-subtle)]/60 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[var(--text-primary)]">
                  Monto personalizado a pagar ({credit.currency === 'VES' ? 'Bs.' : '$ USD'}) *
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { label: '50% cuota', val: abonoState.remainingInCreditCurrency * 0.5 },
                    { label: '1 cuota', val: abonoState.remainingInCreditCurrency },
                    ...(orderedPendingInstallments.length >= 2
                      ? [{ label: '2 cuotas', val: twoInstallmentsCreditCur }]
                      : []),
                    ...(orderedPendingInstallments.length >= 2
                      ? [{ label: 'Total', val: allPendingCreditCur }]
                      : []),
                  ].map((item) => {
                    const val = Math.max(0.01, Math.round(item.val * 100) / 100);
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setAbonoCreditCurInput(val.toFixed(2));
                          syncNominalWithAbono(val);
                        }}
                        className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--pink-primary)] hover:bg-[var(--pink-light)]"
                      >
                        {item.label} ({symbol}{val.toFixed(2)})
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--text-secondary)]">
                  {symbol}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={allPendingCreditCur}
                  required
                  value={abonoCreditCurInput}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setAbonoCreditCurInput(raw);
                    const num = Number(raw);
                    if (Number.isFinite(num) && num > 0) {
                      syncNominalWithAbono(num);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] pl-8 pr-3.5 py-2 font-mono-tabular text-sm font-bold text-[var(--text-primary)] focus:border-[var(--pink-primary)] focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Resumen visual de cómo se aplica este pago a las cuotas (1 solo movimiento bancario) */}
          {paymentAllocationBreakdown.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[var(--text-primary)]">
                  Aplicación del pago ({symbol}{targetCreditCurAmount.toFixed(2)})
                </span>
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                  1 solo movimiento bancario
                </span>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                {paymentAllocationBreakdown.map((row) => (
                  <div
                    key={row.number}
                    className="flex items-center justify-between text-[11px] py-0.5 border-b border-[var(--border-hairline)]/60 last:border-b-0"
                  >
                    <span className="text-[var(--text-secondary)] font-medium">
                      Cuota #{row.number}
                    </span>
                    <div className="flex items-center gap-2 font-mono-tabular">
                      <span className="font-bold text-[var(--text-primary)]">
                        {symbol}{row.appliedCreditCur.toFixed(2)}
                      </span>
                      {row.completes ? (
                        <span className="text-[10px] font-semibold text-emerald-500">
                          ✓ Queda pagada
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-amber-500">
                          Resta {symbol}{row.leftAfterCreditCur.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Tarjeta Principal de Monto y Moneda (para Mi cuenta o para dejar constancia de cuánto pagó el amigo) */}
          {paymentOriginMode !== 'already_paid' && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {paymentOriginMode === 'third_party_direct'
                    ? `Monto pagado directo a ${credit.appName}`
                    : 'Monto a debitar y moneda'}
                </span>
                <div className="inline-flex rounded-xl bg-[var(--surface)] p-1 border border-[var(--border-hairline)]">
                  {(['USD', 'VES'] as CurrencyCode[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => {
                        setPaymentCurrency(cur);
                        const rate =
                          rateSource === 'bcv' && effectiveBcvOrDateRate && effectiveBcvOrDateRate > 0
                            ? effectiveBcvOrDateRate
                            : Number(exchangeRateInput) || 450;
                        syncNominalWithAbono(targetCreditCurAmount, cur, rate);
                      }}
                      className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                        paymentCurrency === cur
                          ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {cur === 'USD' ? 'USD $' : 'Bolívares Bs'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-lg font-bold text-[var(--text-secondary)] font-mono-tabular select-none">
                  {paymentCurrency === 'USD' ? '$' : 'Bs.'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountNominalInput}
                  onChange={(e) => setAmountNominalInput(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] pl-12 pr-4 py-3 text-xl font-bold font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                />
              </div>

              {paymentCurrency === 'VES' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)] text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[var(--text-secondary)]">Tasa del día:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRateSource('bcv');
                        const targetR = matchedDateRate || activeRate;
                        if (targetR && targetR > 0) {
                          setExchangeRateInput(String(targetR));
                          setAmountNominalInput((targetUsdAmount * targetR).toFixed(2));
                        }
                      }}
                      className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                        rateSource === 'bcv'
                          ? 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      BCV {effectiveBcvOrDateRate ? `(${effectiveBcvOrDateRate.toFixed(2)})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRateSource('manual')}
                      className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                        rateSource === 'manual'
                          ? 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Manual
                    </button>
                    {rateSource === 'manual' && (
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={exchangeRateInput}
                        onChange={(e) => {
                          setExchangeRateInput(e.target.value);
                          const r = Number(e.target.value) || 0;
                          if (r > 0) {
                            setAmountNominalInput((targetUsdAmount * r).toFixed(2));
                          }
                        }}
                        className="w-20 rounded-lg border border-[var(--border-input)] bg-[var(--surface)] px-2 py-0.5 text-xs font-mono-tabular font-semibold text-[var(--text-primary)]"
                      />
                    )}
                  </div>

                  <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    ≈ {formatearMonto(targetUsdAmount, 'USD', locale)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 3. Comisión bancaria compacta (solo cuando sale de Mi cuenta personal) */}
          {paymentOriginMode === 'personal_wallet' && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Comisión bancaria ({selectedWallet?.name || 'Cuenta'})
                </span>
                <div className="inline-flex rounded-xl bg-[var(--surface)] p-0.5 border border-[var(--border-hairline)]">
                  {[
                    { id: 'none', label: 'Sin comisión' },
                    {
                      id: 'pago_movil',
                      label: `📲 Pago Móvil (${selectedWallet?.comisionPagoMovil ?? 0.3}%)`,
                    },
                    { id: 'transferencia', label: '🏦 Transferencia' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        handleFeeTypeChange(opt.id as 'none' | 'pago_movil' | 'transferencia')
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                        interbankFeeType === opt.id
                          ? 'bg-[var(--pink-primary)] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {interbankFeeType !== 'none' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)] text-xs">
                  <div className="flex items-center gap-2">
                    {interbankFeeType === 'transferencia' && (
                      <div className="inline-flex rounded-lg bg-[var(--surface)] p-0.5 border border-[var(--border-input)]">
                        <button
                          type="button"
                          onClick={() => {
                            setTransferFeeMode('fixed_ves');
                            setFeeValueStr(String(selectedWallet?.comisionTransferencia ?? 54));
                          }}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            transferFeeMode === 'fixed_ves'
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          Monto fijo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTransferFeeMode('percent');
                            setFeeValueStr('1.5');
                          }}
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            transferFeeMode === 'percent'
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={feeValueStr}
                        onChange={(e) => setFeeValueStr(e.target.value)}
                        className="w-20 rounded-lg border border-[var(--border-input)] bg-[var(--surface)] px-2 py-1 text-right font-mono-tabular text-xs font-bold text-[var(--text-primary)]"
                      />
                      <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                        {interbankFeeType === 'pago_movil' || transferFeeMode === 'percent'
                          ? '%'
                          : paymentCurrency === 'VES'
                            ? 'Bs.'
                            : '$'}
                      </span>
                    </div>
                  </div>

                  <div className="text-right font-mono-tabular">
                    <span className="text-[var(--text-secondary)]">Comisión: </span>
                    <strong className="text-[var(--pink-primary)]">
                      +{formatearMonto(calculatedFeeAmount, paymentCurrency, locale)}
                    </strong>
                    <span className="ml-1.5 text-[var(--text-primary)] font-bold">
                      (Total: {formatearMonto(parsedNominalAmount + calculatedFeeAmount, paymentCurrency, locale)})
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Nota opcional para Mi cuenta o Pago directo de Amigo */}
          {paymentOriginMode !== 'already_paid' && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Nota opcional
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  paymentOriginMode === 'third_party_direct'
                    ? `Ej. Pagó directo a ${credit.appName} desde su banco...`
                    : isPartialPayment
                      ? 'Ej. Adelanto parcial...'
                      : 'Ej. Pago puntual...'
                }
                className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-input)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-5 py-2.5 text-xs font-bold rounded-xl text-white transition-colors shadow-sm ${
                paymentOriginMode === 'third_party_direct'
                  ? 'bg-violet-600 hover:bg-violet-700'
                  : 'bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)]'
              }`}
            >
              {paymentOriginMode === 'third_party_direct'
                ? isPartialPayment
                  ? `Registrar Abono Directo (${thirdPartyPayerName.trim() || 'Amigo'})`
                  : `Registrar Pago Directo (${thirdPartyPayerName.trim() || 'Amigo'})`
                : isPartialPayment
                  ? 'Registrar Abono'
                  : 'Confirmar Pago'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// MODAL DE DESEMBOLSO: SELECCIONAR CUENTA Y ABONAR PRÉSTAMO AL CAMBIO BCV
// ============================================================================

interface DisburseAppCreditModalProps {
  credit: AppCredit;
  data: AppDataSchema;
  activeRate: number | null;
  walletSummaries: ReturnType<typeof calcularResumenBilleteras>;
  onClose: () => void;
  onConfirm: (input: DisburseAppCreditInput) => void;
}

const DisburseAppCreditModal: React.FC<DisburseAppCreditModalProps> = ({
  credit,
  data,
  activeRate,
  walletSummaries,
  onClose,
  onConfirm,
}) => {
  const locale = data.settings.numberFormatLocale || 'es-VE';
  const personalWallets = data.wallets.filter(
    (w) =>
      w.active !== false &&
      !w.isThirdPartyExpenseAccount &&
      !w.isPassThroughAccount
  );
  const passThroughWallets = data.wallets.filter(
    (w) => w.active !== false && Boolean(w.isPassThroughAccount)
  );
  const activeWallets = data.wallets.filter((w) => w.active !== false);

  const defaultVesWallet =
    personalWallets.find((w) => w.id === credit.depositWalletId) ||
    personalWallets.find((w) => w.currency === 'VES') ||
    personalWallets[0] ||
    activeWallets[0];

  const [destinationMode, setDestinationMode] = useState<
    'personal_wallet' | 'third_party_direct' | 'none'
  >(() => {
    if (credit.depositDestinationMode) return credit.depositDestinationMode;
    const existingW = data.wallets.find((w) => w.id === credit.depositWalletId);
    if (existingW?.isPassThroughAccount) return 'third_party_direct';
    return 'personal_wallet';
  });

  const [walletId, setWalletId] = useState<string>(defaultVesWallet?.id || '');
  const [thirdPartyWalletId, setThirdPartyWalletId] = useState<string>(() => {
    const existingW = data.wallets.find((w) => w.id === credit.depositWalletId);
    if (existingW?.isPassThroughAccount) return existingW.id;
    return passThroughWallets[0]?.id || '';
  });
  const [thirdPartyRecipientName, setThirdPartyRecipientName] =
    useState<string>(credit.thirdPartyRecipientName || '');

  const [depositCurrency, setDepositCurrency] = useState<CurrencyCode>(
    credit.depositCurrency || defaultVesWallet?.currency || 'VES'
  );
  const [rateInput, setRateInput] = useState<string>(() =>
    credit.depositExchangeRate && credit.depositExchangeRate > 0
      ? String(credit.depositExchangeRate)
      : activeRate && activeRate > 0
        ? String(activeRate)
        : credit.exchangeRate && credit.exchangeRate > 0
          ? String(credit.exchangeRate)
          : '450'
  );
  const [bankFeePctInput, setBankFeePctInput] = useState<string>(() =>
    credit.depositBankFeePercent !== undefined && credit.depositBankFeePercent !== null
      ? String(credit.depositBankFeePercent)
      : '0.5'
  );
  const [netManualInput, setNetManualInput] = useState<string>('');
  const [depositDate, setDepositDate] = useState<string>(credit.requestDate);

  const selectedWallet =
    destinationMode === 'third_party_direct'
      ? passThroughWallets.find((w) => w.id === thirdPartyWalletId)
      : personalWallets.find((w) => w.id === walletId) ||
        activeWallets.find((w) => w.id === walletId);

  const effectiveCurrency: CurrencyCode =
    selectedWallet?.currency || depositCurrency || 'VES';
  const parsedRate =
    Number(rateInput) > 0 ? Number(rateInput) : activeRate || 450;

  const grossNominal =
    effectiveCurrency === 'VES'
      ? credit.currency === 'VES'
        ? credit.requestedAmount
        : Number((credit.requestedAmountUsd * parsedRate).toFixed(2))
      : credit.requestedAmountUsd;

  const parsedFeePct = Math.max(0, Number(bankFeePctInput) || 0);
  const autoNetNominal = Number(
    (grossNominal * (1 - parsedFeePct / 100)).toFixed(2)
  );
  const hasManualNet =
    netManualInput.trim() !== '' && Number(netManualInput) > 0;
  const nominalToCredit = hasManualNet
    ? Number(Number(netManualInput).toFixed(2))
    : autoNetNominal;
  const feeAmountNominal = Math.max(
    0,
    Number((grossNominal - nominalToCredit).toFixed(2))
  );
  const effectiveFeePct =
    grossNominal > 0
      ? Number(((feeAmountNominal / grossNominal) * 100).toFixed(2))
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveWalletId =
      destinationMode === 'personal_wallet'
        ? walletId
        : destinationMode === 'third_party_direct'
          ? thirdPartyWalletId || null
          : null;

    onConfirm({
      appCreditId: credit.id,
      depositDestinationMode: destinationMode,
      walletId: effectiveWalletId,
      walletIsPassThrough: destinationMode === 'third_party_direct',
      thirdPartyRecipientName:
        destinationMode === 'third_party_direct'
          ? thirdPartyRecipientName.trim() ||
            selectedWallet?.beneficiaryName ||
            selectedWallet?.name ||
            'Amigo / Tercero'
          : null,
      depositCurrency: effectiveCurrency,
      exchangeRate: effectiveCurrency === 'VES' ? parsedRate : null,
      bankFeePercent: parsedFeePct,
      netAmountManual: hasManualNet ? nominalToCredit : null,
      depositDate,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-lg rounded-3xl bg-[var(--surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Cabecera con icono contextual */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between bg-[var(--surface-subtle)]/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/20">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)] leading-tight">
                ¿A dónde fue este préstamo?
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {credit.appName} · Préstamo de {formatearMonto(credit.requestedAmountUsd, 'USD', locale)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Selector de modo en el modal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setDestinationMode('personal_wallet')}
              className={`text-left rounded-xl p-2.5 border text-xs transition ${
                destinationMode === 'personal_wallet'
                  ? 'border-[var(--pink-primary)] bg-[var(--pink-light)]/40 font-bold text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              🏦 A mi cuenta personal
            </button>
            <button
              type="button"
              onClick={() => setDestinationMode('third_party_direct')}
              className={`text-left rounded-xl p-2.5 border text-xs transition ${
                destinationMode === 'third_party_direct'
                  ? 'border-violet-500 bg-violet-500/15 font-bold text-violet-300'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              🤝 Directo a Tercero / Amigo
            </button>
            <button
              type="button"
              onClick={() => setDestinationMode('none')}
              className={`text-left rounded-xl p-2.5 border text-xs transition ${
                destinationMode === 'none'
                  ? 'border-[var(--pink-primary)] bg-[var(--pink-light)]/40 font-bold text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              📋 Sin abonar a cuenta
            </button>
          </div>

          {destinationMode === 'third_party_direct' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-violet-500/35 bg-violet-500/10 p-3.5 text-xs text-[var(--text-primary)]">
                <strong className="text-violet-300 block mb-0.5">
                  🛡️ No pasó por tus cuentas personales
                </strong>
                Si ya se había sumado como ingreso en una cuenta tuya por error, al guardar se quitará ese ingreso y quedará marcado como dinero pasado directo a esta persona.
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Nombre del amigo / tercero que recibió los{' '}
                  {formatearMonto(credit.requestedAmountUsd, 'USD', locale)} *
                </label>
                <input
                  type="text"
                  required
                  value={thirdPartyRecipientName}
                  onChange={(e) => setThirdPartyRecipientName(e.target.value)}
                  placeholder="Ej: Carlos, Amigo, Cuenta externa..."
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Cuenta de Terceros opcional (en Wallets)
                </label>
                <select
                  value={thirdPartyWalletId}
                  onChange={(e) => setThirdPartyWalletId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                >
                  <option value="">
                    No asociar a ninguna cuenta en Wallets (Sin historial en cuentas)
                  </option>
                  {passThroughWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      🤝 {w.name} ({w.currency}) — Cuenta de Terceros
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {destinationMode === 'none' && (
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4 text-xs text-[var(--text-secondary)]">
              El préstamo quedará únicamente con su cronograma de cuotas, sin sumar ningún ingreso en tus cuentas personales.
            </div>
          )}

          {destinationMode === 'personal_wallet' && (
            <div className="space-y-3.5">
              {/* 1. Fecha de recepción + Cuenta personal (Antes del monto y tasa) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Fecha de recepción *
                  </label>
                  <input
                    type="date"
                    required
                    value={depositDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setDepositDate(nextDate);
                      const lookup = obtenerTasaPorFecha(
                        nextDate,
                        data.rateHistory,
                        activeRate || data.settings.defaultExchangeRate,
                        data.transactions
                      );
                      if (lookup.rate && lookup.rate > 0) {
                        setRateInput(String(Number(lookup.rate.toFixed(2))));
                      }
                    }}
                    className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                    Cuenta donde recibes *
                  </label>
                  <select
                    value={walletId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setWalletId(nextId);
                      const w = personalWallets.find((item) => item.id === nextId);
                      if (w?.currency) {
                        setDepositCurrency(w.currency);
                      }
                    }}
                    className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--pink-primary)]"
                  >
                    {personalWallets.map((w) => {
                      const ws = walletSummaries.billeteras.find(
                        (s) => s.wallet.id === w.id
                      );
                      const balText = ws
                        ? w.currency === 'VES'
                          ? formatearMonto(ws.saldoActualVes, 'VES', locale)
                          : formatearMonto(ws.saldoActualUsd, 'USD', locale)
                        : '';
                      return (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.currency === 'VES' ? 'Bs' : 'USD'})
                          {balText ? ` — ${balText}` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* 2. Tarjeta de Tasa, Comisión y Monto Neto a Acreditar */}
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Tasa BCV (Bs/$)
                      </label>
                      {activeRate && activeRate > 0 && (
                        <button
                          type="button"
                          onClick={() => setRateInput(String(activeRate))}
                          className="text-[10px] font-bold text-[var(--pink-primary)] hover:underline"
                        >
                          BCV ({formatearTasa(activeRate, locale)})
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={rateInput}
                      onChange={(e) => setRateInput(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-tabular font-bold text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                        % Comisión retiro
                      </label>
                      <div className="flex items-center gap-1">
                        {['0', '0.5', '1'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setBankFeePctInput(preset);
                              setNetManualInput('');
                            }}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                              bankFeePctInput === preset && !hasManualNet
                                ? 'bg-[var(--pink-primary)] text-white'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                            }`}
                          >
                            {preset}%
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={bankFeePctInput}
                      onChange={(e) => {
                        setBankFeePctInput(e.target.value);
                        setNetManualInput('');
                      }}
                      placeholder="Ej: 0.5"
                      className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-tabular font-bold text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Monto exacto (opc.)
                      </label>
                      {hasManualNet && (
                        <button
                          type="button"
                          onClick={() => setNetManualInput('')}
                          className="text-[10px] font-bold text-[var(--pink-primary)] hover:underline"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={netManualInput}
                      onChange={(e) => setNetManualInput(e.target.value)}
                      placeholder={`Auto: ${autoNetNominal.toFixed(2)}`}
                      className="w-full rounded-xl border border-[var(--border-input)] bg-[var(--surface)] px-3 py-2 text-xs font-mono-tabular font-bold text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                {/* Resumen neto en vivo */}
                <div className="rounded-xl bg-[var(--income-bg)] border border-emerald-500/30 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-[var(--income-color)] block">
                      Monto Neto a sumar en {selectedWallet?.name || 'tu cuenta'}:
                    </span>
                    {feeAmountNominal > 0 && (
                      <span className="text-[10px] text-[var(--text-secondary)] font-mono-tabular">
                        Bruto: {formatearMonto(grossNominal, effectiveCurrency, locale)} − Com. ({effectiveFeePct}%): {formatearMonto(feeAmountNominal, effectiveCurrency, locale)}
                      </span>
                    )}
                  </div>
                  <div className="text-lg font-bold font-mono-tabular text-[var(--income-color)]">
                    + {formatearMonto(nominalToCredit, effectiveCurrency, locale)}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-input)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors shadow-sm"
            >
              {destinationMode === 'third_party_direct'
                ? 'Guardar como Pasado a Tercero'
                : destinationMode === 'none'
                  ? 'Guardar sin abonar'
                  : `Abonar ${formatearMonto(nominalToCredit, effectiveCurrency, locale)}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};


