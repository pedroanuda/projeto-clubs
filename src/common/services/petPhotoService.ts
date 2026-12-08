import { convertFileSrc } from '@tauri-apps/api/core';
import { appDataDir, join } from '@tauri-apps/api/path';
import { BaseDirectory, mkdir, readFile, remove, writeFile } from '@tauri-apps/plugin-fs';
import { v4 as uuid4 } from 'uuid';

const PET_PHOTOS_DIR = 'pet-photos';
const DEFAULT_MAX_SIZE = 512;
const DEFAULT_JPEG_QUALITY = 0.82;

export function isDirectImageSrc(value: string): boolean {
  return /^(data:|blob:|https?:|asset:)/i.test(value);
}

export function isManagedPetPhotoPath(value: string | null | undefined): value is string {
  return Boolean(value && value.startsWith(`${PET_PHOTOS_DIR}/`));
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function decodeImageSource(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada.'));
      image.src = objectUrl;
    });

    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Resizes and compresses a picked image file into a lightweight JPEG byte array.
 */
export async function compressImageToJpegBytes(
  file: File,
  maxSize = DEFAULT_MAX_SIZE,
  quality = DEFAULT_JPEG_QUALITY
): Promise<Uint8Array> {
  const { source, width: origWidth, height: origHeight, cleanup } = await decodeImageSource(file);

  try {
    const largestSide = Math.max(origWidth, origHeight, 1);
    const scale = Math.min(1, maxSize / largestSide);
    const width = Math.max(1, Math.round(origWidth * scale));
    const height = Math.max(1, Math.round(origHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto Canvas 2D indisponível.');
    }

    // Fill white background so transparent PNGs don't turn black when encoded as JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality)
    );

    if (blob) {
      return new Uint8Array(await blob.arrayBuffer());
    }

    return dataUrlToUint8Array(canvas.toDataURL('image/jpeg', quality));
  } finally {
    cleanup();
  }
}

/**
 * Compresses the image and saves it inside `$APPDATA/pet-photos/<uuid>.jpg`.
 * Returns the relative path to be stored in SQLite (`picture_path`).
 */
export async function savePetPhoto(file: File): Promise<string> {
  const bytes = await compressImageToJpegBytes(file);

  await mkdir(PET_PHOTOS_DIR, {
    baseDir: BaseDirectory.AppData,
    recursive: true,
  });

  const relativePath = `${PET_PHOTOS_DIR}/${uuid4()}.jpg`;
  await writeFile(relativePath, bytes, {
    baseDir: BaseDirectory.AppData,
  });

  return relativePath;
}

/**
 * Deletes a managed pet photo from `$APPDATA/pet-photos/`.
 */
export async function deletePetPhoto(relativePath: string | null | undefined): Promise<void> {
  if (!isManagedPetPhotoPath(relativePath)) return;
  try {
    await remove(relativePath, { baseDir: BaseDirectory.AppData });
  } catch (err) {
    console.warn('Could not remove pet photo file:', relativePath, err);
  }
}

/**
 * Resolves a stored `picture_path` into a URL suitable for `<img src>`.
 * Keeps full compatibility with legacy `data:` or `http(s):` URLs.
 */
export async function resolvePetPhotoSrc(
  picturePath: string | null | undefined
): Promise<string | null> {
  if (!picturePath) return null;
  if (isDirectImageSrc(picturePath)) return picturePath;

  const baseDir = await appDataDir();
  const fullPath = await join(baseDir, picturePath);
  return convertFileSrc(fullPath);
}

/**
 * Fallback loader that reads the file via Tauri FS and creates an in-memory Blob URL.
 * Useful if an Android WebView fails to load via the asset protocol.
 */
export async function loadPetPhotoBlobUrl(picturePath: string): Promise<string> {
  const bytes = await readFile(picturePath, { baseDir: BaseDirectory.AppData });
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  return URL.createObjectURL(blob);
}
