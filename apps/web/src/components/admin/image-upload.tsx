"use client";

import { useRef, useState } from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Spinner } from "./common";

const MAX_SIDE = 1200;

/** Resize + convert to WebP in the browser so uploads stay small on 4G. */
async function compress(file: File, maxSide = MAX_SIDE): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
  return blob ?? file;
}

export async function uploadPublicImage(file: File, folder: string, maxSide?: number): Promise<string> {
  const db = supabaseBrowser();
  const blob = await compress(file, maxSide);
  const path = `${folder}/${crypto.randomUUID()}.webp`;
  const { error } = await db.storage.from("public-media").upload(path, blob, {
    contentType: "image/webp",
    cacheControl: "31536000",
  });
  if (error) throw error;
  return db.storage.from("public-media").getPublicUrl(path).data.publicUrl;
}

/** Single image picker. On phones `capture` opens the camera directly. */
export function ImageUpload({
  value,
  onChange,
  folder,
  aspect = "square",
  maxSide,
  label = "Upload image",
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  folder: string;
  aspect?: "square" | "wide" | "strip";
  maxSide?: number;
  label?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadPublicImage(file, folder, maxSide));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const ratio = aspect === "square" ? "aspect-square w-32" : aspect === "wide" ? "aspect-[5/2] w-full" : "aspect-[5/1] w-full";

  return (
    <div className="space-y-2">
      <div className={`relative overflow-hidden rounded-lg border bg-muted/40 ${ratio}`}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImagePlus className="size-6" />
          </div>
        )}
        {busy ? (
          <div className="absolute inset-0 flex items-center justify-center bg-background/70">
            <Spinner />
          </div>
        ) : null}
        {value && !busy ? (
          <button
            type="button"
            aria-label="Remove image"
            className="absolute top-1 right-1 rounded-full bg-background/90 p-1 shadow"
            onClick={() => onChange(null)}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          <ImagePlus /> {label}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => camRef.current?.click()} className="sm:hidden">
          <Camera /> Camera
        </Button>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => handle(e.target.files?.[0])} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handle(e.target.files?.[0])} />
    </div>
  );
}
