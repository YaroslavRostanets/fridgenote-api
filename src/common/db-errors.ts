import { QueryFailedError } from 'typeorm';

const PG_UNIQUE_VIOLATION = '23505';

/** Порушення unique-обмеження PostgreSQL; з `constraint` — лише конкретного. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = (error as QueryFailedError & { driverError?: { code?: string; constraint?: string } })
    .driverError;
  if (driverError?.code !== PG_UNIQUE_VIOLATION) return false;
  return constraint === undefined || driverError.constraint === constraint;
}
