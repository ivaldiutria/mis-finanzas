import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Handshake,
  Landmark,
  Minus,
  Plus,
  Scale,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  CurrencyCode,
  Transaction,
  TransactionType,
  WalletAccount,
  WalletKind,
  WalletTransfer,
} from '../types/finance';
import { INITIAL_CATEGORIES, INITIAL_WALLETS } from '../data/defaultData';
import {
  calcularProximaFechaDiaMensual,
  calcularResumenFinanciero,
  compararTransaccionesRecientesPrimero,
  esBilleteraEfectivo,
  esTransaccionCompletada,
  obtenerFechaLocalIso,
  obtenerIdCategoriaConciliacion,
  ResumenBilleteraItem,
} from '../utils/calculations';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { usePrivacyMode } from '../contexts/PrivacyContext';
import {
  exportWalletStatementExcel,
  exportWalletStatementPdf,
} from '../utils/walletStatementExport';
import { UsdToVesHelper } from './UsdToVesHelper';
import { WalletTransferSection } from './WalletTransferSection';
import { PayCreditCardModal } from './PayCreditCardModal';

export interface WalletsModuleViewProps {
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  resumenBilleteras: ResumenBilleteraItem[];
  resumenMes: ReturnType<typeof calcularResumenFinanciero>;
  selectedMonth: string;
  effectiveConversionRate: number | null;
  locale: 'es-VE' | 'en-US';
  showToast: (t: string, k?: 'success' | 'error' | 'info') => void;
  onNewTransaction: (walletId?: string, type?: TransactionType) => void;
  onOpenThirdPartyReload: (wallet: WalletAccount) => void;
  onOpenBonusCard: (
    wallet: WalletAccount,
    tab?: 'load_bonus' | 'transfer_to_bank'
  ) => void;
  onNavigateSection?: (section: 'wallets' | 'p2p') => void;
}

