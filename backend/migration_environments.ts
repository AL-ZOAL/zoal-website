/**
 * Reviewed migration environment registry.
 *
 * An environment name only authorizes the exact database, role and host list
 * declared here. A free-form environment variable or CLI value must match this
 * registry and can never replace it.
 *
 * Staging and production identities are intentionally not listed until their
 * exact database name, role and host are reviewed and confirmed. Unknown
 * environment names are rejected by the migration runner.
 */
export interface ApprovedMigrationEnvironment {
  readonly database: string;
  readonly role: string;
  readonly hosts: readonly string[];
}

export const APPROVED_MIGRATION_ENVIRONMENTS: Readonly<
  Record<string, ApprovedMigrationEnvironment>
> = Object.freeze({
  local: Object.freeze({
    database: 'zoal_local',
    role: 'postgres',
    hosts: Object.freeze(['localhost', '127.0.0.1', '::1'])
  }),
  test: Object.freeze({
    database: 'zoal_test',
    role: 'postgres',
    hosts: Object.freeze(['localhost', '127.0.0.1', '::1'])
  })
});

export function getApprovedMigrationEnvironment(
  name: string | undefined
): ApprovedMigrationEnvironment | undefined {
  if (!name || typeof name !== 'string') return undefined;
  if (!Object.prototype.hasOwnProperty.call(APPROVED_MIGRATION_ENVIRONMENTS, name)) {
    return undefined;
  }
  return APPROVED_MIGRATION_ENVIRONMENTS[name];
}
