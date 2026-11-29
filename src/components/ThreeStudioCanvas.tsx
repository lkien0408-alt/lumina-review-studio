import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ThreeStudioCanvasProps {
  progress?: number; // 0..1 across scrollytelling steps
  progressRef?: { current: number };
  activeStep: number; // 0..4
  darkMode?: boolean;
}

const STEP_PALETTES: Array<{ primary: number; secondary: number }> = [
  { primary: 0x06b6d4, secondary: 0x2563eb }, // Step 01: Global Radar
  { primary: 0x7c3aed, secondary: 0xec4899 }, // Step 02: AI Lumina Script
  { primary: 0x10b981, secondary: 0x38bdf8 }, // Step 03: Voice Studio EQ
  { primary: 0x0071e3, secondary: 0x6366f1 }, // Step 04: Cloud Render Frames
  { primary: 0xef4444, secondary: 0xf59e0b }, // Step 05: Live Connect Broadcast
];

/**
 * Sticky 5-Step Scrollytelling WebGL Stage:
 * Morphs between 5 Lumina-themed 3D assemblies (Globe Radar -> Neural Crystal ->
 * 32-Bar Studio EQ -> Multi-Aspect Timeline -> Live Broadcast Signal Rings).
 */
export function ThreeStudioCanvas({
  progress = 0,
  progressRef,
  activeStep,
  darkMode = false,
}: ThreeStudioCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const targetProgressRef = useRef(progress);
  const externalProgressRef = useRef(progressRef);
  const activeStepRef = useRef(activeStep);
  const darkRef = useRef(darkMode);
  const [webglFallback, setWebglFallback] = useState(false);

  targetProgressRef.current = progress;
  externalProgressRef.current = progressRef;
  activeStepRef.current = activeStep;
  darkRef.current = darkMode;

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
      setWebglFallback(true);
      return;
    }

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);
    const dprCap = window.innerWidth < 768 ? 1 : 1.25;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 6.3);

    const ambientLight = new THREE.AmbientLight(0xffffff, darkMode ? 0.95 : 1.2);
    const keyLight = new THREE.DirectionalLight(0x06b6d4, 2.8);
    keyLight.position.set(4, 5, 5);
    const rimLight = new THREE.DirectionalLight(0xec4899, 2.2);
    rimLight.position.set(-5, -3, 3);
    scene.add(ambientLight, keyLight, rimLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const disposables: Array<{ dispose: () => void }> = [];

    // Shared ambient outer orbital ring
    const outerRingGeo = new THREE.TorusGeometry(2.75, 0.012, 16, 100);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.32,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.set(1.15, 0.35, 0);
    stageGroup.add(outerRing);
    disposables.push(outerRingGeo, outerRingMat);

    // ---- Step 0 Assembly: Holographic Global Radar Sphere ----
    const radarGroup = new THREE.Group();
    const globeGeo = new THREE.SphereGeometry(1.18, 18, 14);
    const globeMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    const scanRingGeo = new THREE.TorusGeometry(1.65, 0.025, 16, 80);
    const scanRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
    });
    const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
    scanRing.rotation.x = Math.PI * 0.44;
    const beaconGeo = new THREE.SphereGeometry(0.11, 12, 12);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.7,
    });
    const beacons: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i += 1) {
      const b = new THREE.Mesh(beaconGeo, beaconMat);
      const ang = (i / 5) * Math.PI * 2;
      b.position.set(Math.cos(ang) * 1.65, Math.sin(ang * 2) * 0.45, Math.sin(ang) * 1.65);
      beacons.push(b);
      radarGroup.add(b);
    }
    radarGroup.add(globeMesh, scanRing);
    stageGroup.add(radarGroup);
    disposables.push(globeGeo, globeMat, scanRingGeo, scanRingMat, beaconGeo, beaconMat);

    // ---- Step 1 Assembly: AI Lumina Neural Prism Crystal ----
    const crystalGroup = new THREE.Group();
    const coreGeo = new THREE.IcosahedronGeometry(1.06, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.48,
      metalness: 0.48,
      roughness: 0.16,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const cageGeo = new THREE.IcosahedronGeometry(1.48, 1);
    const cageMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      wireframe: true,
      transparent: true,
      opacity: 0.36,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    crystalGroup.add(coreMesh, cageMesh);
    stageGroup.add(crystalGroup);
    disposables.push(coreGeo, coreMat, cageGeo, cageMat);

    // ---- Step 2 Assembly: 32-Bar Studio Voice Equalizer Ring ----
    const eqGroup = new THREE.Group();
    const eqBarGeo = new THREE.BoxGeometry(0.085, 0.7, 0.085);
    const eqBarMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.52,
      roughness: 0.25,
    });
    const eqBars: THREE.Mesh[] = [];
    const barCount = 32;
    for (let i = 0; i < barCount; i += 1) {
      const bar = new THREE.Mesh(eqBarGeo, eqBarMat);
      const ang = (i / barCount) * Math.PI * 2;
      bar.position.set(Math.cos(ang) * 1.48, 0, Math.sin(ang) * 1.48);
      bar.rotation.y = -ang;
      eqBars.push(bar);
      eqGroup.add(bar);
    }
    const eqInnerGeo = new THREE.TorusGeometry(1.0, 0.025, 16, 64);
    const eqInnerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
    });
    const eqInner = new THREE.Mesh(eqInnerGeo, eqInnerMat);
    eqInner.rotation.x = Math.PI / 2;
    eqGroup.add(eqInner);
    stageGroup.add(eqGroup);
    disposables.push(eqBarGeo, eqBarMat, eqInnerGeo, eqInnerMat);

    // ---- Step 3 Assembly: Dual 9:16 & 16:9 Cinema Frames + Timeline Tracks ----
    const renderGroup = new THREE.Group();
    const vGeo = new THREE.PlaneGeometry(0.95, 1.65);
    const wGeo = new THREE.PlaneGeometry(1.68, 0.96);
    const fMatA = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });
    const fMatB = new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });
    const frameVert = new THREE.Mesh(vGeo, fMatA);
    frameVert.position.set(-0.95, 0.12, 0.35);
    const frameWide = new THREE.Mesh(wGeo, fMatB);
    frameWide.position.set(0.9, -0.08, -0.1);
    const trackGeo = new THREE.BoxGeometry(3.2, 0.05, 0.05);
    const trackMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.7 });
    const trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.position.set(0, -1.25, 0);
    renderGroup.add(frameVert, frameWide, trackMesh);
    stageGroup.add(renderGroup);
    disposables.push(vGeo, wGeo, fMatA, fMatB, trackGeo, trackMat);

    // ---- Step 4 Assembly: Live Broadcast Signal Waves & Creator Network ----
    const liveGroup = new THREE.Group();
    const liveCoreGeo = new THREE.SphereGeometry(0.45, 24, 24);
    const liveCoreMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65,
    });
    const liveCore = new THREE.Mesh(liveCoreGeo, liveCoreMat);
    liveGroup.add(liveCore);
    const waveRings: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i += 1) {
      const wg = new THREE.TorusGeometry(0.9 + i * 0.42, 0.02, 16, 80);
      const wm = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xef4444 : 0xf59e0b,
        transparent: true,
        opacity: 0.62 - i * 0.1,
      });
      const ring = new THREE.Mesh(wg, wm);
      ring.rotation.x = 0.45 + i * 0.18;
      ring.rotation.y = i * 0.3;
      waveRings.push(ring);
      liveGroup.add(ring);
      disposables.push(wg, wm);
    }
    stageGroup.add(liveGroup);
    disposables.push(liveCoreGeo, liveCoreMat);

    const stepGroups = [radarGroup, crystalGroup, eqGroup, renderGroup, liveGroup];
    const stepScales = [1, 0.001, 0.001, 0.001, 0.001];
    stepGroups.forEach((g, idx) => {
      g.scale.setScalar(stepScales[idx]);
      g.visible = idx === 0;
    });

    // Subtle floating starfield bokeh particles
    const particleCount = 210;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const r = 2.6 + Math.random() * 4.4;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      positions[i * 3 + 2] = r * Math.cos(phi) * 0.8;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.044,
      transparent: true,
      opacity: 0.72,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    disposables.push(particleGeo, particleMat);

    let pointerX = 0;
    let pointerY = 0;
    let isVisible = true;
    let disposed = false;
    let lastDraw = 0;
    let smoothProgress = externalProgressRef.current
      ? externalProgressRef.current.current
      : targetProgressRef.current;
    const targetPrimary = new THREE.Color(STEP_PALETTES[0].primary);
    const targetSecondary = new THREE.Color(STEP_PALETTES[0].secondary);

    const onPointerMove = (e: PointerEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      pointerX = (e.clientX / vw - 0.5) * 2;
      pointerY = (e.clientY / vh - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = (now = 0) => {
      rafId = 0;
      if (disposed || !isVisible || document.hidden) return;
      rafId = window.requestAnimationFrame(animate);
      if (now - lastDraw < 28) return;
      lastDraw = now;

      const t = clock.getElapsedTime();
      const targetP = externalProgressRef.current
        ? externalProgressRef.current.current
        : targetProgressRef.current;
      smoothProgress += (targetP - smoothProgress) * 0.07;
      const curStep = Math.max(0, Math.min(4, activeStepRef.current));

      const pal = STEP_PALETTES[curStep];
      targetPrimary.setHex(pal.primary);
      targetSecondary.setHex(pal.secondary);

      keyLight.color.lerp(targetPrimary, 0.06);
      rimLight.color.lerp(targetSecondary, 0.06);
      outerRingMat.color.lerp(targetPrimary, 0.05);
      particleMat.color.lerp(targetPrimary, 0.05);
      ambientLight.intensity = darkRef.current ? 0.95 : 1.2;

      outerRing.rotation.z = t * 0.25 + smoothProgress * 2.2;

      // Smooth morph transition between step 0..4 assemblies
      for (let i = 0; i < stepGroups.length; i += 1) {
        const targetS = i === curStep ? 1 : 0.001;
        stepScales[i] += (targetS - stepScales[i]) * 0.12;
        stepGroups[i].visible = stepScales[i] > 0.03;
        stepGroups[i].scale.setScalar(stepScales[i]);
      }

      // Animate Step 0 (Globe Radar)
      if (radarGroup.visible) {
        globeMesh.rotation.y = t * 0.45;
        scanRing.rotation.z = t * 0.8;
        radarGroup.rotation.y = smoothProgress * 1.4;
      }

      // Animate Step 1 (AI Prism Crystal)
      if (crystalGroup.visible) {
        coreMesh.rotation.y = t * 0.55;
        coreMesh.rotation.x = Math.sin(t * 0.6) * 0.25;
        cageMesh.rotation.y = -t * 0.35;
        cageMesh.rotation.z = t * 0.2;
      }

      // Animate Step 2 (32-Bar Voice Equalizer Ring)
      if (eqGroup.visible) {
        eqGroup.rotation.y = t * 0.35;
        eqGroup.rotation.x = 0.42 + Math.sin(t * 0.5) * 0.12;
        eqBars.forEach((bar, i) => {
          const amp = 0.45 + Math.abs(Math.sin(t * 4.2 + i * 0.45)) * 1.55;
          bar.scale.y = amp;
        });
      }

      // Animate Step 3 (9:16 & 16:9 Cinema Frames)
      if (renderGroup.visible) {
        frameVert.position.y = 0.12 + Math.sin(t * 1.4) * 0.14;
        frameVert.rotation.y = 0.28 + Math.sin(t * 0.7) * 0.14;
        frameWide.position.y = -0.08 + Math.cos(t * 1.2) * 0.14;
        frameWide.rotation.y = -0.25 - Math.cos(t * 0.6) * 0.14;
      }

      // Animate Step 4 (Live Broadcast Signal Waves)
      if (liveGroup.visible) {
        liveCore.scale.setScalar(1 + Math.sin(t * 3.4) * 0.1);
        waveRings.forEach((ring, i) => {
          const pulse = 1 + Math.sin(t * 2.4 - i * 0.7) * 0.08;
          ring.scale.setScalar(pulse);
          ring.rotation.z = t * (0.35 + i * 0.12) * (i % 2 === 0 ? 1 : -1);
        });
      }

      particles.rotation.y = t * 0.04 + smoothProgress * 0.45;
      particles.rotation.x = pointerY * 0.06;

      stageGroup.rotation.y += (pointerX * 0.28 - stageGroup.rotation.y) * 0.05;
      stageGroup.rotation.x += (pointerY * 0.16 - stageGroup.rotation.x) * 0.05;
      camera.position.z = 6.3 - Math.sin(smoothProgress * Math.PI) * 0.55;

      renderer.render(scene, camera);
    };

    const ensureRunning = () => {
      if (!disposed && !rafId && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(animate);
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
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    ensureRunning();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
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

  if (webglFallback) {
    const pal = STEP_PALETTES[activeStep] || STEP_PALETTES[0];
    return (
      <div
        className="w-full h-full flex items-center justify-center rounded-3xl relative overflow-hidden"
        style={{
          background: `radial-gradient(circle at 50% 45%, #${pal.primary.toString(16).padStart(6, '0')}44, #090d16 74%)`,
        }}
      >
        <div
          className="w-40 h-40 rounded-full animate-pulse blur-xl opacity-70"
          style={{ backgroundColor: `#${pal.secondary.toString(16).padStart(6, '0')}` }}
        />
      </div>
    );
  }

  return <div ref={hostRef} className="w-full h-full cursor-grab active:cursor-grabbing" />;
}
