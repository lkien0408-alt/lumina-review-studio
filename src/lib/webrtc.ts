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
        ...(opts.videoDeviceId ? { deviceId: { exact: opts.videoDeviceId } } : {}),
      }
    : false;
  const audioConstraint: boolean | MediaTrackConstraints = opts.audio
    ? {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(opts.audioDeviceId ? { deviceId: { exact: opts.audioDeviceId } } : {}),
      }
    : false;

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraint,
      audio: audioConstraint,
    });
  } catch (err) {
    throw new Error(formatMediaError(err, opts.video ? 'Camera & Micro' : 'Micro'));
  }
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
    // Some browsers reject audio:true on screen capture — retry video-only cleanly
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
  return new MediaStream(tracks);
}

/**
 * Composites Screen Share + Corner Webcam PiP at 24fps on an HTMLCanvasElement
 * so viewers see both your Studio workspace/browser AND your camera simultaneously.
 */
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
  screenVid.play().catch(() => {});

  const camVid = document.createElement('video');
  camVid.srcObject = camStream;
  camVid.muted = true;
  camVid.playsInline = true;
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

    // Draw webcam PiP bubble bottom-right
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

    // Top-left Studio PiP Badge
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
