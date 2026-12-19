/**
 * RETIRED: this file must not execute SQL migrations.
 *
 * Use the single safe migration entry point:
 *   npm run migrate -- --plan
 *   npm run migrate -- --apply --allow <exact-filename.sql> ...
 */
const message =
  'server/migrate.ts is retired and does not execute migrations. ' +
  'Use "npm run migrate" for a plan or "npm run migrate -- --apply --allow <file.sql>" for approved execution.';

const invokedDirectly = process.argv[1] && process.argv[1].endsWith('migrate.ts');
if (invokedDirectly) {
  console.error(message);
  process.exitCode = 1;
}

export const RETIRED_MIGRATION_RUNNER_MESSAGE = message;
