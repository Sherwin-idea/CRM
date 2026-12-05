"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ImageIcon, Loader2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { MAX_PHOTO_BYTES, PHOTO_BUCKET, photoUrl } from "@/lib/photos";

/**
 * Picks a photo and uploads it straight to storage from the browser. The resulting file path is put
 * in a hidden input (name="photo_path") so it's saved with the rest of the product form.
 */
export function PhotoUpload({ initialPath }: { initialPath: string | null }) {
  const [path, setPath] = useState(initialPath);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const url = photoUrl(path);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > MAX_PHOTO_BYTES) return setError("That photo is over 5 MB. Try a smaller one.");
    setBusy(true);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const newPath = `products/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from(PHOTO_BUCKET).upload(newPath, file, {
      contentType: file.type,
      cacheControl: "31536000",
    });
    setBusy(false);
    if (error) return setError(`Upload failed: ${error.message}`);
    setPath(newPath);
  }

  return (
    <div className="flex items-center gap-4">
      <input type="hidden" name="photo_path" value={path ?? ""} />
      <div className="relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {url ? (
          <Image src={url} alt="Product photo" fill sizes="96px" className="object-cover" />
        ) : (
          <ImageIcon className="size-8 text-muted-foreground" />
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Loader2Icon className="size-5 animate-spin" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
            e.target.value = "";
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          {path ? "Change photo" : "Add photo"}
        </Button>
        {path && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setPath(null)}>
            <XIcon /> Remove
          </Button>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}
