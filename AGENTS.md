# Rota

- Use Node 24.11+ on the local machine. Run `npm start` to serve the application, `npm test` for the test suite and `npm run build` for syntax and tests.
- `src/domain.ts` contains independent business rules. `src/store.ts` is the relational persistence boundary. `src/server.ts` handles HTTP and authentication. Browser modules live in `public/`.
- SQLite schema changes belong in ordered SQL migrations. A user mutation and its event must be written in one transaction.
- Keep objective IDs stable across seed imports. Seed metadata can change independently of user progress.
- Dates are civil dates in America/Sao_Paulo with the user’s configurable day boundary. Store instants in UTC.
- Treat the offline copy as read-only and remove it at logout. Never cache authenticated HTTP responses in the Service Worker.
- Commit each feature with a conventional summary. Keep credentials, browser artifacts and local databases out of Git.
