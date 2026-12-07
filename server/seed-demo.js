// Fills an empty database with a made-up hardware store so you can try Tillbook:
// products with cost prices, two trade customers, two accounts and ~10 weeks of bills.
// Usage: npm run seed:demo   (does nothing if the database already has products)
//
// Demo accounts: "Alex" (owner) and "Sam" (staff), both with the password "demo-password".
// Never run this on a database you use for real.
const db = require('./db');
const auth = require('./auth');
const { updateSettings } = require('./settings');
const { recordMovement } = require('./stock');
const { computeTotals } = require('./routes/orders');

const PASSWORD = 'demo-password';

const categories = [
  ['Building materials', 'Cement, mortar, bricks, plaster'],
  ['Tools', 'Hand and power tools'],
  ['Plumbing', 'Pipes, fittings, valves'],
  ['Electrical', 'Cable, switches, lighting'],
  ['Paint', 'Interior and exterior paint, primers'],
  ['Fixings', 'Screws, plugs, nails, anchors'],
];

// [name, category, cost, price, starting stock, unit, low-stock threshold]
const products = [
  ['Portland cement 25 kg', 'Building materials', 6.1, 8.5, 260, 'bag', 30],
  ['Ready-mix mortar 25 kg', 'Building materials', 4.8, 6.9, 120, 'bag', 25],
  ['Gypsum plaster 20 kg', 'Building materials', 8.2, 11.4, 70, 'bag', 15],
  ['Clay brick 250×120×65', 'Building materials', 0.29, 0.42, 6000, 'pcs', 500],
  ['Claw hammer 16 oz', 'Tools', 9.5, 14.9, 24, 'pcs', 5],
  ['Cordless drill 18 V', 'Tools', 61, 89, 9, 'pcs', 3],
  ['Spirit level 60 cm', 'Tools', 7.9, 12.5, 8, 'pcs', 4],
  ['PVC pipe Ø50 mm, 2 m', 'Plumbing', 3.1, 4.8, 110, 'pcs', 20],
  ['Ball valve ½"', 'Plumbing', 3.9, 6.2, 50, 'pcs', 10],
  ['Copper cable 3×2.5 mm²', 'Electrical', 0.92, 1.35, 900, 'm', 100],
  ['LED bulb E27 9 W', 'Electrical', 1.6, 2.9, 60, 'pcs', 20],
  ['Interior white paint 10 L', 'Paint', 27, 39, 40, 'case', 8],
  ['Acrylic primer 5 L', 'Paint', 14.2, 21.5, 18, 'case', 5],
  ['Wood screws 4×40, box of 200', 'Fixings', 3.4, 5.9, 45, 'box', 10],
  ['Wall plugs 8 mm, pack of 100', 'Fixings', 2.1, 3.8, 30, 'pack', 10],
  ['Tile cutter 600 mm', 'Tools', 58, 79, 4, 'pcs', 1],
];

const companies = [
  ['Acme Builders Ltd', 'GB123456789', '12 Market Street', 'Springfield', 'Dana Reyes', '+1 555 0100', 'orders@acme.example', 10],
  ['Northside Renovations', 'GB987654321', '4 Mill Lane', 'Riverton', 'Chris Park', '+1 555 0142', 'chris@northside.example', 5],
];

const walkIns = ['Maria Lopez', 'Tom Reed', 'Priya Shah', 'Jonas Berg', 'Ana Silva', 'Walk-in customer'];

// Small deterministic random generator, so every demo looks the same.
let seed = 42;
function random() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const pick = (list) => list[Math.floor(random() * list.length)];

