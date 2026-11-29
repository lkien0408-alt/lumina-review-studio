const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
  {
    urls: 'turn:standard.relay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:standard.relay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:standard.relay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turns:standard.relay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

let cachedIceServers: RTCIceServer[] | null = null;
let cachedIceExpiresAtMs = 0;
let iceFetchPromise: Promise<RTCIceServer[]> | null = null;

export async function loadIceServers(): Promise<RTCIceServer[]> {
  if (cachedIceServers && Date.now() < cachedIceExpiresAtMs) {
    return cachedIceServers;
  }
  if (!iceFetchPromise) {
    iceFetchPromise = (async () => {
      try {
        const res = await fetch('/api/community/ice-servers', { credentials: 'same-origin' });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            expiresAt?: string;
            iceServers?: RTCIceServer[];
          };
          if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            cachedIceServers = data.iceServers;
            const parsedExp = data.expiresAt ? Date.parse(data.expiresAt) : NaN;
            cachedIceExpiresAtMs = Number.isFinite(parsedExp)
              ? parsedExp - 60_000
              : Date.now() + 35 * 60 * 1000;
            return cachedIceServers;
          }
        }
      } catch {
        // use built-in STUN + OpenRelay fallback
      } finally {
        iceFetchPromise = null;
      }
      cachedIceServers = FALLBACK_ICE_SERVERS;
      cachedIceExpiresAtMs = Date.now() + 10 * 60 * 1000;
      return cachedIceServers;
    })();
  }
  return iceFetchPromise;
}

export async function applySenderBitrateCap(
  pc: RTCPeerConnection,
  mode: 'call' | 'live' | 'room',
): Promise<void> {
  // Keeps P2P & Twilio TURN relay traffic crystal clear while reducing relay MB usage ~70%
  const maxVideoBps = mode === 'live' ? 900_000 : mode === 'call' ? 550_000 : 350_000;
  try {
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== 'video') continue;
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = maxVideoBps;
      params.encodings[0].maxFramerate = mode === 'live' ? 24 : 20;
      await sender.setParameters(params).catch(() => {});
    }
  } catch {
    // ignore browser-specific getParameters differences
  }
}

export interface PeerHandlers {
  iceServers?: RTCIceServer[];
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onIceConnectionStateChange?: (state: RTCIceConnectionState) => void;
}

export function createPeerConnection(handlers: PeerHandlers): RTCPeerConnection {
  const pc = new RTCPeerConnection({
    iceServers: handlers.iceServers || cachedIceServers || FALLBACK_ICE_SERVERS,
    iceCandidatePoolSize: 4,
  });
  const remoteStream = new MediaStream();

  const emitRemoteSnapshot = () => {
    // Always emit a fresh MediaStream reference so React detects new video/audio tracks reliably
    handlers.onRemoteStream(new MediaStream(remoteStream.getTracks()));
  };

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      handlers.onIceCandidate(ev.candidate.toJSON());
    }
  };

  pc.ontrack = (ev) => {
    const incomingTracks =
      ev.streams && ev.streams[0] ? ev.streams[0].getTracks() : ev.track ? [ev.track] : [];
    for (const track of incomingTracks) {
      if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
      track.onunmute = () => {
        emitRemoteSnapshot();
      };
    }
    emitRemoteSnapshot();
  };

  pc.onconnectionstatechange = () => {
    handlers.onConnectionStateChange?.(pc.connectionState);
  };

  pc.oniceconnectionstatechange = () => {
    handlers.onIceConnectionStateChange?.(pc.iceConnectionState);
  };

  return pc;
}

export async function listMediaDevices(): Promise<{
  cameras: MediaDeviceInfo[];
  mics: MediaDeviceInfo[];
}> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { cameras: [], mics: [] };
  }
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return {
      cameras: all.filter((d) => d.kind === 'videoinput'),
      mics: all.filter((d) => d.kind === 'audioinput'),
    };
  } catch {
    return { cameras: [], mics: [] };
  }
}

