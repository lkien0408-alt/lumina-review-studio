import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * 1) ThreeHeroStage: 3D Cinema Production Camera Rig & Orbiting Filmstrip Arc
 * Features a stylized cinema camera body, stepped lens barrel, rotating twin film reels,
 * pulsing crimson REC tally LED, and curved frame strip behind the hero opening.
 */
export function ThreeHeroStage({
  scrollRatio = 0,
  scrollRatioRef,
}: {
  scrollRatio?: number;
  scrollRatioRef?: { current: number };
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ratioRef = useRef(scrollRatio);
  ratioRef.current = scrollRatio;
  const externalRatioRef = useRef(scrollRatioRef);
  externalRatioRef.current = scrollRatioRef;
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: window.innerWidth >= 768,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setFallback(true);
      return;
    }

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    const dprCap = window.innerWidth < 768 ? 1 : 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0.85, 0.25, 7.6);

    const ambient = new THREE.AmbientLight(0xffffff, 1.25);
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 3.0);
    keyLight.position.set(5, 5, 5);
    const warmRim = new THREE.DirectionalLight(0xf59e0b, 1.9);
    warmRim.position.set(-4.5, 2.5, 3);
    const coolRim = new THREE.DirectionalLight(0x818cf8, 2.0);
    coolRim.position.set(-2, -4, 4);
    scene.add(ambient, keyLight, warmRim, coolRim);

    const rig = new THREE.Group();
    rig.position.set(1.55, 0.05, 0);
    scene.add(rig);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Outer subtle cinema iris guide rings
    const apertureSpecs = [
      { r: 2.65, tube: 0.018, color: 0x38bdf8, rx: 0.52, ry: 0.24, op: 0.55 },
      { r: 3.15, tube: 0.012, color: 0x818cf8, rx: -0.42, ry: 0.65, op: 0.35 },
    ];
    const ringMeshes: THREE.Mesh[] = [];
    for (const spec of apertureSpecs) {
      const geo = track(new THREE.TorusGeometry(spec.r, spec.tube, 14, 90));
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: spec.op,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(spec.rx, spec.ry, 0);
      rig.add(mesh);
      ringMeshes.push(mesh);
    }

    // ---- Stylized 3D Cinema Camera Rig ----
    const cameraGroup = new THREE.Group();
    cameraGroup.rotation.set(0.14, -0.48, 0);
    rig.add(cameraGroup);

    const bodyDarkMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.65,
        roughness: 0.28,
      }),
    );
    const metalAccentMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        metalness: 0.82,
        roughness: 0.2,
      }),
    );
    const lensGlassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
        metalness: 0.2,
        roughness: 0.08,
      }),
    );
    const recMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 0.9,
      }),
    );

    // Main camera chassis
    const bodyGeo = track(new THREE.BoxGeometry(1.52, 0.92, 0.92));
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyDarkMat);
    cameraGroup.add(bodyMesh);

    // Top carry handle
    const handleBarGeo = track(new THREE.BoxGeometry(1.05, 0.14, 0.22));
    const handleBar = new THREE.Mesh(handleBarGeo, metalAccentMat);
    handleBar.position.set(-0.08, 0.68, 0);
    const pillarGeo = track(new THREE.BoxGeometry(0.14, 0.22, 0.22));
    const pillarFront = new THREE.Mesh(pillarGeo, bodyDarkMat);
    pillarFront.position.set(0.35, 0.54, 0);
    const pillarBack = new THREE.Mesh(pillarGeo, bodyDarkMat);
    pillarBack.position.set(-0.5, 0.54, 0);
    cameraGroup.add(handleBar, pillarFront, pillarBack);

    // Stepped cinema lens barrel pointing along +X
    const barrelOuterGeo = track(new THREE.CylinderGeometry(0.42, 0.44, 0.58, 28));
    barrelOuterGeo.rotateZ(-Math.PI / 2);
    const barrelOuter = new THREE.Mesh(barrelOuterGeo, bodyDarkMat);
    barrelOuter.position.set(0.95, 0, 0);

    const focusRingGeo = track(new THREE.TorusGeometry(0.43, 0.038, 12, 32));
    focusRingGeo.rotateY(Math.PI / 2);
    const focusRing = new THREE.Mesh(focusRingGeo, metalAccentMat);
    focusRing.position.set(1.02, 0, 0);

    const hoodGeo = track(new THREE.CylinderGeometry(0.49, 0.43, 0.24, 28, 1, true));
    hoodGeo.rotateZ(-Math.PI / 2);
    const hoodMesh = new THREE.Mesh(
      hoodGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.7,
          roughness: 0.3,
          side: THREE.DoubleSide,
        }),
      ),
    );
    hoodMesh.position.set(1.28, 0, 0);

    const glassGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 28));
    glassGeo.rotateZ(-Math.PI / 2);
    const glassMesh = new THREE.Mesh(glassGeo, lensGlassMat);
    glassMesh.position.set(1.22, 0, 0);

    // Side flip-out monitor displaying glowing cyan storyboard screen
    const armGeo = track(new THREE.BoxGeometry(0.1, 0.1, 0.22));
    const monArm = new THREE.Mesh(armGeo, metalAccentMat);
    monArm.position.set(-0.2, 0, 0.54);
    const monFrameGeo = track(new THREE.BoxGeometry(0.76, 0.48, 0.06));
    const monFrame = new THREE.Mesh(monFrameGeo, bodyDarkMat);
    monFrame.position.set(-0.2, 0.02, 0.68);
    monFrame.rotation.y = 0.26;
    const monScreenGeo = track(new THREE.PlaneGeometry(0.66, 0.38));
    const monScreenMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const monScreen = new THREE.Mesh(monScreenGeo, monScreenMat);
    monScreen.position.set(0, 0, 0.035);
    monFrame.add(monScreen);

    // Top twin film magazine reels rotating smoothly
    const makeReel = (xPos: number) => {
      const reel = new THREE.Group();
      reel.position.set(xPos, 0.92, -0.05);
      const discGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.09, 24));
      discGeo.rotateX(Math.PI / 2);
      const disc = new THREE.Mesh(discGeo, metalAccentMat);
      const rimGeo = track(new THREE.TorusGeometry(0.35, 0.03, 10, 28));
      const rim = new THREE.Mesh(rimGeo, bodyDarkMat);
      const spokeGeo = track(new THREE.BoxGeometry(0.56, 0.055, 0.11));
      const spokeA = new THREE.Mesh(spokeGeo, bodyDarkMat);
      const spokeB = new THREE.Mesh(spokeGeo, bodyDarkMat);
      spokeB.rotation.z = Math.PI / 2;
      reel.add(disc, rim, spokeA, spokeB);
      return reel;
    };
    const reelFront = makeReel(0.28);
    const reelBack = makeReel(-0.52);

    // Pulsing Crimson REC LED on camera shoulder
    const recGeo = track(new THREE.SphereGeometry(0.085, 16, 16));
    const recLed = new THREE.Mesh(recGeo, recMat);
    recLed.position.set(0.55, 0.36, 0.38);

    cameraGroup.add(barrelOuter, focusRing, hoodMesh, glassMesh, monArm, monFrame, reelFront, reelBack, recLed);

    // ---- Orbiting Curved Filmstrip Arc ----
    const filmArc = new THREE.Group();
    const frameBaseGeo = track(new THREE.PlaneGeometry(0.46, 0.32));
    const frameEdgeGeo = track(new THREE.EdgesGeometry(frameBaseGeo));
    const frameMatA = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
      }),
    );
    const frameMatB = track(
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
      }),
    );
    const frameEdgeMat = track(
      new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 }),
    );
    const frameTiles: THREE.Mesh[] = [];
    const tileCount = 10;
    for (let i = 0; i < tileCount; i += 1) {
      const ang = (i / tileCount) * Math.PI * 2;
      const tile = new THREE.Mesh(frameBaseGeo, i % 2 === 0 ? frameMatA : frameMatB);
      tile.position.set(Math.cos(ang) * 2.15, Math.sin(ang * 2) * 0.32, Math.sin(ang) * 2.15);
      tile.lookAt(0, tile.position.y, 0);
      tile.add(new THREE.LineSegments(frameEdgeGeo, frameEdgeMat));
      filmArc.add(tile);
      frameTiles.push(tile);
    }
    rig.add(filmArc);

    // Starry atmospheric bokeh particles
    const starCount = 220;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPos[i * 3] = (Math.random() - 0.5) * 14;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 7.5;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = track(
      new THREE.PointsMaterial({
        color: 0x93c5fd,
        size: 0.048,
        transparent: true,
        opacity: 0.68,
      }),
    );
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    let pointerX = 0;
    let pointerY = 0;
    let isVisible = true;
    let rafId = 0;
    let disposed = false;
    let lastDraw = 0;

    const onPointer = (e: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      pointerX = (e.clientX / vw - 0.5) * 2;
      pointerY = (e.clientY / vh - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const clock = new THREE.Clock();
    const tick = (now = 0) => {
      rafId = 0;
      if (disposed || !isVisible || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDraw < 28) return;
      lastDraw = now;

      const t = clock.getElapsedTime();
      const s = externalRatioRef.current ? externalRatioRef.current.current : ratioRef.current;

      // Subtle floating camera rig + rotating twin film reels + pulsing REC LED
      cameraGroup.position.y = Math.sin(t * 1.1) * 0.09 - s * 0.22;
      cameraGroup.rotation.y = -0.48 + Math.sin(t * 0.55) * 0.16 + s * 1.1;
      cameraGroup.rotation.x = 0.14 + Math.cos(t * 0.45) * 0.06;
      reelFront.rotation.z = -t * 1.35;
      reelBack.rotation.z = -t * 1.35;

      const recPulse = 0.45 + 0.65 * Math.abs(Math.sin(t * 3.2));
      recMat.emissiveIntensity = recPulse;
      recLed.scale.setScalar(0.92 + recPulse * 0.16);

      filmArc.rotation.y = t * 0.24 + s * 0.85;
      frameTiles.forEach((tile, idx) => {
        tile.position.y = Math.sin(t * 1.1 + idx * 0.7) * 0.22;
      });

      ringMeshes.forEach((ring, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        ring.rotation.z = t * (0.18 + idx * 0.07) * dir + s * (0.9 + idx * 0.3);
      });

      stars.rotation.y = t * 0.02 + pointerX * 0.05;
      stars.rotation.x = pointerY * 0.03;

      rig.rotation.y += (pointerX * 0.22 - rig.rotation.y) * 0.05;
      rig.rotation.x += (pointerY * 0.12 - rig.rotation.x) * 0.05;
      camera.position.z = 7.6 - s * 0.85;

      renderer.render(scene, camera);
    };

    const ensureRunning = () => {
      if (!disposed && !rafId && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        ensureRunning();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) {
          ensureRunning();
        } else if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 },
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 260);
      const h = Math.max(container.clientHeight, 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    ensureRunning();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      io.disconnect();
      ro.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-950 via-[#10183B] to-[#1E1B4B] opacity-90" />
    );
  }

  return <div ref={hostRef} className="w-full h-full pointer-events-none" />;
}