function sqlTime(date) {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

// Tops up anything that has dropped below half its opening stock, like a weekly supplier run.
// Two products are left alone so the low-stock list has something in it.
async function weeklyDelivery(productRows, day) {
  for (const product of productRows.slice(0, -3)) {
    const { quantity } = await db.get('SELECT quantity FROM products WHERE id = ?', [product.id]);
    if (quantity >= product.stock / 2) continue;
    const cost = Math.round(product.cost * (0.97 + random() * 0.08) * 100) / 100;
    await recordMovement({ productId: product.id, type: 'receive', quantity: product.stock - quantity, unitCost: cost, note: 'Weekly delivery' });
    await db.run(
      "UPDATE stock_movements SET created_at = ? WHERE id = (SELECT MAX(id) FROM stock_movements WHERE product_id = ?)",
      [sqlTime(new Date(day.getTime() - 3600000)), product.id]
    );
  }
}

async function main() {
  await db.init();
  const existing = await db.get('SELECT COUNT(*) AS count FROM products');
  if (Number(existing.count) > 0) {
    console.log('This database already has products, so the demo was not added.');
    return;
  }

  let owner = (await auth.listUsers()).find((user) => user.role === 'owner');
  if (!owner) {
    owner = (await auth.createUser({ displayName: 'Alex', username: 'alex', role: 'owner', password: PASSWORD })).user;
    await auth.createUser({ displayName: 'Sam', username: 'sam', role: 'staff', password: PASSWORD });
  }

  await updateSettings({
    storeName: 'Corner Hardware',
    storeAddress: '1 High Street, Springfield',
    storePhone: '+1 555 0199',
    storeEmail: 'hello@corner-hardware.example',
  });

  const productRows = [];
  await db.withTransaction(async () => {
    const categoryIds = {};
    for (const [name, description] of categories) {
      const result = await db.run('INSERT INTO categories (name, description) VALUES (?, ?)', [name, description]);
      categoryIds[name] = result.lastID;
    }
    for (const [name, category, cost, price, stock, unit, minQuantity] of products) {
      const markup = Math.round(((price - cost) / cost) * 10000) / 100;
      const result = await db.run(
        `INSERT INTO products (name, category_id, price, cost_price, profit_percent, quantity, unit, min_quantity)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        [name, categoryIds[category], price, cost, markup, unit, minQuantity]
      );
      await recordMovement({ productId: result.lastID, type: 'receive', quantity: stock, unitCost: cost, note: 'Opening stock' });
      productRows.push({ id: result.lastID, name, unit, price, cost, stock });
    }
    for (const row of companies) {
      await db.run(
        `INSERT INTO companies (name, vat_number, address, city, contact_person, phone, email, discount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        row
      );
    }
  });

  const companyRows = await db.all('SELECT * FROM companies ORDER BY id');
  const opening = new Date(Date.now() - 75 * 86400000);
  await db.run('UPDATE stock_movements SET created_at = ?', [sqlTime(opening)]);

  // About ten weeks of bills, busier on weekdays, with a few left unpaid and two cancelled.
  let count = 0;
  for (let daysAgo = 72; daysAgo >= 0; daysAgo -= 1) {
    const day = new Date(Date.now() - daysAgo * 86400000);
    const weekend = [0, 6].includes(day.getDay());
    if (daysAgo % 7 === 3) await weeklyDelivery(productRows, day);
    const bills = Math.floor(random() * (weekend ? 2 : 4)) + (daysAgo === 0 ? 3 : 0);
    for (let b = 0; b < bills; b += 1) {
      const company = random() < 0.3 ? pick(companyRows) : null;
      const lines = [];
      const lineCount = 1 + Math.floor(random() * 3);
      for (let l = 0; l < lineCount; l += 1) {
        // The last product never sells, so "stock that isn't selling" has something to show.
        const product = pick(productRows.slice(0, -1));
        if (lines.some((line) => line.productId === product.id)) continue;
        const bulk = product.unit === 'pcs' && product.price < 1 ? 200 : product.unit === 'm' ? 25 : 1;
        const quantity = bulk * (1 + Math.floor(random() * (company ? 8 : 3)));
        const left = (await db.get('SELECT quantity FROM products WHERE id = ?', [product.id])).quantity;
        if (left < quantity) continue;
        lines.push({ productId: product.id, name: product.name, unit: product.unit, quantity, price: product.price, costAtSale: product.cost });
      }
      if (!lines.length) continue;
      const status = daysAgo < 12 && random() < 0.18 ? 'unpaid' : (random() < 0.03 ? 'cancelled' : 'paid');
      const discount = company ? Number(company.discount) : 0;
      const totals = computeTotals(lines, discount, true, 20);
      const at = new Date(day);
      at.setHours(8 + Math.floor(random() * 9), Math.floor(random() * 60), 0, 0);
      if (at > new Date()) at.setTime(Date.now() - (bills - b) * 1800000);
      const stamp = sqlTime(at);
      await db.withTransaction(async () => {
        const result = await db.run(
          `INSERT INTO orders (customer_name, company_id, status, subtotal, discount_percent, discount_amount,
            vat_included, vat_rate, vat_amount, total_amount, vat_number, address, city, contact_person, phone, email,
            notes, created_by, updated_by, updated_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, 20, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?)`,
          [
            company ? company.name : pick(walkIns), company ? company.id : null, status,
            totals.subtotal, discount, totals.discountAmount, totals.vatAmount, totals.totalAmount,
            company?.vat_number || null, company?.address || null, company?.city || null,
            company?.contact_person || null, company?.phone || null, company?.email || null,
            owner.id, owner.id, stamp, stamp,
          ]
        );
        for (const line of lines) {
          await db.run(
            'INSERT INTO order_items (order_id, product_id, name, unit, quantity, price, cost_at_sale) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [result.lastID, line.productId, line.name, line.unit, line.quantity, line.price, line.costAtSale]
          );
          if (status !== 'cancelled') {
            await recordMovement({ productId: line.productId, type: 'sale', quantity: line.quantity, unitCost: line.costAtSale, note: `Order #${result.lastID}`, orderId: result.lastID });
          }
        }
        await db.run('UPDATE stock_movements SET created_at = ? WHERE order_id = ?', [stamp, result.lastID]);
      });
      count += 1;
    }
  }

  console.log(`Added ${categories.length} categories, ${products.length} products, ${companies.length} companies and ${count} bills.`);
  console.log(`Sign in as Alex (owner) or Sam (staff) with the password "${PASSWORD}".`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.close());