export function formatMediaError(err: unknown, contextLabel = 'Micro / Camera'): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return `Trình duyệt đang chặn quyền truy cập ${contextLabel}. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ và chọn "Cho phép" rồi thử lại.`;
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return `Không tìm thấy thiết bị ${contextLabel} trên máy. Bạn có thể chọn "Màn hình" hoặc "Studio Demo Live".`;
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return `${contextLabel} đang bị chiếm dụng bởi ứng dụng/tab khác (Zoom, Meet, OBS...).`;
    }
    if (err.name === 'AbortError') {
      return `Bạn đã hủy hộp thoại chọn ${contextLabel}.`;
    }
  }
  return err instanceof Error ? err.message : `Không thể mở ${contextLabel}.`;
}

function attachSilentAudioTrack(stream: MediaStream): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    const dest = ctx.createMediaStreamDestination();
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    const [track] = dest.stream.getAudioTracks();
    if (track) stream.addTrack(track);
    track?.addEventListener('ended', () => {
      ctx.close().catch(() => {});
    });
  } catch {
    // ignore WebAudio fallback unavailability
  }
}

export async function acquireUserMedia(opts: {
  video: boolean;
  audio: boolean;
  videoDeviceId?: string;
  audioDeviceId?: string;
}): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error(
      'Trình duyệt không hỗ trợ WebRTC MediaDevices (chỉ hoạt động trên HTTPS hoặc localhost).',
    );
  }
  const videoConstraint: boolean | MediaTrackConstraints = opts.video
    ? {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 24 },
        ...(opts.videoDeviceId ? { deviceId: { ideal: opts.videoDeviceId } } : {}),
      }
    : false;
  const audioConstraint: boolean | MediaTrackConstraints = opts.audio
    ? {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(opts.audioDeviceId ? { deviceId: { ideal: opts.audioDeviceId } } : {}),
      }
    : false;

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraint,
      audio: audioConstraint,
    });
  } catch (err) {
    // Graceful cascade when a desktop only has a Webcam OR only a Mic (never abort permission errors!)
    const isPermissionErr =
      err instanceof DOMException &&
      (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    if (!isPermissionErr && opts.video && opts.audio) {
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        attachSilentAudioTrack(videoOnly);
        return videoOnly;
      } catch {
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: false,
            audio: audioConstraint,
          });
        } catch {
          // fall through to formatted error
        }
      }
    }
    throw new Error(formatMediaError(err, opts.video ? 'Camera & Micro' : 'Micro'));
  }
}

export function createAvatarFallbackStream(
  displayName: string,
  emoji: string,
  color: string,
): MediaStream {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  let frame = 0;

  const draw = () => {
    if (!ctx) return;
    frame += 1;
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, '#0F172A');
    g.addColorStop(1, color || '#1E293B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const pulse = 56 + Math.sin(frame * 0.14) * 5;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(320, 155, pulse + 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = color || '#0071E3';
    ctx.beginPath();
    ctx.arc(320, 155, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '46px Apple Color Emoji, Segoe UI Emoji, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji || '🎬', 320, 157);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.fillText(displayName || 'Creator', 320, 250);
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText('Lumina Connect P2P Audio/Avatar', 320, 280);
  };

  draw();
  const timer = window.setInterval(draw, 100);
  const stream = canvas.captureStream(10);
  attachSilentAudioTrack(stream);
  const [vt] = stream.getVideoTracks();
  if (vt) {
    const origStop = vt.stop.bind(vt);
    vt.stop = () => {
      window.clearInterval(timer);
      origStop();
    };
  }
  return stream;
}

export async function acquireScreenStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error(
      'Trình duyệt hoặc ngữ cảnh hiện tại chưa hỗ trợ Chia sẻ màn hình (cần Chrome/Edge desktop qua HTTPS).',
    );
  }
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 24 }, width: { max: 1920 }, height: { max: 1080 } },
      audio: true,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name !== 'NotAllowedError' && err.name !== 'AbortError') {
      try {
        return await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: 24 }, width: { max: 1920 }, height: { max: 1080 } },
          audio: false,
        });
      } catch (retryErr) {
        throw new Error(formatMediaError(retryErr, 'Chia sẻ màn hình'));
      }
    }
    throw new Error(formatMediaError(err, 'Chia sẻ màn hình'));
  }
}

export async function acquireScreenWithMic(audioDeviceId?: string): Promise<MediaStream> {
  const screenStream = await acquireScreenStream();
  const tracks: MediaStreamTrack[] = [...screenStream.getVideoTracks()];
  try {
    const micStream = await acquireUserMedia({
      video: false,
      audio: true,
      audioDeviceId,
    });
    tracks.push(...micStream.getAudioTracks());
  } catch {
    tracks.push(...screenStream.getAudioTracks());
  }
  const merged = new MediaStream(tracks);
  if (merged.getAudioTracks().length === 0) {
    attachSilentAudioTrack(merged);
  }
  return merged;
}

