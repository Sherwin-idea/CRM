// Small helpers shared by all forms.

export type ActionState = { error?: string; fieldErrors?: Record<string, string> } | undefined;

/** Reads a text field; returns null for blank so the database stores "empty" consistently. */
export function text(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  return trimmed === "" ? null : trimmed;
}

/** Turns zod issues into { field: message } for showing next to each input. */
export function fieldErrorsFrom(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = String(i.path[0] ?? "form");
    out[key] ??= i.message;
  }
  return out;
}

/** "a, b ,,c" → ["a","b","c"] (trimmed, lowercased, de-duplicated). */
export function parseTags(raw: string | null): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20);
}

/** Postgres "unique constraint" error code. */
export const UNIQUE_VIOLATION = "23505";
