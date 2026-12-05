// Product photos live in the Supabase storage bucket "product-photos" (public-read, partner-only upload).

export const PHOTO_BUCKET = "product-photos";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Public web address of a product photo. */
export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}
