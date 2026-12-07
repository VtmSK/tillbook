import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Grid,
  LinearProgress,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { alpha, useTheme } from '@mui/material/styles';
import SalesIcon from '@mui/icons-material/TrendingUpRounded';
import ProfitIcon from '@mui/icons-material/SavingsOutlined';
import OwedIcon from '@mui/icons-material/HourglassEmptyRounded';
import AverageIcon from '@mui/icons-material/ReceiptLongOutlined';
import AllSalesIcon from '@mui/icons-material/ShowChartRounded';
import CostIcon from '@mui/icons-material/Inventory2Outlined';
import DeliveryIcon from '@mui/icons-material/LocalShippingOutlined';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { getDashboard } from '../services/api';
import { useStore } from '../contexts/StoreContext';
import { useBillDialog } from '../contexts/BillDialogContext';
import { OrderNo, Sheet } from '../components/Paper';
import { StatusTag } from '../components/Tags';
import EmptyState from '../components/EmptyState';
import { ChartCard, ColumnChart, Legend, RankBars, SplitBar } from '../components/Charts';
import { categoryColor } from '../theme';
import { formatCompactMoney, formatDay, formatMonth } from '../utils/formatters';

const pad = { px: { xs: 2, sm: 3 } };

function SectionHead({ title, help, to, linkText }) {
  return (
    <Box display="flex" alignItems="baseline" justifyContent="space-between" gap={2} {...pad} pt={2.5} pb={1.5}>
      <Box minWidth={0}>
        <Typography variant="h6" component="h2">{title}</Typography>
        {help && <Typography variant="body2" color="text.secondary" mt={0.25}>{help}</Typography>}
      </Box>
      {to && <Button component={RouterLink} to={to} size="small" sx={{ minHeight: 0, flexShrink: 0 }}>{linkText}</Button>}
    </Box>
  );
}

// One figure in the ledger: a plain label, the number, and a line of context under it.
// hue: a colour from the theme that says what kind of number this is (profit is always green).
function Figure({ label, value, note, tone, icon: Icon, hue }) {
  return (
    <Box
      sx={(theme) => ({
        px: { xs: 1.75, sm: 3 },
        py: { xs: 1.75, sm: 2.25 },
        borderTop: `1px solid ${theme.palette.book.rule}`,
        borderLeft: `1px solid ${theme.palette.book.rule}`,
        height: '100%',
      })}
    >
      <Box display="flex" alignItems="center" gap={1.25}>
        {Icon && (
          <Box
            aria-hidden="true"
            sx={{
              width: 34,
              height: 34,
              flexShrink: 0,
              borderRadius: '11px',
              display: 'grid',
              placeItems: 'center',
              color: hue,
              bgcolor: alpha(hue, 0.14),
              boxShadow: `inset 0 0 0 1px ${alpha(hue, 0.18)}`,
              '& svg': { fontSize: 19 },
            }}
          >
            <Icon />
          </Box>
        )}
        <Typography variant="body2" color="text.secondary" lineHeight={1.3}>{label}</Typography>
      </Box>
      <Typography
        sx={(theme) => ({
          fontWeight: 620,
          letterSpacing: '-0.035em',
          fontSize: { xs: '1.25rem', sm: '1.375rem', md: '1.5rem' },
          lineHeight: 1.25,
          mt: 1.25,
          color: tone === 'loss' ? theme.palette.book.stamp : 'text.primary',
        })}
      >
        {value}
      </Typography>
      {note && <Typography variant="body2" color="text.secondary" mt={0.25}>{note}</Typography>}
    </Box>
  );
}