export function createPipLiveStream(
  screenStream: MediaStream,
  camStream: MediaStream,
  hostName: string,
): { stream: MediaStream; cleanup: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  const screenVid = document.createElement('video');
  screenVid.srcObject = screenStream;
  screenVid.muted = true;
  screenVid.playsInline = true;
  screenVid.dataset.webrtcMedia = 'true';
  screenVid.play().catch(() => {});

  const camVid = document.createElement('video');
  camVid.srcObject = camStream;
  camVid.muted = true;
  camVid.playsInline = true;
  camVid.dataset.webrtcMedia = 'true';
  camVid.play().catch(() => {});

  const draw = () => {
    if (!ctx) return;
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (screenVid.readyState >= 2 && screenVid.videoWidth > 0) {
      const sRatio = screenVid.videoWidth / screenVid.videoHeight;
      let dw = canvas.width;
      let dh = Math.round(dw / sRatio);
      if (dh > canvas.height) {
        dh = canvas.height;
        dw = Math.round(dh * sRatio);
      }
      const dx = Math.round((canvas.width - dw) / 2);
      const dy = Math.round((canvas.height - dh) / 2);
      ctx.drawImage(screenVid, dx, dy, dw, dh);
    }

    if (camVid.readyState >= 2 && camVid.videoWidth > 0) {
      const pipW = 264;
      const pipH = 148;
      const px = canvas.width - pipW - 26;
      const py = canvas.height - pipH - 26;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pipW, pipH, 18);
      ctx.clip();
      ctx.translate(px + pipW, py);
      ctx.scale(-1, 1);
      ctx.drawImage(camVid, 0, 0, pipW, pipH);
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(px, py, pipW, pipH, 18);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(22, 20, 210, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(40, 37, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 13px Inter, system-ui, sans-serif';
    ctx.fillText(`${hostName.slice(0, 18)} • Màn hình + Cam`, 52, 42);
  };

  draw();
  const timer = window.setInterval(draw, 42);
  const outStream = canvas.captureStream(24);
  const audioTracks =
    camStream.getAudioTracks().length > 0
      ? camStream.getAudioTracks()
      : screenStream.getAudioTracks();
  for (const at of audioTracks) {
    outStream.addTrack(at);
  }

  return {
    stream: outStream,
    cleanup: () => {
      window.clearInterval(timer);
      screenVid.srcObject = null;
      camVid.srcObject = null;
      stopMediaStream(outStream);
      stopMediaStream(screenStream);
      stopMediaStream(camStream);
    },
  };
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

export interface NoiseLockHandle {
  stream: MediaStream;
  rawStream: MediaStream;
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  cleanup: () => void;
}

/**
 * Web Audio DSP Noise Lock Pipeline for WebRTC Mic Audio:
 * - Highpass filter (95Hz) strips AC hum, fan rumble & desk thuds
 * - Lowpass filter (7800Hz) softens mic hiss & harsh ambient treble
 * - DynamicsCompressor evens out voice projection (-24dB threshold)
 * - Real-time RMS Noise Gate mutes background room noise when silent (with 180ms hold)
 * - Clean/Bypass crossfade gains allow toggling Noise Lock instantly without WebRTC renegotiation
 */
export function createNoiseLockedStream(
  rawStream: MediaStream,
  initialEnabled = true,
): NoiseLockHandle {
  let enabled = initialEnabled;
  const audioTracks = rawStream.getAudioTracks();
  const isSyntheticSilentTrack =
    audioTracks.length === 0 ||
    typeof AudioContext === 'undefined' ||
    audioTracks.every((t) => /media stream audio destination/i.test(t.label || ''));

  if (isSyntheticSilentTrack) {
    return {
      stream: rawStream,
      rawStream,
      setEnabled: (next: boolean) => {
        enabled = next;
      },
      isEnabled: () => enabled,
      cleanup: () => {},
    };
  }

  let ctx: AudioContext | null = null;
  let gateTimer: number | null = null;
  try {
    ctx = new AudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const micOnlyStream = new MediaStream(audioTracks);
    const source = ctx.createMediaStreamSource(micOnlyStream);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 95;
    highpass.Q.value = 0.85;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7800;
    lowpass.Q.value = 0.7;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const cleanMixGain = ctx.createGain();
    cleanMixGain.gain.value = enabled ? 1 : 0;

    const bypassMixGain = ctx.createGain();
    bypassMixGain.gain.value = enabled ? 0 : 1;

    const dest = ctx.createMediaStreamDestination();

    source.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(gateGain);
    gateGain.connect(cleanMixGain);
    cleanMixGain.connect(dest);

    source.connect(bypassMixGain);
    bypassMixGain.connect(dest);

    const buf = new Uint8Array(analyser.fftSize);
    let lastOpenAt = Date.now();
    gateTimer = window.setInterval(() => {
      if (!ctx || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      analyser.getByteTimeDomainData(buf);
      let sumSq = 0;
      for (let i = 0; i < buf.length; i += 1) {
        const norm = (buf[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / buf.length);
      const now = Date.now();
      if (rms >= 0.014) {
        lastOpenAt = now;
        gateGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.015);
      } else if (now - lastOpenAt > 180) {
        gateGain.gain.setTargetAtTime(0.015, ctx.currentTime, 0.08);
      }
    }, 33);

    const outStream = new MediaStream([
      ...rawStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    return {
      stream: outStream,
      rawStream,
      setEnabled: (next: boolean) => {
        enabled = next;
        if (!ctx || ctx.state === 'closed') return;
        const t = ctx.currentTime;
        cleanMixGain.gain.setTargetAtTime(next ? 1 : 0, t, 0.018);
        bypassMixGain.gain.setTargetAtTime(next ? 0 : 1, t, 0.018);
      },
      isEnabled: () => enabled,
      cleanup: () => {
        if (gateTimer !== null) {
          window.clearInterval(gateTimer);
          gateTimer = null;
        }
        try {
          source.disconnect();
          highpass.disconnect();
          lowpass.disconnect();
          compressor.disconnect();
          analyser.disconnect();
          gateGain.disconnect();
          cleanMixGain.disconnect();
          bypassMixGain.disconnect();
          dest.disconnect();
        } catch {
          // ignore
        }
        stopMediaStream(dest.stream);
        if (ctx && ctx.state !== 'closed') {
          ctx.close().catch(() => {});
        }
        ctx = null;
      },
    };
  } catch {
    if (gateTimer !== null) window.clearInterval(gateTimer);
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {});
    }
    return {
      stream: rawStream,
      rawStream,
      setEnabled: (next: boolean) => {
        enabled = next;
      },
      isEnabled: () => enabled,
      cleanup: () => {},
    };
  }
}

export function createDemoLiveStream(
  title: string,
  hostName: string,
): { stream: MediaStream; cleanup: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  const start = Date.now();

  const draw = () => {
    if (!ctx) return;
    const t = (Date.now() - start) / 1000;
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, '#090D16');
    g.addColorStop(0.55, '#1D2B64');
    g.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = 480 + Math.cos(t * 0.9) * 180;
    const cy = 260 + Math.sin(t * 1.1) * 70;
    const radial = ctx.createRadialGradient(cx, cy, 12, cx, cy, 220);
    radial.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
    radial.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 28; i++) {
      const h = 16 + Math.abs(Math.sin(t * 4.2 + i * 0.55)) * 58;
      const x = 180 + i * 22;
      ctx.beginPath();
      ctx.roundRect(x, 420 - h, 11, h, 5);
      ctx.fill();
    }

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(36, 32, 108, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px Inter, system-ui, sans-serif';
    ctx.fillText('● LIVE DEMO', 49, 54);

    const sec = Math.floor(t);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 15px monospace';
    ctx.fillText(`${mm}:${ss}`, 160, 54);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px Inter, system-ui, sans-serif';
    ctx.fillText(title.slice(0, 38) || 'Lumina Studio Live', 36, 170);
    ctx.fillStyle = '#93C5FD';
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillText(`Host: ${hostName} • Lumina Connect P2P`, 36, 210);
  };

  draw();
  const timer = window.setInterval(draw, 42);
  const stream = canvas.captureStream(24);
  attachSilentAudioTrack(stream);

  return {
    stream,
    cleanup: () => {
      window.clearInterval(timer);
      stopMediaStream(stream);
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
