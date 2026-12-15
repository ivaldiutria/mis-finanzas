import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  AlertCircle,
  CheckCircle2,
  Clock,
  History,
  Landmark,
  Percent,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  Briefcase,
  ReceiptText,
  Repeat,
  RotateCcw,
  ChevronDown,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  Category,
  CurrencyCode,
  ExchangeRateSource,
  ExpenseKind,
  MarketList,
  Transaction,
  TransactionPurchasedItem,
  TransactionStatus,
  TransactionType,
  WalletAccount,
  RateHistoryEntry,
} from '../types/finance';
import {
  calcularEquivalenteUsd,
  obtenerFechaLocalIso,
  obtenerIdCategoriaComisionBancaria,
} from '../utils/calculations';
import { formatearMonto, formatearTasa } from '../services/bcvApi';
import { obtenerTasaPorFecha } from '../utils/historicalRatesImporter';
import {
  buscarUltimoPrecioProducto,
  normalizarClaveProducto,
} from '../utils/priceTracker';
import { UsdToVesHelper } from './UsdToVesHelper';

export interface PresetTransactionValues {
  description?: string;
  amount?: number;
  currency?: CurrencyCode;
  categoryId?: string;
  notes?: string;
  walletId?: string;
  expenseType?: ExpenseKind;
  isInterbankTransfer?: boolean;
  interbankFeeType?: 'pago_movil' | 'transferencia';
  paymentMethod?: string;
  forceCompletedStatus?: boolean;
  alreadyPaidExternally?: boolean;
  enableItemizedMode?: boolean;
  storeName?: string;
  purchasedItems?: TransactionPurchasedItem[];
}

interface TransactionModalProps {
  isOpen: boolean;
  initialType: TransactionType;
  editingTransaction: Transaction | null;
  presetValues?: PresetTransactionValues | null;
  categories: Category[];
  wallets: WalletAccount[];
  officialRate: number | null;
  officialRateDate: string | null;
  defaultManualRate: number | null;
  preferManualByDefault: boolean;
  rateHistory?: RateHistoryEntry[];
  existingTransactions?: Transaction[];
  marketLists?: MarketList[];
  locale: 'es-VE' | 'en-US';
  onClose: () => void;
  onSave: (txn: Transaction, feeTxn?: Transaction) => void;
}

type ExecutionMode = 'today' | 'before' | 'pending';

function getLocalTimeHHMM(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function extractTimeHHMMFromTxn(txn: Transaction): string {
  const candidates = [txn.processedAt, txn.createdAt].filter(Boolean) as string[];
  for (const raw of candidates) {
    if (raw.includes('T') || raw.includes(':')) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) {
        return getLocalTimeHHMM(parsed);
      }
    }
  }
  const idCandidates = [txn.id, txn.parentTransactionId].filter(Boolean) as string[];
  for (const c of idCandidates) {
    const m = c.match(/(\d{13})/);
    if (m) {
      const ms = Number(m[1]);
      if (Number.isFinite(ms) && ms >= 1577836800000 && ms <= 4102444800000) {
        return getLocalTimeHHMM(new Date(ms));
      }
    }
  }
  return '12:00';
}

function buildIsoForDateAndTime(
  dateIso: string,
  timeHHMM: string,
  seconds: number = 0,
  millis: number = 0
): string {
  const [yyyy, mm, dd] = dateIso.split('-').map(Number);
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeHHMM);
  const hh = match ? Number(match[1]) : 12;
  const min = match ? Number(match[2]) : 0;
  return new Date(yyyy || 2026, (mm || 1) - 1, dd || 1, hh, min, seconds, millis).toISOString();
}