/**
 * 2) ThreeWavePortalCanvas: 3D Studio Audio-Timeline Landscape & Scrubbing Playhead
 * Visualizes living waveform peaks with a glowing timeline playhead bar behind the Media Showcase.
 */
export function ThreeWavePortalCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: window.innerWidth >= 768,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setFallback(true);
      return;
    }

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);
    const dprCap = window.innerWidth < 768 ? 1 : 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 60);
    camera.position.set(0, 2.35, 6.8);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 1.0);
    const dirLight = new THREE.DirectionalLight(0x38bdf8, 2.2);
    dirLight.position.set(3, 6, 4);
    scene.add(ambient, dirLight);

    // Sculpted acoustic waveform mesh
    const cols = 26;
    const rows = 14;
    const waveGeo = new THREE.PlaneGeometry(14, 7.2, cols, rows);
    waveGeo.rotateX(-Math.PI * 0.42);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.position.y = -0.8;
    scene.add(waveMesh);

    // 32 Audio Spectrum EQ bars hovering along timeline axis
    const eqCount = 32;
    const eqGeo = new THREE.BoxGeometry(0.14, 0.75, 0.14);
    const eqMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.78,
    });
    const eqBars: THREE.Mesh[] = [];
    for (let i = 0; i < eqCount; i += 1) {
      const bar = new THREE.Mesh(eqGeo, eqMat);
      bar.position.set(-5.6 + (i / (eqCount - 1)) * 11.2, 0.15, 0.25);
      scene.add(bar);
      eqBars.push(bar);
    }

    // Glowing Timeline Playhead Needle gliding across audio landscape
    const playheadGroup = new THREE.Group();
    const beamGeo = new THREE.BoxGeometry(0.045, 2.6, 5.2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.55,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    const headCapGeo = new THREE.SphereGeometry(0.12, 12, 12);
    const headCapMat = new THREE.MeshBasicMaterial({ color: 0xfb7185 });
    const headCap = new THREE.Mesh(headCapGeo, headCapMat);
    headCap.position.set(0, 1.32, 2.55);
    playheadGroup.add(beamMesh, headCap);
    scene.add(playheadGroup);

    const posAttr = waveGeo.getAttribute('position') as THREE.BufferAttribute;
    const baseY = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i += 1) {
      baseY[i] = posAttr.getY(i);
    }

    let isVisible = true;
    let rafId = 0;
    let disposed = false;
    let lastDraw = 0;
    let pointerX = 0;

    const onPointer = (e: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      pointerX = (e.clientX / vw - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointer, { passive: true });

    const clock = new THREE.Clock();
    const tick = (now = 0) => {
      rafId = 0;
      if (disposed || !isVisible || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDraw < 28) return;
      lastDraw = now;

      const t = clock.getElapsedTime();
      for (let i = 0; i < posAttr.count; i += 1) {
        const vx = posAttr.getX(i);
        const vz = posAttr.getZ(i);
        const ripple =
          Math.sin(vx * 0.85 + t * 1.65) * 0.24 +
          Math.cos(vz * 1.15 - t * 1.3) * 0.2;
        posAttr.setY(i, baseY[i] + ripple);
      }
      posAttr.needsUpdate = true;

      const playheadX = Math.sin(t * 0.45) * 5.2;
      playheadGroup.position.x = playheadX;

      eqBars.forEach((bar, i) => {
        const dist = Math.abs(bar.position.x - playheadX);
        const focusBoost = dist < 1.2 ? 1.55 - dist * 0.4 : 0.7;
        bar.scale.y = (0.35 + Math.abs(Math.sin(t * 3.8 + i * 0.42)) * 1.45) * focusBoost;
      });

      camera.position.x += (pointerX * 0.55 - camera.position.x) * 0.04;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
    };

    const ensureRunning = () => {
      if (!disposed && !rafId && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        ensureRunning();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = Boolean(entries[0]?.isIntersecting);
        if (isVisible) {
          ensureRunning();
        } else if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 },
    );
    io.observe(container);

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    ensureRunning();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      io.disconnect();
      ro.disconnect();
      waveGeo.dispose();
      waveMat.dispose();
      eqGeo.dispose();
      eqMat.dispose();
      beamGeo.dispose();
      beamMat.dispose();
      headCapGeo.dispose();
      headCapMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div className="w-full h-full bg-gradient-to-tr from-[#0F172A] via-[#1E1B4B] to-[#0B1120] opacity-85" />
    );
  }

  return <div ref={hostRef} className="w-full h-full pointer-events-none" />;
}
