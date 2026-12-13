import { useEffect, useRef } from 'react';
import { visionTracker } from '../vision/cameraTracker';

/**
 * Pure GPU-accelerated mirrored webcam backdrop layer.
 * Replaces expensive per-frame Canvas2D video pixel copies so games run at silky 60fps
 * while children see themselves live inside the AR robotics arena.
 */
export function CameraVideoBackdrop({
  visible,
  opacity = 0.34,
}: {
  visible: boolean;
  opacity?: number;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const attach = () => {
      const stream = visionTracker.getMediaStream();
      if (visible && stream) {
        if (el.srcObject !== stream) {
          el.srcObject = stream;
          el.play().catch(() => {});
        }
      } else if (el.srcObject) {
        el.srcObject = null;
      }
    };

    attach();
    return visionTracker.subscribe(attach);
  }, [visible]);

  if (!visible) return null;

  return (
    <video
      ref={videoRef}
      muted
      playsInline
      autoPlay
      aria-hidden="true"
      className="fixed inset-0 w-full h-full object-cover pointer-events-none z-0 -scale-x-100"
      style={{ opacity }}
    />
  );
}
