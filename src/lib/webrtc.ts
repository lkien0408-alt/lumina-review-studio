export const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export interface PeerHandlers {
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
}

export function createPeerConnection(handlers: PeerHandlers): RTCPeerConnection {
  const pc = new RTCPeerConnection(ICE_SERVERS);
  const remoteStream = new MediaStream();

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      handlers.onIceCandidate(ev.candidate.toJSON());
    }
  };

  pc.ontrack = (ev) => {
    if (ev.streams && ev.streams[0]) {
      for (const track of ev.streams[0].getTracks()) {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      }
    } else if (ev.track && !remoteStream.getTracks().some((t) => t.id === ev.track.id)) {
      remoteStream.addTrack(ev.track);
    }
    handlers.onRemoteStream(remoteStream);
  };

  pc.onconnectionstatechange = () => {
    handlers.onConnectionStateChange?.(pc.connectionState);
  };

  return pc;
}

export function formatMediaError(err: unknown, contextLabel = 'Micro / Camera'): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return `Trình duyệt đang chặn quyền truy cập ${contextLabel}. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ để cho phép.`;
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return `Không tìm thấy thiết bị ${contextLabel} trên máy. Bạn có thể chuyển sang Chế độ Demo Stream hoặc Gọi Thoại / Chia sẻ Màn hình.`;
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return `${contextLabel} đang được sử dụng bởi ứng dụng khác.`;
    }
  }
  return err instanceof Error ? err.message : `Không thể mở ${contextLabel}.`;
}

export async function acquireUserMedia(opts: {
  video: boolean;
  audio: boolean;
}): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Trình duyệt hiện tại không hỗ trợ WebRTC MediaDevices (cần chạy qua HTTPS hoặc localhost).');
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: opts.video
        ? { width: { ideal: 960 }, height: { ideal: 540 }, frameRate: { ideal: 24 } }
        : false,
      audio: opts.audio
        ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        : false,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, opts.video ? 'Camera & Micro' : 'Micro'));
  }
}

export async function acquireScreenStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Trình duyệt hiện tại chưa hỗ trợ chia sẻ màn hình.');
  }
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 24 } },
      audio: true,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, 'Chia sẻ màn hình'));
  }
}

export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // ignore
    }
  }
}

/**
 * Generates an animated 24fps Studio Canvas video + gentle AudioContext silent stream
 * so creators without a physical webcam can still host real WebRTC livestreams.
 */
export function createDemoLiveStream(
  title: string,
  hostName: string,
): { stream: MediaStream; cleanup: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 406;
  const ctx = canvas.getContext('2d');
  const start = Date.now();

  const draw = () => {
    if (!ctx) return;
    const t = (Date.now() - start) / 1000;
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, '#0B1120');
    g.addColorStop(0.55, '#1D2B64');
    g.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Animated glow orb
    const cx = 360 + Math.cos(t * 0.9) * 140;
    const cy = 200 + Math.sin(t * 1.1) * 55;
    const radial = ctx.createRadialGradient(cx, cy, 10, cx, cy, 170);
    radial.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    radial.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Animated studio audio bars
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 24; i++) {
      const h = 14 + Math.abs(Math.sin(t * 4.2 + i * 0.55)) * 46;
      const x = 135 + i * 19;
      ctx.beginPath();
      ctx.roundRect(x, 315 - h, 10, h, 5);
      ctx.fill();
    }

    // Top LIVE pill
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(28, 24, 92, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px Inter, system-ui, sans-serif';
    ctx.fillText('● LIVE DEMO', 38, 44);

    // Timer
    const sec = Math.floor(t);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 13px monospace';
    ctx.fillText(`${mm}:${ss}`, 132, 44);

    // Title & host
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px Inter, system-ui, sans-serif';
    ctx.fillText(title.slice(0, 38) || 'Lumina Studio Live', 28, 128);
    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 15px Inter, system-ui, sans-serif';
    ctx.fillText(`Host: ${hostName} • Lumina Connect P2P`, 28, 160);
  };

  draw();
  const timer = window.setInterval(draw, 42);
  const stream = canvas.captureStream(24);

  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0.0005;
    const dest = audioCtx.createMediaStreamDestination();
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    const [audioTrack] = dest.stream.getAudioTracks();
    if (audioTrack) stream.addTrack(audioTrack);
  } catch {
    // canvas video track still streams cleanly
  }

  return {
    stream,
    cleanup: () => {
      window.clearInterval(timer);
      stopMediaStream(stream);
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
    },
  };
}

export function playIncomingRingtone(): () => void {
  let stopped = false;
  let timer: number | undefined;
  let ctx: AudioContext | null = null;

  const ringBurst = () => {
    if (stopped) return;
    try {
      if (!ctx) ctx = new AudioContext();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const playNote = (freq: number, offset: number, dur: number) => {
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur);
      };
      playNote(587.33, 0, 0.22);
      playNote(880, 0.24, 0.26);
    } catch {
      // autoplay blocked before user gesture
    }
  };

  ringBurst();
  timer = window.setInterval(ringBurst, 1900);

  return () => {
    stopped = true;
    if (timer) window.clearInterval(timer);
    if (ctx) {
      ctx.close().catch(() => {});
    }
  };
}
