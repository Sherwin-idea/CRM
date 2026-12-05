import Image from "next/image";
import { PackageIcon } from "lucide-react";
import { photoUrl } from "@/lib/photos";
import { cn } from "@/lib/utils";

export function ProductThumb({ path, size = 40, className }: { path: string | null; size?: number; className?: string }) {
  const url = photoUrl(path);
  return (
    <span
      className={cn("relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted", className)}
      style={{ width: size, height: size }}
    >
      {url ? (
        <Image src={url} alt="" fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <PackageIcon className="size-1/2 text-muted-foreground" />
      )}
    </span>
  );
}
