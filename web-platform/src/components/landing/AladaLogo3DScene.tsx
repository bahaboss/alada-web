import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const REGION_ORBIT_NODES = [
  { code: 'ASHGABAT', label: 'Aşgabat', angle: 0 },
  { code: 'ARKADAG', label: 'Arkadag', angle: (Math.PI * 2) / 7 },
  { code: 'AHAL', label: 'Ahal', angle: (Math.PI * 4) / 7 },
  { code: 'BALKAN', label: 'Balkan', angle: (Math.PI * 6) / 7 },
  { code: 'DASHOGUZ', label: 'Daşoguz', angle: (Math.PI * 8) / 7 },
  { code: 'LEBAP', label: 'Lebap', angle: (Math.PI * 10) / 7 },
  { code: 'MARY', label: 'Mary', angle: (Math.PI * 12) / 7 },
] as const;

export interface AladaLogo3DSceneProps {
  className?: string;
  /** Shifts 3D lighting, ring color, and heartbeat pulse into active crimson SOS state. */
  alertMode?: boolean;
  /** Highlights one of the 7 regional orbital satellites in 3D space. */
  activeRegion?: string;
}

export function AladaLogo3DScene({
  className = '',
  alertMode = false,
  activeRegion = 'ASHGABAT',
}: AladaLogo3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const targetZoomRef = useRef<number>(5.35);
  const alertModeRef = useRef<boolean>(alertMode);
  const activeRegionRef = useRef<string>(activeRegion);
  alertModeRef.current = alertMode;
  activeRegionRef.current = activeRegion;

  const [zoomPercent, setZoomPercent] = useState(100);
  const [webglFailed, setWebglFailed] = useState(false);

  const adjustZoom = (delta: number) => {
    const next = Math.min(6.8, Math.max(2.15, targetZoomRef.current + delta));
    targetZoomRef.current = next;
    const pct = Math.round(((6.8 - next) / (6.8 - 2.15)) * 165 + 75);
    setZoomPercent(pct);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const initW = container.clientWidth || 440;
    const initH = container.clientHeight || 400;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(initW, initH);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040a17, 0.06);

    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.1, 100);
    camera.position.set(0, 0, targetZoomRef.current);

    const ambient = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambient);

    const crimsonLight = new THREE.PointLight(0xff2a4b, 12, 18);
    crimsonLight.position.set(-2.8, 1.2, 3.0);
    scene.add(crimsonLight);

    const cyanLight = new THREE.PointLight(0x38bdf8, 12, 18);
    cyanLight.position.set(2.8, -1.0, 3.0);
    scene.add(cyanLight);

    const rimLight = new THREE.PointLight(0x2563eb, 8, 14);
    rimLight.position.set(0, 2.5, -2.5);
    scene.add(rimLight);

    const group = new THREE.Group();
    scene.add(group);

    const emblemGroup = new THREE.Group();
    group.add(emblemGroup);

    const textureLoader = new THREE.TextureLoader();
    const logoTexture = textureLoader.load('/visuals/alada-emblem.png');
    logoTexture.colorSpace = THREE.SRGBColorSpace;

    const emblemGeo = new THREE.PlaneGeometry(2.7, 2.1);
    const sliceDepths = [-0.14, -0.07, 0, 0.07];
    const sliceMaterials: THREE.Material[] = [];

    sliceDepths.forEach((z, idx) => {
      const isFront = idx === sliceDepths.length - 1;
      const mat = isFront
        ? new THREE.MeshStandardMaterial({
            map: logoTexture,
            transparent: true,
            alphaTest: 0.04,
            roughness: 0.18,
            metalness: 0.25,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshBasicMaterial({
            map: logoTexture,
            transparent: true,
            opacity: 0.22 + idx * 0.12,
            depthWrite: false,
            blending: idx === 0 ? THREE.AdditiveBlending : THREE.NormalBlending,
            side: THREE.DoubleSide,
          });
      sliceMaterials.push(mat);
      const mesh = new THREE.Mesh(emblemGeo, mat);
      mesh.position.z = z;
      emblemGroup.add(mesh);
    });

    // Primary & secondary 3D orbital rings
    const ring1Geo = new THREE.TorusGeometry(2.05, 0.016, 16, 128);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.set(Math.PI * 0.38, Math.PI * 0.14, 0);
    group.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(2.38, 0.014, 16, 128);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0xff2a4b,
      transparent: true,
      opacity: 0.42,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.set(-Math.PI * 0.32, -Math.PI * 0.2, 0);
    group.add(ring2);

    // 7 Regional Satellite Nodes orbiting along ring1
    const satGeo = new THREE.SphereGeometry(0.065, 16, 16);
    const satellites = REGION_ORBIT_NODES.map((node) => {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
      });
      const mesh = new THREE.Mesh(satGeo, mat);
      mesh.position.set(Math.cos(node.angle) * 2.05, Math.sin(node.angle) * 2.05, 0);
      ring1.add(mesh);
      return { code: node.code, mesh, mat };
    });

    // Volumetric particle field
    const particleCount = 120;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const colRed = new THREE.Color(0xff2a4b);
    const colCyan = new THREE.Color(0x38bdf8);

    for (let i = 0; i < particleCount; i += 1) {
      const r = 1.6 + Math.random() * 2.7;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.2;

      const c = i % 2 === 0 ? colCyan : colRed;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const particlesMat = new THREE.PointsMaterial({
      size: 0.04,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(particlesGeo, particlesMat);
    scene.add(particles);

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let userOrbitY = 0;
    let userOrbitX = 0;
    let hoverTiltY = 0;
    let hoverTiltX = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (isDragging) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        userOrbitY += dx * 0.008;
        userOrbitX = Math.max(-0.65, Math.min(0.65, userOrbitX + dy * 0.006));
      } else {
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
        hoverTiltY = nx * 0.26;
        hoverTiltX = ny * 0.16;
      }
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
        const next = Math.min(6.8, Math.max(2.15, targetZoomRef.current + e.deltaY * 0.0025));
        if (next !== targetZoomRef.current) {
          e.preventDefault();
          targetZoomRef.current = next;
          const pct = Math.round(((6.8 - next) / (6.8 - 2.15)) * 165 + 75);
          setZoomPercent(pct);
        }
      }
    };

    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 400;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let frameId = 0;

    const animate = () => {
      frameId = window.requestAnimationFrame(animate);
      const t = reducedMotion ? 0 : clock.getElapsedTime();
      const isAlert = alertModeRef.current;

      camera.position.z += (targetZoomRef.current - camera.position.z) * 0.08;

      const targetRotY = userOrbitY + hoverTiltY + Math.sin(t * 0.55) * 0.14;
      const targetRotX = userOrbitX + hoverTiltX + Math.cos(t * 0.45) * 0.05;

      group.rotation.y += (targetRotY - group.rotation.y) * 0.07;
      group.rotation.x += (targetRotX - group.rotation.x) * 0.07;

      // Heartbeat scale and crimson energy boost during SOS alert mode
      const pulseScale =
        isAlert && !reducedMotion ? 1 + Math.max(0, Math.sin(t * 7.2)) * 0.048 : 1;
      emblemGroup.scale.lerp(new THREE.Vector3(pulseScale, pulseScale, 1), 0.18);

      const targetCrimson = isAlert ? 24 : 12;
      const targetCyan = isAlert ? 7 : 12;
      crimsonLight.intensity += (targetCrimson - crimsonLight.intensity) * 0.08;
      cyanLight.intensity += (targetCyan - cyanLight.intensity) * 0.08;

      ring1Mat.color.lerp(isAlert ? colRed : colCyan, 0.08);
      ring2Mat.opacity += ((isAlert ? 0.78 : 0.42) - ring2Mat.opacity) * 0.08;

      const speedMult = isAlert ? 2.1 : 1;
      ring1.rotation.z = t * 0.3 * speedMult;
      ring2.rotation.z = -t * 0.24 * speedMult;
      particles.rotation.y = t * 0.08 * speedMult;

      // Highlight selected region node among the 7 orbital satellites
      const selectedReg = activeRegionRef.current;
      satellites.forEach((sat) => {
        const isSelected = sat.code === selectedReg;
        const s = isSelected ? 1.75 : 1;
        sat.mesh.scale.set(s, s, s);
        sat.mat.color.setHex(isSelected || isAlert ? 0xff2a4b : 0x38bdf8);
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('wheel', onWheel);
      emblemGeo.dispose();
      sliceMaterials.forEach((m) => m.dispose());
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      satGeo.dispose();
      satellites.forEach((s) => s.mat.dispose());
      particlesGeo.dispose();
      particlesMat.dispose();
      logoTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center bg-transparent ${className}`}>
        <img
          src="/visuals/alada-emblem.png"
          alt="ALADA"
          width={224}
          height={224}
          className="h-56 w-auto bg-transparent object-contain drop-shadow-[0_18px_40px_rgba(56,189,248,0.35)]"
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full ${className}`}>
      <div
        ref={containerRef}
        aria-label="ALADA 3D Interaktiw Sahna"
        className="h-[320px] w-full cursor-grab bg-transparent active:cursor-grabbing sm:h-[390px]"
        style={{ background: 'transparent' }}
      />

      <div className="mt-1 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => adjustZoom(0.75)}
          aria-label="Uzaklaşdyr"
          className="inline-flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/6 font-display text-sm font-bold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
        >
          −
        </button>
        <span className="tabular-vitals rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold text-slate-300">
          3D · {zoomPercent}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(-0.75)}
          aria-label="Ýakynlaşdyr"
          className="inline-flex size-8 items-center justify-center rounded-full border border-white/15 bg-white/6 font-display text-sm font-bold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
        >
          +
        </button>
      </div>
    </div>
  );
}