const QUICK_STORES = ['Farmatodo', 'Locatel', 'Supermercado', 'Makro', 'Ferretería'];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  initialType,
  editingTransaction,
  presetValues,
  categories,
  wallets,
  officialRate,
  officialRateDate,
  defaultManualRate,
  preferManualByDefault,
  rateHistory = [],
  existingTransactions = [],
  marketLists = [],
  locale,
  onClose,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>(initialType);
  const [status, setStatus] = useState<TransactionStatus>('completed');
  const [alreadyPaidExternally, setAlreadyPaidExternally] = useState<boolean>(false);
  const [walletId, setWalletId] = useState<string>('');
  const [date, setDate] = useState<string>(() => obtenerFechaLocalIso());
  const [timeStr, setTimeStr] = useState<string>(() => getLocalTimeHHMM());
  const [initialTimeStr, setInitialTimeStr] = useState<string>(() => getLocalTimeHHMM());
  const [description, setDescription] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [amountStr, setAmountStr] = useState<string>('');
  const [useQuantityMultiplier, setUseQuantityMultiplier] = useState<boolean>(false);
  const [quantityStr, setQuantityStr] = useState<string>('1');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [rateSource, setRateSource] = useState<ExchangeRateSource>('bcv');
  const [lockedOfficialRate, setLockedOfficialRate] = useState<number | null>(null);
  const [manualRateStr, setManualRateStr] = useState<string>('');
  const [dateRateHint, setDateRateHint] = useState<string | null>(null);
  const [source, setSource] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('');
  const [expenseType, setExpenseType] = useState<ExpenseKind>('variable');
  const [isRecurring, setIsRecurring] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  // Estados para automatización de comisiones bancarias (Pago Móvil / Transferencia a otro banco)
  const [isOtherBank, setIsOtherBank] = useState<boolean>(false);
  const [interbankType, setInterbankType] = useState<'pago_movil' | 'transferencia'>('pago_movil');
  const [transferFeeMode, setTransferFeeMode] = useState<'fixed_ves' | 'percent'>('fixed_ves');
  const [feePercentStr, setFeePercentStr] = useState<string>('0.3');

  // Estados para Compra con Desglose de Artículos ("Tipo Compras Farmatodo")
  const [isItemizedPurchase, setIsItemizedPurchase] = useState<boolean>(false);
  const [storeName, setStoreName] = useState<string>('');
  const [purchasedItems, setPurchasedItems] = useState<TransactionPurchasedItem[]>([]);
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemQtyStr, setNewItemQtyStr] = useState<string>('1');
  const [newItemPriceStr, setNewItemPriceStr] = useState<string>('');

  // Auto-sugerencia inteligente desde historial (solo en registros nuevos)
  const userEditedCategoryRef = useRef<boolean>(false);
  const userEditedWalletRef = useRef<boolean>(false);
  const userEditedExpenseTypeRef = useRef<boolean>(false);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const quantityInputRef = useRef<HTMLInputElement | null>(null);

  const [autoSuggestionInfo, setAutoSuggestionInfo] = useState<{
    matchedLabel: string;
    summaryText: string;
    prevCategoryId: string;
    prevWalletId: string;
    prevExpenseType: ExpenseKind;
  } | null>(null);

  const activeWallets = wallets.filter(
    (w) =>
      (w.active && !w.isThirdPartyExpenseAccount) ||
      w.id === walletId ||
      w.id === editingTransaction?.walletId ||
      w.id === presetValues?.walletId
  );

  const applyRateForSelectedDate = (targetDateIso: string) => {
    setDate(targetDateIso);
    const lookup = obtenerTasaPorFecha(
      targetDateIso,
      rateHistory,
      officialRate || defaultManualRate,
      existingTransactions
    );
    if (lookup.rate && lookup.rate > 0) {
      const rounded = Number(lookup.rate.toFixed(2));
      setLockedOfficialRate(rounded);
      setManualRateStr(String(rounded));
      if (lookup.exactMatch || lookup.matchedDate) {
        setDateRateHint(`${lookup.sourceLabel}: ${rounded.toFixed(2)} Bs/$`);
      } else {
        setDateRateHint(null);
      }
    } else {
      setDateRateHint(null);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setDateRateHint(null);
    setAutoSuggestionInfo(null);
    userEditedCategoryRef.current = Boolean(editingTransaction || presetValues?.categoryId);
    userEditedWalletRef.current = Boolean(editingTransaction || presetValues?.walletId);
    userEditedExpenseTypeRef.current = Boolean(editingTransaction || presetValues?.expenseType);
    const defaultWallet =
      wallets.find((w) => w.active && !w.isThirdPartyExpenseAccount)?.id ||
      wallets.find((w) => !w.isThirdPartyExpenseAccount)?.id ||
      wallets[0]?.id ||
      '';

    if (editingTransaction) {
      const isPrior = Boolean(editingTransaction.alreadyPaidExternally);
      setType(editingTransaction.type);
      setStatus(
        presetValues?.forceCompletedStatus
          ? 'completed'
          : isPrior
            ? 'completed'
            : editingTransaction.status || 'completed'
      );
      setAlreadyPaidExternally(
        presetValues?.forceCompletedStatus ? false : isPrior
      );
      setWalletId(editingTransaction.walletId || defaultWallet);
      setDate(
        presetValues?.forceCompletedStatus
          ? obtenerFechaLocalIso()
          : editingTransaction.date
      );
      const nextTime = presetValues?.forceCompletedStatus
        ? getLocalTimeHHMM()
        : extractTimeHHMMFromTxn(editingTransaction);
      setTimeStr(nextTime);
      setInitialTimeStr(nextTime);
      setDescription(editingTransaction.description);
      setCategoryId(editingTransaction.categoryId);
      const hasSavedMultiplier =
        editingTransaction.type === 'expense' &&
        typeof editingTransaction.quantity === 'number' &&
        Number.isFinite(editingTransaction.quantity) &&
        editingTransaction.quantity > 0 &&
        typeof editingTransaction.unitAmount === 'number' &&
        Number.isFinite(editingTransaction.unitAmount) &&
        editingTransaction.unitAmount > 0;
      setUseQuantityMultiplier(hasSavedMultiplier);
      setQuantityStr(hasSavedMultiplier ? String(editingTransaction.quantity) : '1');
      setAmountStr(
        hasSavedMultiplier
          ? String(editingTransaction.unitAmount)
          : String(editingTransaction.amount)
      );
      setCurrency(editingTransaction.currency);
      setSource(editingTransaction.source || '');
      setPaymentMethod(editingTransaction.paymentMethod || '');
      setExpenseType(editingTransaction.expenseType || 'variable');
      setIsRecurring(Boolean(editingTransaction.isRecurring));
      setNotes(editingTransaction.notes || '');

      const hasSavedRate =
        typeof editingTransaction.exchangeRate === 'number' &&
        Number.isFinite(editingTransaction.exchangeRate) &&
        editingTransaction.exchangeRate > 0;

      if (editingTransaction.currency === 'VES' || hasSavedRate) {
        const rawSavedRate =
          (hasSavedRate ? editingTransaction.exchangeRate : null) ||
          officialRate ||
          defaultManualRate ||
          0;
        const savedRate = rawSavedRate > 0 ? Number(rawSavedRate.toFixed(2)) : 0;
        setLockedOfficialRate(
          editingTransaction.exchangeRateSource === 'bcv'
            ? savedRate
            : officialRate
              ? Number(officialRate.toFixed(2))
              : null
        );
        setRateSource(
          editingTransaction.exchangeRateSource === 'bcv' ? 'bcv' : 'manual'
        );
        setManualRateStr(savedRate > 0 ? String(savedRate) : '');
      } else {
        setLockedOfficialRate(officialRate ? Number(officialRate.toFixed(2)) : null);
        const useManual =
          preferManualByDefault || (!officialRate && Boolean(defaultManualRate));
        setRateSource(useManual ? 'manual' : 'bcv');
        setManualRateStr(
          defaultManualRate
            ? String(Number(defaultManualRate.toFixed(2)))
            : officialRate
              ? String(Number(officialRate.toFixed(2)))
              : ''
        );
      }

      const existingItems = editingTransaction.purchasedItems || [];
      setIsItemizedPurchase(
        existingItems.length > 0 || Boolean(editingTransaction.storeName)
      );
      setStoreName(editingTransaction.storeName || '');
      setPurchasedItems(existingItems);
      setNewItemName('');
      setNewItemQtyStr('1');
      setNewItemPriceStr('');

      const initInterbankType = editingTransaction.interbankFeeType || 'pago_movil';
      const initOtherBank = !isPrior && Boolean(editingTransaction.isInterbankTransfer);
      setIsOtherBank(initOtherBank);
      setInterbankType(initInterbankType);
      const editWallet = wallets.find((w) => w.id === (editingTransaction.walletId || defaultWallet));
      const editTrMode =
        editWallet?.comisionTransferenciaTipo ||
        (editWallet?.isBonusCard ? 'percent' : 'fixed_ves');
      setTransferFeeMode(editTrMode);
      if (editingTransaction.interbankFeeAmount && editingTransaction.amount > 0) {
        if (initInterbankType === 'transferencia' && editTrMode === 'fixed_ves') {
          setFeePercentStr(String(Number(editingTransaction.interbankFeeAmount.toFixed(2))));
        } else {
          setFeePercentStr(
            String(
              Number(
                ((editingTransaction.interbankFeeAmount / editingTransaction.amount) * 100).toFixed(2)
              )
            )
          );
        }
      } else {
        if (initInterbankType === 'transferencia') {
          const defTrVal =
            editTrMode === 'percent'
              ? editWallet?.comisionTransferencia ?? 1.5
              : editWallet?.comisionTransferencia != null && editWallet.comisionTransferencia > 0.5
                ? editWallet.comisionTransferencia
                : editWallet?.currency === 'VES'
                  ? 54
                  : 0;
          setFeePercentStr(String(defTrVal));
        } else {
          const defPmPct =
            editWallet?.comisionPagoMovil != null
              ? editWallet.comisionPagoMovil
              : editWallet?.currency === 'VES'
                ? 0.3
                : 0;
          setFeePercentStr(String(defPmPct));
        }
      }

      const hasExtraData = Boolean(
        initOtherBank ||
          (editingTransaction.notes && editingTransaction.notes.trim()) ||
          (editingTransaction.paymentMethod &&
            editingTransaction.paymentMethod.trim() &&
            editingTransaction.paymentMethod.trim() !== editWallet?.name)
      );
      setShowAdvanced(hasExtraData);
    } else {
      const presetPrior = Boolean(presetValues?.alreadyPaidExternally);
      setType(initialType);
      setStatus('completed');
      setAlreadyPaidExternally(presetPrior);
      const pickedWalletId = presetValues?.walletId || defaultWallet;
      setWalletId(pickedWalletId);
      setDate(obtenerFechaLocalIso());
      const nowTime = getLocalTimeHHMM();
      setTimeStr(nowTime);
      setInitialTimeStr(nowTime);
      setDescription(presetValues?.description || '');
      const availableCats = categories.filter(
        (c) => c.type === initialType && c.active
      );
      const matchedCat =
        presetValues?.categoryId &&
        categories.some((c) => c.id === presetValues.categoryId)
          ? presetValues.categoryId
          : availableCats[0]?.id || '';
      setCategoryId(matchedCat);
      setUseQuantityMultiplier(false);
      setQuantityStr('1');
      setAmountStr(
        presetValues?.amount != null && presetValues.amount > 0
          ? String(presetValues.amount)
          : ''
      );
      const presetCurr = presetValues?.currency || 'USD';
      setCurrency(presetCurr);
      setLockedOfficialRate(officialRate ? Number(officialRate.toFixed(2)) : null);
      const useManual =
        preferManualByDefault || (!officialRate && Boolean(defaultManualRate));
      setRateSource(useManual ? 'manual' : 'bcv');
      setManualRateStr(
        defaultManualRate
          ? String(Number(defaultManualRate.toFixed(2)))
          : officialRate
            ? String(Number(officialRate.toFixed(2)))
            : ''
      );
      setSource('');
      setPaymentMethod(presetValues?.paymentMethod || '');
      setExpenseType(presetValues?.expenseType || 'variable');
      setIsRecurring(false);
      setNotes(presetValues?.notes || '');
      setIsItemizedPurchase(
        Boolean(presetValues?.enableItemizedMode) ||
          Boolean(presetValues?.purchasedItems && presetValues.purchasedItems.length > 0) ||
          Boolean(presetValues?.storeName)
      );
      setStoreName(presetValues?.storeName || '');
      setPurchasedItems(presetValues?.purchasedItems || []);
      setNewItemName('');
      setNewItemQtyStr('1');
      setNewItemPriceStr('');
      const isOther = !presetPrior && Boolean(presetValues?.isInterbankTransfer);
      setIsOtherBank(isOther);
      const chosenType = presetValues?.interbankFeeType || 'pago_movil';
      setInterbankType(chosenType);

      const curWallet = wallets.find((w) => w.id === pickedWalletId);
      const trMode =
        curWallet?.comisionTransferenciaTipo ||
        (curWallet?.isBonusCard ? 'percent' : 'fixed_ves');
      setTransferFeeMode(trMode);

      if (chosenType === 'transferencia') {
        const defTrVal =
          trMode === 'percent'
            ? curWallet?.comisionTransferencia ?? 1.5
            : curWallet?.comisionTransferencia != null && curWallet.comisionTransferencia > 0.5
              ? curWallet.comisionTransferencia
              : curWallet?.currency === 'VES'
                ? 54
                : 0;
        setFeePercentStr(String(defTrVal));
      } else {
        const defPmPct =
          curWallet?.comisionPagoMovil != null
            ? curWallet.comisionPagoMovil
            : curWallet?.currency === 'VES'
              ? 0.3
              : 0;
        setFeePercentStr(String(defPmPct));
      }

      setShowAdvanced(Boolean(isOther || presetValues?.notes || presetValues?.paymentMethod));

      // Focus amount field on fresh modal open (desktop/tablet)
      window.setTimeout(() => {
        if (!presetValues?.amount) {
          amountInputRef.current?.focus();
        }
      }, 60);
    }
  }, [
    isOpen,
    editingTransaction,
    initialType,
    presetValues,
    wallets,
    officialRate,
    defaultManualRate,
    preferManualByDefault,
  ]);

  // Actualizar tasa de comisión predeterminada cuando el usuario cambia de billetera o tipo de operación
  useEffect(() => {
    if (!isOpen) return;
    if (
      editingTransaction &&
      editingTransaction.isInterbankTransfer &&
      editingTransaction.walletId === walletId &&
      (editingTransaction.interbankFeeType || 'pago_movil') === interbankType
    ) {
      return;
    }
    const curWallet = wallets.find((w) => w.id === walletId);
    const trMode =
      curWallet?.comisionTransferenciaTipo ||
      (curWallet?.isBonusCard ? 'percent' : 'fixed_ves');
    setTransferFeeMode(trMode);

    if (interbankType === 'pago_movil') {
      const targetPct =
        curWallet?.comisionPagoMovil != null
          ? curWallet.comisionPagoMovil
          : curWallet?.currency === 'VES'
            ? 0.3
            : 0;
      setFeePercentStr(String(targetPct));
    } else {
      const targetTrVal =
        trMode === 'percent'
          ? curWallet?.comisionTransferencia ?? 1.5
          : curWallet?.comisionTransferencia != null && curWallet.comisionTransferencia > 0.5
            ? curWallet.comisionTransferencia
            : curWallet?.currency === 'VES'
              ? 54
              : 0;
      setFeePercentStr(String(targetTrVal));
    }
  }, [isOpen, walletId, interbankType, wallets, editingTransaction]);

  useEffect(() => {
    if (!isOpen) return;
    const validForType = categories.filter(
      (c) => c.type === type && (c.active || c.id === categoryId)
    );
    if (!validForType.some((c) => c.id === categoryId)) {
      setCategoryId(validForType[0]?.id || '');
    }
  }, [type, categories, isOpen, categoryId]);

  // Auto-sugerir categoría, cuenta y clasificación según historial al escribir >= 3 letras
  useEffect(() => {
    if (!isOpen || editingTransaction) return;
    const query = normalizarClaveProducto(description);
    if (query.length < 3) {
      return;
    }

    const activeCatSet = new Set(
      categories.filter((c) => c.type === type && c.active).map((c) => c.id)
    );
    const activeWalletSet = new Set(
      wallets
        .filter((w) => w.active && !w.isThirdPartyExpenseAccount)
        .map((w) => w.id)
    );

    const bucketMap = new Map<
      string,
      {
        categoryId: string;
        walletId: string;
        expenseType: ExpenseKind;
        matchedLabel: string;
        score: number;
        latestDate: string;
      }
    >();

    for (const t of existingTransactions) {
      if (t.type !== type || t.parentTransactionId) continue;
      const rawDesc = (t.description || '').trim();
      const normDesc = normalizarClaveProducto(rawDesc);
      if (!normDesc) continue;

      let matchScore = 0;
      if (normDesc === query) matchScore = 100;
      else if (normDesc.startsWith(query) || query.startsWith(normDesc))
        matchScore = 60;
      else if (normDesc.includes(query)) matchScore = 30;
      if (matchScore === 0) continue;

      const catOk = activeCatSet.has(t.categoryId) ? t.categoryId : '';
      const walOk =
        t.walletId && activeWalletSet.has(t.walletId) ? t.walletId : '';
      const expOk: ExpenseKind =
        t.expenseType === 'fixed' ? 'fixed' : 'variable';
      if (!catOk && !walOk) continue;

      const bucketKey = `${catOk}|${walOk}|${expOk}`;
      const prevBucket = bucketMap.get(bucketKey);
      if (prevBucket) {
        prevBucket.score += matchScore;
        if (t.date > prevBucket.latestDate) {
          prevBucket.latestDate = t.date;
          prevBucket.matchedLabel = rawDesc;
        }
      } else {
        bucketMap.set(bucketKey, {
          categoryId: catOk,
          walletId: walOk,
          expenseType: expOk,
          matchedLabel: rawDesc,
          score: matchScore,
          latestDate: t.date || '',
        });
      }
    }

    const best = Array.from(bucketMap.values()).sort(
      (a, b) =>
        b.score - a.score || b.latestDate.localeCompare(a.latestDate)
    )[0];

    if (!best) return;

    const prevSnapshot = {
      prevCategoryId: categoryId,
      prevWalletId: walletId,
      prevExpenseType: expenseType,
    };

    const appliedParts: string[] = [];

    if (!userEditedCategoryRef.current && best.categoryId) {
      if (best.categoryId !== categoryId) {
        setCategoryId(best.categoryId);
      }
      const catObj = categories.find((c) => c.id === best.categoryId);
      if (catObj) appliedParts.push(catObj.name);
    }

    if (!alreadyPaidExternally && !userEditedWalletRef.current && best.walletId) {
      if (best.walletId !== walletId) {
        setWalletId(best.walletId);
      }
      const walObj = wallets.find((w) => w.id === best.walletId);
      if (walObj) appliedParts.push(walObj.name);
    }

    if (
      type === 'expense' &&
      !userEditedExpenseTypeRef.current &&
      best.expenseType
    ) {
      if (best.expenseType !== expenseType) {
        setExpenseType(best.expenseType);
      }
      appliedParts.push(best.expenseType === 'fixed' ? 'Fijo' : 'Variable');
    }

    if (appliedParts.length > 0) {
      setAutoSuggestionInfo((prev) => ({
        matchedLabel: best.matchedLabel,
        summaryText: appliedParts.join(' · '),
        prevCategoryId: prev ? prev.prevCategoryId : prevSnapshot.prevCategoryId,
        prevWalletId: prev ? prev.prevWalletId : prevSnapshot.prevWalletId,
        prevExpenseType: prev
          ? prev.prevExpenseType
          : prevSnapshot.prevExpenseType,
      }));
    }
  }, [
    isOpen,
    editingTransaction,
    description,
    type,
    alreadyPaidExternally,
    existingTransactions,
    categories,
    wallets,
  ]);

  // Cerrar con tecla Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const parsedUnitAmount = Number(amountStr.replace(',', '.'));
  const isQuantityActive = type === 'expense' && useQuantityMultiplier;
  const parsedQuantity = Number(quantityStr.replace(',', '.'));
  const hasValidQuantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0;
  const parsedAmount = isQuantityActive
    ? Number.isFinite(parsedUnitAmount) && parsedUnitAmount > 0 && hasValidQuantity
      ? Number((parsedUnitAmount * parsedQuantity).toFixed(2))
      : NaN
    : parsedUnitAmount;
  const selectedRateValue =
    rateSource === 'bcv'
      ? lockedOfficialRate
      : Number(manualRateStr.replace(',', '.'));

  const validSelectedRate =
    selectedRateValue &&
    Number.isFinite(selectedRateValue) &&
    selectedRateValue > 0
      ? Number(selectedRateValue.toFixed(2))
      : null;

  const activeExchangeRate = currency === 'USD' ? null : validSelectedRate;
  const referenceExchangeRate =
    validSelectedRate || officialRate || defaultManualRate || null;

  const quickPriceMatch = useMemo(() => {
    if (
      !isOpen ||
      type !== 'expense' ||
      !isItemizedPurchase ||
      newItemName.trim().length < 3
    ) {
      return null;
    }
    return buscarUltimoPrecioProducto(
      existingTransactions,
      marketLists,
      newItemName,
      referenceExchangeRate
    );
  }, [
    isOpen,
    type,
    isItemizedPurchase,
    newItemName,
    existingTransactions,
    marketLists,
    referenceExchangeRate,
  ]);

  const suggestedPriceInModalCurrency = useMemo(() => {
    if (!quickPriceMatch) return null;
    if (quickPriceMatch.currency === currency) {
      return quickPriceMatch.unitPriceOriginal;
    }
    if (currency === 'USD') {
      if (quickPriceMatch.unitPriceUsd != null && quickPriceMatch.unitPriceUsd > 0) {
        return quickPriceMatch.unitPriceUsd;
      }
      if (referenceExchangeRate && referenceExchangeRate > 0) {
        return Number(
          (quickPriceMatch.unitPriceOriginal / referenceExchangeRate).toFixed(2)
        );
      }
      return null;
    }
    if (quickPriceMatch.unitPriceVes != null && quickPriceMatch.unitPriceVes > 0) {
      return quickPriceMatch.unitPriceVes;
    }
    if (referenceExchangeRate && referenceExchangeRate > 0) {
      return Number(
        (quickPriceMatch.unitPriceOriginal * referenceExchangeRate).toFixed(2)
      );
    }
    return null;
  }, [quickPriceMatch, currency, referenceExchangeRate]);

  if (!isOpen) return null;

  const executionMode: ExecutionMode =
    status === 'pending'
      ? 'pending'
      : alreadyPaidExternally
        ? 'before'
        : 'today';

  const handleSelectExecutionMode = (mode: ExecutionMode) => {
    if (mode === 'today') {
      setStatus('completed');
      setAlreadyPaidExternally(false);
    } else if (mode === 'before') {
      setStatus('completed');
      setAlreadyPaidExternally(true);
      setIsOtherBank(false);
    } else {
      setStatus('pending');
      setAlreadyPaidExternally(false);
    }
  };

  const handleUndoAutoSuggestion = () => {
    if (!autoSuggestionInfo) return;
    userEditedCategoryRef.current = true;
    userEditedWalletRef.current = true;
    userEditedExpenseTypeRef.current = true;
    if (autoSuggestionInfo.prevCategoryId) {
      setCategoryId(autoSuggestionInfo.prevCategoryId);
    }
    setWalletId(autoSuggestionInfo.prevWalletId);
    setExpenseType(autoSuggestionInfo.prevExpenseType);
    setAutoSuggestionInfo(null);
  };

  const handleAddPurchasedItem = () => {
    const cleanName = newItemName.trim();
    if (!cleanName) return;
    const rawQty = Number(newItemQtyStr.replace(',', '.'));
    const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
    const rawPrice = newItemPriceStr.trim()
      ? Number(newItemPriceStr.replace(',', '.'))
      : NaN;
    const unitPrice =
      Number.isFinite(rawPrice) && rawPrice >= 0
        ? Number(rawPrice.toFixed(2))
        : null;

    const item: TransactionPurchasedItem = {
      id: `pitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      quantity: qty,
      unitPrice,
    };
    setPurchasedItems((prev) => [...prev, item]);
    setNewItemName('');
    setNewItemQtyStr('1');
    setNewItemPriceStr('');
  };

  const handleRemovePurchasedItem = (itemId: string) => {
    setPurchasedItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleUpdatePurchasedItemQuantity = (itemId: string, delta: number) => {
    setPurchasedItems((prev) =>
      prev.map((it) =>
        it.id === itemId
          ? { ...it, quantity: Math.max(1, Number((it.quantity + delta).toFixed(2))) }
          : it
      )
    );
  };

  const itemizedSubtotalWithPrices = purchasedItems.reduce((acc, it) => {
    if (it.unitPrice != null && Number.isFinite(it.unitPrice) && it.unitPrice > 0) {
      return acc + it.unitPrice * (it.quantity || 1);
    }
    return acc;
  }, 0);

  const previewUsd =
    currency === 'USD'
      ? Number.isFinite(parsedAmount) && parsedAmount > 0
        ? parsedAmount
        : 0
      : calcularEquivalenteUsd(parsedAmount, 'VES', activeExchangeRate);

  const previewVesFromUsd =
    currency === 'USD' &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    validSelectedRate
      ? parsedAmount * validSelectedRate
      : 0;

  // Cálculos de comisión bancaria interbancaria en tiempo real (deshabilitado en modo "Pagado antes" y en tarjetas de crédito)
  const selectedWalletObj = wallets.find((w) => w.id === walletId);
  const isSelectedCreditCard = Boolean(
    selectedWalletObj?.isCreditCard || selectedWalletObj?.type === 'credit_card'
  );
  const parsedFeePct = Math.max(0, Number(feePercentStr.replace(',', '.')) || 0);
  const canApplyBankFee =
    type === 'expense' && !alreadyPaidExternally && !isSelectedCreditCard;

  const rawFeeAmount =
    canApplyBankFee && isOtherBank && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? (parsedAmount * parsedFeePct) / 100
      : 0;

  let calculatedFeeAmount = rawFeeAmount;
  let isMinimumFeeApplied = false;

  if (canApplyBankFee && isOtherBank && Number.isFinite(parsedAmount) && parsedAmount > 0) {
    if (interbankType === 'pago_movil') {
      if (currency === 'VES' || selectedWalletObj?.currency === 'VES') {
        const pct = parsedFeePct > 0 ? parsedFeePct : 0.3;
        const pctFee = (parsedAmount * pct) / 100;
        if (pctFee < 14) {
          calculatedFeeAmount = 14;
          isMinimumFeeApplied = true;
        } else {
          calculatedFeeAmount = pctFee;
          isMinimumFeeApplied = false;
        }
      }
    } else if (interbankType === 'transferencia') {
      if (transferFeeMode === 'percent') {
        calculatedFeeAmount = (parsedAmount * parsedFeePct) / 100;
        isMinimumFeeApplied = false;
      } else {
        calculatedFeeAmount = parsedFeePct;
        isMinimumFeeApplied = true;
      }
    }
  }

  const totalDebitedFromWallet =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount + calculatedFeeAmount : 0;

  const calculatedFeeUsd =
    currency === 'USD'
      ? calculatedFeeAmount
      : calcularEquivalenteUsd(calculatedFeeAmount, 'VES', activeExchangeRate);

  const totalDebitedUsd =
    currency === 'USD'
      ? totalDebitedFromWallet
      : calcularEquivalenteUsd(totalDebitedFromWallet, 'VES', activeExchangeRate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!description.trim()) {
      setErrorMsg('Ingresa una descripción clara para el movimiento.');
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setErrorMsg('Selecciona una fecha válida.');
      return;
    }
    if (!categoryId) {
      setErrorMsg('Selecciona una categoría.');
      return;
    }
    if (!Number.isFinite(parsedUnitAmount) || parsedUnitAmount <= 0) {
      setErrorMsg('El monto debe ser un número positivo mayor que cero.');
      return;
    }
    if (isQuantityActive && !hasValidQuantity) {
      setErrorMsg('Ingresa una cantidad válida mayor que cero.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('El monto total debe ser un número positivo mayor que cero.');
      return;
    }

    let finalRate: number | null = null;
    let finalRateSource: ExchangeRateSource = 'none';

    if (currency === 'VES') {
      if (
        !activeExchangeRate ||
        !Number.isFinite(activeExchangeRate) ||
        activeExchangeRate <= 0
      ) {
        setErrorMsg(
          'Para registrar un movimiento en bolívares (VES) necesitas una tasa de cambio válida mayor que cero.'
        );
        return;
      }
      finalRate = Number(activeExchangeRate.toFixed(2));
      finalRateSource = rateSource === 'bcv' ? 'bcv' : 'manual';
    } else if (
      validSelectedRate &&
      Number.isFinite(validSelectedRate) &&
      validSelectedRate > 0
    ) {
      finalRate = Number(validSelectedRate.toFixed(2));
      finalRateSource = rateSource === 'bcv' ? 'bcv' : 'manual';
    }

    const amountUsd =
      currency === 'USD'
        ? parsedAmount
        : calcularEquivalenteUsd(parsedAmount, 'VES', finalRate);

    const now = new Date();
    const cleanTime = /^([01]\d|2[0-3]):([0-5]\d)$/.test(timeStr)
      ? timeStr
      : getLocalTimeHHMM(now);
    const userChangedDateOrTime = editingTransaction
      ? cleanTime !== initialTimeStr || date !== editingTransaction.date
      : cleanTime !== initialTimeStr;

    const targetTimestampIso =
      editingTransaction && !userChangedDateOrTime && editingTransaction.processedAt
        ? editingTransaction.processedAt
        : !editingTransaction && cleanTime === initialTimeStr
          ? buildIsoForDateAndTime(date, cleanTime, now.getSeconds(), now.getMilliseconds())
          : buildIsoForDateAndTime(date, cleanTime, 0, 0);

    // Si el usuario escribió un artículo en la cajita pero olvidó darle "Agregar", lo incluimos automáticamente
    let finalPurchasedItems = [...purchasedItems];
    if (type === 'expense' && isItemizedPurchase && newItemName.trim()) {
      const rawQty = Number(newItemQtyStr.replace(',', '.'));
      const qty = Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1;
      const rawPrice = newItemPriceStr.trim()
        ? Number(newItemPriceStr.replace(',', '.'))
        : NaN;
      finalPurchasedItems.push({
        id: `pitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: newItemName.trim(),
        quantity: qty,
        unitPrice:
          Number.isFinite(rawPrice) && rawPrice >= 0
            ? Number(rawPrice.toFixed(2))
            : null,
      });
    }

    const cleanStoreName =
      type === 'expense' && isItemizedPurchase && storeName.trim()
        ? storeName.trim()
        : undefined;

    const isPriorRecord = alreadyPaidExternally && status === 'completed';
    const effectiveOtherBank = type === 'expense' && !isPriorRecord && isOtherBank;

    const newTxn: Transaction = {
      id: editingTransaction
        ? editingTransaction.id
        : `txn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date,
      type,
      status: isPriorRecord ? 'completed' : status,
      walletId: isPriorRecord ? undefined : walletId || undefined,
      alreadyPaidExternally: isPriorRecord ? true : undefined,
      description: description.trim(),
      categoryId,
      amount: parsedAmount,
      currency,
      exchangeRate: finalRate,
      amountUsd,
      exchangeRateSource: finalRateSource,
      source: type === 'income' ? source.trim() : undefined,
      paymentMethod:
        paymentMethod.trim() ||
        (!isPriorRecord && selectedWalletObj ? selectedWalletObj.name : undefined),
      expenseType: type === 'expense' ? expenseType : undefined,
      isRecurring: type === 'expense' ? isRecurring : undefined,
      notes: notes.trim(),
      isDemo: editingTransaction?.isDemo ?? false,
      createdAt: !editingTransaction
        ? targetTimestampIso
        : userChangedDateOrTime
          ? targetTimestampIso
          : editingTransaction.createdAt || targetTimestampIso,
      processedAt:
        status === 'completed' || isPriorRecord
          ? targetTimestampIso
          : editingTransaction?.processedAt,
      isInterbankTransfer: effectiveOtherBank,
      interbankFeeType: effectiveOtherBank ? interbankType : undefined,
      interbankFeeAmount:
        effectiveOtherBank && calculatedFeeAmount > 0
          ? Number(calculatedFeeAmount.toFixed(4))
          : undefined,
      storeName: cleanStoreName,
      purchasedItems:
        type === 'expense' && isItemizedPurchase && finalPurchasedItems.length > 0
          ? finalPurchasedItems
          : undefined,
      quantity: isQuantityActive ? Number(parsedQuantity.toFixed(4)) : undefined,
      unitAmount: isQuantityActive ? Number(parsedUnitAmount.toFixed(2)) : undefined,
    };

    let feeTxn: Transaction | undefined = undefined;
    if (effectiveOtherBank && calculatedFeeAmount > 0) {
      const bankFeesCatId = obtenerIdCategoriaComisionBancaria(categories);
      const feeTxnId = `txn_${Date.now()}_fee_${Math.random().toString(36).slice(2, 7)}`;
      newTxn.interbankFeeTxnId = feeTxnId;

      feeTxn = {
        id: feeTxnId,
        date,
        type: 'expense',
        status,
        walletId: walletId || undefined,
        description: `Comisión bancaria (${interbankType === 'pago_movil' ? 'Pago Móvil' : 'Transferencia'}) - ${description.trim()}`,
        categoryId: bankFeesCatId,
        amount: Number(calculatedFeeAmount.toFixed(4)),
        currency,
        exchangeRate: finalRate,
        amountUsd: calculatedFeeUsd,
        exchangeRateSource: finalRateSource,
        notes: isMinimumFeeApplied
          ? `Comisión bancaria de ${formatearMonto(calculatedFeeAmount, currency, locale)} por ${interbankType === 'pago_movil' ? 'Pago Móvil (piso mínimo 14 Bs)' : 'transferencia a otro banco (tarifa fija 54 Bs)'} aplicada al gasto "${description.trim()}".`
          : `Comisión de ${parsedFeePct}% por ${interbankType === 'pago_movil' ? 'Pago Móvil' : 'transferencia a otro banco'} aplicada al gasto "${description.trim()}".`,
        isDemo: editingTransaction?.isDemo ?? false,
        createdAt: targetTimestampIso,
        processedAt: status === 'completed' ? targetTimestampIso : undefined,
        parentTransactionId: newTxn.id,
      };
    }

    onSave(newTxn, feeTxn);
    onClose();
  };

  const filteredCategories = categories.filter(
    (c) => c.type === type && (c.active || c.id === categoryId)
  );

  const isIncome = type === 'income';
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const advancedActiveSummary = [
    canApplyBankFee && isOtherBank
      ? interbankType === 'pago_movil'
        ? 'Comisión Pago Móvil'
        : 'Comisión Transferencia'
      : null,
    paymentMethod.trim() ? paymentMethod.trim() : null,
    notes.trim() ? 'Con nota' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const submitLabel = editingTransaction
    ? 'Guardar cambios'
    : executionMode === 'before'
      ? isIncome
        ? 'Registrar ingreso anterior'
        : 'Registrar pago anterior'
      : executionMode === 'pending'
        ? isIncome
          ? 'Programar ingreso'
          : 'Programar gasto'
        : isIncome
          ? 'Registrar ingreso'
          : 'Registrar gasto';

  const INCOME_QUICK_SOURCES = ['Sueldo', 'Freelance', 'Venta', 'Bono', 'Reembolso'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] sm:p-4 lg:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-modal-title"
        className="w-full sm:max-w-[900px] max-h-[95dvh] sm:max-h-[92vh] flex flex-col bg-[var(--surface)] sm:rounded-[20px] rounded-t-[20px] border border-[var(--border-hairline)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Cabecera con selector integrado de Gasto / Ingreso y Desglose */}
        <header className="shrink-0 px-5 sm:px-7 py-4 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3.5">
          <div className="min-w-0">
            <h2
              id="transaction-modal-title"
              className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--text-primary)] leading-snug"
            >
              {editingTransaction
                ? isIncome
                  ? 'Editar ingreso'
                  : 'Editar gasto'
                : isItemizedPurchase && !isIncome
                  ? 'Compra detallada'
                  : 'Registrar movimiento'}
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              {executionMode === 'before'
                ? 'Registro histórico sin modificar el saldo actual de tus billeteras.'
                : executionMode === 'pending'
                  ? 'Movimiento programado para tu saldo proyectado.'
                  : 'Actualiza tus estadísticas y saldo al instante.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Switcher Gasto / Ingreso */}
            <div
              role="group"
              aria-label="Tipo de movimiento"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
            >
              <button
                type="button"
                aria-pressed={!isIncome}
                onClick={() => setType('expense')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  !isIncome
                    ? 'bg-[var(--expense-bg)] text-[var(--expense-color)] border border-[var(--expense-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Gasto</span>
              </button>
              <button
                type="button"
                aria-pressed={isIncome}
                onClick={() => {
                  setType('income');
                  setIsItemizedPurchase(false);
                  setUseQuantityMultiplier(false);
                  setQuantityStr('1');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isIncome
                    ? 'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/35'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Ingreso</span>
              </button>
            </div>

            {!isIncome && (
              <button
                type="button"
                aria-pressed={isItemizedPurchase}
                onClick={() => setIsItemizedPurchase((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  isItemizedPurchase
                    ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/45'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
                title="Añadir lista de productos y tienda"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Desglose</span>
                {purchasedItems.length > 0 && (
                  <span className="font-mono-tabular text-[11px] opacity-90">
                    ({purchasedItems.length})
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana"
              className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pink-primary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Cuerpo scrollable del formulario: Bento 2 Columnas en escritorio */}
        <form
          id="transaction-modal-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6 space-y-5"
        >
          {errorMsg && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-[var(--expense-color)] text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* COLUMNA IZQUIERDA (7 cols): Monto Hero, Descripción, Categoría y Billetera */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              {/* Tarjeta Hero de Monto y Conversión */}
              <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 sm:p-5 flex flex-col gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="txn-amount-input"
                    className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                  >
                    {isIncome
                      ? 'Monto del ingreso'
                      : isQuantityActive
                        ? 'Precio unitario'
                        : 'Monto del gasto'}
                  </label>

                  {/* Selector de moneda USD / Bs */}
                  <div
                    role="group"
                    aria-label="Moneda del monto"
                    className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]"
                  >
                    <button
                      type="button"
                      aria-pressed={currency === 'USD'}
                      onClick={() => setCurrency('USD')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        currency === 'USD'
                          ? isIncome
                            ? 'bg-[var(--income-color)] text-white'
                            : 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      USD
                    </button>
                    <button
                      type="button"
                      aria-pressed={currency === 'VES'}
                      onClick={() => setCurrency('VES')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        currency === 'VES'
                          ? isIncome
                            ? 'bg-[var(--income-color)] text-white'
                            : 'bg-[var(--pink-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Bs (VES)
                    </button>
                  </div>
                </div>

                {/* Caja numérica hundida de alto contraste */}
                <div
                  className={`flex items-center gap-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] px-4 py-2.5 transition-colors ${
                    isIncome
                      ? 'focus-within:border-[var(--income-color)]'
                      : 'focus-within:border-[var(--pink-primary)]'
                  }`}
                >
                  <span
                    className={`text-2xl sm:text-3xl font-bold select-none shrink-0 ${
                      isIncome
                        ? 'text-[var(--income-color)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {currency === 'USD' ? '$' : 'Bs'}
                  </span>
                  <input
                    ref={amountInputRef}
                    id="txn-amount-input"
                    data-plain-input="true"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    required
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-transparent border-0 p-0 text-2xl sm:text-[30px] font-semibold font-mono-tabular tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/35 focus:outline-none focus:ring-0"
                  />
                </div>

                {/* Fila de Tasa BCV / Manual + Cantidad (en gastos) + Equivalencia */}
                <div className="pt-3 border-t border-[var(--border-divider)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]">
                        <button
                          type="button"
                          aria-pressed={rateSource === 'bcv'}
                          onClick={() => setRateSource('bcv')}
                          disabled={!lockedOfficialRate}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-mono-tabular font-semibold transition-colors whitespace-nowrap ${
                            rateSource === 'bcv'
                              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          } ${!lockedOfficialRate ? 'opacity-45 cursor-not-allowed' : ''}`}
                        >
                          BCV{' '}
                          {lockedOfficialRate
                            ? formatearTasa(lockedOfficialRate, locale)
                            : 'N/D'}
                        </button>
                        <button
                          type="button"
                          aria-pressed={rateSource === 'manual'}
                          onClick={() => setRateSource('manual')}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            rateSource === 'manual'
                              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          Tasa manual
                        </button>
                      </div>

                      {!isIncome && (
                        <label
                          htmlFor="txn-use-quantity"
                          className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                        >
                          <input
                            id="txn-use-quantity"
                            type="checkbox"
                            checked={useQuantityMultiplier}
                            onChange={(e) => {
                              const nextChecked = e.target.checked;
                              setUseQuantityMultiplier(nextChecked);
                              if (nextChecked) {
                                const currentQty = Number(quantityStr.replace(',', '.'));
                                if (!Number.isFinite(currentQty) || currentQty <= 0) {
                                  setQuantityStr('1');
                                }
                                window.setTimeout(() => {
                                  quantityInputRef.current?.focus();
                                  quantityInputRef.current?.select();
                                }, 30);
                              }
                            }}
                            className="w-4 h-4 rounded border-[var(--border-hairline)] accent-[var(--pink-primary)] cursor-pointer"
                          />
                          <span className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                            Cantidad
                          </span>
                        </label>
                      )}
                    </div>

                    <div className="text-xs font-mono-tabular flex items-center gap-1.5">
                      <span className="text-[var(--text-secondary)] font-sans">
                        Equivale a
                      </span>
                      <span
                        className={`font-semibold ${
                          isIncome
                            ? 'text-[var(--income-color)]'
                            : 'text-[var(--pink-primary)]'
                        }`}
                      >
                        {currency === 'USD'
                          ? previewVesFromUsd > 0
                            ? formatearMonto(previewVesFromUsd, 'VES', locale)
                            : '—'
                          : previewUsd > 0
                            ? formatearMonto(previewUsd, 'USD', locale)
                            : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Caja desplegable de cantidad multiplicadora */}
                  {!isIncome && useQuantityMultiplier && (
                    <div className="rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="txn-quantity-input"
                          className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                        >
                          Cantidad
                        </label>
                        <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Number(quantityStr.replace(',', '.'));
                              const nextVal =
                                Number.isFinite(cur) && cur > 1
                                  ? Number(Math.max(1, cur - 1).toFixed(2))
                                  : 1;
                              setQuantityStr(String(nextVal));
                            }}
                            className="px-2 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                            aria-label="Disminuir cantidad"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            ref={quantityInputRef}
                            id="txn-quantity-input"
                            data-plain-input="true"
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min="0.01"
                            value={quantityStr}
                            onChange={(e) => setQuantityStr(e.target.value)}
                            placeholder="1"
                            className="w-16 px-1.5 py-1 bg-transparent border-0 text-center text-sm font-bold font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:ring-0"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const cur = Number(quantityStr.replace(',', '.'));
                              const nextVal =
                                Number.isFinite(cur) && cur > 0
                                  ? Number((cur + 1).toFixed(2))
                                  : 1;
                              setQuantityStr(String(nextVal));
                            }}
                            className="px-2 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-right font-mono-tabular">
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {Number.isFinite(parsedUnitAmount) &&
                          parsedUnitAmount > 0 &&
                          hasValidQuantity
                            ? `${parsedQuantity} × ${formatearMonto(parsedUnitAmount, currency, locale)}`
                            : 'Total a registrar'}
                        </div>
                        <div className="text-sm font-bold text-[var(--expense-color)]">
                          Total:{' '}
                          {hasValidAmount
                            ? formatearMonto(parsedAmount, currency, locale)
                            : '—'}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Entrada de tasa manual (tanto en USD como en VES) */}
                  {rateSource === 'manual' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor="txn-manual-rate-input"
                        className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0"
                      >
                        Tasa (Bs/USD):
                      </label>
                      <input
                        id="txn-manual-rate-input"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0.01"
                        value={manualRateStr}
                        onChange={(e) => setManualRateStr(e.target.value)}
                        placeholder={currency === 'USD' ? 'Ej. 600.00' : 'Ej. 385.50'}
                        className="w-32 px-2.5 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border-hairline)] text-xs font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                      {officialRateDate && lockedOfficialRate && (
                        <button
                          type="button"
                          onClick={() => setManualRateStr(String(lockedOfficialRate))}
                          className="text-[11px] font-semibold text-[var(--pink-primary)] hover:underline"
                        >
                          Usar BCV
                        </button>
                      )}
                      {currency === 'USD' && (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          Referencia para el registro en Bs
                        </span>
                      )}
                    </div>
                  )}

                  {/* Calculadora auxiliar USD → Bs cuando el movimiento es en VES */}
                  {currency === 'VES' && (
                    <UsdToVesHelper
                      officialRate={lockedOfficialRate}
                      defaultManualRate={defaultManualRate}
                      currentRate={validSelectedRate}
                      rateSource={rateSource === 'bcv' ? 'bcv' : 'manual'}
                      locale={locale}
                      compact
                      onApplyVesAmount={(vesAmountStr, usedRate, src) => {
                        setAmountStr(vesAmountStr);
                        setRateSource(src);
                        if (src === 'manual') {
                          setManualRateStr(String(usedRate));
                        }
                      }}
                      onRateChange={(usedRate, src) => {
                        setRateSource(src);
                        if (src === 'manual') {
                          setManualRateStr(String(usedRate));
                        }
                      }}
                    />
                  )}
                </div>
              </div>

              {/* Descripción */}
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="txn-description-input"
                  className="text-[13px] font-semibold text-[var(--text-primary)]"
                >
                  Descripción
                </label>
                <input
                  id="txn-description-input"
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    isIncome
                      ? 'Ej. Pago de quincena, proyecto freelance, reembolso...'
                      : isItemizedPurchase
                        ? 'Ej. Compra en Farmatodo, mercado semanal...'
                        : 'Ej. Almuerzo, supermercado, internet, farmacia...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
                />

                {autoSuggestionInfo && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px]">
                    <div className="flex items-center gap-1.5 text-[var(--text-secondary)] min-w-0 truncate">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                      <span className="truncate">
                        Auto-completado por historial:{' '}
                        <strong className="font-semibold text-[var(--text-primary)]">
                          {autoSuggestionInfo.summaryText}
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleUndoAutoSuggestion}
                      className="shrink-0 inline-flex items-center gap-1 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Deshacer</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Categoría y Billetera (2 columnas) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="txn-category-select"
                    className="text-[13px] font-semibold text-[var(--text-primary)]"
                  >
                    Categoría
                  </label>
                  <select
                    id="txn-category-select"
                    value={categoryId}
                    onChange={(e) => {
                      userEditedCategoryRef.current = true;
                      setCategoryId(e.target.value);
                    }}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
                  >
                    {filteredCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="txn-wallet-select"
                    className="text-[13px] font-semibold text-[var(--text-primary)]"
                  >
                    Billetera / Cuenta
                  </label>

                  {executionMode === 'before' ? (
                    <div className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-dashed border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] flex items-center gap-2 min-h-[42px]">
                      <History className="w-3.5 h-3.5 text-[var(--pink-primary)] shrink-0" />
                      <span className="truncate">Sin afectar ninguna billetera</span>
                    </div>
                  ) : (
                    <select
                      id="txn-wallet-select"
                      value={walletId}
                      onChange={(e) => {
                        userEditedWalletRef.current = true;
                        setWalletId(e.target.value);
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
                    >
                      <option value="">Sin billetera asignada</option>
                      {activeWallets.map((w) => {
                        const isCard = Boolean(
                          w.isCreditCard || w.type === 'credit_card'
                        );
                        return (
                          <option key={w.id} value={w.id}>
                            {w.name} ({isCard ? `Crédito · ${w.currency}` : w.currency})
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>
              </div>
            </div>

            {/* COLUMNA DERECHA (5 cols): Estado e Impacto, Fecha/Hora, Clasificación/Fuente y Extras */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {/* Tarjeta Estado e Impacto */}
              <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 flex flex-col gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Estado e impacto
                </span>

                <div
                  role="group"
                  aria-label="Estado del movimiento"
                  className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]"
                >
                  <button
                    type="button"
                    aria-pressed={executionMode === 'today'}
                    onClick={() => handleSelectExecutionMode('today')}
                    className={`flex items-center justify-center py-1.5 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      executionMode === 'today'
                        ? 'bg-[var(--income-bg)] text-[var(--income-color)] border border-[var(--income-color)]/35'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <span className="truncate">
                      {isIncome ? 'Recibido hoy' : 'Pagado hoy'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={executionMode === 'before'}
                    onClick={() => handleSelectExecutionMode('before')}
                    className={`flex items-center justify-center py-1.5 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      executionMode === 'before'
                        ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border border-[var(--pink-primary)]/35'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <span className="truncate">
                      {isIncome ? 'Recibido antes' : 'Pagado antes'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={executionMode === 'pending'}
                    onClick={() => handleSelectExecutionMode('pending')}
                    className={`flex items-center justify-center py-1.5 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      executionMode === 'pending'
                        ? 'bg-[var(--lavender-soft)] text-[var(--lavender-text)] border border-[var(--lavender-accent)]/35'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    <span className="truncate">Pendiente</span>
                  </button>
                </div>

                <p className="flex items-start gap-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                  <Info
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      executionMode === 'today'
                        ? 'text-[var(--income-color)]'
                        : executionMode === 'pending'
                          ? 'text-[var(--lavender-accent)]'
                          : 'text-[var(--pink-primary)]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {executionMode === 'before'
                      ? 'Se registrará en el historial sin alterar el saldo actual de tus billeteras.'
                      : executionMode === 'pending'
                        ? isIncome
                          ? 'Se agregará a tu saldo proyectado como ingreso por recibir.'
                          : 'Se agregará a tu Agenda de Pagos como compromiso pendiente.'
                        : isSelectedCreditCard
                          ? isIncome
                            ? 'Se registrará como reembolso o nota de crédito en tu tarjeta, reduciendo el saldo utilizado.'
                            : 'Se cargará al cupo utilizado de tu tarjeta de crédito (aumenta el monto por pagar).'
                          : isIncome
                            ? 'Se sumará de inmediato al saldo disponible de la billetera seleccionada.'
                            : 'Se descontará de inmediato del saldo disponible de la billetera seleccionada.'}
                  </span>
                </p>
              </div>

              {/* Fecha y Hora (2 columnas) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="txn-date-input"
                    className="text-[13px] font-semibold text-[var(--text-primary)]"
                  >
                    Fecha
                  </label>
                  <input
                    id="txn-date-input"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => applyRateForSelectedDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-[13px] font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
                  />
                  {dateRateHint && (
                    <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                      Tasa aplicada: {dateRateHint}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="txn-time-input"
                    className="text-[13px] font-semibold text-[var(--text-primary)]"
                  >
                    Hora
                  </label>
                  <input
                    id="txn-time-input"
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-[13px] font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] transition-colors"
                  />
                </div>
              </div>

              {/* Clasificación y Recurrencia (Gasto) / Origen y Fuente (Ingreso) en misma armonía */}
              {!isIncome ? (
                <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Clasificación
                    </span>
                    <div
                      role="group"
                      aria-label="Clasificación del gasto"
                      className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]"
                    >
                      <button
                        type="button"
                        aria-pressed={expenseType === 'variable'}
                        onClick={() => {
                          userEditedExpenseTypeRef.current = true;
                          setExpenseType('variable');
                        }}
                        className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                          expenseType === 'variable'
                            ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Variable
                      </button>
                      <button
                        type="button"
                        aria-pressed={expenseType === 'fixed'}
                        onClick={() => {
                          userEditedExpenseTypeRef.current = true;
                          setExpenseType('fixed');
                        }}
                        className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                          expenseType === 'fixed'
                            ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Fijo
                      </button>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-2.5 border-t border-[var(--border-divider)] text-[13px] font-semibold text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={isRecurring}
                      onChange={(e) => setIsRecurring(e.target.checked)}
                      className="w-4 h-4 rounded border-[var(--border-hairline)] accent-[var(--pink-primary)] cursor-pointer"
                    />
                    <Repeat
                      className="w-3.5 h-3.5 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <span>Repetir mensualmente</span>
                  </label>
                </div>
              ) : (
                <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="txn-source-input"
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                    >
                      <Briefcase
                        className="w-3.5 h-3.5 text-[var(--income-color)]"
                        aria-hidden="true"
                      />
                      <span>Origen / Fuente</span>
                    </label>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      Opcional
                    </span>
                  </div>

                  <input
                    id="txn-source-input"
                    type="text"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    placeholder="Ej. Empresa, cliente, venta, bono..."
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--income-color)] transition-colors"
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {INCOME_QUICK_SOURCES.map((presetSource) => {
                      const active =
                        source.trim().toLowerCase() === presetSource.toLowerCase();
                      return (
                        <button
                          key={presetSource}
                          type="button"
                          onClick={() => setSource(presetSource)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-[var(--income-bg)] text-[var(--income-color)] border-[var(--income-color)]/40'
                              : 'bg-[var(--background)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {presetSource}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Panel colapsable: Comisión bancaria, método de pago y notas */}
              <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                      {canApplyBankFee ? 'Comisión y notas' : 'Método de pago y notas'}
                    </span>
                    {!showAdvanced && advancedActiveSummary && (
                      <span className="text-[11px] font-normal text-[var(--pink-primary)] truncate">
                        · {advancedActiveSummary}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                      showAdvanced ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {showAdvanced && (
                  <div className="px-4 pb-4 pt-3 border-t border-[var(--border-divider)] space-y-3.5">
                    {/* Comisión bancaria interbancaria */}
                    {canApplyBankFee && (
                      <div className="space-y-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                          <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Comisión bancaria</span>
                        </span>

                        <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[var(--background)] border border-[var(--border-hairline)]">
                          <button
                            type="button"
                            aria-pressed={!isOtherBank}
                            onClick={() => setIsOtherBank(false)}
                            className={`py-1 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              !isOtherBank
                                ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Sin comisión
                          </button>
                          <button
                            type="button"
                            aria-pressed={isOtherBank && interbankType === 'pago_movil'}
                            onClick={() => {
                              setIsOtherBank(true);
                              setInterbankType('pago_movil');
                            }}
                            className={`py-1 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              isOtherBank && interbankType === 'pago_movil'
                                ? 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Pago Móvil
                          </button>
                          <button
                            type="button"
                            aria-pressed={
                              isOtherBank && interbankType === 'transferencia'
                            }
                            onClick={() => {
                              setIsOtherBank(true);
                              setInterbankType('transferencia');
                            }}
                            className={`py-1 px-2 rounded-full text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              isOtherBank && interbankType === 'transferencia'
                                ? 'bg-[var(--pink-light)] text-[var(--pink-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Transferencia
                          </button>
                        </div>

                        {isOtherBank && (
                          <div className="rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] p-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label
                                htmlFor="txn-fee-input"
                                className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]"
                              >
                                <Percent className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  {interbankType === 'transferencia' &&
                                  transferFeeMode === 'fixed_ves'
                                    ? 'Monto fijo (Bs)'
                                    : 'Porcentaje (%)'}
                                </span>
                              </label>
                              <div className="flex items-center gap-1.5">
                                {interbankType === 'transferencia' && (
                                  <div className="inline-flex p-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[10px] font-semibold">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTransferFeeMode('fixed_ves');
                                        setFeePercentStr('54');
                                      }}
                                      className={`px-2 py-0.5 rounded-full ${
                                        transferFeeMode === 'fixed_ves'
                                          ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                                          : 'text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      Bs fijo
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTransferFeeMode('percent');
                                        setFeePercentStr('1.5');
                                      }}
                                      className={`px-2 py-0.5 rounded-full ${
                                        transferFeeMode === 'percent'
                                          ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                                          : 'text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      %
                                    </button>
                                  </div>
                                )}
                                <input
                                  id="txn-fee-input"
                                  type="number"
                                  inputMode="decimal"
                                  step="0.01"
                                  min="0"
                                  value={feePercentStr}
                                  onChange={(e) => setFeePercentStr(e.target.value)}
                                  className="w-20 px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono-tabular font-semibold text-right text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                                />
                              </div>
                            </div>

                            {calculatedFeeAmount > 0 && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-divider)] text-[11px] font-mono-tabular">
                                <span className="text-[var(--text-secondary)]">
                                  Comisión:{' '}
                                  <strong className="text-[var(--text-primary)]">
                                    {formatearMonto(
                                      calculatedFeeAmount,
                                      currency,
                                      locale
                                    )}
                                  </strong>
                                  {isMinimumFeeApplied &&
                                  interbankType === 'pago_movil'
                                    ? ' (mín. 14 Bs)'
                                    : ''}
                                </span>
                                <span className="font-semibold text-[var(--expense-color)]">
                                  Débito:{' '}
                                  {formatearMonto(
                                    totalDebitedFromWallet,
                                    currency,
                                    locale
                                  )}
                                  {currency === 'VES' && totalDebitedUsd > 0
                                    ? ` (${formatearMonto(totalDebitedUsd, 'USD', locale)})`
                                    : ''}
                                </span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Método de pago */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="txn-payment-method"
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Método de pago (opcional)
                      </label>
                      <input
                        id="txn-payment-method"
                        type="text"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        placeholder={
                          isIncome
                            ? 'Ej. Transferencia, Zelle, Efectivo, Pago Móvil...'
                            : 'Ej. Pago Móvil, Zelle, Efectivo, Tarjeta...'
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)]"
                      />
                    </div>

                    {/* Notas opcionales */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="txn-notes-input"
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Notas opcionales
                      </label>
                      <textarea
                        id="txn-notes-input"
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Referencia o comentario..."
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)] resize-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* PANEL DE COMPRA DETALLADA (Ancho completo cuando el usuario activó Desglose) */}
          {!isIncome && isItemizedPurchase && (
            <div className="rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[var(--pink-primary)]" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Desglose de artículos comprados
                  </span>
                </div>
                {itemizedSubtotalWithPrices > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setUseQuantityMultiplier(false);
                      setQuantityStr('1');
                      setAmountStr(
                        String(Number(itemizedSubtotalWithPrices.toFixed(2)))
                      );
                    }}
                    className="text-xs font-semibold text-[var(--pink-primary)] hover:underline font-mono-tabular"
                  >
                    Usar suma (
                    {formatearMonto(itemizedSubtotalWithPrices, currency, locale)})
                  </button>
                )}
              </div>

              {/* Comercio / Tienda */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Comercio o tienda (ej. Farmatodo, Locatel...)"
                  className="sm:flex-1 px-3.5 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_STORES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setStoreName(st);
                        if (!description.trim()) {
                          setDescription(`Compra en ${st}`);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        storeName.toLowerCase() === st.toLowerCase()
                          ? 'bg-[var(--pink-light)] text-[var(--pink-primary)] border-[var(--pink-primary)]/40'
                          : 'bg-[var(--background)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Agregar producto */}
              <div className="space-y-2">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPurchasedItem();
                      }
                    }}
                    placeholder="Nombre del producto..."
                    className="col-span-6 px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="1"
                    min="0.1"
                    value={newItemQtyStr}
                    onChange={(e) => setNewItemQtyStr(e.target.value)}
                    placeholder="Cant."
                    title="Cantidad"
                    className="col-span-2 px-2 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-center text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={newItemPriceStr}
                    onChange={(e) => setNewItemPriceStr(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPurchasedItem();
                      }
                    }}
                    placeholder={currency === 'USD' ? '$ unit.' : 'Bs unit.'}
                    title="Precio unitario (opcional)"
                    className="col-span-3 px-2.5 py-2 rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/55 focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddPurchasedItem}
                    disabled={!newItemName.trim()}
                    className="col-span-1 flex items-center justify-center rounded-xl bg-[var(--pink-primary)] text-white hover:opacity-90 disabled:opacity-40 transition-opacity"
                    aria-label="Agregar producto"
                    title="Agregar producto"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {quickPriceMatch && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border-hairline)] text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      Último precio registrado:{' '}
                      <strong className="font-mono-tabular text-[var(--text-primary)]">
                        {formatearMonto(
                          quickPriceMatch.unitPriceOriginal,
                          quickPriceMatch.currency,
                          locale
                        )}
                      </strong>
                      {quickPriceMatch.storeName
                        ? ` en ${quickPriceMatch.storeName}`
                        : ''}
                    </span>
                    {suggestedPriceInModalCurrency != null && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewItemPriceStr(String(suggestedPriceInModalCurrency))
                        }
                        className="font-semibold text-[var(--pink-primary)] hover:underline"
                      >
                        Usar{' '}
                        {formatearMonto(
                          suggestedPriceInModalCurrency,
                          currency,
                          locale
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Lista de productos agregados */}
              {purchasedItems.length > 0 && (
                <div className="divide-y divide-[var(--border-divider)] rounded-xl bg-[var(--background)] border border-[var(--border-hairline)] overflow-hidden">
                  {purchasedItems.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdatePurchasedItemQuantity(it.id, -1)
                            }
                            className="px-1.5 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            aria-label="Disminuir cantidad"
                          >
                            -
                          </button>
                          <span className="px-1.5 font-mono-tabular font-semibold text-[var(--text-primary)]">
                            {it.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdatePurchasedItemQuantity(it.id, 1)
                            }
                            className="px-1.5 py-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            aria-label="Aumentar cantidad"
                          >
                            +
                          </button>
                        </div>
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {it.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {it.unitPrice != null && it.unitPrice > 0 && (
                          <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                            {formatearMonto(
                              it.unitPrice * it.quantity,
                              currency,
                              locale
                            )}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePurchasedItem(it.id)}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--expense-color)] rounded-md transition-colors"
                          aria-label="Eliminar producto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>

        {/* Footer fijo con estado/resumen neto y botones pill */}
        <footer className="shrink-0 px-5 sm:px-7 py-4 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/55 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-xs">
            {hasValidAmount ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span
                  className={`font-mono-tabular text-sm font-bold ${
                    executionMode === 'pending'
                      ? 'text-[var(--lavender-accent)]'
                      : isIncome
                        ? 'text-[var(--income-color)]'
                        : 'text-[var(--expense-color)]'
                  }`}
                >
                  {isIncome ? '+' : '-'}
                  {formatearMonto(
                    canApplyBankFee && isOtherBank
                      ? totalDebitedFromWallet
                      : parsedAmount,
                    currency,
                    locale
                  )}
                </span>
                <span className="text-[var(--text-secondary)] truncate">
                  {executionMode === 'before'
                    ? '· Sin afectar billetera'
                    : executionMode === 'pending'
                      ? '· Saldo proyectado'
                      : selectedWalletObj
                        ? `· ${selectedWalletObj.name}`
                        : '· Sin billetera'}
                </span>
              </div>
            ) : (
              <span className="text-[var(--text-secondary)]">
                Completa monto y descripción para guardar
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="transaction-modal-form"
              className={`px-6 py-2 rounded-full text-xs font-semibold text-white shadow-xs transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 ${
                isIncome
                  ? 'bg-[var(--income-color)] hover:opacity-90 focus-visible:ring-[var(--income-color)]'
                  : 'bg-[var(--pink-primary)] hover:opacity-90 focus-visible:ring-[var(--pink-primary)]'
              }`}
            >
              {submitLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
