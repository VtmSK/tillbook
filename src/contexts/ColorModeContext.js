import React, { createContext, useContext, useMemo, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { createAppTheme } from '../theme';

const STORAGE_KEY = 'tillbook_color_mode';
const ColorModeContext = createContext({ mode: 'light', toggle: () => {} });

export function ColorModeProvider({ children }) {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [stored, setStored] = useState(() => localStorage.getItem(STORAGE_KEY));
  const mode = stored || (prefersDark ? 'dark' : 'light');

  const value = useMemo(() => ({
    mode,
    toggle: () => {
      const next = mode === 'dark' ? 'light' : 'dark';
      localStorage.setItem(STORAGE_KEY, next);
      setStored(next);
    },
  }), [mode]);

  const theme = useMemo(() => createAppTheme(mode), [mode]);

  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </ColorModeContext.Provider>
  );
}

export function useColorMode() {
  return useContext(ColorModeContext);
}
