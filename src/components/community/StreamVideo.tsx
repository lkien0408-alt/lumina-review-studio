import { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';

interface StreamVideoProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
}

/**
 * Attaches a live WebRTC MediaStream reliably to a video element, handles
 * browser autoplay restrictions gracefully with a 1-click unmute overlay,
 * and marks data-webrtc-media="true" so global studio preview guards never pause it.
 */
export function StreamVideo({
  stream,
  muted = false,
  mirrored = false,
  className = '',
}: StreamVideoProps) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [needsSoundClick, setNeedsSoundClick] = useState(false);

  const trackKey = stream
    ? stream
        .getTracks()
        .map((t) => t.id)
        .join('|')
    : '';

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = muted;
    if (el.srcObject !== (stream || null)) {
      el.srcObject = stream || null;
    }
    setNeedsSoundClick(false);

    if (stream) {
      el.play().catch((err: unknown) => {
        // Browsers block unmuted autoplay without direct user gesture on viewer tab -> fallback muted + crisp unmute pill
        if (!muted && err instanceof DOMException && err.name === 'NotAllowedError') {
          el.muted = true;
          setNeedsSoundClick(true);
          el.play().catch(() => {});
        }
      });
    }

    return () => {
      if (el.srcObject === stream) {
        el.srcObject = null;
      }
    };
  }, [stream, trackKey, muted]);

  function handleUnmuteClick() {
    const el = ref.current;
    if (!el) return;
    el.muted = false;
    el.play()
      .then(() => setNeedsSoundClick(false))
      .catch(() => {});
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <video
        ref={ref}
        data-webrtc-media="true"
        autoPlay
        playsInline
        muted={muted}
        className={`${className} ${mirrored ? '-scale-x-100' : ''}`.trim()}
      />
      {needsSoundClick && (
        <button
          type="button"
          onClick={handleUnmuteClick}
          className="absolute bottom-3 left-3 z-20 px-3 py-1.5 rounded-full bg-black/80 hover:bg-black text-white text-xs font-semibold flex items-center gap-1.5 border border-white/25 shadow-lg"
        >
          <Volume2 className="w-3.5 h-3.5 text-sky-400" />
          <span>Bấm để bật âm thanh</span>
        </button>
      )}
    </div>
  );
}
