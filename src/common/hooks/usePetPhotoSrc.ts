import React from 'react';
import {
  isDirectImageSrc,
  loadPetPhotoBlobUrl,
  resolvePetPhotoSrc,
} from '@/common/services/petPhotoService';

/**
 * Resolves a pet's `picture_path` (either a relative `$APPDATA` file path or a legacy data URL)
 * into a displayable `<img src>`, with automatic fallback to `plugin-fs` Blob URL if the
 * asset protocol fails to load on a device.
 */
export function usePetPhotoSrc(picturePath: string | null | undefined) {
  const [src, setSrc] = React.useState<string | null>(() =>
    picturePath && isDirectImageSrc(picturePath) ? picturePath : null
  );
  const [failed, setFailed] = React.useState(false);

  const triedFallbackRef = React.useRef(false);
  const blobUrlRef = React.useRef<string | null>(null);

  const revokeBlobUrl = React.useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    triedFallbackRef.current = false;
    setFailed(false);
    revokeBlobUrl();

    if (!picturePath) {
      setSrc(null);
      return;
    }

    if (isDirectImageSrc(picturePath)) {
      setSrc(picturePath);
      return;
    }

    resolvePetPhotoSrc(picturePath)
      .then((resolved) => {
        if (!cancelled) {
          setSrc(resolved);
        }
      })
      .catch(async (err) => {
        console.warn('Failed to resolve asset URL for pet photo, trying FS fallback:', err);
        if (cancelled) return;
        triedFallbackRef.current = true;
        try {
          const blobUrl = await loadPetPhotoBlobUrl(picturePath);
          if (cancelled) {
            URL.revokeObjectURL(blobUrl);
            return;
          }
          blobUrlRef.current = blobUrl;
          setSrc(blobUrl);
        } catch (fallbackErr) {
          console.error('Failed to load pet photo via FS fallback:', fallbackErr);
          if (!cancelled) {
            setSrc(null);
            setFailed(true);
          }
        }
      });

    return () => {
      cancelled = true;
      revokeBlobUrl();
    };
  }, [picturePath, revokeBlobUrl]);

  const handleError = React.useCallback(async () => {
    if (!picturePath || isDirectImageSrc(picturePath) || triedFallbackRef.current) {
      setFailed(true);
      return;
    }

    triedFallbackRef.current = true;
    try {
      const blobUrl = await loadPetPhotoBlobUrl(picturePath);
      revokeBlobUrl();
      blobUrlRef.current = blobUrl;
      setSrc(blobUrl);
    } catch (err) {
      console.error('Failed to load pet photo via FS fallback:', err);
      setSrc(null);
      setFailed(true);
    }
  }, [picturePath, revokeBlobUrl]);

  return {
    src: failed ? null : src,
    handleError,
  };
}