export const WalletsModuleView: React.FC<WalletsModuleViewProps> = ({
  appData,
  setAppData,
  resumenBilleteras,
  resumenMes,
  selectedMonth,
  effectiveConversionRate,
  locale,
  showToast,
  onNewTransaction,
  onOpenThirdPartyReload,
  onOpenBonusCard,
  onNavigateSection,
}) => {
  const { displayMonto } = usePrivacyMode();
  const [editingWallet, setEditingWallet] = useState<WalletAccount | null>(null);
  const [name, setName] = useState('');
  const [banco, setBanco] = useState('');
  const [walletType, setWalletType] = useState<WalletKind>('digital_usd');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [initialBalanceStr, setInitialBalanceStr] = useState('0');
  const [comisionPagoMovilStr, setComisionPagoMovilStr] = useState('0.3');
  const [comisionTransferenciaTipo, setComisionTransferenciaTipo] = useState<
    'fixed_ves' | 'percent'
  >('fixed_ves');
  const [comisionTransferenciaStr, setComisionTransferenciaStr] = useState('54');
  const [color, setColor] = useState('#7C6A96');
  const [notes, setNotes] = useState('');
  const [isThirdPartyExpenseAccount, setIsThirdPartyExpenseAccount] =
    useState<boolean>(false);
  const [isPassThroughAccount, setIsPassThroughAccount] =
    useState<boolean>(false);
  const [hidePassThroughHistory, setHidePassThroughHistory] =
    useState<boolean>(false);
  const [beneficiaryName, setBeneficiaryName] = useState<string>('');
  const [isBonusCard, setIsBonusCard] = useState<boolean>(false);
  const [isCash, setIsCash] = useState<boolean>(false);
  const [isCreditCard, setIsCreditCard] = useState<boolean>(false);
  const [creditLimitStr, setCreditLimitStr] = useState<string>('200000');
  const [creditCardLabel, setCreditCardLabel] = useState<string>('');
  const [statementCutoffDayStr, setStatementCutoffDayStr] = useState<string>('');
  const [paymentDueDayStr, setPaymentDueDayStr] = useState<string>('');
  const [linkedBankWalletId, setLinkedBankWalletId] = useState<string>('');
  const [payCreditCardTargetId, setPayCreditCardTargetId] = useState<string | null>(null);

  const [activeViewTab, setActiveViewTab] = useState<
    'single' | 'transfer' | 'reorder' | 'form'
  >('single');
  const [showInactiveWallets, setShowInactiveWallets] =
    useState<boolean>(false);
  const [railCurrencyFilter, setRailCurrencyFilter] = useState<
    'all' | 'USD' | 'VES'
  >('all');
  const [dragOverWalletId, setDragOverWalletId] = useState<string | null>(null);

  const [transferPreselectedSourceId, setTransferPreselectedSourceId] = useState<
    string | undefined
  >(undefined);
  const [transferPreselectedDestId, setTransferPreselectedDestId] = useState<
    string | undefined
  >(undefined);

  const moveWalletToPosition = (
    walletId: string,
    targetIndex: number,
    notify: boolean = false
  ) => {
    setAppData((prev) => {
      const list = [...(prev.wallets || INITIAL_WALLETS)].sort((a, b) => {
        const oa =
          typeof a.sortOrder === 'number'
            ? a.sortOrder
            : Number.MAX_SAFE_INTEGER;
        const ob =
          typeof b.sortOrder === 'number'
            ? b.sortOrder
            : Number.MAX_SAFE_INTEGER;
        return oa - ob;
      });
      const fromIdx = list.findIndex((w) => w.id === walletId);
      const boundedTarget = Math.max(
        0,
        Math.min(list.length - 1, targetIndex)
      );
      if (fromIdx < 0 || fromIdx === boundedTarget) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(boundedTarget, 0, moved);
      const normalized = list.map((w, idx) => ({
        ...w,
        sortOrder: idx,
      }));
      if (notify) {
        showToast(
          `"${moved.name}" colocada en la posición ${boundedTarget + 1}º.`,
          'info'
        );
      }
      return {
        ...prev,
        wallets: normalized,
      };
    });
  };

  const moveWalletBeforeOrAfterTarget = (
    draggedId: string,
    targetId: string
  ) => {
    if (!draggedId || !targetId || draggedId === targetId) return;
    setAppData((prev) => {
      const list = [...(prev.wallets || INITIAL_WALLETS)].sort((a, b) => {
        const oa =
          typeof a.sortOrder === 'number'
            ? a.sortOrder
            : Number.MAX_SAFE_INTEGER;
        const ob =
          typeof b.sortOrder === 'number'
            ? b.sortOrder
            : Number.MAX_SAFE_INTEGER;
        return oa - ob;
      });
      const fromIdx = list.findIndex((w) => w.id === draggedId);
      const toIdx = list.findIndex((w) => w.id === targetId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      const normalized = list.map((w, idx) => ({
        ...w,
        sortOrder: idx,
      }));
      showToast(
        `"${moved.name}" movida a la posición ${toIdx + 1}º.`,
        'info'
      );
      return {
        ...prev,
        wallets: normalized,
      };
    });
  };

  const selectableWallets = useMemo(() => {
    const filtered = showInactiveWallets
      ? resumenBilleteras
      : resumenBilleteras.filter((wb) => wb.wallet.active);
    return filtered.length > 0 ? filtered : resumenBilleteras;
  }, [resumenBilleteras, showInactiveWallets]);

  const railWallets = useMemo(() => {
    if (railCurrencyFilter === 'all') return selectableWallets;
    if (railCurrencyFilter === 'VES') {
      return selectableWallets.filter((wb) => wb.wallet.currency === 'VES');
    }
    return selectableWallets.filter((wb) => wb.wallet.currency !== 'VES');
  }, [selectableWallets, railCurrencyFilter]);

  // Agrupación por Identidad Bancaria: vincula cada Tarjeta de Crédito debajo de su cuenta débito del mismo banco
  const bankIdentityMapping = useMemo(() => {
    const normBank = (s?: string) => (s || '').trim().toLowerCase();
    const debitCandidates = selectableWallets.filter(
      (wb) =>
        !wb.isCreditCard &&
        !wb.wallet.isThirdPartyExpenseAccount &&
        !wb.wallet.isPassThroughAccount &&
        !esBilleteraEfectivo(wb.wallet)
    );
    const debitById = new Map(debitCandidates.map((wb) => [wb.wallet.id, wb]));

    const parentOfCard = new Map<string, string>();
    const cardsByParent = new Map<string, ResumenBilleteraItem[]>();

    for (const wb of selectableWallets) {
      if (!wb.isCreditCard) continue;
      let parentId: string | null = null;
      if (wb.wallet.linkedBankWalletId && debitById.has(wb.wallet.linkedBankWalletId)) {
        parentId = wb.wallet.linkedBankWalletId;
      } else if (wb.wallet.banco) {
        const cardBank = normBank(wb.wallet.banco);
        const match = debitCandidates.find(
          (d) =>
            normBank(d.wallet.banco) === cardBank ||
            normBank(d.wallet.name).includes(cardBank)
        );
        if (match) parentId = match.wallet.id;
      }
      if (parentId) {
        parentOfCard.set(wb.wallet.id, parentId);
        const arr = cardsByParent.get(parentId) || [];
        arr.push(wb);
        cardsByParent.set(parentId, arr);
      }
    }

    return { parentOfCard, cardsByParent };
  }, [selectableWallets]);

  // Resumen consolidado de tarjetas de crédito activas (separado de dinero disponible propio)
  const creditCardsOverview = useMemo(() => {
    const activeCards = resumenBilleteras.filter(
      (wb) => wb.isCreditCard && wb.wallet.active
    );
    return {
      count: activeCards.length,
      limitVes: activeCards.reduce((a, b) => a + b.creditLimitVes, 0),
      limitUsd: activeCards.reduce((a, b) => a + b.creditLimitUsd, 0),
      usedVes: activeCards.reduce((a, b) => a + b.creditUsedVes, 0),
      usedUsd: activeCards.reduce((a, b) => a + b.creditUsedUsd, 0),
      availVes: activeCards.reduce((a, b) => a + Math.max(0, b.creditAvailableVes), 0),
      availUsd: activeCards.reduce((a, b) => a + Math.max(0, b.creditAvailableUsd), 0),
    };
  }, [resumenBilleteras]);

  // Cuentas débito elegibles para vincular una tarjeta de crédito bajo la misma identidad bancaria
  const linkableDebitWallets = useMemo(
    () =>
      (appData.wallets || INITIAL_WALLETS).filter(
        (w) =>
          w.active &&
          w.id !== editingWallet?.id &&
          !w.isCreditCard &&
          w.type !== 'credit_card' &&
          !w.isThirdPartyExpenseAccount &&
          !w.isPassThroughAccount &&
          !esBilleteraEfectivo(w)
      ),
    [appData.wallets, editingWallet]
  );

  const [selectedWalletInspect, setSelectedWalletInspect] = useState<string>(
    () =>
      resumenBilleteras.find((w) => w.wallet.active)?.wallet.id ||
      resumenBilleteras[0]?.wallet.id ||
      ''
  );

  const selectedWalletEntry = useMemo(() => {
    return (
      selectableWallets.find((wb) => wb.wallet.id === selectedWalletInspect) ||
      selectableWallets[0] ||
      null
    );
  }, [selectableWallets, selectedWalletInspect]);

  const effectiveSelectedWalletId = selectedWalletEntry?.wallet.id || '';

  const payCreditCardEntry = useMemo(
    () =>
      payCreditCardTargetId
        ? resumenBilleteras.find((wb) => wb.wallet.id === payCreditCardTargetId) ||
          null
        : null,
    [payCreditCardTargetId, resumenBilleteras]
  );

  const handleConfirmCreditCardPayment = (
    transfer: WalletTransfer,
    interestFeeTxn?: Transaction
  ) => {
    setAppData((prev) => ({
      ...prev,
      walletTransfers: [transfer, ...(prev.walletTransfers || [])],
      transactions: interestFeeTxn
        ? [interestFeeTxn, ...(prev.transactions || [])]
        : prev.transactions || [],
    }));
    const cardName =
      (appData.wallets || []).find((w) => w.id === transfer.destinationWalletId)
        ?.name || 'Tarjeta de crédito';
    showToast(
      interestFeeTxn
        ? `Pago de ${formatearMonto(transfer.amountIn, transfer.destinationCurrency, locale)} aplicado a "${cardName}" (+ interés registrado).`
        : `Pago de ${formatearMonto(transfer.amountIn, transfer.destinationCurrency, locale)} aplicado a "${cardName}". Cupo liberado.`,
      'success'
    );
  };

  const activeRate =
    effectiveConversionRate ||
    appData.settings.lastOfficialRate ||
    appData.settings.defaultExchangeRate ||
    450;

  const parsedInitialNumber = useMemo(() => {
    const n = Number(initialBalanceStr.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }, [initialBalanceStr]);

  const resetForm = () => {
    setEditingWallet(null);
    setName('');
    setBanco('');
    setWalletType('digital_usd');
    setCurrency('USD');
    setInitialBalanceStr('0');
    setComisionPagoMovilStr('0.3');
    setComisionTransferenciaTipo('fixed_ves');
    setComisionTransferenciaStr('54');
    setColor('#7C6A96');
    setNotes('');
    setIsThirdPartyExpenseAccount(false);
    setIsPassThroughAccount(false);
    setHidePassThroughHistory(false);
    setBeneficiaryName('');
    setIsBonusCard(false);
    setIsCash(false);
    setIsCreditCard(false);
    setCreditLimitStr('200000');
    setCreditCardLabel('');
    setStatementCutoffDayStr('');
    setPaymentDueDayStr('');
    setLinkedBankWalletId('');
  };

  const handleStartCreateCreditCardForBank = (debitWallet: WalletAccount) => {
    resetForm();
    const bankLabel = (debitWallet.banco || debitWallet.name).trim();
    const isVesDebit = debitWallet.currency === 'VES';
    setBanco(bankLabel);
    setName(`${bankLabel} · Visa Dorada`);
    setWalletType('credit_card');
    setCurrency(debitWallet.currency);
    setInitialBalanceStr('0');
    setComisionPagoMovilStr('0');
    setComisionTransferenciaStr('0');
    setColor('#C89B3C');
    setIsCreditCard(true);
    setCreditCardLabel('Visa Dorada');
    setCreditLimitStr(isVesDebit ? '200000' : '200');
    setStatementCutoffDayStr('15');
    setPaymentDueDayStr('25');
    setLinkedBankWalletId(debitWallet.id);
    setActiveViewTab('form');
  };

  const handleStartEditWallet = (wb: ResumenBilleteraItem) => {
    const wBonus =
      Boolean(wb.wallet.isBonusCard) ||
      (wb.wallet.banco || '').toLowerCase().includes('todoticket') ||
      wb.wallet.name.toLowerCase().includes('todoticket');
    const wCash = esBilleteraEfectivo(wb.wallet);
    const wCredit =
      Boolean(wb.wallet.isCreditCard) || wb.wallet.type === 'credit_card';
    const nextTrTipo =
      wb.wallet.comisionTransferenciaTipo || (wBonus ? 'percent' : 'fixed_ves');
    setEditingWallet(wb.wallet);
    setName(wb.wallet.name);
    setBanco(wb.wallet.banco || '');
    setWalletType(wCredit ? 'credit_card' : wb.wallet.type);
    setCurrency(wb.wallet.currency);
    setInitialBalanceStr(
      String(
        wb.wallet.currency === 'VES'
          ? Number(wb.initialBalanceNominal.toFixed(2))
          : Number(wb.wallet.initialBalanceUsd.toFixed(2))
      )
    );
    setComisionPagoMovilStr(
      wb.wallet.comisionPagoMovil != null
        ? String(wb.wallet.comisionPagoMovil)
        : wb.wallet.currency === 'VES' && !wCredit
          ? '0.3'
          : '0'
    );
    setComisionTransferenciaTipo(nextTrTipo);
    setComisionTransferenciaStr(
      wb.wallet.comisionTransferencia != null
        ? String(
            nextTrTipo === 'fixed_ves' &&
              wb.wallet.comisionTransferencia < 1 &&
              wb.wallet.comisionTransferencia > 0
              ? 54
              : wb.wallet.comisionTransferencia
          )
        : nextTrTipo === 'percent'
          ? '1.5'
          : wb.wallet.currency === 'VES' && !wCredit
            ? '54'
            : '0'
    );
    setColor(wb.wallet.color);
    setNotes(wb.wallet.notes || '');
    setIsThirdPartyExpenseAccount(
      !wCredit && Boolean(wb.wallet.isThirdPartyExpenseAccount)
    );
    setIsPassThroughAccount(
      !wCredit && Boolean(wb.wallet.isPassThroughAccount)
    );
    setHidePassThroughHistory(
      !wCredit && Boolean(wb.wallet.hidePassThroughHistory)
    );
    setBeneficiaryName(wb.wallet.beneficiaryName || '');
    setIsBonusCard(!wCredit && wBonus);
    setIsCash(!wCredit && wCash);
    setIsCreditCard(wCredit);
    const existingLimit =
      wb.wallet.currency === 'VES'
        ? wb.wallet.creditLimitVes ?? wb.creditLimitNominal ?? 0
        : wb.wallet.creditLimitUsd ?? wb.creditLimitNominal ?? 0;
    setCreditLimitStr(existingLimit > 0 ? String(Number(existingLimit.toFixed(2))) : '200000');
    setCreditCardLabel(wb.wallet.creditCardLabel || '');
    setStatementCutoffDayStr(
      wb.wallet.statementCutoffDay ? String(wb.wallet.statementCutoffDay) : ''
    );
    setPaymentDueDayStr(
      wb.wallet.paymentDueDay ? String(wb.wallet.paymentDueDay) : ''
    );
    setLinkedBankWalletId(wb.wallet.linkedBankWalletId || '');
    setActiveViewTab('form');
  };

  const handleSaveWallet = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Escribe el nombre de la billetera o cuenta.', 'error');
      return;
    }

    const isCard = Boolean(isCreditCard || walletType === 'credit_card');
    const isVes = currency === 'VES';

    const parsedLimit = Math.max(
      0,
      Number(creditLimitStr.replace(',', '.')) || 0
    );
    if (isCard && parsedLimit <= 0) {
      showToast(
        'Ingresa un límite de crédito mayor que cero para la tarjeta.',
        'error'
      );
      return;
    }

    const parsedInitial = Number(initialBalanceStr.replace(',', '.')) || 0;
    const parsedComisionPagoMovil =
      isCash || isCard
        ? 0
        : Math.max(0, Number(comisionPagoMovilStr.replace(',', '.')) || 0);
    const parsedComisionTransferencia =
      isCash || isCard
        ? 0
        : Math.max(0, Number(comisionTransferenciaStr.replace(',', '.')) || 0);

    const effectiveType: WalletKind = isCard
      ? 'credit_card'
      : isCash
        ? isVes
          ? 'cash_ves'
          : 'cash_usd'
        : walletType === 'cash_ves' || walletType === 'cash_usd'
          ? isVes
            ? 'bank_ves'
            : 'digital_usd'
          : walletType;

    const initialBalanceVes = isVes
      ? Number(parsedInitial.toFixed(2))
      : Number((parsedInitial * activeRate).toFixed(2));
    const initialBalanceUsd = isVes
      ? activeRate > 0
        ? Number((parsedInitial / activeRate).toFixed(6))
        : 0
      : Number(parsedInitial.toFixed(6));

    const parsedCutoff = Number.parseInt(statementCutoffDayStr, 10);
    const statementCutoffDay =
      isCard && Number.isFinite(parsedCutoff) && parsedCutoff >= 1 && parsedCutoff <= 31
        ? parsedCutoff
        : undefined;

    const parsedDue = Number.parseInt(paymentDueDayStr, 10);
    const paymentDueDay =
      isCard && Number.isFinite(parsedDue) && parsedDue >= 1 && parsedDue <= 31
        ? parsedDue
        : undefined;

    const creditLimitVes = isCard
      ? isVes
        ? Number(parsedLimit.toFixed(2))
        : Number((parsedLimit * activeRate).toFixed(2))
      : undefined;
    const creditLimitUsd = isCard
      ? isVes
        ? activeRate > 0
          ? Number((parsedLimit / activeRate).toFixed(2))
          : 0
        : Number(parsedLimit.toFixed(2))
      : undefined;

    const newWallet: WalletAccount = {
      id: editingWallet
        ? editingWallet.id
        : `wallet_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      banco: isCash && !isCard ? undefined : banco.trim() || undefined,
      type: effectiveType,
      currency,
      initialBalanceUsd,
      initialBalanceVes,
      comisionPagoMovil: parsedComisionPagoMovil,
      comisionTransferenciaTipo,
      comisionTransferencia: parsedComisionTransferencia,
      color,
      active: editingWallet ? editingWallet.active : true,
      notes: notes.trim() || undefined,
      isThirdPartyExpenseAccount: Boolean(
        !isCard && isThirdPartyExpenseAccount && !isPassThroughAccount
      ),
      isPassThroughAccount: Boolean(!isCard && isPassThroughAccount),
      hidePassThroughHistory: Boolean(
        !isCard && isPassThroughAccount && hidePassThroughHistory
      ),
      beneficiaryName:
        !isCard &&
        (isThirdPartyExpenseAccount || isPassThroughAccount) &&
        beneficiaryName.trim()
          ? beneficiaryName.trim()
          : undefined,
      isBonusCard: Boolean(!isCard && isBonusCard && !isCash),
      isCash: Boolean(!isCard && isCash),
      isCreditCard: isCard ? true : undefined,
      creditLimitVes,
      creditLimitUsd,
      creditCardLabel:
        isCard && creditCardLabel.trim() ? creditCardLabel.trim() : undefined,
      statementCutoffDay,
      paymentDueDay,
      linkedBankWalletId:
        isCard && linkedBankWalletId ? linkedBankWalletId : undefined,
      sortOrder: editingWallet?.sortOrder,
    };

    setAppData((prev) => {
      const currentWallets = prev.wallets || INITIAL_WALLETS;
      const exists = currentWallets.some((w) => w.id === newWallet.id);
      const nextList = exists
        ? currentWallets.map((w) =>
            w.id === newWallet.id
              ? { ...newWallet, sortOrder: w.sortOrder }
              : w
          )
        : [
            ...currentWallets,
            { ...newWallet, sortOrder: currentWallets.length },
          ];
      return {
        ...prev,
        wallets: nextList,
      };
    });

    showToast(
      editingWallet
        ? isCard
          ? `Tarjeta "${newWallet.name}" actualizada.`
          : `Billetera "${newWallet.name}" actualizada.`
        : isCard
          ? `Tarjeta de crédito "${newWallet.name}" creada con límite de ${formatearMonto(parsedLimit, isVes ? 'VES' : 'USD', locale)}.`
          : `Billetera "${newWallet.name}" creada con saldo inicial en ${isVes ? 'Bolívares (Bs)' : currency}.`,
      'success'
    );
    setSelectedWalletInspect(newWallet.id);
    resetForm();
    setActiveViewTab('single');
  };

  const kindLabels: Record<WalletKind, string> = {
    digital_usd: 'Billetera Digital USD',
    bank_ves: 'Banco Nacional (Bs)',
    bank_usd: 'Cuenta Bancaria USD',
    cash_usd: 'Efectivo USD',
    cash_ves: 'Efectivo Bolívares',
    credit_card: 'Tarjeta de Crédito',
    other: 'Otra cuenta',
  };

  const [walletStatementScope, setWalletStatementScope] = useState<
    'all' | 'month'
  >('all');
  const [walletStatementTypeFilter, setWalletStatementTypeFilter] = useState<
    'all' | 'DEBITO' | 'CREDITO'
  >('all');
  const [walletStatementSearch, setWalletStatementSearch] =
    useState<string>('');
  const [showStatementEquiv, setShowStatementEquiv] = useState<boolean>(false);
  const [confirmClearPassThroughId, setConfirmClearPassThroughId] = useState<
    string | null
  >(null);
  const [editingStatementRow, setEditingStatementRow] = useState<{
    rowId: string;
    rawId: string;
    sourceKind: 'txn' | 'tr' | 'sav' | 'rom';
    descriptionInput: string;
    amountInput: string;
    currencyInput: CurrencyCode;
    dateInput: string;
    timeInput: string;
    initialTimeInput: string;
    initialDateInput: string;
    exchangeRateInput: string;
  } | null>(null);

  // Estado para "Cuadre rápido de saldo real" (Categoría: Ajuste / Conciliación)
  const [reconcileTargetId, setReconcileTargetId] = useState<string | null>(null);
  const [reconcileRealStr, setReconcileRealStr] = useState<string>('');
  const [reconcileDate, setReconcileDate] = useState<string>(() =>
    obtenerFechaLocalIso()
  );
  const [reconcileTime, setReconcileTime] = useState<string>(() => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  });
  const [reconcileRateStr, setReconcileRateStr] = useState<string>('');
  const [reconcileNotes, setReconcileNotes] = useState<string>('');

  const reconcileTargetEntry = useMemo(
    () =>
      reconcileTargetId
        ? resumenBilleteras.find((wb) => wb.wallet.id === reconcileTargetId) || null
        : null,
    [reconcileTargetId, resumenBilleteras]
  );

  const openReconcileModal = (wb: ResumenBilleteraItem) => {
    const isVesW = wb.wallet.currency === 'VES';
    const currentPrimary = isVesW ? wb.saldoActualVes : wb.saldoActualUsd;
    const now = new Date();
    setReconcileTargetId(wb.wallet.id);
    setReconcileRealStr(String(Number(currentPrimary.toFixed(2))));
    setReconcileDate(obtenerFechaLocalIso(now));
    setReconcileTime(
      `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    );
    setReconcileRateStr(String(Number((activeRate || 450).toFixed(2))));
    setReconcileNotes('');
  };

  const handleConfirmReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconcileTargetEntry) return;

    const wb = reconcileTargetEntry;
    const isVesW = wb.wallet.currency === 'VES';
    const appCurrentPrimary = isVesW ? wb.saldoActualVes : wb.saldoActualUsd;

    const parsedReal = Number(reconcileRealStr.replace(',', '.'));
    if (!Number.isFinite(parsedReal)) {
      showToast('Ingresa un saldo real válido para cuadrar la cuenta.', 'error');
      return;
    }

    const diff = Number((parsedReal - appCurrentPrimary).toFixed(2));
    if (Math.abs(diff) < 0.01) {
      showToast('El saldo ya cuadra exactamente (diferencia 0,00).', 'info');
      setReconcileTargetId(null);
      return;
    }

    const rateVal = Number(reconcileRateStr.replace(',', '.'));
    const effectiveRate =
      Number.isFinite(rateVal) && rateVal > 0 ? rateVal : activeRate > 0 ? activeRate : 450;

    const absAmt = Number(Math.abs(diff).toFixed(2));
    const txnType: TransactionType = diff > 0 ? 'income' : 'expense';

    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(reconcileDate)
      ? reconcileDate
      : obtenerFechaLocalIso();
    const cleanTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(reconcileTime)
      ? reconcileTime
      : '12:00';
    const [yyyy, mm, dd] = cleanDate.split('-').map(Number);
    const [hh, min] = cleanTime.split(':').map(Number);
    const tsIso = new Date(
      yyyy || 2026,
      (mm || 1) - 1,
      dd || 1,
      Number.isFinite(hh) ? hh : 12,
      Number.isFinite(min) ? min : 0,
      0,
      0
    ).toISOString();

    const amountUsd = isVesW
      ? Number((absAmt / effectiveRate).toFixed(6))
      : Number(absAmt.toFixed(6));

    const currentCurrencyLabel = isVesW ? 'VES' : 'USD';
    const formattedApp = formatearMonto(appCurrentPrimary, currentCurrencyLabel, locale);
    const formattedReal = formatearMonto(parsedReal, currentCurrencyLabel, locale);
    const formattedDiff = formatearMonto(absAmt, currentCurrencyLabel, locale);

    setAppData((prev) => {
      const existingCats = prev.categories || INITIAL_CATEGORIES;
      const categoryId = obtenerIdCategoriaConciliacion(existingCats, txnType);
      const hasCategory = existingCats.some((c) => c.id === categoryId);
      const nextCategories = hasCategory
        ? existingCats
        : [
            ...existingCats,
            ...INITIAL_CATEGORIES.filter(
              (dc) =>
                (dc.id === 'cat_inc_reconciliation' ||
                  dc.id === 'cat_exp_reconciliation') &&
                !existingCats.some((ec) => ec.id === dc.id)
            ),
          ];

      const newTxn: Transaction = {
        id: `txn_rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: cleanDate,
        type: txnType,
        status: 'completed',
        walletId: wb.wallet.id,
        description: `Ajuste / Conciliación (${wb.wallet.name})`,
        categoryId,
        amount: absAmt,
        currency: wb.wallet.currency,
        exchangeRate: isVesW ? effectiveRate : null,
        amountUsd,
        exchangeRateSource: isVesW
          ? effectiveRate === appData.settings.lastOfficialRate
            ? 'bcv'
            : 'manual'
          : 'none',
        paymentMethod: 'Conciliación',
        expenseType: txnType === 'expense' ? 'variable' : undefined,
        isRecurring: false,
        notes: reconcileNotes.trim()
          ? `${reconcileNotes.trim()} (Saldo app: ${formattedApp} → Saldo real: ${formattedReal})`
          : `Cuadre de saldo real: ${formattedApp} → ${formattedReal}`,
        createdAt: tsIso,
        processedAt: tsIso,
      };

      return {
        ...prev,
        categories: nextCategories,
        transactions: [newTxn, ...(prev.transactions || [])],
      };
    });

    setReconcileTargetId(null);
    showToast(
      `Saldo de "${wb.wallet.name}" cuadrado a ${formattedReal} (${txnType === 'income' ? '+' : '-'}${formattedDiff} en Ajuste / Conciliación).`,
      'success'
    );
  };

  const walletTransactions = useMemo(() => {
    if (!effectiveSelectedWalletId) return [];
    return appData.transactions
      .filter(
        (t) =>
          !t.alreadyPaidExternally &&
          (t.walletId === effectiveSelectedWalletId ||
            t.thirdPartyTargetWalletId === effectiveSelectedWalletId)
      )
      .sort((a, b) => compararTransaccionesRecientesPrimero(a, b));
  }, [appData.transactions, effectiveSelectedWalletId]);

  const handleStartEditStatementRow = (row: {
    id: string;
    rawId: string;
    sourceKind: 'txn' | 'tr' | 'sav' | 'rom';
    date: string;
    formattedDateTime: string;
    description: string;
    amountNominal: number;
  }) => {
    const isVesWallet = selectedWalletEntry?.wallet.currency === 'VES';
    const timeMatch = /(\d{2}:\d{2})$/.exec(row.formattedDateTime || '');
    const extractedTime = timeMatch ? timeMatch[1] : '12:00';

    if (row.sourceKind === 'txn') {
      const found = (appData.transactions || []).find((t) => t.id === row.rawId);
      if (found) {
        const cur: CurrencyCode = isVesWallet ? 'VES' : found.currency || 'USD';
        const nominalToEdit =
          cur === 'VES'
            ? found.currency === 'VES' && Number.isFinite(found.amount)
              ? found.amount
              : Number(
                  (
                    (Number(found.amountUsd) || 0) *
                    (found.exchangeRate && found.exchangeRate > 0
                      ? found.exchangeRate
                      : activeRate)
                  ).toFixed(2)
                )
            : Number((Number(found.amountUsd) || found.amount || 0).toFixed(2));
        const initDate = found.date || row.date;
        setEditingStatementRow({
          rowId: row.id,
          rawId: row.rawId,
          sourceKind: 'txn',
          descriptionInput: found.description || row.description,
          amountInput: String(nominalToEdit),
          currencyInput: cur,
          dateInput: initDate,
          timeInput: extractedTime,
          initialTimeInput: extractedTime,
          initialDateInput: initDate,
          exchangeRateInput: String(
            found.exchangeRate && found.exchangeRate > 0
              ? found.exchangeRate
              : activeRate || 450
          ),
        });
        return;
      }
    }
    setEditingStatementRow({
      rowId: row.id,
      rawId: row.rawId,
      sourceKind: row.sourceKind,
      descriptionInput: row.description,
      amountInput: String(row.amountNominal),
      currencyInput: isVesWallet ? 'VES' : 'USD',
      dateInput: row.date,
      timeInput: extractedTime,
      initialTimeInput: extractedTime,
      initialDateInput: row.date,
      exchangeRateInput: String(activeRate || 450),
    });
  };

  const handleSaveEditedStatementRow = () => {
    if (!editingStatementRow) return;
    const parsedAmt = Number(editingStatementRow.amountInput);
    if (!Number.isFinite(parsedAmt) || parsedAmt < 0) {
      showToast('Ingresa un monto válido (mayor o igual a 0).', 'error');
      return;
    }
    const cleanAmt = Number(parsedAmt.toFixed(2));
    const cur = editingStatementRow.currencyInput;
    const parsedRateInput = Number(
      String(editingStatementRow.exchangeRateInput || '').replace(',', '.')
    );
    const hasCustomRateInput =
      Number.isFinite(parsedRateInput) && parsedRateInput > 0;
    const rateVal = hasCustomRateInput
      ? Number(parsedRateInput.toFixed(2))
      : activeRate > 0
        ? Number(activeRate.toFixed(2))
        : 450;
    const computedUsd =
      cur === 'USD'
        ? cleanAmt
        : rateVal > 0
          ? Number((cleanAmt / rateVal).toFixed(6))
          : 0;
    const cleanDesc = editingStatementRow.descriptionInput.trim();
    const cleanDate = editingStatementRow.dateInput || editingStatementRow.initialDateInput;
    const cleanTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(editingStatementRow.timeInput)
      ? editingStatementRow.timeInput
      : editingStatementRow.initialTimeInput || '12:00';
    const dateOrTimeChanged =
      cleanDate !== editingStatementRow.initialDateInput ||
      cleanTime !== editingStatementRow.initialTimeInput;

    const buildRowTimestampIso = (dateIso: string, timeHHMM: string): string => {
      const [yyyy, mm, dd] = dateIso.split('-').map(Number);
      const [hh, min] = timeHHMM.split(':').map(Number);
      return new Date(
        yyyy || 2026,
        (mm || 1) - 1,
        dd || 1,
        Number.isFinite(hh) ? hh : 12,
        Number.isFinite(min) ? min : 0,
        0,
        0
      ).toISOString();
    };

    const editedTimestampIso = buildRowTimestampIso(cleanDate, cleanTime);

    if (editingStatementRow.sourceKind === 'txn') {
      setAppData((prev) => {
        const nextTransactions = (prev.transactions || []).map((t) => {
          if (t.id === editingStatementRow.rawId) {
            const nextProcessedAt = dateOrTimeChanged
              ? editedTimestampIso
              : t.processedAt || editedTimestampIso;
            const nextRate =
              cur === 'VES'
                ? rateVal
                : hasCustomRateInput
                  ? rateVal
                  : t.exchangeRate ?? null;
            const rateChanged =
              nextRate != null &&
              (t.exchangeRate == null || Math.abs(nextRate - t.exchangeRate) > 0.005);
            const nextRateSource =
              nextRate != null
                ? rateChanged
                  ? ('manual' as const)
                  : t.exchangeRateSource === 'bcv' || t.exchangeRateSource === 'manual'
                    ? t.exchangeRateSource
                    : ('manual' as const)
                : ('none' as const);
            return {
              ...t,
              date: cleanDate || t.date,
              description: cleanDesc || t.description,
              amount: cleanAmt,
              currency: cur,
              exchangeRate: nextRate,
              exchangeRateSource: nextRateSource,
              amountUsd: computedUsd,
              createdAt: dateOrTimeChanged
                ? editedTimestampIso
                : t.createdAt || editedTimestampIso,
              processedAt: esTransaccionCompletada(t)
                ? nextProcessedAt
                : t.processedAt,
            };
          }
          if (dateOrTimeChanged && t.parentTransactionId === editingStatementRow.rawId) {
            return {
              ...t,
              date: cleanDate || t.date,
              createdAt: editedTimestampIso,
              processedAt: esTransaccionCompletada(t)
                ? editedTimestampIso
                : t.processedAt,
            };
          }
          return t;
        });

        const nextAppCredits = (prev.appCredits || []).map((cred) => {
          if (cred.depositTransactionId === editingStatementRow.rawId) {
            return {
              ...cred,
              depositCurrency: cur,
              depositAmountNominal: cleanAmt,
              depositGrossAmountNominal: cleanAmt,
              depositExchangeRate: cur === 'VES' ? rateVal : null,
            };
          }
          return cred;
        });

        return {
          ...prev,
          transactions: nextTransactions,
          appCredits: nextAppCredits,
        };
      });
      setEditingStatementRow(null);
      showToast(
        `Movimiento actualizado a ${formatearMonto(cleanAmt, cur, locale)}.`,
        'success'
      );
      return;
    }

    if (editingStatementRow.sourceKind === 'tr') {
      setAppData((prev) => ({
        ...prev,
        walletTransfers: (prev.walletTransfers || []).map((tr) => {
          if (tr.id !== editingStatementRow.rawId) return tr;
          const isSrc = tr.sourceWalletId === selectedWalletEntry?.wallet.id;
          const isDst = tr.destinationWalletId === selectedWalletEntry?.wallet.id;
          return {
            ...tr,
            date: cleanDate || tr.date,
            notes: cleanDesc || tr.notes,
            amountOut: isSrc ? cleanAmt : tr.amountOut,
            amountIn: isDst ? cleanAmt : tr.amountIn,
            createdAt: dateOrTimeChanged ? editedTimestampIso : tr.createdAt,
          };
        }),
      }));
      setEditingStatementRow(null);
      showToast('Transferencia actualizada.', 'success');
      return;
    }

    if (editingStatementRow.sourceKind === 'sav') {
      setAppData((prev) => ({
        ...prev,
        savings: (prev.savings || []).map((sav) =>
          sav.id === editingStatementRow.rawId
            ? {
                ...sav,
                date: cleanDate || sav.date,
                description: cleanDesc || sav.description,
                amountUsd: computedUsd,
                originalCurrency: cur,
                originalAmountVes: cur === 'VES' ? cleanAmt : null,
                exchangeRateUsed: cur === 'VES' ? rateVal : sav.exchangeRateUsed,
              }
            : sav
        ),
      }));
      setEditingStatementRow(null);
      showToast('Movimiento de ahorro actualizado.', 'success');
      return;
    }

    if (editingStatementRow.sourceKind === 'rom') {
      setAppData((prev) => ({
        ...prev,
        romanceFund: prev.romanceFund
          ? {
              ...prev.romanceFund,
              movements: (prev.romanceFund.movements || []).map((mov) =>
                mov.id === editingStatementRow.rawId
                  ? {
                      ...mov,
                      date: cleanDate || mov.date,
                      planName: cleanDesc || mov.planName,
                      amount: cleanAmt,
                      currency: cur,
                      exchangeRate:
                        cur === 'VES'
                          ? rateVal
                          : hasCustomRateInput
                            ? rateVal
                            : mov.exchangeRate ?? null,
                      amountUsd: computedUsd,
                      createdAt: dateOrTimeChanged ? editedTimestampIso : mov.createdAt,
                    }
                  : mov
              ),
            }
          : prev.romanceFund,
      }));
      setEditingStatementRow(null);
      showToast('Movimiento del fondo de citas actualizado.', 'success');
    }
  };

  const handleDeleteStatementRow = (row: {
    id: string;
    rawId: string;
    sourceKind: 'txn' | 'tr' | 'sav' | 'rom';
    description: string;
  }) => {
    if (row.sourceKind === 'txn') {
      setAppData((prev) => {
        const nextTransactions = (prev.transactions || []).filter(
          (t) => t.id !== row.rawId && t.parentTransactionId !== row.rawId
        );
        const nextAppCredits = (prev.appCredits || []).map((cred) => {
          if (cred.depositTransactionId === row.rawId) {
            return {
              ...cred,
              depositTransactionId: null,
              depositAmountNominal: null,
              depositGrossAmountNominal: null,
            };
          }
          return cred;
        });
        return {
          ...prev,
          transactions: nextTransactions,
          appCredits: nextAppCredits,
        };
      });
      if (editingStatementRow?.rowId === row.id) {
        setEditingStatementRow(null);
      }
      showToast('Movimiento eliminado del estado de cuenta.', 'info');
      return;
    }

    if (row.sourceKind === 'tr') {
      setAppData((prev) => ({
        ...prev,
        walletTransfers: (prev.walletTransfers || []).filter(
          (tr) => tr.id !== row.rawId
        ),
      }));
      showToast('Transferencia eliminada de la cuenta.', 'info');
      return;
    }

    if (row.sourceKind === 'sav') {
      setAppData((prev) => ({
        ...prev,
        savings: (prev.savings || []).filter((s) => s.id !== row.rawId),
      }));
      showToast('Movimiento de ahorro eliminado.', 'info');
      return;
    }

    if (row.sourceKind === 'rom') {
      setAppData((prev) => ({
        ...prev,
        romanceFund: prev.romanceFund
          ? {
              ...prev.romanceFund,
              movements: (prev.romanceFund.movements || []).filter(
                (m) => m.id !== row.rawId
              ),
            }
          : prev.romanceFund,
      }));
      showToast('Movimiento eliminado.', 'info');
    }
  };

  const handleClearPassThroughWallet = (
    walletIdToClear: string,
    walletName: string
  ) => {
    setAppData((prev) => {
      const removedTxnIds = new Set(
        (prev.transactions || [])
          .filter(
            (t) =>
              t.walletId === walletIdToClear ||
              t.thirdPartyTargetWalletId === walletIdToClear
          )
          .map((t) => t.id)
      );
      const nextTransactions = (prev.transactions || []).filter(
        (t) =>
          !removedTxnIds.has(t.id) &&
          (!t.parentTransactionId || !removedTxnIds.has(t.parentTransactionId))
      );
      const nextWalletTransfers = (prev.walletTransfers || []).filter(
        (tr) =>
          tr.sourceWalletId !== walletIdToClear &&
          tr.destinationWalletId !== walletIdToClear
      );
      const nextWallets = (prev.wallets || INITIAL_WALLETS).map((w) =>
        w.id === walletIdToClear
          ? { ...w, initialBalanceUsd: 0, initialBalanceVes: 0 }
          : w
      );
      const nextAppCredits = (prev.appCredits || []).map((cred) => {
        if (
          cred.depositWalletId === walletIdToClear ||
          (cred.depositTransactionId && removedTxnIds.has(cred.depositTransactionId))
        ) {
          return {
            ...cred,
            depositTransactionId: null,
            depositAmountNominal: null,
            depositGrossAmountNominal: null,
          };
        }
        return cred;
      });
      return {
        ...prev,
        wallets: nextWallets,
        transactions: nextTransactions,
        walletTransfers: nextWalletTransfers,
        appCredits: nextAppCredits,
      };
    });
    setConfirmClearPassThroughId(null);
    setEditingStatementRow(null);
    showToast(`La cuenta "${walletName}" quedó limpia en 0,00.`, 'success');
  };

  const handleFixDoubleConvertedTxn = (txn: Transaction) => {
    const rateUsed =
      txn.exchangeRate && Number.isFinite(txn.exchangeRate) && txn.exchangeRate > 1
        ? txn.exchangeRate
        : activeRate > 1
          ? activeRate
          : 450;
    const correctedVes =
      txn.currency === 'USD' && txn.amount > 500
        ? Number(txn.amount.toFixed(2))
        : Number(((txn.amount || txn.amountUsd * rateUsed) / rateUsed).toFixed(2));
    const correctedUsd = Number((correctedVes / rateUsed).toFixed(6));

    setAppData((prev) => {
      const nextWallets = (prev.wallets || INITIAL_WALLETS).map((w) =>
        w.id === selectedWalletEntry?.wallet.id && w.isPassThroughAccount
          ? { ...w, currency: 'VES' as CurrencyCode }
          : w
      );
      const nextTransactions = (prev.transactions || []).map((t) =>
        t.id === txn.id
          ? {
              ...t,
              amount: correctedVes,
              currency: 'VES' as CurrencyCode,
              exchangeRate: rateUsed,
              amountUsd: correctedUsd,
            }
          : t
      );
      const nextAppCredits = (prev.appCredits || []).map((cred) => {
        if (cred.depositTransactionId === txn.id) {
          return {
            ...cred,
            depositCurrency: 'VES' as CurrencyCode,
            depositAmountNominal: correctedVes,
            depositGrossAmountNominal: correctedVes,
            depositExchangeRate: rateUsed,
          };
        }
        return cred;
      });
      return {
        ...prev,
        wallets: nextWallets,
        transactions: nextTransactions,
        appCredits: nextAppCredits,
      };
    });
    showToast(
      `Monto corregido a ${formatearMonto(correctedVes, 'VES', locale)} (≈ ${formatearMonto(correctedUsd, 'USD', locale)}).`,
      'success'
    );
  };

  const walletBankStatement = useMemo(() => {
    if (!selectedWalletEntry) {
      return {
        rows: [] as Array<{
          id: string;
          rawId: string;
          sourceKind: 'txn' | 'tr' | 'sav' | 'rom';
          date: string;
          formattedDateTime: string;
          reference: string;
          description: string;
          subtitle?: string;
          dcType: 'DEBITO' | 'CREDITO';
          amountNominal: number;
          signedDelta: number;
          saldoAfter: number;
          secondaryEquiv: number;
          timestampMs: number;
          parentId?: string;
          recordedRate?: number | null;
        }>,
        pendingRows: [] as Transaction[],
      };
    }

    const wb = selectedWalletEntry;
    const wId = wb.wallet.id;
    const isVesWallet = wb.wallet.currency === 'VES';
    const isAccumulatingWallet = Boolean(
      wb.wallet.isThirdPartyExpenseAccount || wb.wallet.isPassThroughAccount
    );

    const formatBankDateTime24h = (
      dateIso: string,
      record: {
        date: string;
        processedAt?: string;
        createdAt?: string;
        id?: string;
        parentTransactionId?: string;
      }
    ): { formatted: string; timestampMs: number } => {
      const parts = (dateIso || '').split('-');
      const yyyy = parts[0] || '2026';
      const mm = parts[1] || '01';
      const dd = parts[2] || '01';
      const ddmmyyyy = `${dd}-${mm}-${yyyy}`;

      let extracted: Date | null = null;
      const isoCand = record.processedAt || record.createdAt;
      if (
        typeof isoCand === 'string' &&
        (isoCand.includes('T') || isoCand.includes(':'))
      ) {
        const parsed = new Date(isoCand);
        if (!Number.isNaN(parsed.getTime())) {
          extracted = parsed;
        }
      }
      if (!extracted) {
        const cands = [record.id, record.parentTransactionId].filter(
          Boolean
        ) as string[];
        for (const c of cands) {
          const m = c.match(/(\d{13})/);
          if (m) {
            const ms = Number(m[1]);
            if (
              Number.isFinite(ms) &&
              ms >= 1577836800000 &&
              ms <= 4102444800000
            ) {
              extracted = new Date(ms);
              break;
            }
          }
        }
      }

      const yNum = Number(yyyy) || 2026;
      const mNum = (Number(mm) || 1) - 1;
      const dNum = Number(dd) || 1;

      if (extracted) {
        const hh = String(extracted.getHours()).padStart(2, '0');
        const min = String(extracted.getMinutes()).padStart(2, '0');
        const combined = new Date(
          yNum,
          mNum,
          dNum,
          extracted.getHours(),
          extracted.getMinutes(),
          extracted.getSeconds(),
          extracted.getMilliseconds()
        );
        return {
          formatted: `${ddmmyyyy} ${hh}:${min}`,
          timestampMs: combined.getTime(),
        };
      }

      const fallback = new Date(yNum, mNum, dNum, 12, 0, 0, 0);
      return {
        formatted: `${ddmmyyyy} 12:00`,
        timestampMs: fallback.getTime(),
      };
    };

    const buildReferenceNumber = (
      idStr: string,
      dateIso: string,
      desc: string
    ): string => {
      const explicitMatch =
        desc.match(/(?:ref(?:erencia)?[:.\s#-]*)(\d{5,15})/i) ||
        desc.match(/\b(\d{8,14})\b/);
      if (explicitMatch && explicitMatch[1]) {
        return explicitMatch[1];
      }
      const parts = (dateIso || '').split('-');
      const ddmmyyyy = `${parts[2] || '01'}${parts[1] || '01'}${parts[0] || '2026'}`;
      let hash = 0;
      for (let i = 0; i < idStr.length; i++) {
        hash = (hash * 31 + idStr.charCodeAt(i)) % 90000;
      }
      const prefix5 = String(Math.abs(hash) + 10000).slice(0, 5);
      return `${prefix5}${ddmmyyyy}`;
    };

    const rawEntries: Array<{
      id: string;
      rawId: string;
      sourceKind: 'txn' | 'tr' | 'sav' | 'rom';
      parentId?: string;
      date: string;
      formattedDateTime: string;
      timestampMs: number;
      reference: string;
      description: string;
      subtitle?: string;
      dcType: 'DEBITO' | 'CREDITO';
      amountNominal: number;
      signedDelta: number;
      secondaryEquiv: number;
      recordedRate?: number | null;
    }> = [];

    const pendingRows: Transaction[] = [];

    for (const txn of appData.transactions || []) {
      if (txn.alreadyPaidExternally) continue;
      const isDirectWallet = txn.walletId === wId;
      const isTargetThirdParty =
        txn.thirdPartyTargetWalletId === wId &&
        txn.thirdPartyTargetWalletId !== txn.walletId;

      if (!isDirectWallet && !isTargetThirdParty) continue;

      if (!esTransaccionCompletada(txn)) {
        pendingRows.push(txn);
        continue;
      }

      const valUsd = Number.isFinite(txn.amountUsd) ? txn.amountUsd : 0;
      const rateUsed =
        txn.exchangeRate &&
        Number.isFinite(txn.exchangeRate) &&
        txn.exchangeRate > 0
          ? txn.exchangeRate
          : activeRate;
      const valVes =
        txn.currency === 'VES'
          ? Number.isFinite(txn.amount)
            ? txn.amount
            : valUsd * rateUsed
          : valUsd * rateUsed;

      const amountNominal = isVesWallet ? valVes : valUsd;
      const secondaryEquiv = isVesWallet ? valUsd : valVes;

      let dcType: 'DEBITO' | 'CREDITO' = 'DEBITO';
      if (isAccumulatingWallet) {
        dcType = 'CREDITO';
      } else if (isDirectWallet) {
        dcType = txn.type === 'income' ? 'CREDITO' : 'DEBITO';
      }

      const signedDelta = dcType === 'CREDITO' ? amountNominal : -amountNominal;
      const dtInfo = formatBankDateTime24h(txn.date, txn);
      const originWalletName =
        isTargetThirdParty && txn.walletId
          ? (appData.wallets || []).find((w) => w.id === txn.walletId)?.name
          : undefined;

      rawEntries.push({
        id: `txn_${txn.id}`,
        rawId: txn.id,
        sourceKind: 'txn',
        parentId: txn.parentTransactionId,
        date: txn.date,
        formattedDateTime: dtInfo.formatted,
        timestampMs: dtInfo.timestampMs,
        reference: buildReferenceNumber(
          txn.id,
          txn.date,
          txn.description || ''
        ),
        description: txn.description || 'Operación registrada',
        subtitle: originWalletName ? `Desde ${originWalletName}` : undefined,
        dcType,
        amountNominal: Number(amountNominal.toFixed(2)),
        signedDelta,
        secondaryEquiv: Number(secondaryEquiv.toFixed(2)),
        recordedRate:
          txn.exchangeRate && Number.isFinite(txn.exchangeRate) && txn.exchangeRate > 0
            ? txn.exchangeRate
            : null,
      });
    }

    for (const tr of appData.walletTransfers || []) {
      const isSource = tr.sourceWalletId === wId;
      const isDest = tr.destinationWalletId === wId;
      if (!isSource && !isDest) continue;

      const outAmt =
        typeof tr.amountOut === 'number' &&
        Number.isFinite(tr.amountOut) &&
        tr.amountOut > 0
          ? tr.amountOut
          : 0;
      const inAmt =
        typeof tr.amountIn === 'number' &&
        Number.isFinite(tr.amountIn) &&
        tr.amountIn > 0
          ? tr.amountIn
          : 0;
      const rateUsed =
        typeof tr.exchangeRate === 'number' &&
        Number.isFinite(tr.exchangeRate) &&
        tr.exchangeRate > 0
          ? tr.exchangeRate
          : activeRate;

      const srcWallet = (appData.wallets || []).find(
        (w) => w.id === tr.sourceWalletId
      );
      const dstWallet = (appData.wallets || []).find(
        (w) => w.id === tr.destinationWalletId
      );
      const isSrcVes = (srcWallet?.currency || tr.sourceCurrency) === 'VES';
      const isDstVes = (dstWallet?.currency || tr.destinationCurrency) === 'VES';
      const effectiveUsdRate =
        isSrcVes && isDstVes && rateUsed <= 1.05 ? activeRate : rateUsed;

      const dtInfo = formatBankDateTime24h(tr.date, tr);

      if (isSource && !isAccumulatingWallet) {
        const outVes = isSrcVes
          ? outAmt
          : !isSrcVes && !isDstVes && rateUsed <= 1.05
            ? outAmt * activeRate
            : outAmt * rateUsed;
        const outUsd = isSrcVes
          ? effectiveUsdRate > 0
            ? outAmt / effectiveUsdRate
            : 0
          : outAmt;
        const amountNominal = isVesWallet ? outVes : outUsd;
        const secondaryEquiv = isVesWallet ? outUsd : outVes;

        rawEntries.push({
          id: `tr_out_${tr.id}`,
          rawId: tr.id,
          sourceKind: 'tr',
          date: tr.date,
          formattedDateTime: dtInfo.formatted,
          timestampMs: dtInfo.timestampMs,
          reference: buildReferenceNumber(tr.id, tr.date, tr.notes || ''),
          description: tr.notes?.trim()
            ? `Transferencia a ${dstWallet?.name || 'Cuenta'} · ${tr.notes.trim()}`
            : `Transferencia enviada a ${dstWallet?.name || 'Cuenta propia'}`,
          subtitle: `Hacia ${dstWallet?.name || 'Otra cuenta'}`,
          dcType: 'DEBITO',
          amountNominal: Number(amountNominal.toFixed(2)),
          signedDelta: -amountNominal,
          secondaryEquiv: Number(secondaryEquiv.toFixed(2)),
        });
      }

      if (isDest) {
        const inVes = isDstVes
          ? inAmt
          : !isSrcVes && !isDstVes && rateUsed <= 1.05
            ? inAmt * activeRate
            : inAmt * rateUsed;
        const inUsd = isDstVes
          ? effectiveUsdRate > 0
            ? inAmt / effectiveUsdRate
            : 0
          : inAmt;
        const amountNominal = isVesWallet ? inVes : inUsd;
        const secondaryEquiv = isVesWallet ? inUsd : inVes;

        rawEntries.push({
          id: `tr_in_${tr.id}`,
          rawId: tr.id,
          sourceKind: 'tr',
          date: tr.date,
          formattedDateTime: dtInfo.formatted,
          timestampMs: dtInfo.timestampMs,
          reference: buildReferenceNumber(tr.id, tr.date, tr.notes || ''),
          description: tr.notes?.trim()
            ? `Transferencia de ${srcWallet?.name || 'Cuenta'} · ${tr.notes.trim()}`
            : `Abono recibido desde ${srcWallet?.name || 'Cuenta propia'}`,
          subtitle: `Desde ${srcWallet?.name || 'Otra cuenta'}`,
          dcType: 'CREDITO',
          amountNominal: Number(amountNominal.toFixed(2)),
          signedDelta: amountNominal,
          secondaryEquiv: Number(secondaryEquiv.toFixed(2)),
        });
      }
    }

    if (!isAccumulatingWallet) {
      for (const sav of appData.savings || []) {
        if (sav.walletId !== wId) continue;
        const valUsd =
          Number.isFinite(sav.amountUsd) && sav.amountUsd > 0 ? sav.amountUsd : 0;
        const rateUsed =
          sav.exchangeRateUsed &&
          Number.isFinite(sav.exchangeRateUsed) &&
          sav.exchangeRateUsed > 0
            ? sav.exchangeRateUsed
            : activeRate;
        const valVes =
          sav.originalCurrency === 'VES' &&
          sav.originalAmountVes != null &&
          Number.isFinite(sav.originalAmountVes) &&
          sav.originalAmountVes > 0
            ? sav.originalAmountVes
            : valUsd * rateUsed;

        const amountNominal = isVesWallet ? valVes : valUsd;
        const secondaryEquiv = isVesWallet ? valUsd : valVes;
        const isDeposit = sav.type === 'deposit';
        const dcType: 'DEBITO' | 'CREDITO' = isDeposit ? 'DEBITO' : 'CREDITO';
        const dtInfo = formatBankDateTime24h(sav.date, sav);

        rawEntries.push({
          id: `sav_${sav.id}`,
          rawId: sav.id,
          sourceKind: 'sav',
          date: sav.date,
          formattedDateTime: dtInfo.formatted,
          timestampMs: dtInfo.timestampMs,
          reference: buildReferenceNumber(
            sav.id,
            sav.date,
            sav.description || sav.notes || ''
          ),
          description: sav.description?.trim()
            ? sav.description.trim()
            : isDeposit
              ? `Aporte a meta de ahorro${sav.notes ? ` · ${sav.notes}` : ''}`
              : `Retiro de meta de ahorro${sav.notes ? ` · ${sav.notes}` : ''}`,
          dcType,
          amountNominal: Number(amountNominal.toFixed(2)),
          signedDelta: isDeposit ? -amountNominal : amountNominal,
          secondaryEquiv: Number(secondaryEquiv.toFixed(2)),
        });
      }

      for (const mov of appData.romanceFund?.movements || []) {
        if (mov.walletId !== wId) continue;
        const valUsd =
          Number.isFinite(mov.amountUsd) && mov.amountUsd > 0 ? mov.amountUsd : 0;
        const rateUsed =
          mov.exchangeRate &&
          Number.isFinite(mov.exchangeRate) &&
          mov.exchangeRate > 0
            ? mov.exchangeRate
            : activeRate;
        const valVes =
          mov.currency === 'VES' &&
          Number.isFinite(mov.amount) &&
          mov.amount > 0
            ? mov.amount
            : valUsd * rateUsed;

        const amountNominal = isVesWallet ? valVes : valUsd;
        const secondaryEquiv = isVesWallet ? valUsd : valVes;
        const isAllocate = mov.type === 'allocate';
        const dcType: 'DEBITO' | 'CREDITO' = isAllocate ? 'DEBITO' : 'CREDITO';
        const dtInfo = formatBankDateTime24h(mov.date, mov);
        const movLabel = mov.planName || mov.notes || '';

        rawEntries.push({
          id: `rom_${mov.id}`,
          rawId: mov.id,
          sourceKind: 'rom',
          date: mov.date,
          formattedDateTime: dtInfo.formatted,
          timestampMs: dtInfo.timestampMs,
          reference: buildReferenceNumber(mov.id, mov.date, movLabel),
          description: isAllocate
            ? `Reserva fondo de citas · ${movLabel || 'Asignación'}`
            : `Liberación fondo de citas · ${movLabel || 'Reintegro'}`,
          dcType,
          amountNominal: Number(amountNominal.toFixed(2)),
          signedDelta: isAllocate ? -amountNominal : amountNominal,
          secondaryEquiv: Number(secondaryEquiv.toFixed(2)),
        });
      }
    }

    rawEntries.sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      if (a.parentId && a.parentId === b.rawId) return 1;
      if (b.parentId && b.parentId === a.rawId) return -1;
      if (b.timestampMs !== a.timestampMs) return b.timestampMs - a.timestampMs;
      return (b.id || '').localeCompare(a.id || '');
    });

    let runningSaldo = isVesWallet ? wb.saldoActualVes : wb.saldoActualUsd;
    const rowsWithSaldo = rawEntries.map((entry) => {
      const saldoAfter = Number(runningSaldo.toFixed(2));
      runningSaldo = Number((runningSaldo - entry.signedDelta).toFixed(2));
      return {
        ...entry,
        saldoAfter,
      };
    });

    return {
      rows: rowsWithSaldo,
      pendingRows: pendingRows.sort((a, b) =>
        compararTransaccionesRecientesPrimero(a, b)
      ),
    };
  }, [
    selectedWalletEntry,
    appData.transactions,
    appData.walletTransfers,
    appData.savings,
    appData.romanceFund,
    appData.wallets,
    activeRate,
  ]);

  const filteredWalletStatementRows = useMemo(() => {
    const q = walletStatementSearch.trim().toLowerCase();
    return walletBankStatement.rows.filter((row) => {
      if (
        walletStatementScope === 'month' &&
        !row.date.startsWith(selectedMonth)
      ) {
        return false;
      }
      if (
        walletStatementTypeFilter !== 'all' &&
        row.dcType !== walletStatementTypeFilter
      ) {
        return false;
      }
      if (q) {
        const matchDesc = row.description.toLowerCase().includes(q);
        const matchRef = row.reference.toLowerCase().includes(q);
        const matchDate = row.formattedDateTime.toLowerCase().includes(q);
        if (!matchDesc && !matchRef && !matchDate) return false;
      }
      return true;
    });
  }, [
    walletBankStatement.rows,
    walletStatementScope,
    selectedMonth,
    walletStatementTypeFilter,
    walletStatementSearch,
  ]);

  const inactiveCount = useMemo(
    () => resumenBilleteras.filter((wb) => !wb.wallet.active).length,
    [resumenBilleteras]
  );

  const buildWalletStatementExportParams = () => {
    if (!selectedWalletEntry) return null;
    const wb = selectedWalletEntry;
    const isVes = wb.wallet.currency === 'VES';
    const isCashWallet = esBilleteraEfectivo(wb.wallet);
    const walletSubtitle = wb.wallet.isPassThroughAccount
      ? 'Cuenta de Terceros / Dinero de Paso'
      : wb.wallet.isThirdPartyExpenseAccount
        ? `Cuenta Familiar (${wb.wallet.beneficiaryName || 'Tercero'})`
        : isCashWallet
          ? `Efectivo (${wb.wallet.currency})`
          : wb.wallet.banco || kindLabels[wb.wallet.type] || 'Cuenta';

    const scopeParts: string[] = [
      walletStatementScope === 'month' ? `Mes ${selectedMonth}` : 'Todo el historial',
    ];
    if (walletStatementTypeFilter === 'CREDITO') scopeParts.push('Solo Créditos');
    if (walletStatementTypeFilter === 'DEBITO') scopeParts.push('Solo Débitos');
    if (walletStatementSearch.trim()) {
      scopeParts.push(`Filtro: "${walletStatementSearch.trim()}"`);
    }

    const now = new Date();
    const generatedDateIso = obtenerFechaLocalIso(now);
    const generatedTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const saldoActualNominal = isVes ? wb.saldoActualVes : wb.saldoActualUsd;
    const saldoActualEquiv = isVes
      ? activeRate > 0
        ? wb.saldoActualVes / activeRate
        : wb.saldoActualUsd
      : wb.saldoActualUsd * activeRate;

    const saldoProyectadoNominal = isVes ? wb.saldoProyectadoVes : wb.saldoProyectadoUsd;
    const saldoProyectadoEquiv = isVes
      ? activeRate > 0
        ? wb.saldoProyectadoVes / activeRate
        : wb.saldoProyectadoUsd
      : wb.saldoProyectadoUsd * activeRate;

    return {
      walletName: wb.wallet.name,
      walletCurrency: wb.wallet.currency,
      walletSubtitle,
      scopeLabel: scopeParts.join(' · '),
      scopeSlug:
        walletStatementScope === 'month' ? selectedMonth : `historico_${generatedDateIso}`,
      isUnfilteredAll:
        walletStatementScope === 'all' &&
        walletStatementTypeFilter === 'all' &&
        !walletStatementSearch.trim(),
      includeEquivColumn: showStatementEquiv,
      activeRate,
      locale,
      generatedDateIso,
      generatedTimeStr,
      saldoActualNominal,
      saldoActualEquiv,
      saldoProyectadoNominal,
      saldoProyectadoEquiv,
      initialBalanceNominal: wb.initialBalanceNominal,
      rows: filteredWalletStatementRows,
      pendingRows: walletBankStatement.pendingRows,
    };
  };

  const handleExportWalletPdf = () => {
    const params = buildWalletStatementExportParams();
    if (!params) return;
    try {
      exportWalletStatementPdf(params);
      showToast(
        `Estado de cuenta de "${params.walletName}" exportado a PDF.`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al generar el PDF.',
        'error'
      );
    }
  };

  const handleExportWalletExcel = () => {
    const params = buildWalletStatementExportParams();
    if (!params) return;
    try {
      exportWalletStatementExcel(params);
      showToast(
        `Estado de cuenta de "${params.walletName}" exportado a Excel (.xlsx).`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error al generar el archivo Excel.',
        'error'
      );
    }
  };

  const openTransferForWallet = (wallet: WalletAccount) => {
    if (wallet.isThirdPartyExpenseAccount) {
      setTransferPreselectedSourceId(undefined);
      setTransferPreselectedDestId(wallet.id);
    } else {
      setTransferPreselectedSourceId(wallet.id);
      setTransferPreselectedDestId(undefined);
    }
    setActiveViewTab('transfer');
  };

  // Datos derivados para el Hero Bento (Barra proporcional de liquidez + Tarjeta de crédito destacada)
  const liquidityBuckets = useMemo(() => {
    const usdBanks = Math.max(0, resumenMes.enCuentasDolaresUsd);
    const usdCash = Math.max(0, resumenMes.enEfectivoDolaresUsd);
    const vesUsd = Math.max(
      0,
      activeRate > 0
        ? resumenMes.balanceSoloBolivaresVes / activeRate
        : resumenMes.balanceSoloBolivaresEquivUsd
    );
    const total = usdBanks + usdCash + vesUsd;
    if (total <= 0) {
      return { pctBanks: 0, pctCash: 0, pctVes: 0, hasPositive: false };
    }
    const pctBanks = Math.round((usdBanks / total) * 100);
    const pctCash = Math.round((usdCash / total) * 100);
    const pctVes = Math.max(0, 100 - pctBanks - pctCash);
    return { pctBanks, pctCash, pctVes, hasPositive: true };
  }, [resumenMes, activeRate]);

  const activeCreditCards = useMemo(
    () => resumenBilleteras.filter((wb) => wb.isCreditCard && wb.wallet.active),
    [resumenBilleteras]
  );

  const featuredCreditCard = useMemo(() => {
    if (activeCreditCards.length === 0) return null;
    if (selectedWalletEntry?.isCreditCard) return selectedWalletEntry;
    return activeCreditCards[0];
  }, [activeCreditCards, selectedWalletEntry]);

  const agendaDeltaUsd =
    resumenMes.saldoProyectadoUsd - resumenMes.dineroDisponibleEstimadoUsd;

  // Cuentas visibles en la franja horizontal (las TDC vinculadas se agrupan bajo su banco)
  const horizontalStripEntries = useMemo(() => {
    const visibleIds = new Set(railWallets.map((r) => r.wallet.id));
    return railWallets.filter((wb) => {
      const linkedParentId = bankIdentityMapping.parentOfCard.get(wb.wallet.id);
      return !(linkedParentId && visibleIds.has(linkedParentId));
    });
  }, [railWallets, bankIdentityMapping]);

  const handleOpenNewCreditCardForm = () => {
    if (
      selectedWalletEntry &&
      !selectedWalletEntry.isCreditCard &&
      !selectedWalletEntry.wallet.isThirdPartyExpenseAccount &&
      !selectedWalletEntry.wallet.isPassThroughAccount &&
      !esBilleteraEfectivo(selectedWalletEntry.wallet)
    ) {
      handleStartCreateCreditCardForBank(selectedWalletEntry.wallet);
      return;
    }
    if (linkableDebitWallets.length > 0) {
      handleStartCreateCreditCardForBank(linkableDebitWallets[0]);
      return;
    }
    resetForm();
    setWalletType('credit_card');
    setCurrency('VES');
    setColor('#C89B3C');
    setIsCreditCard(true);
    setCreditCardLabel('Visa Dorada');
    setCreditLimitStr('200000');
    setStatementCutoffDayStr('15');
    setPaymentDueDayStr('25');
    setActiveViewTab('form');
  };

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* ENCABEZADO + SELECTOR SEGMENTADO (BILLETERAS | CAMBIOS P2P)           */}
      {/* ===================================================================== */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2.5 min-w-0">
          <div
            role="tablist"
            aria-label="Vistas de Billeteras y P2P"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] w-fit"
          >
            <button
              type="button"
              role="tab"
              aria-selected={true}
              onClick={() => setActiveViewTab('single')}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--pink-primary)] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Mis Billeteras</span>
            </button>
            {onNavigateSection && (
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => onNavigateSection('p2p')}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-semibold transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Cambios P2P y Por Cobrar</span>
              </button>
            )}
          </div>

          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[var(--text-primary)] tracking-tight leading-tight">
              Patrimonio y Cuentas
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
              Liquidez consolidada por moneda, cupo de crédito disponible y auditoría progresiva por cuenta.
            </p>
          </div>
        </div>

        {/* Acciones Contextuales en Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setActiveViewTab((prev) =>
                prev === 'transfer' ? 'single' : 'transfer'
              )
            }
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeViewTab === 'transfer'
                ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transferir</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveViewTab((prev) =>
                prev === 'reorder' ? 'single' : 'reorder'
              )
            }
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeViewTab === 'reorder'
                ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                : 'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Ordenar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (activeViewTab === 'form' && editingWallet) {
                resetForm();
                setActiveViewTab('single');
              } else {
                resetForm();
                setActiveViewTab('form');
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {activeViewTab === 'form' && editingWallet
                ? 'Editando cuenta'
                : 'Nueva cuenta'}
            </span>
          </button>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* VISTA PRINCIPAL: HERO BENTO + FRANJA DE CUENTAS + WORKSPACE 8/4       */}
      {/* ===================================================================== */}
      {activeViewTab === 'single' && (
        <div className="space-y-6">
          {/* 1. Editorial Hero Bento (7 cols Liquidez / 5 cols Línea de Crédito) */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Izquierda (7 cols): Liquidez Consolidada & Barra Proporcional */}
            <article className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Consolidado disponible
                  </span>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="text-2xl sm:text-3xl font-bold font-mono-tabular text-[var(--income-color)] tracking-tight">
                      {displayMonto(
                        resumenMes.dineroDisponibleEstimadoUsd,
                        'USD',
                        locale
                      )}
                    </p>
                    <span className="text-sm font-mono-tabular text-[var(--text-secondary)]">
                      ≈{' '}
                      {displayMonto(
                        resumenMes.dineroDisponibleEstimadoUsd * activeRate,
                        'VES',
                        locale
                      )}
                    </span>
                  </div>
                </div>

                <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl px-4 py-2.5 flex flex-col items-end shrink-0">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Proyectado libre
                  </span>
                  <span className="text-base sm:text-lg font-bold font-mono-tabular text-[var(--text-primary)]">
                    {displayMonto(resumenMes.saldoProyectadoUsd, 'USD', locale)}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                    {Math.abs(agendaDeltaUsd) >= 0.01
                      ? `Agenda: ${agendaDeltaUsd >= 0 ? '+' : '-'}${displayMonto(
                          Math.abs(agendaDeltaUsd),
                          'USD',
                          locale
                        )}`
                      : 'Sin compromisos agendados'}
                  </span>
                </div>
              </div>

              {/* Barra Proporcional Segmentada de Liquidez */}
              <div className="flex flex-col gap-3">
                <div className="w-full h-3 rounded-full bg-[var(--surface-subtle)] overflow-hidden flex gap-0.5">
                  {liquidityBuckets.hasPositive ? (
                    <>
                      {liquidityBuckets.pctBanks > 0 && (
                        <div
                          className="h-full bg-[var(--income-color)] first:rounded-l-full last:rounded-r-full transition-all"
                          style={{ width: `${liquidityBuckets.pctBanks}%` }}
                          title={`Cuentas USD: ${displayMonto(resumenMes.enCuentasDolaresUsd, 'USD', locale)}`}
                        />
                      )}
                      {liquidityBuckets.pctCash > 0 && (
                        <div
                          className="h-full bg-[var(--pink-primary)] first:rounded-l-full last:rounded-r-full transition-all"
                          style={{ width: `${liquidityBuckets.pctCash}%` }}
                          title={`Efectivo USD: ${displayMonto(resumenMes.enEfectivoDolaresUsd, 'USD', locale)}`}
                        />
                      )}
                      {liquidityBuckets.pctVes > 0 && (
                        <div
                          className="h-full bg-[var(--lavender-accent)] first:rounded-l-full last:rounded-r-full transition-all"
                          style={{ width: `${liquidityBuckets.pctVes}%` }}
                          title={`Bolívares: ${displayMonto(resumenMes.balanceSoloBolivaresVes, 'VES', locale)}`}
                        />
                      )}
                    </>
                  ) : (
                    <div className="h-full w-full bg-[var(--border-divider)]/40 rounded-full" />
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--income-color)] shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                        Cuentas USD ({liquidityBuckets.pctBanks}%)
                      </span>
                      <span className="text-xs sm:text-sm font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {displayMonto(
                          resumenMes.enCuentasDolaresUsd,
                          'USD',
                          locale
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--pink-primary)] shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                        Efectivo USD ({liquidityBuckets.pctCash}%)
                      </span>
                      <span className="text-xs sm:text-sm font-mono-tabular font-semibold text-[var(--text-primary)]">
                        {displayMonto(
                          resumenMes.enEfectivoDolaresUsd,
                          'USD',
                          locale
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--lavender-accent)] shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
                        Bolívares ({liquidityBuckets.pctVes}%)
                      </span>
                      <span className="text-xs sm:text-sm font-mono-tabular font-semibold text-[var(--lavender-accent)]">
                        {displayMonto(
                          resumenMes.balanceSoloBolivaresVes,
                          'VES',
                          locale
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            {/* Derecha (5 cols): Tarjeta de Línea de Crédito (Estilo Físico) */}
            <article className="lg:col-span-5 bg-[var(--surface)] border border-[var(--pink-primary)]/35 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
              {featuredCreditCard ? (
                (() => {
                  const cIsVes = featuredCreditCard.wallet.currency === 'VES';
                  const cCurr = cIsVes ? 'VES' : 'USD';
                  const usedPct = Math.min(
                    100,
                    Math.max(0, featuredCreditCard.creditUtilizationPct)
                  );
                  const availPct = Math.max(0, 100 - usedPct);
                  const isClean = featuredCreditCard.creditUsedNominal <= 0;
                  const barColor =
                    usedPct >= 80
                      ? 'bg-[var(--expense-color)]'
                      : usedPct >= 50
                        ? 'bg-amber-500'
                        : 'bg-[var(--income-color)]';
                  const cardTitle = featuredCreditCard.wallet.creditCardLabel
                    ? `${featuredCreditCard.wallet.creditCardLabel}${
                        featuredCreditCard.wallet.banco
                          ? ` · ${featuredCreditCard.wallet.banco}`
                          : ''
                      }`
                    : featuredCreditCard.wallet.name;

                  return (
                    <>
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedWalletInspect(featuredCreditCard.wallet.id)
                          }
                          className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                          title="Auditar movimientos de esta tarjeta"
                        >
                          <span className="w-9 h-9 rounded-xl bg-[var(--pink-primary)] text-white flex items-center justify-center shrink-0">
                            <CreditCard className="w-4 h-4" />
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--pink-primary)] transition-colors truncate">
                              {cardTitle}
                              {activeCreditCards.length > 1
                                ? ` (+${activeCreditCards.length - 1})`
                                : ''}
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] truncate">
                              Línea de crédito · Cupo prestado
                            </span>
                          </div>
                        </button>

                        <span
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                            isClean
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                              : usedPct >= 80
                                ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {isClean ? 'Al día' : `${usedPct.toFixed(0)}% usado`}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <span className="text-xs font-medium text-[var(--text-secondary)]">
                          Cupo disponible
                        </span>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-xl sm:text-2xl font-bold font-mono-tabular text-[var(--text-primary)]">
                            {displayMonto(
                              featuredCreditCard.creditAvailableNominal,
                              cCurr,
                              locale
                            )}
                          </p>
                          <span
                            className={`text-xs font-mono-tabular font-semibold ${
                              isClean
                                ? 'text-[var(--income-color)]'
                                : 'text-[var(--expense-color)]'
                            }`}
                          >
                            Utilizado:{' '}
                            {displayMonto(
                              featuredCreditCard.creditUsedNominal,
                              cCurr,
                              locale
                            )}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.max(availPct, isClean ? 100 : 4)}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-divider)]">
                        <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                          {featuredCreditCard.wallet.statementCutoffDay
                            ? `Corte día ${featuredCreditCard.wallet.statementCutoffDay}`
                            : 'Sin corte definido'}
                          {featuredCreditCard.wallet.paymentDueDay
                            ? ` · Pago día ${featuredCreditCard.wallet.paymentDueDay}`
                            : ''}
                        </span>
                        <div className="flex items-center gap-3">
                          {!isClean && (
                            <button
                              type="button"
                              onClick={() =>
                                setPayCreditCardTargetId(
                                  featuredCreditCard.wallet.id
                                )
                              }
                              className="text-xs font-semibold text-[var(--income-color)] hover:underline cursor-pointer"
                            >
                              Pagar tarjeta
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleOpenNewCreditCardForm}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--pink-primary)] hover:underline cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>+ Tarjeta crédito</span>
                          </button>
                        </div>
                      </div>
                    </>
                  );
                })()
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </span>
                    <div>
                      <span className="text-sm font-semibold text-[var(--text-primary)] block">
                        Líneas de crédito
                      </span>
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Separadas de tu liquidez propia
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Registra tus tarjetas de crédito para controlar cupo disponible, consumo acumulado y fechas de corte sin alterar tu saldo real.
                  </p>
                  <div className="pt-2.5 border-t border-[var(--border-divider)] flex justify-end">
                    <button
                      type="button"
                      onClick={handleOpenNewCreditCardForm}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar tarjeta de crédito</span>
                    </button>
                  </div>
                </>
              )}
            </article>
          </section>

          {/* 2. Franja Horizontal de Selección de Cuentas */}
          <section className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)]">
                  Tus Cuentas ({horizontalStripEntries.length})
                </h2>
                <span className="text-xs text-[var(--text-secondary)]">
                  Toca una cuenta para auditar su historial o arrastra para ordenar
                </span>
                {inactiveCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowInactiveWallets((prev) => !prev)}
                    className="px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--surface)] border border-[var(--border-hairline)] rounded-full cursor-pointer"
                  >
                    {showInactiveWallets
                      ? 'Ocultar inactivas'
                      : `+${inactiveCount} inactivas`}
                  </button>
                )}
              </div>

              {/* Pills de Filtro por Moneda */}
              <div
                role="group"
                aria-label="Filtrar cuentas por moneda"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]"
              >
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'USD', label: 'USD / $' },
                    { id: 'VES', label: 'Bolívares' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={railCurrencyFilter === item.id}
                    onClick={() => setRailCurrencyFilter(item.id)}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      railCurrencyFilter === item.id
                        ? 'bg-[var(--pink-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {horizontalStripEntries.length === 0 ? (
              <div className="p-8 text-center bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] space-y-2">
                <p>No hay cuentas en este filtro de moneda.</p>
                {railCurrencyFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setRailCurrencyFilter('all')}
                    className="text-[var(--pink-primary)] font-semibold hover:underline cursor-pointer"
                  >
                    Ver todas las cuentas
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {(() => {
                  const visibleIds = new Set(railWallets.map((r) => r.wallet.id));
                  return horizontalStripEntries.map((wb) => {
                    const childCards = (
                      bankIdentityMapping.cardsByParent.get(wb.wallet.id) || []
                    ).filter((c) => visibleIds.has(c.wallet.id));
                    const isBankGroup = childCards.length > 0;
                    const isSelected =
                      wb.wallet.id === effectiveSelectedWalletId ||
                      childCards.some(
                        (c) => c.wallet.id === effectiveSelectedWalletId
                      );
                    const isVes = wb.wallet.currency === 'VES';
                    const isThirdParty = Boolean(
                      wb.wallet.isThirdPartyExpenseAccount
                    );
                    const isPassThrough = Boolean(wb.wallet.isPassThroughAccount);
                    const isCard = Boolean(wb.isCreditCard);
                    const isCashW = !isCard && esBilleteraEfectivo(wb.wallet);
                    const isBonusW =
                      !isCard &&
                      (Boolean(wb.wallet.isBonusCard) ||
                        (wb.wallet.banco || '')
                          .toLowerCase()
                          .includes('todoticket') ||
                        wb.wallet.name.toLowerCase().includes('todoticket'));

                    const primaryAmt = isCard
                      ? wb.creditAvailableNominal
                      : isThirdParty
                        ? isVes
                          ? wb.pasadoMesVes
                          : wb.pasadoMesUsd
                        : isVes
                          ? wb.saldoActualVes
                          : wb.saldoActualUsd;
                    const equivAmt = isVes
                      ? activeRate > 0
                        ? primaryAmt / activeRate
                        : isCard
                          ? wb.creditAvailableUsd
                          : wb.saldoActualUsd
                      : primaryAmt * activeRate;
                    const isDragTarget = dragOverWalletId === wb.wallet.id;

                    const roleTag = isBankGroup
                      ? 'Débito + Créd.'
                      : isCard
                        ? wb.creditUsedNominal > 0
                          ? 'Crédito'
                          : 'Al día'
                        : isPassThrough
                          ? 'De paso'
                          : isThirdParty
                            ? 'Familiar'
                            : isBonusW
                              ? 'Bono'
                              : isCashW
                                ? 'Efectivo'
                                : isVes
                                  ? 'Pago Móvil'
                                  : wb.wallet.currency;

                    const secondaryLine = isCard
                      ? wb.creditUsedNominal > 0
                        ? `Usado ${displayMonto(wb.creditUsedNominal, isVes ? 'VES' : 'USD', locale)}`
                        : 'Cupo disponible'
                      : isPassThrough
                        ? wb.wallet.beneficiaryName || 'Terceros · Aislada'
                        : isThirdParty
                          ? `Enviado mes · ${wb.wallet.beneficiaryName || 'Familiar'}`
                          : isVes
                            ? `≈ ${displayMonto(equivAmt, 'USD', locale)}`
                            : isCashW
                              ? 'Caja personal'
                              : `${wb.wallet.banco || kindLabels[wb.wallet.type] || 'Digital'} · ${wb.wallet.currency}`;

                    return (
                      <button
                        key={wb.wallet.id}
                        type="button"
                        draggable
                        aria-pressed={isSelected}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', wb.wallet.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverWalletId !== wb.wallet.id) {
                            setDragOverWalletId(wb.wallet.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverWalletId === wb.wallet.id) {
                            setDragOverWalletId(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverWalletId(null);
                          const draggedId = e.dataTransfer.getData('text/plain');
                          moveWalletBeforeOrAfterTarget(draggedId, wb.wallet.id);
                        }}
                        onClick={() => setSelectedWalletInspect(wb.wallet.id)}
                        className={`text-left p-4 rounded-2xl border flex flex-col justify-between gap-3.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--surface-subtle)] border-[var(--pink-primary)] ring-1 ring-[var(--pink-primary)]/30 shadow-xs'
                            : isDragTarget
                              ? 'bg-[var(--surface-hover)] border-[var(--pink-primary)]/50'
                              : 'bg-[var(--surface)] border-[var(--border-hairline)] hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-white"
                            style={{ backgroundColor: wb.wallet.color }}
                          >
                            {isCard ? (
                              <CreditCard className="w-4 h-4" />
                            ) : isCashW ? (
                              <Banknote className="w-4 h-4" />
                            ) : isBonusW ? (
                              <Ticket className="w-4 h-4" />
                            ) : isThirdParty ? (
                              <Users className="w-4 h-4" />
                            ) : isPassThrough ? (
                              <Handshake className="w-4 h-4" />
                            ) : (
                              <Landmark className="w-4 h-4" />
                            )}
                          </span>

                          <span
                            className={`text-[11px] font-semibold truncate ${
                              isBankGroup
                                ? 'px-2.5 py-0.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)]'
                                : isSelected
                                  ? 'text-[var(--pink-primary)]'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {roleTag}
                          </span>
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {isBankGroup
                                ? wb.wallet.banco || wb.wallet.name
                                : wb.wallet.name}
                            </span>
                            {!wb.wallet.active && (
                              <span className="text-[10px] text-[var(--text-secondary)] shrink-0">
                                (Inactiva)
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-base font-bold font-mono-tabular mt-0.5 truncate ${
                              isThirdParty
                                ? 'text-[var(--warning-color)]'
                                : !isCard && primaryAmt < 0
                                  ? 'text-[var(--expense-color)]'
                                  : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {displayMonto(
                              primaryAmt,
                              isVes ? 'VES' : 'USD',
                              locale
                            )}
                          </span>
                          <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate mt-0.5">
                            {secondaryLine}
                          </span>
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>
            )}
          </section>

          {/* 3. Workspace Enfocado de la Cuenta Seleccionada (8 cols Estado de Cuenta / 4 cols Acciones y Detalles) */}
          {selectedWalletEntry ? (
            (() => {
              const wb = selectedWalletEntry;
              const isVes = wb.wallet.currency === 'VES';
              const isThirdParty = Boolean(wb.wallet.isThirdPartyExpenseAccount);
              const isPassThrough = Boolean(wb.wallet.isPassThroughAccount);
              const isCreditCardWallet = Boolean(wb.isCreditCard);
              const isBonusWallet =
                !isCreditCardWallet &&
                (Boolean(wb.wallet.isBonusCard) ||
                  (wb.wallet.banco || '').toLowerCase().includes('todoticket') ||
                  wb.wallet.name.toLowerCase().includes('todoticket'));
              const isCashWallet =
                !isCreditCardWallet && esBilleteraEfectivo(wb.wallet);

              const primaryActual = isVes ? wb.saldoActualVes : wb.saldoActualUsd;
              const secondaryActual = isVes
                ? activeRate > 0
                  ? wb.saldoActualVes / activeRate
                  : wb.saldoActualUsd
                : wb.saldoActualUsd * activeRate;
              const primaryProjected = isVes
                ? wb.saldoProyectadoVes
                : wb.saldoProyectadoUsd;

              const groupParentId = isCreditCardWallet
                ? bankIdentityMapping.parentOfCard.get(wb.wallet.id) || null
                : wb.wallet.id;
              const parentDebitEntry = groupParentId
                ? selectableWallets.find(
                    (item) => item.wallet.id === groupParentId
                  ) || null
                : null;
              const linkedCardsInBank = groupParentId
                ? bankIdentityMapping.cardsByParent.get(groupParentId) || []
                : [];
              const hasBankIdentitySwitcher = Boolean(
                parentDebitEntry && linkedCardsInBank.length > 0
              );

              const nextCutoffInfo =
                isCreditCardWallet && wb.wallet.statementCutoffDay
                  ? calcularProximaFechaDiaMensual(wb.wallet.statementCutoffDay)
                  : null;
              const nextDueInfo =
                isCreditCardWallet && wb.wallet.paymentDueDay
                  ? calcularProximaFechaDiaMensual(wb.wallet.paymentDueDay)
                  : null;

              const statementTitle = hasBankIdentitySwitcher && parentDebitEntry
                ? `Estado de cuenta · ${parentDebitEntry.wallet.banco || parentDebitEntry.wallet.name}`
                : `Estado de cuenta · ${wb.wallet.name}`;

              // Detector inteligente x2 Bs para cuentas de paso
              const suspectPassThroughTxn = isPassThrough
                ? walletTransactions.find(
                    (t) =>
                      (t.currency === 'USD' && t.amount > 500) ||
                      (Number(t.amountUsd) > 1000 &&
                        Number(t.amountUsd) * activeRate > 400000)
                  ) || null
                : null;

              return (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
                  {/* Izquierda (8 cols): Estado de Cuenta Progresivo */}
                  <article className="lg:col-span-8 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl overflow-hidden flex flex-col">
                    {/* Alerta inteligente x2 Bs en cuentas de terceros/paso */}
                    {suspectPassThroughTxn &&
                      (() => {
                        const rateToFix =
                          suspectPassThroughTxn.exchangeRate &&
                          suspectPassThroughTxn.exchangeRate > 1
                            ? suspectPassThroughTxn.exchangeRate
                            : activeRate > 1
                              ? activeRate
                              : 450;
                        const realVesAmount =
                          suspectPassThroughTxn.currency === 'USD' &&
                          suspectPassThroughTxn.amount > 500
                            ? Number(suspectPassThroughTxn.amount.toFixed(2))
                            : Number(
                                (
                                  (suspectPassThroughTxn.amount ||
                                    suspectPassThroughTxn.amountUsd * rateToFix) /
                                  rateToFix
                                ).toFixed(2)
                              );
                        const realUsdAmount = Number(
                          (realVesAmount / rateToFix).toFixed(2)
                        );
                        return (
                          <div className="p-4 sm:p-5 bg-amber-500/10 border-b border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1 text-xs">
                              <div className="font-semibold text-[var(--warning-color)] flex items-center gap-1.5">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>
                                  Posible monto en Bolívares multiplicado x2 por la tasa BCV
                                </span>
                              </div>
                              <p className="text-[var(--text-primary)]">
                                <strong>«{suspectPassThroughTxn.description}»</strong>{' '}
                                registra{' '}
                                <strong className="font-mono-tabular">
                                  {displayMonto(
                                    suspectPassThroughTxn.amountUsd * rateToFix,
                                    'VES',
                                    locale
                                  )}
                                </strong>{' '}
                                y parece corresponder a{' '}
                                <strong className="font-mono-tabular">
                                  {displayMonto(realVesAmount, 'VES', locale)}
                                </strong>{' '}
                                (tasa {formatearTasa(rateToFix, locale)}).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleFixDoubleConvertedTxn(suspectPassThroughTxn)
                              }
                              className="px-3.5 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-black font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Corregir a {displayMonto(realVesAmount, 'VES', locale)} (≈{' '}
                              {displayMonto(realUsdAmount, 'USD', locale)})
                            </button>
                          </div>
                        );
                      })()}

                    {isPassThrough && wb.wallet.hidePassThroughHistory ? (
                      <div className="p-8 text-center space-y-2.5">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          Historial oculto para «{wb.wallet.name}»
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          El historial está oculto para mantener tu vista despejada. Puedes mostrarlo nuevamente cuando quieras.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAppData((prev) => ({
                              ...prev,
                              wallets: (prev.wallets || INITIAL_WALLETS).map((w) =>
                                w.id === wb.wallet.id
                                  ? { ...w, hidePassThroughHistory: false }
                                  : w
                              ),
                            }));
                            showToast('Historial visible en esta cuenta.', 'info');
                          }}
                          className="px-4 py-1.5 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] text-xs font-semibold cursor-pointer"
                        >
                          Mostrar historial
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Cabecera del Estado de Cuenta + Sub-Selector Débito/Crédito */}
                        <div className="p-5 sm:p-6 border-b border-[var(--border-hairline)] space-y-4">
                          <header className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex flex-col gap-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <h3 className="text-base sm:text-lg font-semibold text-[var(--text-primary)]">
                                  {statementTitle}
                                </h3>

                                {/* Sub-Selector Débito / Tarjeta(s) de Crédito del mismo banco */}
                                {hasBankIdentitySwitcher && parentDebitEntry && (
                                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                                    {(() => {
                                      const dIsVes =
                                        parentDebitEntry.wallet.currency === 'VES';
                                      const dCurr = dIsVes ? 'VES' : 'USD';
                                      const dAmt = dIsVes
                                        ? parentDebitEntry.saldoActualVes
                                        : parentDebitEntry.saldoActualUsd;
                                      const isDebitSelected =
                                        wb.wallet.id === parentDebitEntry.wallet.id;
                                      return (
                                        <button
                                          type="button"
                                          aria-pressed={isDebitSelected}
                                          onClick={() =>
                                            setSelectedWalletInspect(
                                              parentDebitEntry.wallet.id
                                            )
                                          }
                                          className={`px-3 py-1 rounded-full text-xs font-semibold font-mono-tabular transition-colors cursor-pointer ${
                                            isDebitSelected
                                              ? 'bg-[var(--pink-primary)] text-white'
                                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                          }`}
                                        >
                                          Débito ({displayMonto(dAmt, dCurr, locale)})
                                        </button>
                                      );
                                    })()}

                                    {linkedCardsInBank.map((cardItem) => {
                                      const isCardActive =
                                        wb.wallet.id === cardItem.wallet.id;
                                      const cIsVes =
                                        cardItem.wallet.currency === 'VES';
                                      const cCurr = cIsVes ? 'VES' : 'USD';
                                      return (
                                        <button
                                          key={cardItem.wallet.id}
                                          type="button"
                                          aria-pressed={isCardActive}
                                          onClick={() =>
                                            setSelectedWalletInspect(
                                              cardItem.wallet.id
                                            )
                                          }
                                          className={`px-3 py-1 rounded-full text-xs font-semibold font-mono-tabular transition-colors cursor-pointer ${
                                            isCardActive
                                              ? 'bg-[var(--pink-primary)] text-white'
                                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                          }`}
                                        >
                                          {cardItem.wallet.creditCardLabel ||
                                            'Crédito'}{' '}
                                          (
                                          {displayMonto(
                                            cardItem.creditAvailableNominal,
                                            cCurr,
                                            locale
                                          )}
                                          )
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              <span className="text-xs text-[var(--text-secondary)]">
                                {isCreditCardWallet
                                  ? 'Historial de consumos, pagos y abonos de la línea de crédito'
                                  : 'Movimientos con saldo progresivo actualizado'}{' '}
                                ·{' '}
                                <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                                  {filteredWalletStatementRows.length}
                                </span>{' '}
                                {filteredWalletStatementRows.length === 1
                                  ? 'operación'
                                  : 'operaciones'}
                              </span>
                            </div>

                            {/* Exportaciones y Equivalente */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={handleExportWalletPdf}
                                title="Descargar estado de cuenta en PDF"
                                className="px-3.5 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-rose-500/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5 text-[var(--expense-color)]" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleExportWalletExcel}
                                title="Descargar estado de cuenta en Excel (.xlsx)"
                                className="px-3.5 py-1.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-emerald-500/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--income-color)]" />
                                <span>Excel</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setShowStatementEquiv((prev) => !prev)
                                }
                                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                  showStatementEquiv
                                    ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border-[var(--border-hairline)]'
                                }`}
                              >
                                {showStatementEquiv ? 'Ocultar equiv.' : '$/Bs'}
                              </button>
                            </div>
                          </header>

                          {/* Barra compacta de filtros del estado de cuenta */}
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-1 border border-[var(--border-hairline)]">
                              <button
                                type="button"
                                onClick={() => setWalletStatementScope('all')}
                                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  walletStatementScope === 'all'
                                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Todo
                              </button>
                              <button
                                type="button"
                                onClick={() => setWalletStatementScope('month')}
                                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  walletStatementScope === 'month'
                                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Mes ({selectedMonth})
                              </button>
                            </div>

                            <div className="inline-flex rounded-full bg-[var(--surface-subtle)] p-1 border border-[var(--border-hairline)]">
                              <button
                                type="button"
                                onClick={() => setWalletStatementTypeFilter('all')}
                                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  walletStatementTypeFilter === 'all'
                                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-2xs'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Todos
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setWalletStatementTypeFilter('DEBITO')
                                }
                                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  walletStatementTypeFilter === 'DEBITO'
                                    ? 'bg-[var(--expense-bg)] text-[var(--expense-color)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Débitos
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setWalletStatementTypeFilter('CREDITO')
                                }
                                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                  walletStatementTypeFilter === 'CREDITO'
                                    ? 'bg-[var(--income-bg)] text-[var(--income-color)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Créditos
                              </button>
                            </div>

                            <div className="relative flex-1 min-w-[180px]">
                              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={walletStatementSearch}
                                onChange={(e) =>
                                  setWalletStatementSearch(e.target.value)
                                }
                                placeholder="Buscar descripción o ref..."
                                className="w-full pl-9 pr-3.5 py-1.5 text-xs bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-full focus:outline-none focus:border-[var(--pink-primary)]"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Editor en línea de movimiento */}
                        {editingStatementRow && (
                          <div className="p-5 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[var(--pink-primary)] inline-flex items-center gap-1.5">
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Editar movimiento</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setEditingStatementRow(null)}
                                className="p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                aria-label="Cerrar editor"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                                  Fecha y hora (orden)
                                </label>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <input
                                    type="date"
                                    value={editingStatementRow.dateInput}
                                    onChange={(e) =>
                                      setEditingStatementRow((prev) =>
                                        prev
                                          ? { ...prev, dateInput: e.target.value }
                                          : null
                                      )
                                    }
                                    className="w-full px-2 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                  />
                                  <input
                                    type="time"
                                    value={editingStatementRow.timeInput}
                                    onChange={(e) =>
                                      setEditingStatementRow((prev) =>
                                        prev
                                          ? { ...prev, timeInput: e.target.value }
                                          : null
                                      )
                                    }
                                    className="w-full px-2 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                  />
                                </div>
                              </div>

                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                                  Descripción
                                </label>
                                <input
                                  type="text"
                                  value={editingStatementRow.descriptionInput}
                                  onChange={(e) =>
                                    setEditingStatementRow((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            descriptionInput: e.target.value,
                                          }
                                        : null
                                    )
                                  }
                                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                />
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                                  Moneda
                                </label>
                                <select
                                  value={editingStatementRow.currencyInput}
                                  onChange={(e) =>
                                    setEditingStatementRow((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            currencyInput: e.target
                                              .value as CurrencyCode,
                                          }
                                        : null
                                    )
                                  }
                                  className="w-full px-2.5 py-2 text-xs font-semibold rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                >
                                  <option value="VES">VES (Bs)</option>
                                  <option value="USD">USD ($)</option>
                                </select>
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                                  Monto (
                                  {editingStatementRow.currencyInput === 'VES'
                                    ? 'Bs'
                                    : '$'}
                                  )
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={editingStatementRow.amountInput}
                                  onChange={(e) =>
                                    setEditingStatementRow((prev) =>
                                      prev
                                        ? { ...prev, amountInput: e.target.value }
                                        : null
                                    )
                                  }
                                  className="w-full px-3 py-2 text-xs font-mono-tabular font-bold rounded-xl bg-[var(--surface)] border border-[var(--pink-primary)] text-[var(--text-primary)]"
                                />
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                                  Tasa (Bs/$)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  value={editingStatementRow.exchangeRateInput}
                                  onChange={(e) =>
                                    setEditingStatementRow((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            exchangeRateInput: e.target.value,
                                          }
                                        : null
                                    )
                                  }
                                  className="w-full px-2.5 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface)] border border-[var(--border-input)] text-[var(--text-primary)]"
                                />
                                {(() => {
                                  const amt = Number(
                                    editingStatementRow.amountInput
                                  );
                                  const r = Number(
                                    String(
                                      editingStatementRow.exchangeRateInput || ''
                                    ).replace(',', '.')
                                  );
                                  if (
                                    !Number.isFinite(amt) ||
                                    amt <= 0 ||
                                    !Number.isFinite(r) ||
                                    r <= 0
                                  ) {
                                    return null;
                                  }
                                  return (
                                    <p className="text-[10px] font-mono-tabular text-[var(--text-secondary)] mt-1">
                                      ≈{' '}
                                      {editingStatementRow.currencyInput === 'VES'
                                        ? formatearMonto(amt / r, 'USD', locale)
                                        : formatearMonto(amt * r, 'VES', locale)}
                                    </p>
                                  );
                                })()}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div>
                                {Number(editingStatementRow.amountInput) > 1000 &&
                                  (Number(editingStatementRow.exchangeRateInput) ||
                                    activeRate) > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const r =
                                          Number(
                                            editingStatementRow.exchangeRateInput
                                          ) ||
                                          activeRate ||
                                          450;
                                        const divided = Number(
                                          (
                                            Number(
                                              editingStatementRow.amountInput
                                            ) / r
                                          ).toFixed(2)
                                        );
                                        setEditingStatementRow((prev) =>
                                          prev
                                            ? {
                                                ...prev,
                                                amountInput: String(divided),
                                                currencyInput: 'VES',
                                              }
                                            : null
                                        );
                                      }}
                                      className="px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-[var(--warning-color)] text-xs font-medium hover:bg-amber-500/25 cursor-pointer"
                                    >
                                      Dividir ÷{' '}
                                      {formatearTasa(
                                        Number(
                                          editingStatementRow.exchangeRateInput
                                        ) || activeRate,
                                        locale
                                      )}{' '}
                                      ={' '}
                                      {(
                                        Number(editingStatementRow.amountInput) /
                                        (Number(
                                          editingStatementRow.exchangeRateInput
                                        ) ||
                                          activeRate ||
                                          450)
                                      ).toFixed(2)}{' '}
                                      Bs
                                    </button>
                                  )}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingStatementRow(null)}
                                  className="px-3.5 py-1.5 rounded-full border border-[var(--border-input)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSaveEditedStatementRow}
                                  className="px-4 py-1.5 rounded-full bg-[var(--pink-primary)] text-white text-xs font-semibold hover:bg-[var(--pink-dark)] cursor-pointer"
                                >
                                  Guardar cambio
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Tabla Progresiva de Movimientos */}
                        {filteredWalletStatementRows.length === 0 ? (
                          <div className="p-10 text-center text-xs text-[var(--text-secondary)]">
                            No se encontraron movimientos para esta cuenta con el filtro actual.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)]">
                                  <th className="py-3 px-5 whitespace-nowrap w-[1%]">
                                    Fecha / Ref
                                  </th>
                                  <th className="py-3 px-4 w-full">Descripción</th>
                                  <th className="py-3 px-4 text-right whitespace-nowrap w-[1%]">
                                    Monto
                                  </th>
                                  <th className="py-3 px-4 text-right whitespace-nowrap w-[1%]">
                                    Saldo
                                  </th>
                                  <th className="py-3 px-5 text-right whitespace-nowrap w-[1%]">
                                    Acciones
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--border-divider)]">
                                {filteredWalletStatementRows.map((row) => {
                                  const isVesWallet =
                                    selectedWalletEntry.wallet.currency === 'VES';
                                  const isDebit = row.dcType === 'DEBITO';
                                  const isEditingThis =
                                    editingStatementRow?.rowId === row.id;

                                  return (
                                    <tr
                                      key={row.id}
                                      className={`transition-colors ${
                                        isEditingThis
                                          ? 'bg-[var(--pink-light)]/35'
                                          : 'hover:bg-[var(--surface-subtle)]/70'
                                      }`}
                                    >
                                      <td className="py-3.5 px-5 font-mono-tabular whitespace-nowrap">
                                        <div className="font-medium text-[var(--text-primary)]">
                                          {row.formattedDateTime}
                                        </div>
                                        <div className="text-[11px] text-[var(--text-secondary)]">
                                          Ref. {row.reference}
                                        </div>
                                      </td>

                                      <td className="py-3.5 px-4 text-[var(--text-primary)]">
                                        <div className="font-semibold leading-snug">
                                          {row.description}
                                        </div>
                                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                                          {isDebit ? 'Débito' : 'Crédito'}
                                          {row.subtitle ? ` · ${row.subtitle}` : ''}
                                        </div>
                                      </td>

                                      <td
                                        className={`py-3.5 px-4 text-right font-mono-tabular font-semibold whitespace-nowrap ${
                                          isDebit
                                            ? 'text-[var(--expense-color)]'
                                            : 'text-[var(--income-color)]'
                                        }`}
                                      >
                                        <div>
                                          {isDebit ? '-' : '+'}
                                          {displayMonto(
                                            row.amountNominal,
                                            isVesWallet ? 'VES' : 'USD',
                                            locale
                                          )}
                                        </div>
                                        {(showStatementEquiv ||
                                          (!isVesWallet && row.recordedRate)) && (
                                          <div className="text-[10px] font-normal text-[var(--text-secondary)] mt-0.5">
                                            ≈{' '}
                                            {displayMonto(
                                              row.secondaryEquiv,
                                              isVesWallet ? 'USD' : 'VES',
                                              locale
                                            )}
                                            {row.recordedRate && !isVesWallet ? (
                                              <span className="ml-1 opacity-80">
                                                · Tasa{' '}
                                                {formatearTasa(
                                                  row.recordedRate,
                                                  locale
                                                )}
                                              </span>
                                            ) : null}
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-3.5 px-4 text-right font-mono-tabular text-[var(--text-primary)] whitespace-nowrap">
                                        <div className="font-semibold">
                                          {displayMonto(
                                            row.saldoAfter,
                                            isVesWallet ? 'VES' : 'USD',
                                            locale
                                          )}
                                        </div>
                                        {showStatementEquiv && activeRate > 0 && (
                                          <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                                            ≈{' '}
                                            {displayMonto(
                                              isVesWallet
                                                ? row.saldoAfter / activeRate
                                                : row.saldoAfter * activeRate,
                                              isVesWallet ? 'USD' : 'VES',
                                              locale
                                            )}
                                          </div>
                                        )}
                                      </td>

                                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center justify-end gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleStartEditStatementRow(row)
                                            }
                                            title="Editar monto o descripción"
                                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleDeleteStatementRow(row)
                                            }
                                            title="Eliminar movimiento"
                                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--expense-bg)] transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}

                                {/* Fila de Saldo Inicial de Apertura */}
                                {walletStatementScope === 'all' &&
                                  walletStatementTypeFilter === 'all' &&
                                  !walletStatementSearch.trim() && (
                                    <tr className="bg-[var(--surface-subtle)]/50 text-[var(--text-secondary)]">
                                      <td className="py-3 px-5 font-mono-tabular whitespace-nowrap">
                                        Apertura
                                      </td>
                                      <td className="py-3 px-4 font-medium">
                                        Saldo inicial de apertura de cuenta
                                      </td>
                                      <td className="py-3 px-4 text-right font-mono-tabular">
                                        {displayMonto(
                                          wb.initialBalanceNominal,
                                          isVes ? 'VES' : 'USD',
                                          locale
                                        )}
                                      </td>
                                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[var(--text-primary)]">
                                        {displayMonto(
                                          wb.initialBalanceNominal,
                                          isVes ? 'VES' : 'USD',
                                          locale
                                        )}
                                      </td>
                                      <td className="py-3 px-5 text-right">
                                        {wb.initialBalanceNominal > 0 && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setAppData((prev) => ({
                                                ...prev,
                                                wallets: (
                                                  prev.wallets || INITIAL_WALLETS
                                                ).map((w) =>
                                                  w.id === wb.wallet.id
                                                    ? {
                                                        ...w,
                                                        initialBalanceUsd: 0,
                                                        initialBalanceVes: 0,
                                                      }
                                                    : w
                                                ),
                                              }));
                                              showToast(
                                                'Saldo inicial de apertura puesto en 0,00.',
                                                'info'
                                              );
                                            }}
                                            className="px-2.5 py-1 rounded-full text-[10px] font-medium bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--expense-color)] border border-[var(--border-hairline)] cursor-pointer"
                                          >
                                            Poner en 0
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  )}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {/* Movimientos pendientes programados en esta cuenta */}
                        {walletBankStatement.pendingRows.length > 0 && (
                          <div className="p-4 sm:p-5 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 space-y-2.5">
                            <div className="text-xs font-medium text-[var(--lavender-accent)] flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5" />
                              <span>
                                Pendientes en esta cuenta (
                                {walletBankStatement.pendingRows.length}) — Aún no descontados del saldo real
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {walletBankStatement.pendingRows.map((pt) => (
                                <div
                                  key={pt.id}
                                  className="px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex items-center justify-between text-xs"
                                >
                                  <div className="truncate pr-2">
                                    <span className="font-mono-tabular text-[var(--text-secondary)] mr-2">
                                      {pt.date}
                                    </span>
                                    <span className="font-medium text-[var(--text-primary)]">
                                      {pt.description}
                                    </span>
                                  </div>
                                  <span className="font-mono-tabular font-semibold text-[var(--lavender-accent)] shrink-0">
                                    {pt.type === 'income' ? '+' : '-'}
                                    {displayMonto(pt.amount, pt.currency, locale)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </article>

                  {/* Derecha (4 cols): Acciones Rápidas & Metadatos de la Cuenta */}
                  <aside className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl p-5 sm:p-6 flex flex-col gap-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
                        Acciones en {wb.wallet.name}
                      </h3>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditWallet(wb)}
                          className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAppData((prev) => ({
                              ...prev,
                              wallets: (prev.wallets || INITIAL_WALLETS).map(
                                (w) =>
                                  w.id === wb.wallet.id
                                    ? { ...w, active: !w.active }
                                    : w
                              ),
                            }))
                          }
                          title={wb.wallet.active ? 'Ocultar cuenta' : 'Activar cuenta'}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                        >
                          {wb.wallet.active ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Resumen compacto de saldo de la cuenta seleccionada */}
                    <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1.5">
                      {isCreditCardWallet ? (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Cupo disponible
                            </span>
                            <span className="text-base font-bold font-mono-tabular text-[var(--text-primary)]">
                              {displayMonto(
                                wb.creditAvailableNominal,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="text-[var(--text-secondary)]">
                              Utilizado (Por pagar)
                            </span>
                            <span
                              className={`font-mono-tabular font-semibold ${
                                wb.creditUsedNominal > 0
                                  ? 'text-[var(--expense-color)]'
                                  : 'text-[var(--income-color)]'
                              }`}
                            >
                              {displayMonto(
                                wb.creditUsedNominal,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                        </>
                      ) : isThirdParty ? (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Enviado este mes
                            </span>
                            <span className="text-base font-bold font-mono-tabular text-[var(--expense-color)]">
                              {displayMonto(
                                isVes ? wb.pasadoMesVes : wb.pasadoMesUsd,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="text-[var(--text-secondary)]">
                              Acumulado histórico
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {displayMonto(
                                isVes
                                  ? wb.acumuladoHistoricoVes
                                  : wb.acumuladoHistoricoUsdHistorico,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                        </>
                      ) : isPassThrough ? (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Volumen referencial
                            </span>
                            <span className="text-base font-bold font-mono-tabular text-[var(--lavender-accent)]">
                              {displayMonto(
                                isVes
                                  ? wb.ingresosCompletadosVes
                                  : wb.ingresosCompletadosUsd,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            Dinero de paso · Aislado de tu patrimonio personal
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Saldo disponible
                            </span>
                            <span
                              className={`text-base font-bold font-mono-tabular ${
                                primaryActual >= 0
                                  ? 'text-[var(--text-primary)]'
                                  : 'text-[var(--expense-color)]'
                              }`}
                            >
                              {displayMonto(
                                primaryActual,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                            <span>
                              ≈{' '}
                              {displayMonto(
                                secondaryActual,
                                isVes ? 'USD' : 'VES',
                                locale
                              )}
                            </span>
                            <span>
                              Proy.:{' '}
                              <strong className="text-[var(--lavender-accent)]">
                                {displayMonto(
                                  primaryProjected,
                                  isVes ? 'VES' : 'USD',
                                  locale
                                )}
                              </strong>
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Botones Principales Semánticos (2 columnas) */}
                    {isCreditCardWallet ? (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onNewTransaction(wb.wallet.id, 'expense')
                          }
                          className="py-2.5 px-3 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] border border-[var(--expense-color)]/25 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                          <span>Consumo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPayCreditCardTargetId(wb.wallet.id)}
                          className="py-2.5 px-3 rounded-xl bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/25 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Pagar tarjeta</span>
                        </button>
                      </div>
                    ) : isThirdParty ? (
                      <button
                        type="button"
                        onClick={() => onOpenThirdPartyReload(wb.wallet)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Pasar dinero / Recargar</span>
                      </button>
                    ) : isPassThrough ? (
                      <button
                        type="button"
                        onClick={() => onOpenThirdPartyReload(wb.wallet)}
                        className="w-full py-2.5 px-4 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Depositar / Pasar dinero</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => onNewTransaction(wb.wallet.id, 'income')}
                          className="py-2.5 px-3 rounded-xl bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/25 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Ingreso</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onNewTransaction(wb.wallet.id, 'expense')
                          }
                          className="py-2.5 px-3 rounded-xl bg-[var(--expense-bg)] text-[var(--expense-color)] border border-[var(--expense-color)]/25 hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                          <span>Gasto</span>
                        </button>
                      </div>
                    )}

                    {/* Filas de Acciones Secundarias con Chevron */}
                    <div className="flex flex-col gap-2">
                      {isCreditCardWallet ? (
                        <button
                          type="button"
                          onClick={() => onNewTransaction(wb.wallet.id, 'income')}
                          className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Plus className="w-4 h-4 text-[var(--income-color)]" />
                            <span>Reembolso / Abono directo</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openTransferForWallet(wb.wallet)}
                            className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <ArrowLeftRight className="w-4 h-4 text-[var(--pink-primary)]" />
                              <span>
                                {isThirdParty || isPassThrough
                                  ? 'Enviar con traspaso P2P'
                                  : 'Traspasar entre cuentas'}
                              </span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                          </button>

                          {!isThirdParty && !isPassThrough && (
                            <button
                              type="button"
                              onClick={() => openReconcileModal(wb)}
                              title="Ajustar saldo real cuando falte o sobre dinero por comisiones o redondeos"
                              className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-2.5">
                                <Scale className="w-4 h-4 text-[var(--lavender-accent)]" />
                                <span>Cuadrar saldo</span>
                              </span>
                              <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                            </button>
                          )}
                        </>
                      )}

                      {isBonusWallet && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenBonusCard(wb.wallet, 'load_bonus')
                            }
                            className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <Ticket className="w-4 h-4 text-[var(--pink-primary)]" />
                              <span>Cargar Bono</span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenBonusCard(wb.wallet, 'transfer_to_bank')
                            }
                            className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <Landmark className="w-4 h-4 text-[var(--pink-primary)]" />
                              <span>Vaciar a mi Banco</span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                          </button>
                        </>
                      )}

                      {!isCreditCardWallet &&
                        !isThirdParty &&
                        !isPassThrough &&
                        !isBonusWallet &&
                        !isCashWallet && (
                          <button
                            type="button"
                            onClick={() =>
                              handleStartCreateCreditCardForBank(wb.wallet)
                            }
                            className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <CreditCard className="w-4 h-4 text-amber-500" />
                              <span>Vincular tarjeta de crédito</span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                          </button>
                        )}

                      {!isCreditCardWallet &&
                        !isThirdParty &&
                        !isPassThrough &&
                        !isBonusWallet && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextCash = !isCashWallet;
                              setAppData((prev) => ({
                                ...prev,
                                wallets: (prev.wallets || INITIAL_WALLETS).map(
                                  (w) =>
                                    w.id === wb.wallet.id
                                      ? {
                                          ...w,
                                          isCash: nextCash,
                                          type: nextCash
                                            ? w.currency === 'VES'
                                              ? 'cash_ves'
                                              : 'cash_usd'
                                            : w.currency === 'VES'
                                              ? 'bank_ves'
                                              : 'digital_usd',
                                        }
                                      : w
                                ),
                              }));
                              showToast(
                                nextCash
                                  ? `"${wb.wallet.name}" marcada como Efectivo.`
                                  : `"${wb.wallet.name}" marcada como Cuenta Bancaria / Digital.`,
                                'info'
                              );
                            }}
                            className="w-full py-2.5 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-between text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <Banknote className="w-4 h-4 text-[var(--income-color)]" />
                              <span>
                                {isCashWallet
                                  ? 'Cuenta de Efectivo (cambiar)'
                                  : 'Marcar como Efectivo'}
                              </span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                          </button>
                        )}

                      {/* Controles exclusivos de Cuenta de Paso / Terceros */}
                      {isPassThrough && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const nextCur: CurrencyCode = isVes ? 'USD' : 'VES';
                              setAppData((prev) => ({
                                ...prev,
                                wallets: (prev.wallets || INITIAL_WALLETS).map(
                                  (w) =>
                                    w.id === wb.wallet.id
                                      ? { ...w, currency: nextCur }
                                      : w
                                ),
                              }));
                              showToast(
                                `Moneda de visualización cambiada a ${nextCur === 'VES' ? 'Bolívares (Bs)' : 'Dólares ($)'}.`,
                                'info'
                              );
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            Ver en {isVes ? 'USD ($)' : 'Bs'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const nextHide = !wb.wallet.hidePassThroughHistory;
                              setAppData((prev) => ({
                                ...prev,
                                wallets: (prev.wallets || INITIAL_WALLETS).map(
                                  (w) =>
                                    w.id === wb.wallet.id
                                      ? {
                                          ...w,
                                          hidePassThroughHistory: nextHide,
                                        }
                                      : w
                                ),
                              }));
                              showToast(
                                nextHide
                                  ? 'Historial ocultado en esta cuenta.'
                                  : 'Historial visible en esta cuenta.',
                                'info'
                              );
                            }}
                            className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            {wb.wallet.hidePassThroughHistory
                              ? 'Mostrar historial'
                              : 'Ocultar historial'}
                          </button>

                          {confirmClearPassThroughId === wb.wallet.id ? (
                            <div className="inline-flex items-center gap-1.5 bg-[var(--expense-bg)] border border-[var(--expense-color)]/30 px-2.5 py-1 rounded-full">
                              <span className="text-[11px] font-semibold text-[var(--expense-color)]">
                                ¿Limpiar todo?
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleClearPassThroughWallet(
                                    wb.wallet.id,
                                    wb.wallet.name
                                  )
                                }
                                className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Sí
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmClearPassThroughId(null)
                                }
                                className="px-2 py-0.5 rounded-full bg-[var(--surface)] text-[var(--text-secondary)] text-[11px] cursor-pointer"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmClearPassThroughId(wb.wallet.id)
                              }
                              className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[var(--expense-bg)] text-[var(--expense-color)] hover:opacity-90 cursor-pointer"
                            >
                              Poner en 0
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Metadatos y Especificaciones de la Cuenta */}
                    <div className="pt-4 border-t border-[var(--border-divider)] flex flex-col gap-2 text-xs">
                      {isCreditCardWallet ? (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Límite asignado
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {displayMonto(
                                wb.creditLimitNominal,
                                isVes ? 'VES' : 'USD',
                                locale
                              )}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Próximo corte
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {nextCutoffInfo
                                ? `Día ${wb.wallet.statementCutoffDay} (${nextCutoffInfo.dateIso})`
                                : 'No definido'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Límite de pago
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {nextDueInfo
                                ? `Día ${wb.wallet.paymentDueDay} (${nextDueInfo.daysUntil === 0 ? 'Hoy' : `en ${nextDueInfo.daysUntil}d`})`
                                : 'No definido'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Operaciones totales
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {wb.movimientosCompletadosCount +
                                wb.transferenciasCount}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          {!isThirdParty && !isPassThrough && (
                            <>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary)]">
                                  Comisión Pago Móvil
                                </span>
                                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                  {wb.wallet.comisionPagoMovil ??
                                    (isVes ? 0.3 : 0)}
                                  %
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary)]">
                                  Comisión Transferencia
                                </span>
                                <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                                  {wb.wallet.comisionTransferenciaTipo ===
                                    'percent' ||
                                  (wb.wallet.comisionTransferenciaTipo == null &&
                                    isBonusWallet)
                                    ? `${wb.wallet.comisionTransferencia ?? 1.5}%`
                                    : isVes
                                      ? `${wb.wallet.comisionTransferencia != null && wb.wallet.comisionTransferencia >= 1 ? wb.wallet.comisionTransferencia : 54} Bs`
                                      : '0 Bs'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[var(--text-secondary)]">
                                  Ingresos / Gastos
                                </span>
                                <span className="font-mono-tabular text-[11px]">
                                  <strong className="text-[var(--income-color)]">
                                    +
                                    {displayMonto(
                                      isVes
                                        ? wb.ingresosCompletadosVes
                                        : wb.ingresosCompletadosUsd,
                                      isVes ? 'VES' : 'USD',
                                      locale
                                    )}
                                  </strong>{' '}
                                  /{' '}
                                  <strong className="text-[var(--expense-color)]">
                                    -
                                    {displayMonto(
                                      isVes
                                        ? wb.gastosCompletadosVes
                                        : wb.gastosCompletadosUsd,
                                      isVes ? 'VES' : 'USD',
                                      locale
                                    )}
                                  </strong>
                                </span>
                              </div>
                            </>
                          )}
                          {(isThirdParty || isPassThrough) && (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary)]">
                                Beneficiario
                              </span>
                              <span className="font-semibold text-[var(--text-primary)] truncate">
                                {wb.wallet.beneficiaryName || 'Terceros'}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Movimientos totales
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {wb.movimientosCompletadosCount +
                                wb.movimientosPendientesCount}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">
                              Moneda base cuenta
                            </span>
                            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                              {isVes ? 'VES (Bs)' : `${wb.wallet.currency} ($)`}
                            </span>
                          </div>
                        </>
                      )}
                      {wb.wallet.notes && (
                        <p className="text-[11px] text-[var(--text-secondary)] pt-1.5 border-t border-[var(--border-divider)]/60">
                          {wb.wallet.notes}
                        </p>
                      )}
                    </div>
                  </aside>
                </section>
              );
            })()
          ) : (
            <div className="p-10 text-center bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] space-y-3">
              <p className="text-xs text-[var(--text-secondary)]">
                Aún no tienes cuentas registradas.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setActiveViewTab('form');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-[var(--pink-primary)] text-white cursor-pointer"
              >
                Crear primera cuenta
              </button>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISTA 2: TRASPASOS Y CONVERSIÓN ENTRE CUENTAS                         */}
      {/* ===================================================================== */}
      {activeViewTab === 'transfer' && (
        <WalletTransferSection
          appData={appData}
          setAppData={setAppData}
          resumenBilleteras={resumenBilleteras}
          effectiveConversionRate={effectiveConversionRate}
          locale={locale}
          showToast={showToast}
          preselectedSourceWalletId={transferPreselectedSourceId}
          preselectedDestWalletId={transferPreselectedDestId}
        />
      )}

      {/* ===================================================================== */}
      {/* VISTA 3: ORDEN PERSONALIZADO DE CUENTAS                               */}
      {/* ===================================================================== */}
      {activeViewTab === 'reorder' && (
        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Orden de tus cuentas
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Arrastra las filas o elige la posición (1º, 2º, 3º...) para definir el orden en tu Dashboard, listados y formularios.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveViewTab('single')}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--pink-primary)] text-white hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Listo, volver a cuentas</span>
            </button>
          </div>

          <div className="divide-y divide-[var(--border-divider)]">
            {resumenBilleteras.map((wb, index) => {
              const isVes = wb.wallet.currency === 'VES';
              const isThirdParty = Boolean(
                wb.wallet.isThirdPartyExpenseAccount
              );
              const isPassThrough = Boolean(wb.wallet.isPassThroughAccount);
              const shownAmt = isThirdParty
                ? isVes
                  ? wb.pasadoMesVes
                  : wb.pasadoMesUsd
                : isVes
                  ? wb.saldoActualVes
                  : wb.saldoActualUsd;
              const isDragTarget = dragOverWalletId === wb.wallet.id;

              return (
                <div
                  key={wb.wallet.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', wb.wallet.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverWalletId !== wb.wallet.id) {
                      setDragOverWalletId(wb.wallet.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverWalletId === wb.wallet.id) {
                      setDragOverWalletId(null);
                    }
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverWalletId(null);
                    const draggedId = e.dataTransfer.getData('text/plain');
                    moveWalletBeforeOrAfterTarget(draggedId, wb.wallet.id);
                  }}
                  className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-grab active:cursor-grabbing transition-colors ${
                    isDragTarget
                      ? 'bg-[var(--pink-light)]/35'
                      : 'hover:bg-[var(--surface-subtle)]/60'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <GripVertical className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="w-8 h-8 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] font-mono-tabular font-bold text-xs text-[var(--text-primary)] flex items-center justify-center shrink-0">
                      {index + 1}º
                    </span>
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: wb.wallet.color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {wb.wallet.name}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)]">
                          · {wb.wallet.currency}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{wb.wallet.banco || kindLabels[wb.wallet.type]}</span>
                        {isThirdParty && (
                          <span>
                            · Familiar ({wb.wallet.beneficiaryName || 'Tercero'})
                          </span>
                        )}
                        {isPassThrough && <span>· Dinero de paso</span>}
                        {!wb.wallet.active && <span>· Inactiva</span>}
                        <span>·</span>
                        <span className="font-mono-tabular font-medium text-[var(--text-primary)]">
                          {displayMonto(
                            shownAmt,
                            isVes ? 'VES' : 'USD',
                            locale
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      {resumenBilleteras.map((_, posIdx) => {
                        const isCurrentPos = posIdx === index;
                        return (
                          <button
                            key={posIdx}
                            type="button"
                            onClick={() =>
                              moveWalletToPosition(wb.wallet.id, posIdx, true)
                            }
                            disabled={isCurrentPos}
                            className={`w-7 h-7 rounded-lg text-[11px] font-mono-tabular font-semibold border transition-colors ${
                              isCurrentPos
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] cursor-default'
                                : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--pink-primary)] border-[var(--border-hairline)]'
                            }`}
                            title={`Mover a posición ${posIdx + 1}º`}
                          >
                            {posIdx + 1}º
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          moveWalletToPosition(wb.wallet.id, index - 1, true)
                        }
                        disabled={index === 0}
                        className="p-2 rounded-lg bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] disabled:opacity-35 disabled:cursor-not-allowed"
                        title="Subir una posición"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          moveWalletToPosition(wb.wallet.id, index + 1, true)
                        }
                        disabled={index === resumenBilleteras.length - 1}
                        className="p-2 rounded-lg bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] disabled:opacity-35 disabled:cursor-not-allowed"
                        title="Bajar una posición"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VISTA 4: FORMULARIO CREAR / EDITAR CUENTA                             */}
      {/* ===================================================================== */}
      {activeViewTab === 'form' && (() => {
        const hasAutoCommissions =
          Number(comisionPagoMovilStr) > 0 ||
          Number(comisionTransferenciaStr) > 0;
        const COLOR_SWATCHES = [
          { hex: '#F59E0B', label: 'Dorado' },
          { hex: '#10B981', label: 'Verde' },
          { hex: '#3B82F6', label: 'Azul' },
          { hex: '#EC4899', label: 'Rosa' },
          { hex: '#8B5CF6', label: 'Violeta' },
          { hex: '#64748B', label: 'Neutro' },
        ];
        const BANK_PRESETS = [
          {
            name: 'Efectivo (Bs)',
            rawName: '',
            pm: '0',
            tr: '0',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'cash_ves' as const,
            bonus: false,
            cash: true,
          },
          {
            name: 'Efectivo ($)',
            rawName: '',
            pm: '0',
            tr: '0',
            trTipo: 'fixed_ves' as const,
            curr: 'USD',
            type: 'cash_usd' as const,
            bonus: false,
            cash: true,
          },
          {
            name: 'Todoticket Integral',
            rawName: 'Todoticket Integral',
            pm: '0',
            tr: '1.5',
            trTipo: 'percent' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: true,
            cash: false,
          },
          {
            name: 'Mercantil',
            rawName: 'Mercantil',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'Venezuela',
            rawName: 'Banco de Venezuela',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'Banesco',
            rawName: 'Banesco',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'Provincial',
            rawName: 'BBVA Provincial',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'Bancamiga',
            rawName: 'Bancamiga',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'BNC',
            rawName: 'BNC',
            pm: '0.3',
            tr: '54',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'bank_ves' as const,
            bonus: false,
            cash: false,
          },
          {
            name: 'Mercantil Visa Dorada',
            rawName: 'Mercantil',
            pm: '0',
            tr: '0',
            trTipo: 'fixed_ves' as const,
            curr: 'VES',
            type: 'credit_card' as const,
            bonus: false,
            cash: false,
            creditCard: true,
          },
          {
            name: 'Zelle / USD',
            rawName: 'Zelle / USD',
            pm: '0',
            tr: '0',
            trTipo: 'fixed_ves' as const,
            curr: 'USD',
            type: 'digital_usd' as const,
            bonus: false,
            cash: false,
          },
        ];

        return (
          <div className="w-full max-w-5xl mx-auto">
            <form
              onSubmit={handleSaveWallet}
              className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] overflow-hidden shadow-xs"
            >
              {/* Cabecera del Formulario */}
              <div className="px-6 sm:px-7 py-5 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4">
                <div className="flex flex-col gap-1 min-w-0">
                  <h2 className="text-xl sm:text-[22px] font-bold tracking-tight text-[var(--text-primary)] leading-snug">
                    {editingWallet
                      ? `Editar cuenta: ${editingWallet.name}`
                      : 'Nueva billetera o cuenta'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    Configura la moneda, saldo inicial, comisiones bancarias automáticas y comportamiento especial.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setActiveViewTab('single');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Volver</span>
                </button>
              </div>

              {/* Cuerpo en 2 Columnas (7 / 5) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
                {/* COLUMNA IZQUIERDA (7 cols): Identidad, Saldo Inicial y Comisiones */}
                <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col gap-5">
                  {/* Nombre de la cuenta */}
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="wallet-form-name"
                      className="text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Nombre de la cuenta o billetera *
                    </label>
                    <input
                      id="wallet-form-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ej. Banco Mercantil Bs, Zelle Personal, Binance USDT..."
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)] transition-colors"
                    />
                  </div>

                  {/* Banco o plataforma + Atajos rápidos */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="wallet-form-bank"
                        className="text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Banco o plataforma (opcional)
                      </label>
                      <span className="text-[11px] font-semibold text-[var(--pink-primary)]">
                        Atajos con comisiones preconfiguradas
                      </span>
                    </div>
                    <input
                      id="wallet-form-bank"
                      type="text"
                      value={banco}
                      onChange={(e) => setBanco(e.target.value)}
                      disabled={isCash}
                      placeholder={
                        isCash
                          ? 'No aplica (Dinero en efectivo)'
                          : 'Ej. Mercantil, Banesco, Binance, Todoticket...'
                      }
                      className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 disabled:opacity-50 focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)] transition-colors"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {BANK_PRESETS.map((b) => {
                        const isCreditPreset = Boolean(
                          'creditCard' in b && b.creditCard
                        );
                        const isSelectedPreset = isCreditPreset
                          ? isCreditCard &&
                            banco.toLowerCase().includes('mercantil')
                          : b.cash
                            ? isCash && currency === b.curr
                            : b.bonus
                              ? isBonusCard
                              : !isCash &&
                                !isCreditCard &&
                                !isBonusCard &&
                                banco.trim().toLowerCase() ===
                                  b.rawName.toLowerCase() &&
                                currency === b.curr;

                        return (
                          <button
                            key={b.name}
                            type="button"
                            onClick={() => {
                              setBanco(b.rawName);
                              if (isCreditPreset) {
                                setIsCreditCard(true);
                                setIsCash(false);
                                setIsBonusCard(false);
                                setIsThirdPartyExpenseAccount(false);
                                setIsPassThroughAccount(false);
                                setName('Mercantil · Visa Dorada');
                                setCreditCardLabel('Visa Dorada');
                                setCreditLimitStr('200000');
                                setInitialBalanceStr('0');
                                setStatementCutoffDayStr('15');
                                setPaymentDueDayStr('25');
                                const mercantilDebit =
                                  linkableDebitWallets.find(
                                    (w) =>
                                      (w.banco || w.name)
                                        .toLowerCase()
                                        .includes('mercantil') &&
                                      w.currency === 'VES'
                                  );
                                if (mercantilDebit) {
                                  setLinkedBankWalletId(mercantilDebit.id);
                                }
                                setColor('#F59E0B');
                              } else if (b.cash) {
                                setIsCreditCard(false);
                                setName(
                                  b.curr === 'VES'
                                    ? 'Efectivo en Bolívares (Bs)'
                                    : 'Efectivo en Dólares ($)'
                                );
                                setColor('#10B981');
                              } else {
                                setIsCreditCard(false);
                                if (!name || name === banco || isCash) {
                                  setName(
                                    `${b.rawName} ${b.curr === 'VES' ? '(Bs)' : '(USD)'}`
                                  );
                                }
                              }
                              setComisionPagoMovilStr(b.pm);
                              setComisionTransferenciaTipo(b.trTipo);
                              setComisionTransferenciaStr(b.tr);
                              setCurrency(b.curr as CurrencyCode);
                              setWalletType(b.type);
                              setIsBonusCard(b.bonus);
                              setIsCash(b.cash);
                              if (b.bonus) setColor('#8B5CF6');
                            }}
                            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors whitespace-nowrap ${
                              isSelectedPreset
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)] shadow-2xs'
                                : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                            }`}
                          >
                            {b.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tipo de cuenta & Moneda principal */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="wallet-form-type"
                        className="text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Tipo de cuenta
                      </label>
                      <select
                        id="wallet-form-type"
                        value={walletType}
                        onChange={(e) => {
                          const nextType = e.target.value as WalletKind;
                          setWalletType(nextType);
                          if (nextType === 'credit_card') {
                            setIsCreditCard(true);
                            setIsCash(false);
                            setIsBonusCard(false);
                            setIsThirdPartyExpenseAccount(false);
                            setIsPassThroughAccount(false);
                            setComisionPagoMovilStr('0');
                            setComisionTransferenciaStr('0');
                          } else if (
                            nextType === 'cash_ves' ||
                            nextType === 'cash_usd'
                          ) {
                            setIsCreditCard(false);
                            setIsCash(true);
                            setIsBonusCard(false);
                            setComisionPagoMovilStr('0');
                            setComisionTransferenciaStr('0');
                          } else {
                            setIsCreditCard(false);
                            setIsCash(false);
                          }
                          if (
                            nextType === 'bank_ves' ||
                            nextType === 'cash_ves'
                          ) {
                            setCurrency('VES');
                          } else if (
                            nextType === 'digital_usd' ||
                            nextType === 'bank_usd' ||
                            nextType === 'cash_usd'
                          ) {
                            if (currency === 'VES') setCurrency('USD');
                          }
                        }}
                        className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                      >
                        <option value="digital_usd">
                          Zelle / Binance / Digital USD / USDT
                        </option>
                        <option value="bank_ves">
                          Banco Nacional (Bs / Pago Móvil)
                        </option>
                        <option value="bank_usd">Cuenta Bancaria USD</option>
                        <option value="credit_card">
                          Tarjeta de Crédito (Línea rotativa)
                        </option>
                        <option value="cash_usd">Efectivo USD ($)</option>
                        <option value="cash_ves">Efectivo Bs (VES)</option>
                        <option value="other">Otra</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="wallet-form-currency"
                        className="text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Moneda principal
                      </label>
                      <select
                        id="wallet-form-currency"
                        value={currency}
                        onChange={(e) => {
                          const nextCurr = e.target.value as CurrencyCode;
                          setCurrency(nextCurr);
                          if (isCash) {
                            setWalletType(
                              nextCurr === 'VES' ? 'cash_ves' : 'cash_usd'
                            );
                          }
                        }}
                        className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                      >
                        <option value="USD">USD ($) — Dólares</option>
                        <option value="VES">VES (Bs) — Bolívares</option>
                        <option value="USDT">USDT — Cripto</option>
                      </select>
                    </div>
                  </div>

                  {/* Caja de Saldo Inicial */}
                  <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="wallet-form-balance"
                        className="text-[13px] font-semibold text-[var(--text-primary)]"
                      >
                        {isCreditCard
                          ? `Deuda inicial consumida (${currency === 'VES' ? 'Bs' : currency})`
                          : `Saldo inicial (${currency === 'VES' ? 'Bs' : currency})`}
                      </label>
                      <div className="inline-flex items-center p-0.5 rounded-full bg-[var(--surface)] border border-[var(--border-hairline)]">
                        <button
                          type="button"
                          onClick={() => setCurrency('VES')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                            currency === 'VES'
                              ? 'bg-[var(--pink-primary)] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          En Bs
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrency('USD')}
                          className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                            currency !== 'VES'
                              ? 'bg-[var(--income-color)] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          En USD
                        </button>
                      </div>
                    </div>

                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-sm font-bold font-mono-tabular text-[var(--text-secondary)]">
                        {currency === 'VES' ? 'Bs' : '$'}
                      </span>
                      <input
                        id="wallet-form-balance"
                        type="number"
                        step="0.01"
                        value={initialBalanceStr}
                        onChange={(e) => setInitialBalanceStr(e.target.value)}
                        placeholder={
                          currency === 'VES' ? 'Ej. 5000.00' : 'Ej. 150.00'
                        }
                        className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] pl-10 pr-4 py-2.5 text-base font-bold font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                      />
                    </div>

                    {currency === 'VES' && (
                      <UsdToVesHelper
                        officialRate={appData.settings.lastOfficialRate}
                        defaultManualRate={appData.settings.defaultExchangeRate}
                        currentRate={activeRate}
                        locale={locale}
                        compact
                        onApplyVesAmount={(vesStr) => {
                          setInitialBalanceStr(vesStr);
                        }}
                      />
                    )}

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">
                        Equivalente en{' '}
                        {currency === 'VES'
                          ? 'Dólares (USD)'
                          : 'Bolívares (Bs)'}
                        :
                      </span>
                      <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                        ≈{' '}
                        {currency === 'VES'
                          ? displayMonto(
                              activeRate > 0
                                ? parsedInitialNumber / activeRate
                                : 0,
                              'USD',
                              locale
                            )
                          : displayMonto(
                              parsedInitialNumber * activeRate,
                              'VES',
                              locale
                            )}
                      </span>
                    </div>
                  </div>

                  {/* Caja de Comisiones Bancarias Automáticas */}
                  <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hasAutoCommissions}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setComisionPagoMovilStr('0.3');
                              setComisionTransferenciaTipo('fixed_ves');
                              setComisionTransferenciaStr('54');
                            } else {
                              setComisionPagoMovilStr('0');
                              setComisionTransferenciaStr('0');
                            }
                          }}
                          className="rounded border-[var(--border-input)] accent-[var(--pink-primary)]"
                        />
                        <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                          Comisiones bancarias automáticas
                        </span>
                      </label>
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Aplica en egresos y traspasos
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                      <div className="flex flex-col gap-1.5">
                        <label
                          htmlFor="wallet-pago-movil-fee"
                          className="text-xs font-medium text-[var(--text-secondary)]"
                        >
                          % Pago Móvil (mín. 14 Bs)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            id="wallet-pago-movil-fee"
                            type="number"
                            step="0.01"
                            min="0"
                            value={comisionPagoMovilStr}
                            onChange={(e) =>
                              setComisionPagoMovilStr(e.target.value)
                            }
                            placeholder="0.3"
                            className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-3.5 py-2 pr-8 text-sm font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                          />
                          <span className="absolute right-3.5 text-xs font-semibold text-[var(--text-secondary)]">
                            %
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="wallet-transfer-fee"
                            className="text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Transferencia otro banco
                          </label>
                          <div className="inline-flex items-center rounded-full bg-[var(--surface)] border border-[var(--border-hairline)] p-0.5 text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                setComisionTransferenciaTipo('percent');
                                if (
                                  comisionTransferenciaStr === '54' ||
                                  comisionTransferenciaStr === '0'
                                ) {
                                  setComisionTransferenciaStr('1.5');
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full font-semibold transition-colors ${
                                comisionTransferenciaTipo === 'percent'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              %
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setComisionTransferenciaTipo('fixed_ves');
                                if (
                                  Number(comisionTransferenciaStr) < 5 &&
                                  currency === 'VES'
                                ) {
                                  setComisionTransferenciaStr('54');
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full font-semibold transition-colors ${
                                comisionTransferenciaTipo === 'fixed_ves'
                                  ? 'bg-[var(--pink-primary)] text-white'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              Bs
                            </button>
                          </div>
                        </div>
                        <div className="relative flex items-center">
                          <input
                            id="wallet-transfer-fee"
                            type="number"
                            step="0.01"
                            min="0"
                            value={comisionTransferenciaStr}
                            onChange={(e) =>
                              setComisionTransferenciaStr(e.target.value)
                            }
                            placeholder={
                              comisionTransferenciaTipo === 'percent'
                                ? '1.5'
                                : '54.00'
                            }
                            className="w-full rounded-xl bg-[var(--surface)] border border-[var(--border-input)] px-3.5 py-2 pr-9 text-sm font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                          />
                          <span className="absolute right-3.5 text-xs font-semibold text-[var(--text-secondary)]">
                            {comisionTransferenciaTipo === 'percent'
                              ? '%'
                              : 'Bs'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Color identificador & Notas opcionales */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[var(--text-secondary)]">
                        Color identificador
                      </span>
                      <div className="flex items-center justify-between gap-2 h-11 px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)]">
                        <div className="flex items-center gap-2">
                          {COLOR_SWATCHES.map((swatch) => {
                            const isActive =
                              color.toLowerCase() === swatch.hex.toLowerCase();
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                aria-label={`Color ${swatch.label}`}
                                onClick={() => setColor(swatch.hex)}
                                className={`w-5 h-5 rounded-full transition-transform hover:scale-110 ${
                                  isActive
                                    ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--surface-subtle)] scale-110'
                                    : ''
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              />
                            );
                          })}
                        </div>
                        <label
                          title="Elegir otro color personalizado"
                          className="relative inline-flex items-center justify-center w-6 h-6 rounded-full border border-[var(--border-hairline)] overflow-hidden cursor-pointer shrink-0"
                          style={{ backgroundColor: color }}
                        >
                          <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                            aria-label="Selector de color personalizado"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="wallet-form-notes"
                        className="text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Notas opcionales
                      </label>
                      <input
                        id="wallet-form-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ej. Cuenta principal Bs..."
                        className="w-full h-11 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/70 focus:outline-none focus:border-[var(--pink-primary)] focus:ring-1 focus:ring-[var(--pink-primary)]"
                      />
                    </div>
                  </div>
                </div>

                {/* COLUMNA DERECHA (5 cols): Comportamiento Especial y Acciones */}
                <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-6 bg-[var(--surface)]">
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1 mb-1">
                      <span className="text-[15px] font-bold text-[var(--text-primary)]">
                        Comportamiento especial (opcional)
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        Define si esta cuenta afecta tu saldo libre o tiene reglas de crédito o bonos.
                      </span>
                    </div>

                    {/* 1. Dinero físico en Efectivo */}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                        isCash
                          ? 'bg-[var(--income-bg)]/40 border-[var(--income-color)]/50'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isCash}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsCash(checked);
                            if (checked) {
                              setIsCreditCard(false);
                              setIsBonusCard(false);
                              setIsThirdPartyExpenseAccount(false);
                              setIsPassThroughAccount(false);
                              setBanco('');
                              setComisionPagoMovilStr('0');
                              setComisionTransferenciaStr('0');
                              if (currency === 'VES') {
                                setWalletType('cash_ves');
                                if (
                                  !name ||
                                  name === 'Todoticket Integral (Bs)'
                                ) {
                                  setName('Efectivo en Bolívares (Bs)');
                                }
                              } else {
                                setWalletType('cash_usd');
                                if (
                                  !name ||
                                  name === 'Todoticket Integral (Bs)'
                                ) {
                                  setName('Efectivo en Dólares ($)');
                                }
                              }
                              setColor('#10B981');
                            } else {
                              setWalletType(
                                currency === 'VES' ? 'bank_ves' : 'digital_usd'
                              );
                            }
                          }}
                          className="mt-0.5 rounded accent-[var(--income-color)]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <Banknote className="w-4 h-4 text-[var(--income-color)] shrink-0" />
                            <span>Dinero físico en Efectivo ($ o Bs)</span>
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Separa tu saldo en efectivo del saldo en cuentas bancarias en el Dashboard.
                          </span>
                        </div>
                      </label>

                      {isCash && (
                        <div className="grid grid-cols-2 gap-2 pl-7">
                          <button
                            type="button"
                            onClick={() => {
                              setCurrency('VES');
                              setWalletType('cash_ves');
                              if (
                                !name ||
                                name === 'Efectivo en Dólares ($)' ||
                                name === 'Efectivo USD ($)'
                              ) {
                                setName('Efectivo en Bolívares (Bs)');
                              }
                            }}
                            className={`py-1.5 px-2.5 rounded-full text-xs font-semibold border transition-colors ${
                              currency === 'VES'
                                ? 'bg-[var(--pink-primary)] text-white border-[var(--pink-primary)]'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            Efectivo en Bs
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCurrency('USD');
                              setWalletType('cash_usd');
                              if (
                                !name ||
                                name === 'Efectivo en Bolívares (Bs)' ||
                                name === 'Efectivo Bs'
                              ) {
                                setName('Efectivo en Dólares ($)');
                              }
                            }}
                            className={`py-1.5 px-2.5 rounded-full text-xs font-semibold border transition-colors ${
                              currency !== 'VES'
                                ? 'bg-[var(--income-color)] text-white border-[var(--income-color)]'
                                : 'bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
                            }`}
                          >
                            Efectivo en Dólares ($)
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 2. Tarjeta de Crédito / Línea rotativa */}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors space-y-3 ${
                        isCreditCard
                          ? 'bg-[var(--pink-light)]/40 border-[var(--pink-primary)]/50'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isCreditCard}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsCreditCard(checked);
                            if (checked) {
                              setWalletType('credit_card');
                              setIsCash(false);
                              setIsBonusCard(false);
                              setIsThirdPartyExpenseAccount(false);
                              setIsPassThroughAccount(false);
                              setComisionPagoMovilStr('0');
                              setComisionTransferenciaStr('0');
                              if (
                                !creditLimitStr ||
                                Number(creditLimitStr) <= 0
                              ) {
                                setCreditLimitStr(
                                  currency === 'VES' ? '200000' : '200'
                                );
                              }
                              if (!creditCardLabel) {
                                setCreditCardLabel('Visa Dorada');
                              }
                              if (color === '#7C6A96') setColor('#F59E0B');
                            } else if (walletType === 'credit_card') {
                              setWalletType(
                                currency === 'VES' ? 'bank_ves' : 'digital_usd'
                              );
                            }
                          }}
                          className="mt-0.5 rounded accent-[var(--pink-primary)]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                            <span>Tarjeta de Crédito / Línea rotativa</span>
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Lleva límite, cupo disponible, consumos y pagos sin inflar tu dinero propio disponible.
                          </span>
                        </div>
                      </label>

                      {isCreditCard && (
                        <div className="pl-7 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                                Límite ({currency === 'VES' ? 'Bs' : currency}) *
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="0.01"
                                min="1"
                                value={creditLimitStr}
                                onChange={(e) =>
                                  setCreditLimitStr(e.target.value)
                                }
                                placeholder={
                                  currency === 'VES' ? '200000' : '200'
                                }
                                className="w-full px-3 py-2 text-xs font-mono-tabular font-bold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                                Producto / Etiqueta
                              </label>
                              <input
                                type="text"
                                value={creditCardLabel}
                                onChange={(e) =>
                                  setCreditCardLabel(e.target.value)
                                }
                                placeholder="Ej. Visa Dorada..."
                                className="w-full px-3 py-2 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                                Día corte (1-31)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="31"
                                value={statementCutoffDayStr}
                                onChange={(e) =>
                                  setStatementCutoffDayStr(e.target.value)
                                }
                                placeholder="Ej. 15"
                                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                                Día pago (1-31)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="31"
                                value={paymentDueDayStr}
                                onChange={(e) =>
                                  setPaymentDueDayStr(e.target.value)
                                }
                                placeholder="Ej. 25"
                                className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                              Agrupar con cuenta débito del mismo banco
                            </label>
                            <select
                              value={linkedBankWalletId}
                              onChange={(e) => {
                                const nextId = e.target.value;
                                setLinkedBankWalletId(nextId);
                                const matched = linkableDebitWallets.find(
                                  (w) => w.id === nextId
                                );
                                if (matched && !banco.trim()) {
                                  setBanco(matched.banco || matched.name);
                                }
                              }}
                              className="w-full px-3 py-2 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                            >
                              <option value="">
                                Independiente (o agrupar por nombre)
                              </option>
                              {linkableDebitWallets.map((w) => (
                                <option key={w.id} value={w.id}>
                                  {w.name} ({w.currency})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3. Tarjeta de Bonos / Beneficios (Todoticket) */}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors ${
                        isBonusCard
                          ? 'bg-[var(--lavender-soft)]/50 border-[var(--lavender-accent)]/50'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isBonusCard}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsBonusCard(checked);
                            if (checked) {
                              setIsCreditCard(false);
                              setIsThirdPartyExpenseAccount(false);
                              setIsPassThroughAccount(false);
                              setIsCash(false);
                              if (!banco) setBanco('Todoticket Integral');
                              if (!name) setName('Todoticket Integral (Bs)');
                              setCurrency('VES');
                              setWalletType('bank_ves');
                              setComisionTransferenciaTipo('percent');
                              if (
                                comisionTransferenciaStr === '54' ||
                                comisionTransferenciaStr === '0.12' ||
                                comisionTransferenciaStr === '0'
                              ) {
                                setComisionTransferenciaStr('1.5');
                              }
                              setColor('#8B5CF6');
                            }
                          }}
                          className="mt-0.5 rounded accent-[var(--pink-primary)]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <Ticket className="w-4 h-4 text-[var(--lavender-accent)] shrink-0" />
                            <span>Tarjeta de Bonos / Beneficios (Todoticket)</span>
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Habilita accesos rápidos para Cargar Bono y Vaciar a tu banco con comisión.
                          </span>
                        </div>
                      </label>
                    </div>

                    {/* 4. Cuenta de gastos familiar (Mamá / Otro) */}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                        isThirdPartyExpenseAccount
                          ? 'bg-[var(--pink-light)]/40 border-[var(--pink-primary)]/50'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isThirdPartyExpenseAccount}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsThirdPartyExpenseAccount(checked);
                            if (checked) {
                              setIsCreditCard(false);
                              setIsPassThroughAccount(false);
                              if (!beneficiaryName) setBeneficiaryName('Mamá');
                            }
                          }}
                          className="mt-0.5 rounded accent-[var(--pink-primary)]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <Users className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                            <span>Cuenta de gastos familiar (Mamá / Otro)</span>
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            No suma a tu saldo disponible, registra cada recarga como gasto y lleva acumulado histórico.
                          </span>
                        </div>
                      </label>

                      {isThirdPartyExpenseAccount && (
                        <div className="pl-7">
                          <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                            Nombre del familiar o beneficiario
                          </label>
                          <input
                            type="text"
                            value={beneficiaryName}
                            onChange={(e) =>
                              setBeneficiaryName(e.target.value)
                            }
                            placeholder="Ej. Mamá, Papá..."
                            className="w-full px-3 py-1.5 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                          />
                        </div>
                      )}
                    </div>

                    {/* 5. Cuenta de Terceros / Dinero de Paso */}
                    <div
                      className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                        isPassThroughAccount
                          ? 'bg-[var(--lavender-soft)]/40 border-[var(--lavender-accent)]/50'
                          : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPassThroughAccount}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setIsPassThroughAccount(checked);
                            if (checked) {
                              setIsCreditCard(false);
                              setIsThirdPartyExpenseAccount(false);
                              setIsCash(false);
                              setIsBonusCard(false);
                              if (!name.trim()) {
                                setName('Cuenta de Terceros (Amigos / App)');
                              }
                              if (!beneficiaryName.trim()) {
                                setBeneficiaryName('Amigos / Terceros');
                              }
                            }
                          }}
                          className="mt-0.5 rounded accent-[var(--pink-primary)]"
                        />
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <ArrowLeftRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                            <span>Cuenta de Terceros / Dinero de Paso</span>
                          </span>
                          <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                            Para créditos o dinero de terceros; nunca altera tu saldo disponible ni ingresos reales.
                          </span>
                        </div>
                      </label>

                      {isPassThroughAccount && (
                        <div className="space-y-2.5 pl-7">
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--text-primary)] mb-1">
                              Beneficiario o uso
                            </label>
                            <input
                              type="text"
                              value={beneficiaryName}
                              onChange={(e) =>
                                setBeneficiaryName(e.target.value)
                              }
                              placeholder="Ej. Amigos, Carlos, Cuenta Externa..."
                              className="w-full px-3 py-1.5 text-xs bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] rounded-xl"
                            />
                          </div>
                          <label className="flex items-center gap-2 cursor-pointer text-xs text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={hidePassThroughHistory}
                              onChange={(e) =>
                                setHidePassThroughHistory(e.target.checked)
                              }
                              className="rounded accent-[var(--pink-primary)]"
                            />
                            <span>No mostrar historial dentro de esta cuenta</span>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Acciones del pie */}
                  <div className="flex items-center justify-end gap-2.5 pt-5 border-t border-[var(--border-hairline)]">
                    <button
                      type="button"
                      onClick={() => {
                        resetForm();
                        setActiveViewTab('single');
                      }}
                      className="px-5 py-2.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs sm:text-[13px] font-semibold shadow-2xs transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {editingWallet ? 'Guardar cambios' : 'Crear billetera'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* MODAL: CUADRE RÁPIDO DE SALDO REAL (AJUSTE / CONCILIACIÓN)            */}
      {/* ===================================================================== */}
      {reconcileTargetEntry &&
        (() => {
          const wb = reconcileTargetEntry;
          const isVesW = wb.wallet.currency === 'VES';
          const currLabel = isVesW ? 'VES' : 'USD';
          const appCurrentPrimary = isVesW ? wb.saldoActualVes : wb.saldoActualUsd;
          const parsedReal = Number(reconcileRealStr.replace(',', '.'));
          const isValidReal = Number.isFinite(parsedReal);
          const diff = isValidReal
            ? Number((parsedReal - appCurrentPrimary).toFixed(2))
            : 0;
          const hasDiff = isValidReal && Math.abs(diff) >= 0.01;
          const absDiff = Number(Math.abs(diff).toFixed(2));
          const parsedRateVal = Number(reconcileRateStr.replace(',', '.'));
          const effectiveRate =
            Number.isFinite(parsedRateVal) && parsedRateVal > 0
              ? parsedRateVal
              : activeRate > 0
                ? activeRate
                : 450;
          const secondaryDiff = isVesW
            ? absDiff / effectiveRate
            : absDiff * effectiveRate;

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
              <div className="w-full max-w-lg rounded-2xl bg-[var(--surface)] border border-[var(--border-hairline)] shadow-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 bg-[var(--surface-subtle)]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Scale className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                        Cuadrar saldo real · {wb.wallet.name}
                      </h3>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        Categoría automática: Ajuste / Conciliación ({wb.wallet.currency})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReconcileTargetId(null)}
                    className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Cerrar cuadre"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleConfirmReconcile} className="p-6 space-y-4">
                  {/* Comparativa Saldo App vs Saldo Real */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                      <span className="text-[11px] text-[var(--text-secondary)] block">
                        Saldo actual en la app
                      </span>
                      <span className="text-lg font-extrabold font-mono-tabular text-[var(--text-primary)] block mt-0.5">
                        {displayMonto(appCurrentPrimary, currLabel, locale)}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--pink-primary)]/40">
                      <label className="text-[11px] font-semibold text-[var(--pink-primary)] block mb-1">
                        Saldo real en tu banco / físico ({wb.wallet.currency}) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        autoFocus
                        value={reconcileRealStr}
                        onChange={(e) => setReconcileRealStr(e.target.value)}
                        className="w-full px-3 py-1.5 text-base font-mono-tabular font-bold rounded-lg bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-input)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>
                  </div>

                  {/* Vista previa del ajuste automático */}
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                      !hasDiff
                        ? 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                        : diff < 0
                          ? 'bg-rose-500/8 border-rose-500/35 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-500/8 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {!isValidReal ? (
                      <span>Escribe el saldo exacto que ves en tu cuenta para calcular la diferencia.</span>
                    ) : !hasDiff ? (
                      <span className="font-medium">
                        Tu saldo ya cuadra exactamente con la app (diferencia 0,00).
                      </span>
                    ) : diff < 0 ? (
                      <>
                        <div className="font-bold">
                          Débito por ajuste: -{displayMonto(absDiff, currLabel, locale)}
                          <span className="font-normal text-[11px] ml-1.5 opacity-85">
                            (≈ {displayMonto(secondaryDiff, isVesW ? 'USD' : 'VES', locale)})
                          </span>
                        </div>
                        <p className="text-[11px] opacity-90">
                          Se registrará un <strong>Gasto</strong> en categoría{' '}
                          <strong>Ajuste / Conciliación</strong> para bajar tu saldo de{' '}
                          {displayMonto(appCurrentPrimary, currLabel, locale)} a{' '}
                          {displayMonto(parsedReal, currLabel, locale)}.
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="font-bold">
                          Crédito por ajuste: +{displayMonto(absDiff, currLabel, locale)}
                          <span className="font-normal text-[11px] ml-1.5 opacity-85">
                            (≈ {displayMonto(secondaryDiff, isVesW ? 'USD' : 'VES', locale)})
                          </span>
                        </div>
                        <p className="text-[11px] opacity-90">
                          Se registrará un <strong>Ingreso</strong> en categoría{' '}
                          <strong>Ajuste / Conciliación</strong> para subir tu saldo de{' '}
                          {displayMonto(appCurrentPrimary, currLabel, locale)} a{' '}
                          {displayMonto(parsedReal, currLabel, locale)}.
                        </p>
                      </>
                    )}
                  </div>

                  {/* Fecha, Hora y Tasa (si es VES) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Fecha del ajuste
                      </label>
                      <input
                        type="date"
                        value={reconcileDate}
                        onChange={(e) => setReconcileDate(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                        Hora
                      </label>
                      <input
                        type="time"
                        value={reconcileTime}
                        onChange={(e) => setReconcileTime(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)]"
                      />
                    </div>

                    {isVesW && (
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Tasa (Bs/$)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={reconcileRateStr}
                          onChange={(e) => setReconcileRateStr(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Nota opcional */}
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      Motivo / Nota (opcional)
                    </label>
                    <input
                      type="text"
                      value={reconcileNotes}
                      onChange={(e) => setReconcileNotes(e.target.value)}
                      placeholder="Ej. Comisiones de mantenimiento no anotadas, redondeo..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-input)] focus:outline-none focus:border-[var(--pink-primary)]"
                    />
                  </div>

                  <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReconcileTargetId(null)}
                      className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] bg-[var(--surface-subtle)] border border-[var(--border-input)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!hasDiff}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      Confirmar cuadre
                    </button>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

      {/* Modal de Pago de Tarjeta de Crédito */}
      <PayCreditCardModal
        isOpen={Boolean(payCreditCardEntry)}
        cardEntry={payCreditCardEntry}
        wallets={appData.wallets || INITIAL_WALLETS}
        resumenBilleteras={resumenBilleteras}
        categories={appData.categories || INITIAL_CATEGORIES}
        activeRate={activeRate}
        locale={locale}
        onClose={() => setPayCreditCardTargetId(null)}
        onConfirmPayment={handleConfirmCreditCardPayment}
      />
    </div>
  );
};
