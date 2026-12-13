import { useCallback, useEffect, useState } from 'react';

interface VendorDocument extends Document {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
}

interface VendorElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

function getIsFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as VendorDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || doc.msFullscreenElement);
}

function getIsSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as VendorElement;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen);
}

/**
 * Tracks browser Fullscreen API state and exposes a safe one-tap enterFullscreen() action.
 * Automatically updates when entering or exiting fullscreen (including via Escape key).
 */
export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(getIsFullscreen);
  const [isSupported] = useState<boolean>(getIsSupported);

  useEffect(() => {
    const sync = () => setIsFullscreen(getIsFullscreen());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync as EventListener);
    };
  }, []);

  const enterFullscreen = useCallback(() => {
    const el = document.documentElement as VendorElement;
    try {
      const result = el.requestFullscreen
        ? el.requestFullscreen()
        : el.webkitRequestFullscreen
        ? el.webkitRequestFullscreen()
        : el.msRequestFullscreen?.();
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Gracefully ignore fullscreen rejection in restricted iframes
        });
      }
    } catch {
      // Ignore unsupported environment error
    }
  }, []);

  return { isFullscreen, isSupported, enterFullscreen };
}
