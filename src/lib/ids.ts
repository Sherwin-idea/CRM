import { notFound } from "next/navigation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Record ids in page addresses are UUIDs. Anything else (a typo, an old link) shows the
 * "not found" page instead of a database error.
 */
export function requireId(id: string): string {
  if (!UUID.test(id)) notFound();
  return id;
}