function RecentBills({ orders }) {
  const { t, money, date } = useStore();
  const navigate = useNavigate();
  if (!orders.length) return <EmptyState title={t('noOrders')} body={t('noOrdersHelp')} />;
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, pb: 1 }}>
      {orders.map((order) => (
        <Box
          component="li"
          key={order.id}
          onClick={() => navigate(`/orders/${order.id}`)}
          onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/orders/${order.id}`); }}
          tabIndex={0}
          sx={(theme) => ({
            display: 'grid',
            gridTemplateColumns: { xs: '1fr auto', sm: '76px 1fr auto auto' },
            alignItems: 'center',
            columnGap: 2,
            ...pad,
            py: 1.25,
            cursor: 'pointer',
            borderTop: `1px solid ${theme.palette.book.rule}`,
            '&:hover': { bgcolor: 'action.hover' },
          })}
        >
          <OrderNo id={order.id} sx={{ display: { xs: 'none', sm: 'inline' } }} />
          <Box minWidth={0}>
            <Typography fontWeight={550} noWrap>{order.customerName}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>{date(order.createdAt)}</Typography>
          </Box>
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}><StatusTag status={order.status} /></Box>
          <Typography
            fontWeight={650}
            textAlign="right"
            sx={{ textDecoration: order.status === 'cancelled' ? 'line-through' : 'none', color: order.status === 'cancelled' ? 'text.secondary' : 'text.primary' }}
          >
            {money(order.totalAmount)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

function RunningLow({ items }) {
  const { t, tf, qty } = useStore();
  if (!items.length) return <EmptyState title={t('noLowStock')} />;
  return (
    <Box {...pad} pb={2}>
      {items.map((product) => {
        const out = product.quantity <= 0;
        const ratio = product.minQuantity > 0 ? Math.min(1, product.quantity / product.minQuantity) : 0;
        return (
          <Box key={product.id} py={1.25} sx={(theme) => ({ borderTop: `1px solid ${theme.palette.book.rule}` })}>
            <Box display="flex" justifyContent="space-between" gap={2} mb={0.75}>
              <Typography fontWeight={550} noWrap>{product.name}</Typography>
              <Typography variant="body2" noWrap sx={(theme) => ({ color: out ? theme.palette.book.stamp : 'text.secondary', fontWeight: out ? 600 : 400 })}>
                {out ? t('outOfStock') : tf('ofMinimum', { qty: qty(product.quantity), min: qty(product.minQuantity), unit: product.unit })}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={ratio * 100}
              aria-label={product.name}
              sx={(theme) => ({ height: 4, borderRadius: 2, '& .MuiLinearProgress-bar': { bgcolor: out ? theme.palette.book.stamp : theme.palette.book.canary } })}
            />
          </Box>
        );
      })}
    </Box>
  );
}

function StockMoves({ rows }) {
  const { t, qty, date } = useStore();
  if (!rows.length) return <EmptyState title={t('noMovements')} />;
  return (
    <Box {...pad} pb={1.5}>
      {rows.map((row) => (
        <Box key={row.id} display="flex" justifyContent="space-between" gap={2} py={1} sx={(theme) => ({ borderTop: `1px solid ${theme.palette.book.rule}` })}>
          <Box minWidth={0}>
            <Typography variant="body2" fontWeight={550} noWrap>{row.product_name}</Typography>
            <Typography variant="body2" color="text.secondary" noWrap>{t(`movement_${row.type}`)}, {date(row.created_at)}</Typography>
          </Box>
          <Typography variant="body2" fontWeight={650} sx={(theme) => ({ whiteSpace: 'nowrap', color: row.quantity < 0 ? 'text.primary' : theme.palette.book.ballpoint })}>
            {row.quantity > 0 ? '+' : '−'}{qty(Math.abs(row.quantity))} {row.unit}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

function SalesChart({ stats }) {
  const { t, money, settings } = useStore();
  const theme = useTheme();
  const c = theme.palette.book;
  const [range, setRange] = useState('days');
  const { currency, locale } = settings;
  const days = range === 'days';
  const source = days ? stats.daily : stats.monthly;
  const rows = source.map((row) => {
    const key = days ? row.date : row.month;
    const long = days
      ? formatDay(row.date, locale, { weekday: 'short', day: 'numeric', month: 'short' })
      : formatMonth(row.month, locale, { month: 'long', year: 'numeric' });
    return {
      key,
      label: days ? formatDay(row.date, locale, { day: 'numeric' }) : formatMonth(row.month, locale),
      title: long,
      value: row.revenue,
      // Profit sits on top of each column in green; the rest of the sales (cost and VAT) below it.
      parts: row.profit != null && row.profit > 0
        ? [
          { key: 'rest', value: row.revenue - row.profit, color: c.chart },
          { key: 'profit', value: row.profit, color: c.profit },
        ]
        : null,
      tooltip: [
        `${t('sales')}: ${money(row.revenue)}`,
        `${t('bills')}: ${row.orders}`,
        ...(row.profit != null ? [`${t('profit')}: ${money(row.profit)}`] : []),
      ],
      cells: [long, money(row.revenue), String(row.orders), row.profit == null ? '—' : money(row.profit)],
    };
  });

  return (
    <ChartCard
      title={t('salesOverTime')}
      help={days ? t('salesDaysHelp') : t('salesMonthsHelp')}
      action={(
        <ToggleButtonGroup size="small" exclusive value={range} onChange={(_e, value) => value && setRange(value)} aria-label={t('salesOverTime')}>
          <ToggleButton value="days" sx={{ px: 1.25, py: 0.25, textTransform: 'none' }}>{t('days30')}</ToggleButton>
          <ToggleButton value="months" sx={{ px: 1.25, py: 0.25, textTransform: 'none' }}>{t('months12')}</ToggleButton>
        </ToggleButtonGroup>
      )}
      table={{ columns: [days ? t('day') : t('month'), t('sales'), t('bills'), t('profit')], rows: [...rows].reverse().map((row) => row.cells) }}
    >
      {stats.role === 'owner' && (
        <Legend items={[{ label: t('profit'), color: c.profit }, { label: t('restOfSales'), color: c.chart }]} />
      )}
      <ColumnChart
        rows={rows}
        labelEvery={days ? 5 : 1}
        formatTick={(value) => formatCompactMoney(value, currency, locale)}
        emptyText={t('chartEmpty')}
      />
    </ChartCard>
  );
}

// Per category: what the stock cost (accent) and the profit still in it (green), on one scale.
function StockByCategory({ categories, colorOf }) {
  const { money } = useStore();
  const theme = useTheme();
  const c = theme.palette.book;
  const rows = categories
    .map((row) => ({ ...row, cost: Math.max(0, row.inventoryCost || 0), profit: Math.max(0, row.potentialProfit || 0) }))
    .filter((row) => row.cost + row.profit > 0)
    .sort((x, y) => (y.cost + y.profit) - (x.cost + x.profit));
  const max = Math.max(1, ...rows.map((row) => row.cost + row.profit));
  if (!rows.length) return null;
  return (
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, mt: 3, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      {rows.map((row) => (
        <Box
          component="li"
          key={row.id}
          title={`${row.name}: ${money(row.cost)} + ${money(row.profit)}`}
          sx={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 34%) 1fr auto', alignItems: 'center', columnGap: 1.5 }}
        >
          <Box display="flex" alignItems="center" gap={1} minWidth={0}>
            <Box sx={{ width: 8, height: 8, borderRadius: 999, bgcolor: colorOf(row.id), flexShrink: 0 }} />
            <Typography variant="body2" noWrap>{row.name}</Typography>
          </Box>
          <Box display="flex" gap="2px" height={8} sx={{ width: `${((row.cost + row.profit) / max) * 100}%`, minWidth: 6 }}>
            <Box sx={{ flexGrow: row.cost, flexBasis: 0, bgcolor: c.chart, borderRadius: '4px 0 0 4px', minWidth: row.cost ? 2 : 0 }} />
            <Box sx={{ flexGrow: row.profit, flexBasis: 0, bgcolor: c.profit, borderRadius: '0 4px 4px 0', minWidth: row.profit ? 2 : 0 }} />
          </Box>
          <Typography variant="body2" fontWeight={600} textAlign="right" whiteSpace="nowrap">{money(row.cost + row.profit)}</Typography>
        </Box>
      ))}
    </Box>
  );
}

function OwnerOverview({ stats }) {
  const { t, tf, money, qty } = useStore();
  const theme = useTheme();
  const c = theme.palette.book;
  const colorOf = (categoryId) => categoryColor(theme, stats.categories, categoryId);
  const categoryName = (categoryId) => stats.categories.find((row) => row.id === categoryId)?.name || t('uncategorized');
  const navigate = useNavigate();
  const margin = (profit, sales) => (profit != null && sales > 0 ? `${Math.round((profit / sales) * 1000) / 10}%` : null);
  const monthMargin = margin(stats.month.profit, stats.month.netSales);

  return (
    <>
      <Sheet sx={{ mb: 3, overflow: 'hidden' }}>
        <Grid container sx={{ mt: '-1px', ml: '-1px', width: 'calc(100% + 1px)' }}>
          <Grid item xs={6} lg={3}>
            <Figure
              label={t('salesThisMonth')} icon={SalesIcon} hue={c.series[0]}
              value={money(stats.month.revenue)}
              note={stats.previousMonth ? `${t('lastMonth')} ${money(stats.previousMonth.revenue)}` : null}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure
              label={t('profitThisMonth')} icon={ProfitIcon} hue={c.profit}
              value={stats.month.profit == null ? '—' : money(stats.month.profit)}
              note={monthMargin ? tf('marginOfSales', { margin: monthMargin }) : t('profitNeedsCost')}
              tone={stats.month.profit < 0 ? 'loss' : null}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure
              label={t('owedToYou')} icon={OwedIcon} hue={c.series[3]}
              value={money(stats.unpaidAmount)}
              note={stats.unpaidCount ? tf('unpaidBillsCount', { count: stats.unpaidCount }) : t('nothingOwed')}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure label={t('averageBill')} icon={AverageIcon} hue={c.series[5]} value={money(stats.averageOrder)} note={tf('billsAllTime', { count: stats.totalOrders })} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure label={t('salesAllTime')} icon={AllSalesIcon} hue={c.series[0]} value={money(stats.totalRevenue)} note={`${t('withoutVat')} ${money(stats.netSales)}`} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure
              label={t('profitAllTime')} icon={ProfitIcon} hue={c.profit}
              value={stats.totalProfit == null ? '—' : money(stats.totalProfit)}
              note={stats.averageMargin == null ? t('profitNeedsCost') : tf('marginOfSales', { margin: `${stats.averageMargin}%` })}
              tone={stats.totalProfit < 0 ? 'loss' : null}
            />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure label={t('costOfGoodsSold')} icon={CostIcon} hue={c.series[1]} value={stats.cogs == null ? '—' : money(stats.cogs)} note={t('costOfGoodsSoldHelp')} />
          </Grid>
          <Grid item xs={6} lg={3}>
            <Figure label={t('spentOnDeliveries')} icon={DeliveryIcon} hue={c.series[2]} value={money(stats.deliverySpend)} note={t('spentOnDeliveriesHelp')} />
          </Grid>
        </Grid>
      </Sheet>

      <Grid container spacing={3}>
        <Grid item xs={12}>
          <Sheet sx={{ p: { xs: 2, sm: 3 } }}><SalesChart stats={stats} /></Sheet>
        </Grid>

        <Grid item xs={12} md={6}>
          <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <ChartCard
              title={t('bestSellers')}
              help={t('bestSellersHelp')}
              table={{ columns: [t('product'), t('sold'), t('sales'), t('profit')], rows: stats.topSellers.map((row) => [row.name, `${qty(row.quantity)} ${row.unit || ''}`, money(row.revenue), money(row.profit)]) }}
            >
              <RankBars
                rows={stats.topSellers.map((row) => ({ key: row.id || row.name, label: row.name, sub: `${categoryName(row.categoryId)}, ${qty(row.quantity)} ${row.unit || ''}`, value: row.revenue, display: money(row.revenue), color: colorOf(row.categoryId) }))}
                emptyText={t('chartEmpty')}
              />
            </ChartCard>
          </Sheet>
        </Grid>
        <Grid item xs={12} md={6}>
          <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <ChartCard
              title={t('topCustomers')}
              help={t('topCustomersHelp')}
              table={{ columns: [t('customer'), t('bills'), t('sales')], rows: stats.topCustomers.map((row) => [row.name, String(row.orders), money(row.revenue)]) }}
            >
              <RankBars
                rows={stats.topCustomers.map((row) => ({ key: `${row.companyId}-${row.name}`, label: row.name, sub: tf('billsCount', { count: row.orders }), value: row.revenue, display: money(row.revenue), color: c.series[5] }))}
                emptyText={t('chartEmpty')}
              />
            </ChartCard>
          </Sheet>
        </Grid>

        <Grid item xs={12} md={6}>
          <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <ChartCard title={t('stockValue')} help={tf('stockValueHelp', { count: stats.totalProducts })}>
              <SplitBar
                segments={[
                  { label: t('paidForStock'), value: stats.inventoryCostValue, display: money(stats.inventoryCostValue), tone: 'chart' },
                  { label: t('profitOnShelf'), value: Math.max(0, stats.potentialProfit), display: money(stats.potentialProfit), tone: 'profit' },
                ]}
              />
              <StockByCategory categories={stats.categories} colorOf={colorOf} />
              <Typography variant="body2" color="text.secondary" mt={2}>
                {tf('stockAtPrice', { value: money(stats.inventoryValue) })}
                {stats.missingCostCount ? ` ${tf('missingCostCount', { count: stats.missingCostCount })}` : ''}
              </Typography>
            </ChartCard>
          </Sheet>
        </Grid>
        <Grid item xs={12} md={6}>
          <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
            <ChartCard
              title={t('salesByCategory')}
              help={t('salesByCategoryHelp')}
              table={{
                columns: [t('category'), t('products'), t('sales'), t('profitOnShelf')],
                rows: stats.categories.map((row) => [row.name, String(row.productCount), money(row.revenue), money(row.potentialProfit)]),
              }}
            >
              <RankBars
                rows={stats.categories.filter((row) => row.productCount > 0).slice(0, 6).map((row) => ({
                  key: row.id,
                  label: row.name,
                  sub: tf('productsCount', { count: row.productCount }),
                  value: row.revenue,
                  display: money(row.revenue),
                  color: colorOf(row.id),
                }))}
                emptyText={t('noCategories')}
              />
            </ChartCard>
          </Sheet>
        </Grid>

        <Grid item xs={12} lg={7}>
          <Sheet sx={{ height: '100%' }}>
            <SectionHead title={t('recentOrders')} to="/orders" linkText={t('viewAll')} />
            <RecentBills orders={stats.recentOrders} />
          </Sheet>
        </Grid>
        <Grid item xs={12} lg={5}>
          <Sheet sx={{ height: '100%' }}>
            <SectionHead title={t('lowStockAlert')} to="/products" linkText={t('viewAll')} />
            <RunningLow items={stats.lowStockItems} />
          </Sheet>
        </Grid>

        <Grid item xs={12} md={4}>
          <Sheet sx={{ height: '100%' }}>
            <SectionHead title={t('notSelling')} help={stats.deadStock.length ? tf('notSellingHelp', { value: money(stats.deadStockValue) }) : null} />
            {stats.deadStock.length === 0 ? <EmptyState title={t('everythingSells')} /> : (
              <Box {...pad} pb={1.5}>
                {stats.deadStock.map((row) => (
                  <Box key={row.id} display="flex" justifyContent="space-between" gap={2} py={1} sx={(theme) => ({ borderTop: `1px solid ${theme.palette.book.rule}` })}>
                    <Box minWidth={0}>
                      <Typography variant="body2" fontWeight={550} noWrap>{row.name}</Typography>
                      <Typography variant="body2" color="text.secondary">{qty(row.quantity)} {row.unit}</Typography>
                    </Box>
                    <Typography variant="body2" fontWeight={650} whiteSpace="nowrap">{money(row.stockCostValue)}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Sheet>
        </Grid>
        <Grid item xs={12} md={4}>
          <Sheet sx={{ height: '100%' }}>
            <SectionHead title={t('soldAtLoss')} help={stats.lossMakers.length ? t('soldAtLossHelp') : null} />
            {stats.lossMakers.length === 0 ? <EmptyState title={t('noLosses')} /> : (
              <Box {...pad} pb={1.5}>
                {stats.lossMakers.map((row) => (
                  <Box
                    key={row.id || row.name}
                    display="flex"
                    justifyContent="space-between"
                    gap={2}
                    py={1}
                    sx={(theme) => ({ borderTop: `1px solid ${theme.palette.book.rule}`, cursor: 'pointer' })}
                    onClick={() => navigate('/products')}
                  >
                    <Typography variant="body2" fontWeight={550} noWrap>{row.name}</Typography>
                    <Typography variant="body2" fontWeight={650} whiteSpace="nowrap" sx={(theme) => ({ color: theme.palette.book.stamp })}>{money(row.profit)}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Sheet>
        </Grid>
        <Grid item xs={12} md={4}>
          <Sheet sx={{ height: '100%' }}>
            <SectionHead title={t('recentStock')} to="/products" linkText={t('viewAll')} />
            <StockMoves rows={stats.recentMovements.slice(0, 6)} />
          </Sheet>
        </Grid>
      </Grid>
    </>
  );
}

function StaffOverview({ stats }) {
  const { t, tf, qty } = useStore();
  const theme = useTheme();
  const colorOf = (categoryId) => categoryColor(theme, stats.categories, categoryId);
  return (
    <Grid container spacing={3}>
      <Grid item xs={12} lg={7}>
        <Sheet sx={{ height: '100%' }}>
          <SectionHead title={t('recentOrders')} to="/orders" linkText={t('viewAll')} />
          <RecentBills orders={stats.recentOrders} />
        </Sheet>
      </Grid>
      <Grid item xs={12} lg={5}>
        <Sheet sx={{ height: '100%' }}>
          <SectionHead title={t('lowStockAlert')} to="/products" linkText={t('viewAll')} />
          <RunningLow items={stats.lowStockItems} />
        </Sheet>
      </Grid>
      <Grid item xs={12} md={4}>
        <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
          <ChartCard title={t('bestSellers')} help={t('bestSellersStaffHelp')}>
            <RankBars
              rows={stats.topSellers.map((row) => ({ key: row.id || row.name, label: row.name, value: row.quantity, display: `${qty(row.quantity)} ${row.unit || ''}`, color: colorOf(row.categoryId) }))}
              emptyText={t('chartEmpty')}
            />
          </ChartCard>
        </Sheet>
      </Grid>
      <Grid item xs={12} md={4}>
        <Sheet sx={{ p: { xs: 2, sm: 3 }, height: '100%' }}>
          <ChartCard title={t('categories')}>
            <RankBars
              rows={stats.categories.filter((row) => row.productCount > 0).map((row) => ({ key: row.id, label: row.name, value: row.productCount, display: tf('productsCount', { count: row.productCount }), color: colorOf(row.id) }))}
              emptyText={t('noCategories')}
            />
          </ChartCard>
        </Sheet>
      </Grid>
      <Grid item xs={12} md={4}>
        <Sheet sx={{ height: '100%' }}>
          <SectionHead title={t('recentStock')} />
          <StockMoves rows={stats.recentMovements.slice(0, 6)} />
        </Sheet>
      </Grid>
    </Grid>
  );
}

export default function Dashboard() {
  const { t, tf, money, settings } = useStore();
  const { openNewBill } = useBillDialog();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    getDashboard().then(setStats).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener('tillbook-bill-saved', load);
    return () => window.removeEventListener('tillbook-bill-saved', load);
  }, [load]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!stats) return <Box display="flex" justifyContent="center" py={8}><CircularProgress /></Box>;

  const today = stats.today;
  const owner = stats.role === 'owner';
  const lines = [];
  if (owner && stats.month.orders) {
    lines.push(stats.month.profit == null
      ? tf('monthLineNoProfit', { amount: money(stats.month.revenue) })
      : tf('monthLine', { amount: money(stats.month.revenue), profit: money(stats.month.profit) }));
  }
  if (stats.unpaidCount) lines.push(tf('owedLine', { count: stats.unpaidCount, amount: money(stats.unpaidAmount) }));

  return (
    <Box>
      <Box mb={4} maxWidth={820}>
        <Typography variant="body1" color="text.secondary" mb={1}>{settings.storeName}</Typography>
        <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '2.25rem', sm: '2.75rem', lg: '3.5rem' }, textWrap: 'balance' }}>
          {today.orders > 0
            ? tf('todayOrders', { count: today.orders, orders: today.orders === 1 ? t('billOne') : t('billMany'), amount: money(today.revenue) })
            : t('todayNone')}
        </Typography>
        {lines.length > 0 && <Typography color="text.secondary" mt={2} maxWidth={640}>{lines.join(' ')}</Typography>}
        <Button variant="contained" size="large" startIcon={<AddIcon />} sx={{ mt: 3 }} onClick={() => openNewBill({ forceNew: true })}>
          {t('newBill')}
        </Button>
      </Box>
      {owner ? <OwnerOverview stats={stats} /> : <StaffOverview stats={stats} />}
    </Box>
  );
}
