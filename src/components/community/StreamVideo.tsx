import { useEffect, useRef } from 'react';

interface StreamVideoProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
}

/**
 * Attaches a live WebRTC MediaStream reliably to a video element
 * and clears srcObject when unmounted or replaced.
 */
export function StreamVideo({
  stream,
  muted = false,
  mirrored = false,
  className = '',
}: StreamVideoProps) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.srcObject !== (stream || null)) {
      el.srcObject = stream || null;
    }
    if (stream) {
      el.play().catch(() => {});
    }
    return () => {
      if (el.srcObject === stream) {
        el.srcObject = null;
      }
    };
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`${className} ${mirrored ? '-scale-x-100' : ''}`.trim()}
    />
  );
}
