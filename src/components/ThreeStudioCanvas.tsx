import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface ThreeStudioCanvasProps {
  progress?: number; // 0..1 across scrollytelling steps
  progressRef?: { current: number };
  activeStep: number; // 0..4
  darkMode?: boolean;
}

const STEP_PALETTES: Array<{ primary: number; secondary: number }> = [
  { primary: 0x06b6d4, secondary: 0x2563eb }, // Step 01: Satellite Radar & Play Cards
  { primary: 0x7c3aed, secondary: 0xec4899 }, // Step 02: Director Clapperboard & Storyboards
  { primary: 0x10b981, secondary: 0x38bdf8 }, // Step 03: Studio Condenser Mic & EQ
  { primary: 0x0071e3, secondary: 0x6366f1 }, // Step 04: Multi-Track Editing Console
  { primary: 0xef4444, secondary: 0xf59e0b }, // Step 05: Live Ring Light & Signal Waves
];

/**
 * Sticky 5-Step Scrollytelling WebGL Stage:
 * Morphs smoothly between 5 tactile Creator Studio 3D sculptures:
 * Satellite Dish -> Director Clapperboard -> Studio Condenser Mic -> Multi-Track Console -> Livestream Ring Light.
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
    camera.position.set(0, 0.18, 6.4);

    const ambientLight = new THREE.AmbientLight(0xffffff, darkMode ? 1.05 : 1.25);
    const keyLight = new THREE.DirectionalLight(0x06b6d4, 2.8);
    keyLight.position.set(4, 5, 5);
    const rimLight = new THREE.DirectionalLight(0xec4899, 2.2);
    rimLight.position.set(-5, -3, 3);
    scene.add(ambientLight, keyLight, rimLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Shared ambient outer studio orbital halo
    const outerRingGeo = track(new THREE.TorusGeometry(2.75, 0.012, 14, 96));
    const outerRingMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.3,
      }),
    );
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.set(1.15, 0.35, 0);
    stageGroup.add(outerRing);

    // ---- Step 0: Parabolic Trend Satellite Dish + Orbiting Play Cards ----
    const radarGroup = new THREE.Group();
    const dishPoints: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i += 1) {
      const r = (i / 10) * 1.15;
      dishPoints.push(new THREE.Vector2(r, 0.36 * r * r));
    }
    const dishGeo = track(new THREE.LatheGeometry(dishPoints, 28));
    const dishMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0369a1,
        emissiveIntensity: 0.36,
        metalness: 0.6,
        roughness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    const dishPivot = new THREE.Group();
    dishPivot.rotation.set(0.45, 0, -0.25);
    const dishBowl = new THREE.Mesh(dishGeo, dishMat);
    const dishRim = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.15, 0.032, 10, 48)),
      track(new THREE.MeshBasicMaterial({ color: 0x7dd3fc })),
    );
    dishRim.rotation.x = Math.PI / 2;
    dishRim.position.y = 0.48;

    const mastGeo = track(new THREE.CylinderGeometry(0.03, 0.04, 0.85, 12));
    const mastMat = track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.2 }));
    const mast = new THREE.Mesh(mastGeo, mastMat);
    mast.position.y = 0.48;

    const beaconTip = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.11, 16, 16)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.9,
        }),
      ),
    );
    beaconTip.position.y = 0.92;
    dishPivot.add(dishBowl, dishRim, mast, beaconTip);
    radarGroup.add(dishPivot);

    // 4 Orbiting Video Cards with triangular Play symbols
    const cardOrbit = new THREE.Group();
    const cardGeo = track(new THREE.PlaneGeometry(0.76, 0.5));
    const cardMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    const playShape = new THREE.Shape();
    playShape.moveTo(-0.08, -0.1);
    playShape.lineTo(0.12, 0);
    playShape.lineTo(-0.08, 0.1);
    playShape.closePath();
    const playGeo = track(new THREE.ShapeGeometry(playShape));
    const playMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
    const cardEdgeGeo = track(new THREE.EdgesGeometry(cardGeo));
    const cardEdgeMat = track(new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.7 }));

    for (let i = 0; i < 4; i += 1) {
      const ang = (i / 4) * Math.PI * 2;
      const card = new THREE.Mesh(cardGeo, cardMat);
      card.position.set(Math.cos(ang) * 1.92, Math.sin(ang * 2) * 0.42, Math.sin(ang) * 1.92);
      card.lookAt(0, card.position.y, 0);
      card.add(new THREE.LineSegments(cardEdgeGeo, cardEdgeMat));
      const tri = new THREE.Mesh(playGeo, playMat);
      tri.position.z = 0.02;
      card.add(tri);
      cardOrbit.add(card);
    }
    radarGroup.add(cardOrbit);
    stageGroup.add(radarGroup);

    // ---- Step 1: Director's Clapperboard + Floating Storyboard Script Pages ----
    const clapperGroup = new THREE.Group();
    const slateMat = track(
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.35, roughness: 0.35 }),
    );
    const stripeLightMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xe0e7ff,
        emissive: 0xa78bfa,
        emissiveIntensity: 0.35,
      }),
    );
    const accentPinkMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xec4899,
        emissive: 0xdb2777,
        emissiveIntensity: 0.45,
      }),
    );

    const slateGroup = new THREE.Group();
    const boardBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 1.42, 0.14)), slateMat);
    boardBody.position.y = -0.18;
    slateGroup.add(boardBody);

    // Decorative glowing storyboard grid bars across slate surface
    const slateLineGeo = track(new THREE.BoxGeometry(1.65, 0.09, 0.04));
    for (let r = 0; r < 3; r += 1) {
      const line = new THREE.Mesh(slateLineGeo, r === 0 ? accentPinkMat : stripeLightMat);
      line.position.set(0, 0.18 - r * 0.34, 0.08);
      slateGroup.add(line);
    }

    // Top lower fixed clapper strip with stripes
    const stripGeo = track(new THREE.BoxGeometry(2.15, 0.24, 0.15));
    const fixedStrip = new THREE.Mesh(stripGeo, slateMat);
    fixedStrip.position.set(0, 0.62, 0);
    slateGroup.add(fixedStrip);

    // Hinged upper clapper arm (rotates cleanly from left hinge at x = -1.07)
    const clapperPivot = new THREE.Group();
    clapperPivot.position.set(-1.07, 0.74, 0);
    const upperBar = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.24, 0.15)), slateMat);
    upperBar.position.set(1.07, 0.12, 0);
    clapperPivot.add(upperBar);

    const chevGeo = track(new THREE.BoxGeometry(0.18, 0.22, 0.17));
    for (let s = 0; s < 5; s += 1) {
      const chev = new THREE.Mesh(chevGeo, s % 2 === 0 ? stripeLightMat : accentPinkMat);
      chev.position.set(0.25 + s * 0.42, 0.12, 0);
      chev.rotation.z = -0.35;
      clapperPivot.add(chev);
    }
    slateGroup.add(clapperPivot);

    // Hinge screw pin
    const hingePin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 16)), stripeLightMat);
    hingePin.rotation.x = Math.PI / 2;
    hingePin.position.set(-1.02, 0.74, 0);
    slateGroup.add(hingePin);
    clapperGroup.add(slateGroup);

    // Floating holographic script storyboard pages around clapperboard
    const scriptCards: THREE.Mesh[] = [];
    const scriptGeo = track(new THREE.PlaneGeometry(0.68, 0.92));
    const scriptMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x8b5cf6,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      }),
    );
    const scriptPos: Array<[number, number, number]> = [
      [-1.72, 0.25, -0.45],
      [1.72, 0.35, -0.35],
      [1.45, -0.85, 0.55],
    ];
    scriptPos.forEach((p) => {
      const page = new THREE.Mesh(scriptGeo, scriptMat);
      page.position.set(p[0], p[1], p[2]);
      clapperGroup.add(page);
      scriptCards.push(page);
    });
    stageGroup.add(clapperGroup);

    // ---- Step 2: Studio Condenser Microphone + Shock Mount + 24-Bar Radial EQ ----
    const micGroup = new THREE.Group();
    const micMetalMat = track(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 }),
    );
    const micGrilleMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.42,
        metalness: 0.55,
        roughness: 0.3,
        wireframe: true,
      }),
    );
    const micBodyMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.25 }),
    );

    const micHead = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.36, 0.42, 12, 24)), micGrilleMat);
    micHead.position.y = 0.52;
    const micBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.37, 0.37, 0.1, 24)), micMetalMat);
    micBand.position.y = 0.22;
    const micTube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.33, 0.28, 0.92, 24)), micBodyMat);
    micTube.position.y = -0.26;
    const micStandStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 0.55, 16)), micMetalMat);
    micStandStem.position.y = -0.98;

    // Circular shock mount rings
    const shockOuter = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.032, 12, 40)), micMetalMat);
    shockOuter.rotation.x = Math.PI / 2;
    shockOuter.position.y = -0.25;
    const shockInner = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.56, 0.025, 12, 40)),
      track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })),
    );
    shockInner.rotation.set(0.35, 0.2, 0);
    shockInner.position.y = -0.15;

    micGroup.add(micHead, micBand, micTube, micStandStem, shockOuter, shockInner);

    // 24-Bar Circular Voice Spectrum Ring around Mic
    const eqRingGroup = new THREE.Group();
    const eqBarGeo = track(new THREE.BoxGeometry(0.085, 0.62, 0.085));
    const eqBarMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.55,
      }),
    );
    const eqBars: THREE.Mesh[] = [];
    const barCount = 24;
    for (let i = 0; i < barCount; i += 1) {
      const ang = (i / barCount) * Math.PI * 2;
      const bar = new THREE.Mesh(eqBarGeo, eqBarMat);
      bar.position.set(Math.cos(ang) * 1.48, -0.1, Math.sin(ang) * 1.48);
      bar.rotation.y = -ang;
      eqBars.push(bar);
      eqRingGroup.add(bar);
    }
    micGroup.add(eqRingGroup);
    stageGroup.add(micGroup);

    // ---- Step 3: Multi-Track Cloud Editing Console + Scrubbing Red Playhead ----
    const consoleGroup = new THREE.Group();
    const bezelMat = track(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.65, roughness: 0.28 }),
    );
    const screenMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0369a1,
        emissiveIntensity: 0.55,
        roughness: 0.15,
      }),
    );

    // Studio monitor displaying composition preview
    const monitorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.55, 1.45, 0.1)), bezelMat);
    monitorFrame.position.set(0, 0.52, -0.2);
    const monitorDisplay = new THREE.Mesh(track(new THREE.PlaneGeometry(2.36, 1.26)), screenMat);
    monitorDisplay.position.set(0, 0, 0.056);
    const preview916 = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.55, 0.96)),
      track(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 })),
    );
    preview916.position.set(0, 0, 0.065);
    monitorFrame.add(monitorDisplay, preview916);
    consoleGroup.add(monitorFrame);

    // Multi-track timeline base shelf
    const timelineBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.1, 1.15)), bezelMat);
    timelineBase.position.set(0, -0.78, 0.15);
    consoleGroup.add(timelineBase);

    // Colorful Video, Audio & Subtitle track clips
    const clipColors = [0x38bdf8, 0x818cf8, 0x10b981];
    const clipRows = [
      { y: -0.62, z: 0.35, blocks: [-1.05, 0.0, 1.0], w: 0.82 },
      { y: -0.62, z: 0.05, blocks: [-0.85, 0.35, 1.1], w: 0.95 },
      { y: -0.62, z: -0.24, blocks: [-0.6, 0.6], w: 1.05 },
    ];
    clipRows.forEach((row, rIdx) => {
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: clipColors[rIdx],
          emissive: clipColors[rIdx],
          emissiveIntensity: 0.4,
          roughness: 0.25,
        }),
      );
      const geo = track(new THREE.BoxGeometry(row.w, 0.16, 0.22));
      row.blocks.forEach((bx) => {
        const clip = new THREE.Mesh(geo, mat);
        clip.position.set(bx, row.y, row.z);
        consoleGroup.add(clip);
      });
    });

    // Animated Red Vertical Playhead Needle scrubbing across tracks
    const scrubHead = new THREE.Group();
    const scrubNeedle = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.055, 0.88, 1.2)),
      track(new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.88 })),
    );
    scrubNeedle.position.set(0, -0.35, 0.1);
    const scrubCap = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.14, 0.2, 4)),
      track(new THREE.MeshBasicMaterial({ color: 0xf87171 })),
    );
    scrubCap.rotation.x = Math.PI;
    scrubCap.position.set(0, 0.16, 0.1);
    scrubHead.add(scrubNeedle, scrubCap);
    consoleGroup.add(scrubHead);
    stageGroup.add(consoleGroup);

    // ---- Step 4: Livestream Ring Light + Broadcast Lens + Signal Ripples ----
    const liveGroup = new THREE.Group();
    const ringLight = new THREE.Mesh(
      track(new THREE.TorusGeometry(1.12, 0.11, 18, 64)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xfef3c7,
          emissiveIntensity: 0.95,
          roughness: 0.15,
        }),
      ),
    );
    const camBox = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.72, 0.5, 0.45)),
      track(new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.28 })),
    );
    const camLens = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.22, 0.24, 0.34, 24)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xdc2626,
          emissiveIntensity: 0.7,
        }),
      ),
    );
    camLens.rotation.x = Math.PI / 2;
    camLens.position.z = 0.26;
    const onAirLed = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.11, 16, 16)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xef4444,
          emissive: 0xef4444,
          emissiveIntensity: 0.95,
        }),
      ),
    );
    onAirLed.position.set(0.32, 0.28, 0.2);
    liveGroup.add(ringLight, camBox, camLens, onAirLed);

    const waveRings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const wg = track(new THREE.TorusGeometry(1.48 + i * 0.42, 0.024, 14, 72));
      const wm = track(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xef4444 : 0xf59e0b,
          transparent: true,
          opacity: 0.62 - i * 0.14,
        }),
      );
      const ring = new THREE.Mesh(wg, wm);
      waveRings.push(ring);
      liveGroup.add(ring);
    }
    stageGroup.add(liveGroup);

    const stepGroups = [radarGroup, clapperGroup, micGroup, consoleGroup, liveGroup];
    const stepScales = [1, 0.001, 0.001, 0.001, 0.001];
    stepGroups.forEach((g, idx) => {
      g.scale.setScalar(stepScales[idx]);
      g.visible = idx === 0;
    });

    // Subtle floating starfield bokeh particles
    const particleCount = 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      const r = 2.6 + Math.random() * 4.2;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      positions[i * 3 + 2] = r * Math.cos(phi) * 0.8;
    }
    const particleGeo = track(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = track(
      new THREE.PointsMaterial({
        color: 0x93c5fd,
        size: 0.044,
        transparent: true,
        opacity: 0.68,
      }),
    );
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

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
      ambientLight.intensity = darkRef.current ? 1.05 : 1.25;

      outerRing.rotation.z = t * 0.24 + smoothProgress * 2.1;

      for (let i = 0; i < stepGroups.length; i += 1) {
        const targetS = i === curStep ? 1 : 0.001;
        stepScales[i] += (targetS - stepScales[i]) * 0.12;
        stepGroups[i].visible = stepScales[i] > 0.03;
        stepGroups[i].scale.setScalar(stepScales[i]);
      }

      // Step 0: Satellite dish sweeps left-right while Play cards orbit smoothly
      if (radarGroup.visible) {
        dishPivot.rotation.y = Math.sin(t * 0.85) * 0.75;
        cardOrbit.rotation.y = t * 0.42 + smoothProgress * 1.1;
      }

      // Step 1: Clapperboard top arm gently claps + storyboard pages float
      if (clapperGroup.visible) {
        const clapOpen = Math.max(0, Math.sin(t * 2.2)) * 0.42;
        clapperPivot.rotation.z = clapOpen;
        slateGroup.rotation.y = Math.sin(t * 0.55) * 0.24;
        scriptCards.forEach((p, idx) => {
          p.position.y += Math.sin(t * 1.4 + idx * 1.2) * 0.003;
          p.rotation.y = Math.sin(t * 0.6 + idx) * 0.25;
        });
      }

      // Step 2: Condenser Microphone breathes + 24-bar radial EQ dances
      if (micGroup.visible) {
        micGroup.rotation.y = Math.sin(t * 0.5) * 0.28;
        eqRingGroup.rotation.y = t * 0.4;
        eqBars.forEach((bar, i) => {
          bar.scale.y = 0.4 + Math.abs(Math.sin(t * 4.4 + i * 0.48)) * 1.45;
        });
      }

      // Step 3: Multi-Track Editing Console + Scrubbing Playhead
      if (consoleGroup.visible) {
        consoleGroup.rotation.y = Math.sin(t * 0.45) * 0.2;
        consoleGroup.rotation.x = 0.12 + Math.cos(t * 0.4) * 0.05;
        scrubHead.position.x = Math.sin(t * 0.9) * 1.25;
      }

      // Step 4: Livestream Ring Light + Broadcast Signal Ripples
      if (liveGroup.visible) {
        onAirLed.scale.setScalar(0.95 + Math.abs(Math.sin(t * 3.4)) * 0.35);
        liveGroup.rotation.y = Math.sin(t * 0.55) * 0.25;
        waveRings.forEach((ring, i) => {
          const pulse = 0.96 + Math.sin(t * 2.6 - i * 0.85) * 0.1;
          ring.scale.setScalar(pulse);
        });
      }

      particles.rotation.y = t * 0.035 + smoothProgress * 0.4;
      particles.rotation.x = pointerY * 0.05;

      stageGroup.rotation.y += (pointerX * 0.26 - stageGroup.rotation.y) * 0.05;
      stageGroup.rotation.x += (pointerY * 0.15 - stageGroup.rotation.x) * 0.05;
      camera.position.z = 6.4 - Math.sin(smoothProgress * Math.PI) * 0.5;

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
