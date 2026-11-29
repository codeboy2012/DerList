/**
 * Prisma error inspection.
 *
 * A `P2002` only says that *some* unique constraint was violated. Callers that
 * can recover from one specific collision (for example two requests creating
 * the same product URL at once) must name the constraint they handle; every
 * other violation has to keep propagating so it is not silently retried as if
 * it were the expected race.
 */

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * Constraint identifiers reported by Prisma for this error, normalised to
 * lowercase. Prisma engines report the conflicting field(s) in `meta.target`,
 * while the pg driver adapter reports the database constraint in
 * `meta.driverAdapterError.cause.constraint`.
 */
function violatedConstraints(error: unknown): string[] {
  const record = asRecord(error);
  if (!record || record.code !== 'P2002') return [];

  const meta = asRecord(record.meta);
  if (!meta) return [];

  const names: string[] = [];

  if (Array.isArray(meta.target)) {
    for (const entry of meta.target) {
      if (typeof entry === 'string') names.push(entry);
    }
  } else if (typeof meta.target === 'string') {
    names.push(meta.target);
  }

  const cause = asRecord(asRecord(meta.driverAdapterError)?.cause);
  const constraint = asRecord(cause?.constraint);
  if (typeof constraint?.index === 'string') names.push(constraint.index);
  if (Array.isArray(constraint?.fields)) {
    for (const entry of constraint.fields) {
      if (typeof entry === 'string') names.push(entry);
    }
  }

  return names.map((name) => name.replace(/"/g, '').toLowerCase());
}

/**
 * True when `error` is a unique violation for the given column of `table`.
 *
 * Accepts the constraint names Prisma generates for PostgreSQL
 * (`<table>_<column>_key`), the bare column name reported by Prisma engines,
 * and the `table.column` form. Anything else — including a P2002 on another
 * constraint — is not treated as the expected collision.
 */
export function isUniqueViolationOn(error: unknown, field: string, table: string): boolean {
  const column = field.toLowerCase();
  const expected = new Set([
    column,
    `${table.toLowerCase()}.${column}`,
    `${table.toLowerCase()}_${column}_key`,
  ]);

  return violatedConstraints(error).some((name) => expected.has(name));
}
