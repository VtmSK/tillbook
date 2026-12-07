import { alpha, createTheme } from '@mui/material/styles';

// "Glass": frosted panes floating over a slow wash of colour, like a till screen
// lit from behind. Panes are translucent and blur what is under them; type is quiet
// and exact; one electric indigo carries every action.
//
// Token names are kept from the first design so every screen keeps working:
// desk = what lies behind the panes, sheet = a solid pane colour (used where
// glass would not read, such as tooltips), carbon = ink, faint = secondary ink,
// rule = hairlines, ballpoint = the accent, canary = owed / running low, stamp = loss and danger.
export const palettes = {
  light: {
    desk: '#EEF1F8',
    sheet: '#FFFFFF',
    carbon: '#15161D',
    faint: '#5B5F70',
    rule: 'rgba(21, 22, 40, 0.08)',
    ballpoint: '#3D55E8',
    canary: '#FFB224',
    canaryInk: '#9A5B00',
    stamp: '#C4302B',
    // Checked with the dataviz palette validator against the pane colour.
    chart: '#4A63FF',
    chartSoft: '#97A6FF',
    // Profit is green wherever it appears. Categories take seven series hues in a fixed order; green is left out so it only ever means profit.
    // Both checked with the dataviz palette validator against the pane colour.
    profit: '#008A17',
    series: ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#6A4CE2', '#EC4647'],
    other: '#9A9DAB',
    glass: 'rgba(255, 255, 255, 0.52)',
    glassStrong: 'rgba(250, 251, 255, 0.82)',
    glassEdge: 'rgba(255, 255, 255, 0.75)',
    glassHighlight: 'rgba(255, 255, 255, 0.9)',
    shadow: 'rgba(40, 48, 90, 0.16)',
    field: 'rgba(255, 255, 255, 0.6)',
    glow: [
      'radial-gradient(42% 52% at 8% 4%, rgba(110, 160, 255, 0.7), transparent 70%)',
      'radial-gradient(38% 46% at 92% 10%, rgba(190, 160, 255, 0.7), transparent 70%)',
      'radial-gradient(46% 50% at 78% 96%, rgba(120, 230, 205, 0.6), transparent 70%)',
      'radial-gradient(36% 40% at 18% 88%, rgba(255, 196, 150, 0.5), transparent 70%)',
    ].join(', '),
  },
  dark: {
    desk: '#0B0D16',
    sheet: '#1E2130',
    carbon: '#F2F3F8',
    faint: '#A2A6B8',
    rule: 'rgba(255, 255, 255, 0.08)',
    ballpoint: '#7B92FF',
    canary: '#FFB224',
    canaryInk: '#FFC75A',
    stamp: '#FF7A7D',
    chart: '#7B92FF',
    chartSoft: '#43509E',
    profit: '#0AAC23',
    series: ['#338CED', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#9887EF', '#EB6263'],
    other: '#6B6F80',
    glass: 'rgba(30, 33, 48, 0.52)',
    glassStrong: 'rgba(26, 29, 42, 0.86)',
    glassEdge: 'rgba(255, 255, 255, 0.09)',
    glassHighlight: 'rgba(255, 255, 255, 0.10)',
    shadow: 'rgba(0, 0, 0, 0.5)',
    field: 'rgba(255, 255, 255, 0.05)',
    glow: [
      'radial-gradient(42% 52% at 8% 4%, rgba(56, 92, 255, 0.38), transparent 70%)',
      'radial-gradient(38% 46% at 92% 10%, rgba(140, 70, 255, 0.30), transparent 70%)',
      'radial-gradient(46% 50% at 78% 96%, rgba(20, 170, 150, 0.22), transparent 70%)',
      'radial-gradient(36% 40% at 18% 88%, rgba(255, 120, 80, 0.12), transparent 70%)',
    ].join(', '),
  },
};

// Kept for components that set font widths; Geist has one width, so these are no-ops.
export const width = { narrow: '100%', normal: '100%', wide: '100%' };
export const FONT = ['"Geist Variable"', 'Geist', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI Variable"', 'system-ui', 'sans-serif'].join(',');

export const brand = palettes.light;

// The one glass recipe. level 'pane' for content, 'strong' for windows that sit on top of content.
// The colour of a category: its place in the shop's category list picks a series hue.
// Never cycled; an eighth category and beyond share a neutral grey.
export function categoryColor(theme, categories, categoryId) {
  const c = theme.palette.book;
  const index = categories.findIndex((row) => row.id === categoryId);
  return index >= 0 && index < c.series.length ? c.series[index] : c.other;
}

export function glass(theme, level = 'pane') {
  const c = theme.palette.book;
  return {
    backgroundColor: level === 'strong' ? c.glassStrong : c.glass,
    backdropFilter: 'blur(28px) saturate(170%)',
    WebkitBackdropFilter: 'blur(28px) saturate(170%)',
    border: `1px solid ${c.glassEdge}`,
    boxShadow: `inset 0 1px 0 ${c.glassHighlight}, 0 1px 2px ${alpha('#000', 0.04)}, 0 18px 40px -18px ${c.shadow}`,
  };
}

export function createAppTheme(mode = 'light') {
  const c = palettes[mode] || palettes.light;
  const dark = mode === 'dark';

  return createTheme({
    palette: {
      mode,
      primary: { main: c.ballpoint, contrastText: dark ? '#0B0D18' : '#FFFFFF' },
      secondary: { main: c.canary, contrastText: '#2A1F00' },
      error: { main: c.stamp },
      warning: { main: c.canaryInk },
      success: { main: c.ballpoint },
      background: { default: c.desk, paper: c.sheet },
      text: { primary: c.carbon, secondary: c.faint },
      divider: c.rule,
      book: c,
    },
    typography: {
      fontFamily: FONT,
      fontSize: 14,
      // Scale: 12 / 14 / 16 / 18 / 24 / 36 / 56
      h3: { fontSize: '3.5rem', fontWeight: 620, lineHeight: 1.04, letterSpacing: '-0.04em' },
      h4: { fontSize: '1.5rem', fontWeight: 620, lineHeight: 1.2, letterSpacing: '-0.02em' },
      h5: { fontSize: '1.5rem', fontWeight: 620, lineHeight: 1.2, letterSpacing: '-0.02em' },
      h6: { fontSize: '1.0625rem', fontWeight: 600, lineHeight: 1.3, letterSpacing: '-0.01em' },
      subtitle1: { fontSize: '1rem', fontWeight: 600 },
      subtitle2: { fontSize: '0.875rem', fontWeight: 600 },
      body1: { fontSize: '1rem', lineHeight: 1.5, letterSpacing: '-0.005em' },
      body2: { fontSize: '0.875rem', lineHeight: 1.45 },
      caption: { fontSize: '0.75rem', lineHeight: 1.4 },
      overline: { fontSize: '0.8125rem', fontWeight: 600, textTransform: 'none', letterSpacing: 0, lineHeight: 1.6 },
      button: { textTransform: 'none', fontWeight: 600, fontSize: '0.9375rem', letterSpacing: '-0.005em' },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            fontVariantNumeric: 'tabular-nums',
            WebkitFontSmoothing: 'antialiased',
            backgroundColor: c.desk,
            // The colour behind the glass. A fixed layer, so it stays put while panes scroll over it.
            '&::before': {
              content: '""',
              position: 'fixed',
              inset: 0,
              zIndex: -1,
              background: `${c.glow}, ${c.desk}`,
              pointerEvents: 'none',
            },
          },
          ':focus-visible': { outline: `2px solid ${c.ballpoint}`, outlineOffset: 2 },
          '::selection': { backgroundColor: alpha(c.ballpoint, 0.25) },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': { animation: 'none !important', transition: 'none !important' },
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: 'none' } },
      },
      // Menus, selects and popovers are small glass panes too.
      MuiPopover: {
        styleOverrides: {
          paper: ({ theme }) => ({ ...glass(theme, 'strong'), borderRadius: 14, marginTop: 4 }),
        },
      },
      MuiAutocomplete: {
        styleOverrides: {
          paper: ({ theme }) => ({ ...glass(theme, 'strong'), borderRadius: 14, marginTop: 6 }),
        },
      },
      MuiMenuItem: {
        styleOverrides: { root: { borderRadius: 8, marginInline: 6, minHeight: 40 } },
      },
      MuiAppBar: {
        styleOverrides: { root: { backgroundImage: 'none', boxShadow: 'none' } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { minHeight: 40, borderRadius: 999, paddingInline: 18, transition: 'background-color 160ms, box-shadow 160ms, transform 120ms', '&:active': { transform: 'scale(0.98)' } },
          contained: {
            boxShadow: `inset 0 1px 0 ${alpha('#fff', 0.25)}, 0 8px 18px -8px ${alpha(c.ballpoint, 0.7)}`,
            '&:hover': { boxShadow: `inset 0 1px 0 ${alpha('#fff', 0.25)}, 0 10px 22px -8px ${alpha(c.ballpoint, 0.8)}` },
          },
          outlined: {
            borderColor: c.rule,
            backgroundColor: c.field,
            backdropFilter: 'blur(12px)',
            '&:hover': { borderColor: alpha(c.carbon, 0.25), backgroundColor: c.field },
          },
          sizeLarge: { minHeight: 48, paddingInline: 24, fontSize: '1rem' },
        },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: 999 } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            backgroundColor: c.field,
            transition: 'box-shadow 160ms',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: c.rule },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha(c.carbon, 0.22) },
            '&.Mui-focused': { boxShadow: `0 0 0 4px ${alpha(c.ballpoint, 0.16)}` },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: c.ballpoint, borderWidth: 1 },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderColor: c.rule, paddingTop: 12, paddingBottom: 12 },
          head: { fontWeight: 550, fontSize: '0.8125rem', color: c.faint, paddingTop: 10, paddingBottom: 10 },
          stickyHeader: { backgroundColor: 'transparent', backdropFilter: 'blur(20px)' },
        },
      },
      MuiTableRow: {
        styleOverrides: { root: { '&.MuiTableRow-hover:hover': { backgroundColor: alpha(c.ballpoint, dark ? 0.08 : 0.05) } } },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            marginInline: 10,
            transition: 'background-color 160ms',
            '&:hover': { backgroundColor: alpha(c.carbon, dark ? 0.06 : 0.04) },
            '&.Mui-selected, &.Mui-selected:hover': {
              backgroundColor: alpha(c.ballpoint, dark ? 0.18 : 0.12),
              color: c.ballpoint,
              '& .MuiListItemIcon-root': { color: c.ballpoint },
            },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: ({ theme }) => ({ ...glass(theme, 'strong'), borderRadius: 26 }),
        },
      },
      MuiBackdrop: {
        styleOverrides: {
          root: { backgroundColor: dark ? 'rgba(4, 6, 14, 0.5)' : 'rgba(30, 36, 70, 0.18)', backdropFilter: 'blur(6px)' },
          invisible: { backgroundColor: 'transparent', backdropFilter: 'none' },
        },
      },
      MuiDialogTitle: { styleOverrides: { root: { fontWeight: 620, letterSpacing: '-0.02em' } } },
      MuiTabs: { styleOverrides: { indicator: { height: 3, borderRadius: 3 } } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, minHeight: 40 } } },
      MuiToggleButtonGroup: {
        styleOverrides: { root: { backgroundColor: alpha(c.carbon, dark ? 0.08 : 0.05), borderRadius: 999, padding: 2, gap: 2 } },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            border: 'none',
            borderRadius: '999px !important',
            color: c.faint,
            '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: c.sheet, color: c.carbon, boxShadow: `0 1px 3px ${c.shadow}` },
          },
        },
      },
      MuiChip: { styleOverrides: { root: { borderRadius: 999, fontWeight: 550 } } },
      MuiSwitch: {
        styleOverrides: {
          root: { padding: 8 },
          track: { borderRadius: 999, opacity: 1, backgroundColor: alpha(c.carbon, 0.2) },
          thumb: { boxShadow: '0 1px 3px rgba(0,0,0,0.25)' },
          switchBase: { '&.Mui-checked + .MuiSwitch-track': { opacity: 1 } },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: { root: { borderRadius: 16, backgroundColor: dark ? c.sheet : c.carbon, color: dark ? c.carbon : '#fff' } },
      },
      MuiAlert: { styleOverrides: { root: { borderRadius: 14 } } },
      MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: c.carbon, color: c.sheet, fontSize: 12, borderRadius: 8 } } },
      MuiLinearProgress: { styleOverrides: { root: { backgroundColor: c.rule, borderRadius: 999 }, bar: { borderRadius: 999 } } },
    },
  });
}
