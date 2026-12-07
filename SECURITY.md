# Security policy

## Reporting a problem

Please do not open a public issue for security problems. Report them privately through GitHub instead: on this repository, open **Security → Report a vulnerability**.

Include what you found, how to reproduce it, and which version or commit you were running. You should get a reply within a week.

## Supported versions

Security fixes go into the latest release on the `main` branch.

## Running Tillbook safely

- Use HTTPS whenever Tillbook can be reached from the internet.
- Give every person their own account; keep owner accounts to the people who need them.
- Keep the database and backup files private. They contain your sales, customers and suppliers.
- Set `TILLBOOK_TRUST_PROXY` only when Tillbook really runs behind a reverse proxy, so sign-in limits see real client addresses.
