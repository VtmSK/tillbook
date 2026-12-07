<p align="center">
  <img src="assets/logo.svg" width="72" height="72" alt="Tillbook logo">
</p>

<h1 align="center">Tillbook</h1>

<p align="center">
  Bills, stock and sales statistics for small shops.<br>
  Runs free online on Vercel and Supabase, and works on any phone, browser or desktop.
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FVtmSK%2Ftillbook&project-name=tillbook&repository-name=tillbook&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D"><img src="https://vercel.com/button" alt="Deploy with Vercel"></a>
</p>

<p align="center">
  <img src="docs/screenshots/overview.png" alt="The Tillbook overview: today's sales, this month's profit, a sales chart and best sellers" width="860">
</p>

## What it does

Tillbook is for the counter of a small shop: a hardware store, a building-supplies yard, a corner shop. It replaces the carbon-copy bill book and the stock spreadsheet.

- **Several bills at once.** Bills open in their own window, side by side like chat tabs. Tuck them away while you serve someone else, then pick up where you left off.
- **Pay now or pay later.** A pay-later bill stays in **Unpaid** with the customer's name until it is settled, so you always know who owes what.
- **Stock that stays right.** Bills take goods out of stock. Editing or cancelling a bill puts them back. Deliveries, write-offs and stock counts are recorded with a reason, and every product has its stock history.
- **Real costs and profit.** Receiving a delivery at a new cost averages the cost price and can move the selling price with your markup. Each bill line remembers its cost on the day, so profit stays accurate.
- **Statistics on the overview.** Sales and profit for today, this month and last month, a 30-day and 12-month sales chart, best sellers, best customers, sales by category, stock value at cost and at price, products that never sell, products sold below cost, and what is running low.
- **Owner and staff accounts.** Each person signs in with their own name. Staff sell, receive deliveries and add customers; only owners see cost prices, profit and settings.
- **Trade customers.** Give a company a discount once and it applies to every bill for that company.
- **Printable invoices** with your store details, in your currency and number format, with your VAT rate.
- **Works everywhere.** Phone-friendly, light and dark mode, and a desktop app for Windows, macOS and Linux.

| Several bills at once | Products (dark mode) | On a phone |
|---|---|---|
| <img src="docs/screenshots/bills.png" alt="Two bills open side by side in the bill window"> | <img src="docs/screenshots/products-dark.png" alt="The product list in dark mode"> | <img src="docs/screenshots/phone.png" alt="The overview on a phone" width="200"> |

## Get started

### Online, free: Vercel + Supabase (recommended)

