import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { del, put } from "@vercel/blob";

import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
} from "@/lib/store-image-shared";

// Product images. Prefer Vercel Blob when BLOB_READ_WRITE_TOKEN is set; in
// local development without a token, files land under public/product-uploads/.
// Callers must already have passed requireAdmin. Neon stores the public URL only.

export { MAX_IMAGE_BYTES } from "@/lib/store-image-shared";

export type ImageUploadResult =
  | { ok: true; url: string }
  | { ok: false; message: string };

const allowedTypes = new Set<string>(ALLOWED_IMAGE_TYPES);
const LOCAL_UPLOAD_PREFIX = "/product-uploads/";

function extensionFor(type: string): string {
  switch (type) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    default:
      return "bin";
  }
}

/** True for URLs we uploaded to this project's Blob store. */
export function isStoreBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

export function isLocalProductUploadUrl(url: string): boolean {
  return (
    url.startsWith(LOCAL_UPLOAD_PREFIX) &&
    !url.includes("..") &&
    !url.includes("\\")
  );
}

function validateFile(file: File): ImageUploadResult | null {
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, message: "Choose an image file." };
  }
  if (!allowedTypes.has(file.type)) {
    return { ok: false, message: "Use a JPEG, PNG, or WebP image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Keep the image under 4 MB." };
  }
  return null;
}

async function uploadLocal(file: File): Promise<ImageUploadResult> {
  const dir = path.join(process.cwd(), "public", "product-uploads");
  await mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${extensionFor(file.type)}`;
  await writeFile(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  return { ok: true, url: `${LOCAL_UPLOAD_PREFIX}${name}` };
}

/** Validate type/size then upload under products/. */
export async function uploadProductImage(file: File): Promise<ImageUploadResult> {
  const invalid = validateFile(file);
  if (invalid) return invalid;

  if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    try {
      const pathname = `products/${Date.now()}.${extensionFor(file.type)}`;
      const blob = await put(pathname, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: file.type,
      });
      return { ok: true, url: blob.url };
    } catch {
      return { ok: false, message: "Could not upload the image. Try again." };
    }
  }

  if (process.env.NODE_ENV === "production") {
    return {
      ok: false,
      message: "Image storage is not configured (BLOB_READ_WRITE_TOKEN).",
    };
  }

  try {
    return await uploadLocal(file);
  } catch {
    return { ok: false, message: "Could not upload the image. Try again." };
  }
}

/** Best-effort delete. Safe no-op for empty or foreign URLs. */
export async function deleteStoreImage(url: string | null | undefined) {
  if (!url) return;

  if (isStoreBlobUrl(url)) {
    if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) return;
    try {
      await del(url);
    } catch {
      // Leave the orphan; the form / product update already moved on.
    }
    return;
  }

  if (isLocalProductUploadUrl(url) && process.env.NODE_ENV !== "production") {
    const filePath = path.join(process.cwd(), "public", url.slice(1));
    try {
      await unlink(filePath);
    } catch {
      // Missing file is fine.
    }
  }
}
