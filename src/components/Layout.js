import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Button,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import AddIcon from '@mui/icons-material/Add';
import OverviewIcon from '@mui/icons-material/TodayOutlined';
import ReceiptIcon from '@mui/icons-material/ReceiptLongOutlined';
import UnpaidIcon from '@mui/icons-material/HourglassEmptyOutlined';
import InventoryIcon from '@mui/icons-material/Inventory2Outlined';
import BusinessIcon from '@mui/icons-material/StorefrontOutlined';
import SettingsIcon from '@mui/icons-material/SettingsOutlined';
import DarkModeIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeIcon from '@mui/icons-material/LightModeOutlined';
import Logo from './Logo';
import { useStore } from '../contexts/StoreContext';
import { useAuth } from '../contexts/AuthContext';
import { useColorMode } from '../contexts/ColorModeContext';
import { useBillDialog } from '../contexts/BillDialogContext';
import { glass } from '../theme';

const drawerWidth = 252;

export default function Layout({ children }) {
  const theme = useTheme();
  const c = theme.palette.book;
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useStore();
  const { user } = useAuth();
  const { mode, toggle } = useColorMode();
  const { bills, minimized, openNewBill, restore } = useBillDialog();
  const unpaidView = location.pathname === '/orders' && new URLSearchParams(location.search).get('status') === 'unpaid';

  const isActive = (path) => {
    if (path === '/orders?status=unpaid') return unpaidView;
    if (path === '/orders') return location.pathname.startsWith('/orders') && !unpaidView;
    return location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
  };

  const groups = [
    [
      { text: t('dashboard'), icon: <OverviewIcon />, path: '/' },
      { text: t('orders'), icon: <ReceiptIcon />, path: '/orders' },
      { text: t('unpaidBills'), icon: <UnpaidIcon />, path: '/orders?status=unpaid' },
    ],
    [
      { text: t('products'), icon: <InventoryIcon />, path: '/products' },
      { text: t('companies'), icon: <BusinessIcon />, path: '/companies' },
    ],
  ];
  const settingsItem = { text: t('settings'), icon: <SettingsIcon />, path: '/settings' };

  const go = (path) => {
    navigate(path);
    setMobileOpen(false);
  };

  // "New bill" brings back bills that are tucked away before starting yet another one.
  const newBill = () => {
    setMobileOpen(false);
    if (bills.length && minimized) restore();
    else openNewBill({ forceNew: true });
  };

  const navButton = (item) => (
    <ListItemButton key={item.path} selected={isActive(item.path)} onClick={() => go(item.path)} sx={{ py: 0.75, pl: 1.5, mb: 0.25 }}>
      <ListItemIcon sx={{ minWidth: 34, color: 'text.secondary', '& svg': { fontSize: 20 } }}>{item.icon}</ListItemIcon>
      <ListItemText primary={item.text} primaryTypographyProps={{ fontSize: 15, fontWeight: 550 }} />
    </ListItemButton>
  );

  const drawer = (
    <Box
      display="flex"
      flexDirection="column"
      py={2.5}
      sx={(t2) => ({
        ...glass(t2),
        borderRadius: '24px',
        m: 1.5,
        height: 'calc(100% - 24px)',
        overflowY: 'auto',
      })}
    >
      <Box px={2.5} mb={3}>
        <Logo size={30} />
      </Box>
      <Box px={2} mb={3}>
        <Button variant="contained" fullWidth startIcon={<AddIcon />} onClick={newBill}>
          {bills.length && minimized ? `${t('openBills')} (${bills.length})` : t('newBill')}
        </Button>
      </Box>
      <Box flexGrow={1}>
        {groups.map((items, index) => (
          <List key={index} disablePadding sx={{ mb: 3 }}>{items.map(navButton)}</List>
        ))}
      </Box>
      <List disablePadding>
        {navButton(settingsItem)}
        <ListItemButton onClick={toggle} sx={{ py: 0.75, pl: 1.5 }}>
          <ListItemIcon sx={{ minWidth: 34, color: 'text.secondary', '& svg': { fontSize: 20 } }}>
            {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
          </ListItemIcon>
          <ListItemText primary={mode === 'dark' ? t('lightMode') : t('darkMode')} primaryTypographyProps={{ fontSize: 15, fontWeight: 550 }} />
        </ListItemButton>
      </List>
      {user && (
        <Box mx={1.25} mt={2} px={1.5} py={1.25} sx={(t2) => ({ borderRadius: '14px', bgcolor: t2.palette.book.field })}>
          <Typography variant="body2" color="text.secondary">{t('signedInAs')}</Typography>
          <Typography variant="body2" fontWeight={600}>{user.displayName}, {t(`role_${user.role}`).toLowerCase()}</Typography>
        </Box>
      )}
    </Box>
  );

  const bottomItems = [
    { text: t('dashboard'), icon: <OverviewIcon />, path: '/' },
    { text: t('products'), icon: <InventoryIcon />, path: '/products' },
    { text: t('newBillShort'), icon: <AddIcon />, path: 'new' },
    { text: t('unpaidShort'), icon: <UnpaidIcon />, path: '/orders?status=unpaid' },
    { text: t('orders'), icon: <ReceiptIcon />, path: '/orders' },
  ];

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {isMobile && (
        <AppBar
          position="fixed"
          color="inherit"
          className="no-print"
          sx={(t2) => ({ ...glass(t2), borderWidth: '0 0 1px', borderRadius: 0, boxShadow: 'none' })}
        >
          <Toolbar>
            <IconButton edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 1 }} aria-label={t('openMenu')}>
              <MenuIcon />
            </IconButton>
            <Box flexGrow={1}><Logo size={26} fontSize="1.125rem" /></Box>
            <Tooltip title={mode === 'dark' ? t('lightMode') : t('darkMode')}>
              <IconButton onClick={toggle} aria-label={mode === 'dark' ? t('lightMode') : t('darkMode')}>
                {mode === 'dark' ? <LightModeIcon /> : <DarkModeIcon />}
              </IconButton>
            </Tooltip>
          </Toolbar>
        </AppBar>
      )}
      <Box component="nav" className="no-print" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isMobile ? 'temporary' : 'permanent'}
          open={isMobile ? mobileOpen : true}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: drawerWidth, boxSizing: 'border-box', border: 'none', bgcolor: 'transparent', boxShadow: 'none' } }}
        >
          {drawer}
        </Drawer>
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          px: { xs: 2, sm: 3, lg: 5 },
          pt: { xs: 'calc(56px + 20px)', sm: 'calc(64px + 24px)', md: 5 },
          pb: { xs: '120px', md: 10 },
        }}
      >
        <Box maxWidth={1200}>{children}</Box>
      </Box>
      {isMobile && (
        <Box
          className="no-print"
          sx={(t2) => ({
            ...glass(t2, 'strong'),
            position: 'fixed',
            left: 10,
            right: 10,
            bottom: 'calc(10px + env(safe-area-inset-bottom))',
            zIndex: 20,
            borderRadius: '24px',
            overflow: 'hidden',
          })}
        >
          <BottomNavigation
            showLabels
            sx={{ bgcolor: 'transparent' }}
            value={bottomItems.find((item) => item.path !== 'new' && isActive(item.path))?.path || false}
            onChange={(_e, value) => (value === 'new' ? newBill() : go(value))}
          >
            {bottomItems.map((item) => (
              <BottomNavigationAction
                key={item.path}
                label={item.text}
                value={item.path}
                icon={item.icon}
                sx={item.path === 'new'
                  ? { minWidth: 0, px: 0.5, color: c.ballpoint, '& .MuiBottomNavigationAction-label': { fontWeight: 650 }, '& svg': { bgcolor: c.ballpoint, color: theme.palette.primary.contrastText, borderRadius: 999, p: 0.25, fontSize: 26 } }
                  : { minWidth: 0, px: 0.5, '&.Mui-selected': { color: c.ballpoint } }}
              />
            ))}
          </BottomNavigation>
        </Box>
      )}
    </Box>
  );
}
