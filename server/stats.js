// Everything the Overview page shows, computed in one pass.
// Owners get all of it; staff get the shop-floor part (see staffView) without money figures.
const db = require('./db');
const { getSettings } = require('./settings');
const { mapProduct, mapOrder, roundMoney } = require('./mappers');

const DAYS = 30;
const MONTHS = 12;

// SQLite stores "YYYY-MM-DD HH:MM:SS" in UTC without a zone; Postgres returns real timestamps.
function parseStamp(value) {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  const text = String(value);
  if (text.includes('T') || /Z|[+-]\d{2}:?\d{2}$/.test(text)) return new Date(text);
  return new Date(`${text.replace(' ', 'T')}Z`);
}

function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return { ymd: `${get('year')}-${get('month')}-${get('day')}`, month: `${get('year')}-${get('month')}` };
}

function listRecentDays(count, todayYmd) {
  const [year, month, day] = todayYmd.split('-').map(Number);
  const noon = Date.UTC(year, month - 1, day, 12);
  const days = [];
  for (let i = count - 1; i >= 0; i -= 1) days.push(new Date(noon - i * 86400000).toISOString().slice(0, 10));
  return days;
}

function listRecentMonths(count, thisMonth) {
  const [year, month] = thisMonth.split('-').map(Number);
  const months = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - i, 1));
    months.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return months;
}

function groupBy(rows, keyOf) {
  const map = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    const list = map.get(key) || [];
    list.push(row);
    map.set(key, list);
  });
  return map;
}

