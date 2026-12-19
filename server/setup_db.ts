/**
 * RETIRED: this file must not execute any database schema or SQL.
 *
 * The legacy destructive schema setup is removed. Use the single safe
 * migration entry point:
 *   npm run migrate -- --plan
 *   npm run migrate -- --apply --allow <exact-filename.sql> ...
 */
const message =
  'server/setup_db.ts is retired and does not execute SQL. ' +
  'Use "npm run migrate" for a plan or "npm run migrate -- --apply --allow <file.sql>" for approved execution.';

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('setup_db.ts');
if (invokedDirectly) {
  console.error(message);
  process.exitCode = 1;
}

export const RETIRED_DB_SETUP_MESSAGE = message;
