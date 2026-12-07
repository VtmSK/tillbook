import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getSettings, updateSettings } from '../services/api';
import { t, tf } from '../strings';
import { currencySymbol, formatDate, formatPrice, formatQuantity } from '../utils/formatters';

const DEFAULT_SETTINGS = {
  storeName: 'My Store',
  storeAddress: '',
  storeVatNumber: '',
  storePhone: '',
  storeEmail: '',
  currency: 'EUR',
  locale: 'en-GB',
  vatRate: 20,
  timeZone: 'UTC',
  invoiceFooter: '',
};

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const reload = useCallback(async () => {
    try {
      setSettings({ ...DEFAULT_SETTINGS, ...(await getSettings()) });
    } catch (_error) {
      // Keep defaults; pages show their own errors if the server is unreachable.
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const value = useMemo(() => {
    const { currency, locale } = settings;
    return {
      settings,
      t,
      tf,
      reload,
      saveSettings: async (patch) => {
        const next = await updateSettings(patch);
        setSettings({ ...DEFAULT_SETTINGS, ...next });
        return next;
      },
      money: (amount) => formatPrice(amount, currency, locale),
      date: (value) => formatDate(value, locale),
      qty: (value) => formatQuantity(value, locale),
      currencySymbol: currencySymbol(currency, locale),
    };
  }, [settings, reload]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const context = useContext(StoreContext);
  if (!context) throw new Error('useStore must be used within a StoreProvider');
  return context;
}
