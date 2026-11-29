import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * 1) ThreeHeroStage: Cinema Aperture & Multi-Aspect Holographic Frame Array
 * Runs smoothly behind the Hero opening, responding to cursor & hero scroll parallax.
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
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 80);
    camera.position.set(0.9, 0.2, 7.6);

    const ambient = new THREE.AmbientLight(0xffffff, 1.15);
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.8);
    keyLight.position.set(5, 5, 5);
    const rimLight = new THREE.DirectionalLight(0x7c3aed, 2.2);
    rimLight.position.set(-5, -3, 4);
    scene.add(ambient, keyLight, rimLight);

    const rig = new THREE.Group();
    rig.position.set(1.65, 0, 0);
    scene.add(rig);

    // Outer luminous cinema aperture rings
    const apertureSpecs = [
      { r: 2.35, tube: 0.022, color: 0x38bdf8, rx: 0.45, ry: 0.25, op: 0.65 },
      { r: 2.85, tube: 0.015, color: 0x6366f1, rx: -0.5, ry: 0.72, op: 0.45 },
      { r: 3.35, tube: 0.011, color: 0xec4899, rx: 0.95, ry: -0.35, op: 0.3 },
    ];
    const disposables: Array<{ dispose: () => void }> = [];
    const ringMeshes: THREE.Mesh[] = [];
    for (const spec of apertureSpecs) {
      const geo = new THREE.TorusGeometry(spec.r, spec.tube, 16, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.op,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(spec.rx, spec.ry, 0);
      rig.add(mesh);
      ringMeshes.push(mesh);
      disposables.push(geo, mat);
    }

    // Core faceted studio prism
    const coreGeo = new THREE.OctahedronGeometry(0.92, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0071e3,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.45,
      metalness: 0.52,
      roughness: 0.16,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rig.add(coreMesh);
    disposables.push(coreGeo, coreMat);

    // Floating holographic 9:16 + 16:9 glass studio panels + wire outlines
    const card916Geo = new THREE.PlaneGeometry(0.84, 1.48);
    const card169Geo = new THREE.PlaneGeometry(1.62, 0.92);
    const matCyan = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.34,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.2,
    });
    const matViolet = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      emissive: 0x5b21b6,
      emissiveIntensity: 0.34,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.2,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.65 });

    const edge916Geo = new THREE.EdgesGeometry(card916Geo);
    const edge169Geo = new THREE.EdgesGeometry(card169Geo);
    const panelVertical = new THREE.Mesh(card916Geo, matCyan);
    panelVertical.position.set(-1.6, 0.45, 0.85);
    panelVertical.add(new THREE.LineSegments(edge916Geo, edgeMat));

    const panelWide = new THREE.Mesh(card169Geo, matViolet);
    panelWide.position.set(1.55, -0.55, 0.65);
    panelWide.add(new THREE.LineSegments(edge169Geo, edgeMat));

    rig.add(panelVertical, panelWide);
    disposables.push(card916Geo, card169Geo, edge916Geo, edge169Geo, matCyan, matViolet, edgeMat);

    // Starry cinema particles
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPos[i * 3] = (Math.random() - 0.5) * 14;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 7.5;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 0.048,
      transparent: true,
      opacity: 0.72,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);
    disposables.push(starGeo, starMat);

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

      coreMesh.rotation.y = t * 0.45 + s * 2.1;
      coreMesh.rotation.x = Math.sin(t * 0.5) * 0.28 + s * 0.8;

      ringMeshes.forEach((ring, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        ring.rotation.z = t * (0.2 + idx * 0.08) * dir + s * (1.2 + idx * 0.35);
      });

      panelVertical.position.y = 0.45 + Math.sin(t * 1.15) * 0.16 - s * 0.5;
      panelVertical.rotation.y = 0.25 + Math.sin(t * 0.65) * 0.1;
      panelWide.position.y = -0.55 + Math.cos(t * 1.05) * 0.16 + s * 0.45;
      panelWide.rotation.y = -0.25 + Math.cos(t * 0.6) * 0.1;

      stars.rotation.y = t * 0.025 + pointerX * 0.05;
      stars.rotation.x = pointerY * 0.035;

      rig.rotation.y += (pointerX * 0.24 - rig.rotation.y) * 0.045;
      rig.rotation.x += (pointerY * 0.14 - rig.rotation.x) * 0.045;
      camera.position.z = 7.6 - s * 0.9;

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
 * 2) ThreeWavePortalCanvas: Flowing 3D Acoustic & Light Wave Grid
 * Creates spatial depth behind the Visual Media Showcase & Community Launch Portal.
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
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 60);
    camera.position.set(0, 2.2, 6.4);
    camera.lookAt(0, 0, 0);

    // Sculpted 3D wireframe sound-horizon plane (lightweight vertex grid)
    const cols = 24;
    const rows = 14;
    const waveGeo = new THREE.PlaneGeometry(14, 7.5, cols, rows);
    waveGeo.rotateX(-Math.PI * 0.42);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.position.y = -0.7;
    scene.add(waveMesh);

    // Floating luminous particle nodes rising above the wave grid
    const pCount = 110;
    const pArr = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i += 1) {
      pArr[i * 3] = (Math.random() - 0.5) * 12;
      pArr[i * 3 + 1] = Math.random() * 2.8 - 0.5;
      pArr[i * 3 + 2] = (Math.random() - 0.5) * 5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xa78bfa,
      size: 0.06,
      transparent: true,
      opacity: 0.85,
    });
    const pts = new THREE.Points(pGeo, pMat);
    scene.add(pts);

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
      pts.rotation.y = t * 0.05 + pointerX * 0.08;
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
      pGeo.dispose();
      pMat.dispose();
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
