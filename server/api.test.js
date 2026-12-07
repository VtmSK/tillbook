const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tillbook-'));
process.env.TILLBOOK_DB_PATH = path.join(tmpDir, 'test.sqlite');
process.env.TILLBOOK_LOGIN_MAX = '1000';
process.env.PORT = '0';
process.env.HOST = '127.0.0.1';
process.env.TZ = 'UTC';

const { start } = require('./server');
const db = require('./db');

let server;
let base;
let owner;
let staff;
let staffId;

function request(method, urlPath, body, authToken = owner) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(`${base}${urlPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        let json = null;
        try { json = data ? JSON.parse(data) : null; } catch (_error) { json = data; }
        resolve({ status: res.statusCode, body: json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function stockOf(productId) {
  return (await request('GET', `/api/products/${productId}`)).body.quantity;
}

before(async () => {
  server = await start();
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('Tillbook API', { concurrency: false }, () => {
  test('health is public, everything else needs a sign-in', async () => {
    assert.equal((await request('GET', '/api/health', null, null)).status, 200);
    assert.equal((await request('GET', '/api/products', null, null)).status, 401);
    assert.equal((await request('GET', '/api/orders', null, 'not-a-token')).status, 401);
  });

  test('first run creates the owner, and only once', async () => {
    const status = await request('GET', '/api/auth/status', null, null);
    assert.equal(status.body.setupComplete, false);
    assert.deepEqual(status.body.users, []);

    const weak = await request('POST', '/api/auth/setup', { displayName: 'Robin', password: 'short' }, null);
    assert.equal(weak.status, 400);

    const setup = await request('POST', '/api/auth/setup', { displayName: 'Robin', password: 'owner-password', storeName: 'Test Shop' }, null);
    assert.equal(setup.status, 201);
    assert.equal(setup.body.user.role, 'owner');
    owner = setup.body.token;

    const again = await request('POST', '/api/auth/setup', { displayName: 'Mallory', password: 'another-password' }, null);
    assert.equal(again.status, 400);

    const settings = await request('GET', '/api/settings');
    assert.equal(settings.body.storeName, 'Test Shop');
  });

  test('owner adds staff; the sign-in list shows names only', async () => {
    const created = await request('POST', '/api/users', { displayName: 'Sam Lee', role: 'staff', password: 'staff-password' });
    assert.equal(created.status, 201);
    assert.equal(created.body.username, 'sam.lee');
    staffId = created.body.id;

    const status = await request('GET', '/api/auth/status', null, null);
    assert.deepEqual(status.body.users.map((user) => Object.keys(user).sort()), [['displayName', 'id'], ['displayName', 'id']]);

    const wrong = await request('POST', '/api/auth/login', { userId: staffId, password: 'nope-nope-nope' }, null);
    assert.equal(wrong.status, 401);
    const login = await request('POST', '/api/auth/login', { userId: staffId, password: 'staff-password' }, null);
    assert.equal(login.status, 200);
    assert.equal(login.body.user.role, 'staff');
    staff = login.body.token;

    assert.equal((await request('GET', '/api/users', null, staff)).status, 403);
    assert.equal((await request('POST', '/api/users', { displayName: 'Eve', password: 'eve-password' }, staff)).status, 403);
    assert.equal((await request('PUT', '/api/settings', { vatRate: 0 }, staff)).status, 403);
    assert.equal((await request('GET', '/api/backup', null, staff)).status, 403);
  });

  let cement;
  let drill;
  let company;

  test('products: owner sets cost and markup, staff never see cost', async () => {
    const category = await request('POST', '/api/categories', { name: 'Building materials' });
    assert.equal(category.status, 201);
    const created = await request('POST', '/api/products', {
      name: 'Cement 25 kg', categoryId: category.body.id, costPrice: 6, price: 8.4, quantity: 100, unit: 'bag', minQuantity: 10,
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.profitPercent, 40);
    assert.equal(created.body.stockCostValue, 600);
    cement = created.body;
    drill = (await request('POST', '/api/products', { name: 'Drill', costPrice: 50, price: 80, quantity: 5, unit: 'pcs' })).body;
    assert.equal(drill.unit, 'pcs');

    const seenByStaff = await request('GET', `/api/products/${cement.id}`, null, staff);
    assert.equal(seenByStaff.body.price, 8.4);
    assert.equal(seenByStaff.body.costPrice, undefined);
    assert.equal(seenByStaff.body.stockCostValue, undefined);
    assert.equal((await request('POST', '/api/products', { name: 'X', price: 1, quantity: 1 }, staff)).status, 403);
  });

  test('stock: deliveries average the cost and move the price with the markup', async () => {
    const received = await request('POST', `/api/products/${cement.id}/stock`, { type: 'receive', quantity: 100, unitCost: 7 });
    assert.equal(received.status, 200);
    assert.equal(received.body.quantity, 200);
    assert.equal(received.body.costPrice, 6.5);
    assert.equal(received.body.price, 9.1);

    const removed = await request('POST', `/api/products/${cement.id}/stock`, { type: 'remove', quantity: 2, note: 'damaged' }, staff);
    assert.equal(removed.status, 200);
    assert.equal(removed.body.quantity, 198);

    const tooMany = await request('POST', `/api/products/${drill.id}/stock`, { type: 'remove', quantity: 50 });
    assert.equal(tooMany.status, 400);

    const history = await request('GET', `/api/products/${cement.id}/movements`, null, staff);
    assert.deepEqual(history.body.map((row) => row.type), ['remove', 'receive', 'receive']);
    assert.ok(history.body.every((row) => row.unit_cost === undefined));
  });

  test('a bill paid now takes stock and uses the shop VAT rate', async () => {
    company = (await request('POST', '/api/companies', { name: 'Acme Builders', discount: 10, city: 'Springfield' })).body;
    const res = await request('POST', '/api/orders', {
      companyId: company.id,
      status: 'paid',
      items: [{ productId: cement.id, quantity: 10 }],
    }, staff);
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'paid');
    assert.equal(res.body.customerName, 'Acme Builders');
    assert.equal(res.body.subtotal, 91);
    assert.equal(res.body.discountAmount, 9.1);
    assert.equal(res.body.vatRate, 20);
    assert.equal(res.body.vatAmount, 16.38);
    assert.equal(res.body.totalAmount, 98.28);
    assert.equal(res.body.createdByName, 'Sam Lee');
    assert.equal(res.body.items[0].costAtSale, undefined);
    assert.equal(await stockOf(cement.id), 188);
  });

  test('pay later needs a name; editing and cancelling keep stock right', async () => {
    const nameless = await request('POST', '/api/orders', { status: 'unpaid', items: [{ productId: drill.id, quantity: 1 }] });
    assert.equal(nameless.status, 400);

    const tab = await request('POST', '/api/orders', {
      customerName: 'Maria Lopez', status: 'unpaid', items: [{ productId: drill.id, quantity: 2 }],
    });
    assert.equal(tab.status, 201);
    assert.equal(await stockOf(drill.id), 3);

    const edited = await request('PUT', `/api/orders/${tab.body.id}`, { items: [{ productId: drill.id, quantity: 3 }, { productId: cement.id, quantity: 1 }] });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.status, 'unpaid');
    assert.equal(edited.body.items.length, 2);
    assert.equal(await stockOf(drill.id), 2);
    assert.equal(await stockOf(cement.id), 187);

    const unpaidList = await request('GET', '/api/orders?status=unpaid');
    assert.deepEqual(unpaidList.body.map((order) => order.id), [tab.body.id]);

    const oversold = await request('PUT', `/api/orders/${tab.body.id}`, { items: [{ productId: drill.id, quantity: 99 }] });
    assert.equal(oversold.status, 400);
    assert.equal(await stockOf(drill.id), 2);

    const cancelled = await request('PATCH', `/api/orders/${tab.body.id}/status`, { status: 'cancelled' });
    assert.equal(cancelled.body.status, 'cancelled');
    assert.equal(await stockOf(drill.id), 5);
    assert.equal(await stockOf(cement.id), 188);

    const revived = await request('PATCH', `/api/orders/${tab.body.id}/status`, { status: 'paid' });
    assert.equal(revived.body.status, 'paid');
    assert.equal(await stockOf(drill.id), 2);
  });

  test('settings change the VAT rate for new bills only', async () => {
    const bad = await request('PUT', '/api/settings', { currency: 'euro' });
    assert.equal(bad.status, 400);
    const badZone = await request('PUT', '/api/settings', { timeZone: 'Mars/Olympus' });
    assert.equal(badZone.status, 400);

    const saved = await request('PUT', '/api/settings', { currency: 'USD', locale: 'en-US', vatRate: 8.5, timeZone: 'America/New_York' });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.vatRate, 8.5);

    const order = await request('POST', '/api/orders', { status: 'paid', items: [{ productId: cement.id, quantity: 1, price: 8.5 }] });
    assert.equal(order.body.vatRate, 8.5);
    assert.equal(order.body.vatAmount, 0.72);
    assert.equal(order.body.totalAmount, 9.22);
    assert.equal(order.body.customerName, 'Walk-in customer');

    const first = (await request('GET', '/api/orders?sort=id&dir=asc')).body[0];
    assert.equal(first.vatRate, 20);
  });

  test('overview: owners get the statistics, staff get the shop floor', async () => {
    const full = await request('GET', '/api/dashboard');
    assert.equal(full.status, 200);
    assert.equal(full.body.role, 'owner');
    assert.equal(full.body.totalOrders, 3);
    assert.equal(full.body.statusCounts.paid, 3);
    assert.equal(full.body.today.orders, 3);
    assert.equal(full.body.daily.length, 30);
    assert.equal(full.body.monthly.length, 12);
    assert.ok(full.body.totalProfit > 0);
    assert.equal(full.body.topSellers[0].name, 'Drill');
    assert.equal(full.body.topCustomers[0].name, 'Maria Lopez');
    assert.ok(full.body.deliverySpend >= 1300);
    assert.equal(full.body.timeZone, 'America/New_York');

    const floor = await request('GET', '/api/dashboard', null, staff);
    assert.equal(floor.body.role, 'staff');
    for (const key of ['totalProfit', 'totalRevenue', 'inventoryCostValue', 'potentialProfit', 'daily', 'monthly', 'topCustomers']) {
      assert.equal(floor.body[key], undefined, key);
    }
    assert.equal(floor.body.topSellers[0].revenue, undefined);
  });

  test('passwords: change your own, owner resets staff, removed staff are signed out', async () => {
    const wrongCurrent = await request('POST', '/api/auth/password', { currentPassword: 'x', password: 'new-staff-password' }, staff);
    assert.equal(wrongCurrent.status, 401);
    const reset = await request('POST', `/api/users/${staffId}/password`, { password: 'reset-password' });
    assert.equal(reset.status, 200);
    assert.equal((await request('GET', '/api/products', null, staff)).status, 401);

    staff = (await request('POST', '/api/auth/login', { userId: staffId, password: 'reset-password' }, null)).body.token;
    assert.ok(staff);
    const me = (await request('GET', '/api/auth/me')).body;
    assert.equal((await request('DELETE', `/api/users/${me.id}`)).status, 400);
    assert.equal((await request('DELETE', `/api/users/${staffId}`)).status, 200);
    assert.equal((await request('GET', '/api/products', null, staff)).status, 401);
  });

  test('backup holds the data but no password hashes or sessions', async () => {
    const res = await request('GET', '/api/backup');
    assert.equal(res.status, 200);
    assert.equal(res.body.app, 'Tillbook');
    assert.equal(res.body.orders.length, 3);
    const text = JSON.stringify(res.body);
    assert.ok(!text.includes('password_hash'));
    assert.ok(!text.includes(owner));
    assert.equal(res.body.sessions, undefined);
  });
});
