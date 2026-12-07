# Contributing to Tillbook

Thanks for helping out! Tillbook aims to stay small and easy to run, so please open an issue before you start on a large change.

## Getting set up

```bash
npm install
npm run seed:demo
npm run dev
```

The API runs on http://127.0.0.1:3001 and the React dev server on http://127.0.0.1:3000.

## Before you open a pull request

- `npm test` passes, on SQLite and, for database changes, on Postgres too (`DATABASE_URL=postgres://… npm test`). CI runs both. Add a test in `server/api.test.js` when you change API behaviour.
- `CI=true npm run build` passes. CI treats lint warnings as errors.
- User-facing text goes in `src/strings.js`, not inline in components.
- Database changes go in both `server/schema.sql` (SQLite) and `server/schema.pg.sql` (Postgres). Both use `CREATE … IF NOT EXISTS`; a change to an existing table also needs an `ALTER TABLE` step in `init()` in `server/db.js`.
- Anything that shows cost prices or profit must stay owner-only. Check `mapProductForViewer`, `mapOrderForViewer` and `staffView`.
- Keep PRs focused: one feature or fix each.

## Reporting bugs

Include your OS, Node version, how you run Tillbook (browser, phone or desktop), and the steps to reproduce. Never attach a real database or backup file, because it contains your store's data.