async function buildStats() {
  const { timeZone } = await getSettings();
  const products = await db.all(
    `SELECT p.id, p.name, p.description, p.category_id, p.price, p.cost_price, p.profit_percent,
            p.quantity, p.unit, p.min_quantity, p.created_at, c.name AS category_name
     FROM products p LEFT JOIN categories c ON p.category_id = c.id`
  );
  const orders = await db.all('SELECT * FROM orders ORDER BY created_at DESC, id DESC');
  const companies = await db.all('SELECT id, name FROM companies');
  const categories = await db.all('SELECT * FROM categories');
  const items = await db.all(
    `SELECT oi.* FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.status != 'cancelled'`
  );
  const mapped = products.map(mapProduct);
  const productById = new Map(products.map((row) => [row.id, row]));
  const itemsByOrder = groupBy(items, (item) => item.order_id);

  const costOf = (item) => {
    if (item.cost_at_sale != null) return Number(item.cost_at_sale);
    const cost = productById.get(item.product_id)?.cost_price;
    return cost == null ? null : Number(cost);
  };

  // A period summary: what was sold (with VAT), net of VAT, and profit where cost prices are known.
  const summarize = (rows) => {
    let cogs = 0;
    let hasCost = false;
    rows.forEach((order) => {
      (itemsByOrder.get(order.id) || []).forEach((item) => {
        const cost = costOf(item);
        if (cost != null && Number.isFinite(cost)) {
          hasCost = true;
          cogs += cost * Number(item.quantity);
        }
      });
    });
    const revenue = rows.reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
    const net = rows.reduce((sum, order) => sum + Number(order.total_amount || 0) - Number(order.vat_amount || 0), 0);
    return {
      orders: rows.length,
      revenue: roundMoney(revenue),
      netSales: roundMoney(net),
      profit: hasCost ? roundMoney(net - cogs) : null,
      cogs: hasCost ? roundMoney(cogs) : null,
    };
  };

  const sold = orders.filter((order) => order.status !== 'cancelled');
  const unpaid = orders.filter((order) => order.status === 'unpaid');
  const totals = summarize(sold);

  // Stock
  const inventoryValue = roundMoney(mapped.reduce((sum, product) => sum + product.stockSellValue, 0));
  const inventoryCostValue = roundMoney(mapped.reduce((sum, product) => sum + (product.stockCostValue || 0), 0));
  const deliveryRow = await db.get(
    `SELECT COALESCE(SUM(ABS(quantity) * COALESCE(unit_cost, 0)), 0) AS spend
     FROM stock_movements WHERE type = 'receive'`
  );

  // Products and customers
  const soldByProduct = new Map();
  items.forEach((item) => {
    const key = item.product_id || `name:${item.name}`;
    const row = soldByProduct.get(key) || { id: item.product_id, name: item.name, unit: item.unit, quantity: 0, revenue: 0, cost: 0 };
    row.quantity += Number(item.quantity);
    row.revenue += Number(item.price) * Number(item.quantity);
    row.cost += (costOf(item) || 0) * Number(item.quantity);
    soldByProduct.set(key, row);
  });
  const soldRows = [...soldByProduct.values()].map(({ cost, ...row }) => ({
    ...row,
    cost: roundMoney(cost),
    quantity: roundMoney(row.quantity),
    revenue: roundMoney(row.revenue),
    profit: roundMoney(row.revenue - cost),
  }));

  const categoryOf = new Map(mapped.map((product) => [product.id, product.categoryId]));
  const topSellers = [...soldRows]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6)
    .map((row) => ({ ...row, categoryId: categoryOf.get(row.id) ?? null }));
  const lossMakers = soldRows.filter((row) => row.profit < 0).sort((a, b) => a.profit - b.profit).slice(0, 5);

  const companyName = new Map(companies.map((row) => [row.id, row.name]));
  // Walk-in sales without a name are not a customer you can follow up with, so they are left out here.
  const named = sold.filter((order) => order.company_id || order.customer_name !== 'Walk-in customer');
  const byCustomer = groupBy(named, (order) => (order.company_id ? `c${order.company_id}` : `n${order.customer_name}`));
  const topCustomers = [...byCustomer.values()]
    .map((rows) => ({
      name: companyName.get(rows[0].company_id) || rows[0].customer_name,
      companyId: rows[0].company_id || null,
      orders: rows.length,
      revenue: roundMoney(rows.reduce((sum, order) => sum + Number(order.total_amount || 0), 0)),
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const categoryRows = categories.map((category) => {
    const inCategory = mapped.filter((product) => product.categoryId === category.id);
    const sell = inCategory.reduce((sum, product) => sum + product.stockSellValue, 0);
    const cost = inCategory.reduce((sum, product) => sum + (product.stockCostValue || 0), 0);
    const ids = new Set(inCategory.map((product) => product.id));
    const revenue = soldRows.filter((row) => ids.has(row.id)).reduce((sum, row) => sum + row.revenue, 0);
    return {
      id: category.id,
      name: category.name,
      productCount: inCategory.length,
      inventoryCost: roundMoney(cost),
      potentialProfit: roundMoney(sell - cost),
      revenue: roundMoney(revenue),
    };
  }).sort((a, b) => b.revenue - a.revenue || b.productCount - a.productCount);

  const soldIds = new Set(soldRows.map((row) => row.id).filter(Boolean));
  const unsold = mapped.filter((product) => product.quantity > 0 && !soldIds.has(product.id));
  const deadStock = unsold
    .sort((a, b) => (b.stockCostValue || 0) - (a.stockCostValue || 0))
    .slice(0, 6)
    .map((product) => ({
      id: product.id,
      name: product.name,
      quantity: product.quantity,
      unit: product.unit,
      stockCostValue: product.stockCostValue || 0,
    }));

  const lowStockItems = mapped
    .filter((product) => product.quantity <= (product.minQuantity || 0))
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, 8);

  // Time series in the shop's own time zone
  const now = zonedParts(new Date(), timeZone);
  const withPeriod = sold.map((order) => ({ order, period: zonedParts(parseStamp(order.created_at), timeZone) }));
  const byDay = groupBy(withPeriod, (row) => row.period.ymd);
  const byMonth = groupBy(withPeriod, (row) => row.period.month);
  const ordersOf = (rows) => (rows || []).map((row) => row.order);
  const daily = listRecentDays(DAYS, now.ymd).map((date) => ({ date, ...summarize(ordersOf(byDay.get(date))) }));
  const monthly = listRecentMonths(MONTHS, now.month).map((month) => ({ month, ...summarize(ordersOf(byMonth.get(month))) }));
  const previousMonth = monthly[monthly.length - 2];

  // Recent activity
  const recent = orders.slice(0, 6);
  const recentItems = recent.length
    ? await db.all(`SELECT * FROM order_items WHERE order_id IN (${recent.map(() => '?').join(',')}) ORDER BY id`, recent.map((row) => row.id))
    : [];
  const recentItemsByOrder = groupBy(recentItems, (item) => item.order_id);
  const recentOrders = recent.map((row) => mapOrder(row, recentItemsByOrder.get(row.id) || []));
  const recentMovements = await db.all(
    `SELECT m.id, m.type, m.quantity, m.note, m.created_at, p.name AS product_name, p.unit
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT 8`
  );

  return {
    timeZone,
    today: summarize(ordersOf(byDay.get(now.ymd))),
    month: summarize(ordersOf(byMonth.get(now.month))),
    previousMonth: previousMonth ? { month: previousMonth.month, revenue: previousMonth.revenue, profit: previousMonth.profit } : null,
    totalProducts: products.length,
    totalOrders: orders.length,
    totalCompanies: companies.length,
    totalRevenue: totals.revenue,
    netSales: totals.netSales,
    cogs: totals.cogs,
    totalProfit: totals.profit,
    averageMargin: totals.profit != null && totals.netSales > 0 ? roundMoney((totals.profit / totals.netSales) * 100) : null,
    averageOrder: sold.length ? roundMoney(totals.revenue / sold.length) : 0,
    statusCounts: {
      unpaid: unpaid.length,
      paid: orders.filter((order) => order.status === 'paid').length,
      cancelled: orders.filter((order) => order.status === 'cancelled').length,
    },
    unpaidCount: unpaid.length,
    unpaidAmount: roundMoney(unpaid.reduce((sum, order) => sum + Number(order.total_amount || 0), 0)),
    inventoryValue,
    inventoryCostValue,
    potentialProfit: roundMoney(inventoryValue - inventoryCostValue),
    deliverySpend: roundMoney(deliveryRow?.spend || 0),
    missingCostCount: mapped.filter((product) => product.costPrice == null && product.quantity > 0).length,
    daily,
    monthly,
    topSellers,
    topCustomers,
    lossMakers,
    deadStock,
    deadStockValue: roundMoney(unsold.reduce((sum, product) => sum + (product.stockCostValue || 0), 0)),
    categories: categoryRows,
    lowStockItems,
    recentOrders,
    recentMovements,
  };
}

// The part of the overview staff see: what needs doing on the shop floor, no money beyond bill totals.
function staffView(stats) {
  return {
    role: 'staff',
    today: { orders: stats.today.orders, revenue: stats.today.revenue },
    totalProducts: stats.totalProducts,
    totalOrders: stats.totalOrders,
    totalCompanies: stats.totalCompanies,
    unpaidCount: stats.unpaidCount,
    unpaidAmount: stats.unpaidAmount,
    statusCounts: stats.statusCounts,
    lowStockItems: stats.lowStockItems.map(({ id, name, quantity, unit, minQuantity }) => ({ id, name, quantity, unit, minQuantity })),
    recentOrders: stats.recentOrders.map(({ items, ...order }) => ({ ...order, items: [] })),
    recentMovements: stats.recentMovements,
    topSellers: stats.topSellers.map(({ id, name, quantity, unit, categoryId }) => ({ id, name, quantity, unit, categoryId })),
    categories: stats.categories.map(({ id, name, productCount }) => ({ id, name, productCount })),
  };
}

module.exports = { buildStats, staffView, listRecentDays, listRecentMonths, zonedParts };
