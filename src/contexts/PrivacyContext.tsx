import React, { createContext, useContext, useEffect, useState } from 'react';
import { CurrencyCode } from '../types/finance';
import { formatearMonto } from '../services/bcvApi';

const PRIVACY_STORAGE_KEY = 'mis_finanzas_privacy_mode_v1';

interface PrivacyContextValue {
  isPrivacyMode: boolean;
  setPrivacyMode: (value: boolean) => void;
  togglePrivacyMode: () => void;
  maskValue: (formattedText: string) => string;
  displayMonto: (
    monto: number | null | undefined,
    moneda?: CurrencyCode,
    locale?: string
  ) => string;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  isPrivacyMode: false,
  setPrivacyMode: () => {},
  togglePrivacyMode: () => {},
  maskValue: (text) => text,
  displayMonto: (monto, moneda = 'USD', locale = 'es-VE') =>
    formatearMonto(monto, moneda, locale),
});

export const PrivacyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isPrivacyMode, setIsPrivacyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PRIVACY_STORAGE_KEY, String(isPrivacyMode));
    } catch {
      // ignore storage errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.privacyMode = isPrivacyMode
        ? 'true'
        : 'false';
    }
  }, [isPrivacyMode]);

  const togglePrivacyMode = () => setIsPrivacyMode((prev) => !prev);

  const maskValue = (formattedText: string) =>
    isPrivacyMode ? '••••••' : formattedText;

  const displayMonto = (
    monto: number | null | undefined,
    moneda: CurrencyCode = 'USD',
    locale: string = 'es-VE'
  ) => (isPrivacyMode ? '••••••' : formatearMonto(monto, moneda, locale));

  return (
    <PrivacyContext.Provider
      value={{
        isPrivacyMode,
        setPrivacyMode: setIsPrivacyMode,
        togglePrivacyMode,
        maskValue,
        displayMonto,
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
};

export const usePrivacyMode = () => useContext(PrivacyContext);