Tillbook is made to run on [Vercel](https://vercel.com) with a [Supabase](https://supabase.com) database. Both have free plans that are plenty for a small shop, nothing runs on your own computer, and every phone and computer in the shop opens the same address. You do not need to write or paste any code or connection settings.

1. Press **Deploy with Vercel** above and sign in to Vercel with GitHub. Vercel makes your own copy of Tillbook.
2. When Vercel asks to add **Supabase**, accept and create a new database (pick the region closest to your shop). Vercel connects it to the project by itself.
3. Wait for the deploy to finish, then open your new address, such as `https://tillbook-yourshop.vercel.app`.
4. Tillbook creates its tables on first start and asks for your store name, your name and a password. You are now the owner.

**Already have a Vercel project?** Open it on vercel.com, go to **Storage → Create Database → Supabase**, connect it to the project, and **Redeploy**. Tillbook picks up the connection on the next start.

**Prefer to set it by hand?** In Vercel, under **Settings → Environment Variables**, add `DATABASE_URL` with the *Transaction pooler* connection string from Supabase (**Connect** button in your Supabase project; it uses port 6543), then redeploy.

Good to know: Supabase pauses free projects that go unused for about a week. A shop that writes bills every day will not notice; if the shop is closed for a while, open the project on supabase.com and press **Restore**. Your data is kept.

Then open **Settings** in Tillbook to set your currency, VAT rate and time zone, and add staff accounts. The [user guide](docs/GUIDE.md) takes it from there.

### Try it on your computer

You need [Node.js](https://nodejs.org) 20 or newer. This keeps everything in one database file on your computer; no Supabase needed.

```bash
git clone https://github.com/VtmSK/tillbook.git
cd tillbook
npm install
npm run seed:demo   # optional: a sample hardware store with ten weeks of sales
npm run build
npm start
```

Open http://127.0.0.1:3001.

- **With the demo data**, sign in as **Alex** (owner) or **Sam** (staff). Both use the password `demo-password`. Change these before you use it for real, or start without the demo.
- **Without it**, the first screen asks for your store name, your name and a password, and makes you the owner. Add staff later in **Settings → Accounts**.

## Using it

The **[user guide](docs/GUIDE.md)** walks through a day at the counter: writing bills, keeping several open at once, pay later, deliveries and stock counts, trade discounts, reading the overview, and setting up staff accounts.

The short version:

1. Press **New bill**, type a product name, adjust the quantity.
2. Press **Paid now**, or **Pay later** with the customer's name. Pay-later bills wait under **Unpaid** until you press **Mark as paid**.
3. When goods arrive, open the product's menu and choose **Receive delivery**.
4. The **Overview** shows how today and this month are going, and what is running low.

## How it fits together

Every phone, browser and desktop app talks to one Tillbook server, so stock and bills stay in step.

```
Phone browser  ─┐
Laptop browser ─┼─►  Tillbook on Vercel  ─►  Supabase (Postgres)
Desktop app    ─┘
```

The same app also runs anywhere Node does:

- **Shop computer only.** `npm start` keeps everything in one SQLite file on that computer. Phones on the same Wi‑Fi can open the address shown in **Settings → Open on another device**, such as `http://192.168.1.20:3001`.
- **Other Postgres hosts.** Any Postgres works through `DATABASE_URL`. [Neon](https://neon.tech), connected through Vercel's **Storage** tab, works the same way as Supabase.
- **Desktop app.** `npm run desktop` opens Tillbook in its own window, and `npm run build:desktop` builds an installer for Windows, macOS or Linux into `dist/`. By default it runs its own local server; to use your Vercel address instead, enter it in **Settings → Open on another device → Server address**.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | Port the server listens on |
| `HOST` | `0.0.0.0` | Interface to bind; use `127.0.0.1` to keep it to this machine |
| `TILLBOOK_DB_PATH` | `server/data/tillbook.sqlite` | Where the SQLite file lives |
| `POSTGRES_URL` | set by Vercel | The Supabase (or Neon) database connected in Vercel's Storage tab |
| `DATABASE_URL` | unset | A Postgres connection string set by hand; wins over `POSTGRES_URL`. Without either, Tillbook uses SQLite |
| `TILLBOOK_PG_POOL_MAX` | `3` | Database connections each server instance may hold |
| `TILLBOOK_PG_VERIFY_SSL` | unset | Set to `true` to also verify the database's certificate (the connection is always encrypted) |
| `TILLBOOK_ALLOWED_ORIGINS` | unset | Extra web addresses allowed to call the API, comma-separated |
| `TILLBOOK_TRUST_PROXY` | unset | Set when running behind a reverse proxy, so sign-in limits see real client addresses |
| `TILLBOOK_LOGIN_MAX` | `8` | Failed sign-ins allowed per address in 10 minutes |

Currency, number format, VAT rate and time zone are set by the owner in **Settings**. The time zone decides when "today" and "this month" begin in the statistics.

## Security

- Passwords are hashed with scrypt; sessions are random tokens stored server-side.
- Sign-in attempts are rate-limited, and there are no built-in accounts or passwords.
- Put HTTPS in front of the server if it can be reached from the internet. Vercel does this for you.
- Tillbook talks to Supabase only through its own server, with the database connection string. It does not use Supabase's public API keys, so nothing about the database is exposed to the browser.
- Found a security problem? Please report it privately, as described in [SECURITY.md](SECURITY.md).

## Development

```bash
npm run dev       # API on :3001 and React with hot reload on :3000
npm test          # API tests (node:test), on SQLite
DATABASE_URL=postgres://user:pass@localhost:5432/tillbook npm test   # the same tests on Postgres
```

| Command | What it does |
|---|---|
| `npm run dev` | API + React dev server with hot reload |
| `npm start` | Production server: API + the built web app on port 3001 |
| `npm run build` | Build the web app into `build/` |
| `npm run desktop` | Local server + desktop window |
| `npm run desktop:dev` | Dev UI + desktop window |
| `npm run build:desktop` | Desktop installer via electron-builder |
| `npm run seed:demo` | Add the sample store to an empty database |
| `npm test` | Run the API tests |

```
server/      Express API, SQLite and Postgres schemas, auth, statistics, tests
api/         Vercel serverless entry
src/         React app (MUI)
electron/    Desktop shell
assets/      Logo and app icon
```

All UI text lives in `src/strings.js`, so translations are easy to add.

## Data and backups

Owners can download everything (products, stock history, customers, bills and settings) as one JSON file from **Settings → Backup**. Passwords are not included. Download one regularly: on Supabase's free plan, the backup file is your copy of the shop's data. With SQLite you can also copy the database file while the server is stopped.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
