"use client";

import Image from "next/image";
import { useId, useRef, useState, useTransition } from "react";

import {
  discardProductImageAction,
  uploadProductImageAction,
} from "@/app/admin/products/actions";
import {
  ALLOWED_IMAGE_ACCEPT,
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
} from "@/lib/store-image-shared";

export function ProductPhotoField({
  defaultUrl,
  error,
}: {
  defaultUrl: string;
  error: string | null;
}) {
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(defaultUrl);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Blob uploaded in this session and not yet saved on the product.
  const sessionBlobRef = useRef<string | null>(null);

  const message = localError ?? error;
  const allowed = new Set<string>(ALLOWED_IMAGE_TYPES);

  function openPicker() {
    setLocalError(null);
    fileRef.current?.click();
  }

  function isManagedUpload(value: string) {
    return (
      value.includes(".public.blob.vercel-storage.com") ||
      value.startsWith("/product-uploads/")
    );
  }

  function discardSessionBlob(nextUrl?: string) {
    const previous = sessionBlobRef.current;
    if (previous && previous !== nextUrl && isManagedUpload(previous)) {
      void discardProductImageAction(previous);
    }
    sessionBlobRef.current = nextUrl ?? null;
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!allowed.has(file.type)) {
      setLocalError("Use a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setLocalError("Keep the image under 4 MB.");
      return;
    }

    const data = new FormData();
    data.set("file", file);

    startTransition(async () => {
      setLocalError(null);
      const result = await uploadProductImageAction(data);
      if (!result.ok) {
        setLocalError(result.message);
        return;
      }
      discardSessionBlob(result.url);
      setUrl(result.url);
    });
  }

  function onRemove() {
    setLocalError(null);
    discardSessionBlob();
    setUrl("");
  }

  return (
    <div>
      <span id={`${inputId}-label`} className="text-label uppercase">
        Product photo
      </span>

      <input type="hidden" name="imageUrl" value={url} />
      <input
        ref={fileRef}
        id={inputId}
        type="file"
        accept={ALLOWED_IMAGE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={onFileChange}
      />

      <div className="mt-2 max-w-sm">
        <div
          className="media-frame bg-surface"
          aria-busy={pending || undefined}
          aria-labelledby={`${inputId}-label`}
        >
          {url ? (
            <Image
              src={url}
              alt=""
              fill
              sizes="(min-width: 640px) 24rem, 100vw"
              className={`object-cover mix-blend-multiply ${pending ? "opacity-40" : ""}`}
            />
          ) : (
            <div className="text-caption text-muted absolute inset-0 flex items-center justify-center p-4 text-center">
              {pending ? "Uploading…" : "No photo yet"}
            </div>
          )}
          {pending && url ? (
            <div className="text-caption absolute inset-0 flex items-center justify-center bg-white/70">
              Uploading…
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {url ? (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={pending}
                aria-disabled={pending}
                onClick={openPicker}
              >
                Replace photo
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={pending}
                aria-disabled={pending}
                onClick={onRemove}
              >
                Remove
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={pending}
              aria-disabled={pending}
              onClick={openPicker}
            >
              {pending ? "Uploading…" : "Upload product photo"}
            </button>
          )}
        </div>
      </div>

      {!message && (
        <p className="text-caption text-muted mt-1">
          JPEG, PNG or WebP · under 4 MB.
        </p>
      )}
      {message && (
        <p className="text-caption text-danger mt-1" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
