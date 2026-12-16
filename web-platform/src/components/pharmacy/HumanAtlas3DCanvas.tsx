import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BodyPartId, BodyZoneMeta } from './BodyPainMap';

interface HumanAtlas3DCanvasProps {
  zones: readonly BodyZoneMeta[];
  selected: BodyPartId;
  onSelect: (zone: BodyZoneMeta) => void;
}

type ViewLayer = 'xray' | 'organs' | 'skeleton';

const ZONE_3D_POSITIONS: Record<BodyPartId, [number, number, number]> = {
  HEAD: [0, 1.56, 0.14],
  THROAT: [0, 1.32, 0.12],
  CHEST: [0.05, 1.06, 0.2],
  STOMACH: [0, 0.76, 0.19],
  BACK: [0, 0.88, -0.19],
  JOINTS: [-0.17, -0.18, 0.12],
  SKIN: [-0.46, 0.84, 0.08],
  GENERAL: [0.46, 0.84, 0.08],
};

function makeLathe(
  pts: Array<[number, number]>,
  segments = 32,
  scaleZ = 1,
): THREE.BufferGeometry {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  if (scaleZ !== 1) geo.scale(1, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedRib(side: -1 | 1, y: number, width: number, depth: number): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.025, y + 0.015, -0.1),
    new THREE.Vector3(side * width * 0.72, y + 0.005, -0.075),
    new THREE.Vector3(side * width, y - 0.01, 0.01),
    new THREE.Vector3(side * width * 0.7, y - 0.02, depth),
    new THREE.Vector3(side * 0.03, y - 0.018, depth + 0.01),
  ]);
  return new THREE.TubeGeometry(curve, 20, 0.0085, 8, false);
}

export function HumanAtlas3DCanvas({
  zones,
  selected,
  onSelect,
}: HumanAtlas3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [layer, setLayer] = useState<ViewLayer>('xray');
  const [hoveredZone, setHoveredZone] = useState<BodyPartId | null>(null);

  const selectedRef = useRef<BodyPartId>(selected);
  selectedRef.current = selected;
  const layerRef = useRef<ViewLayer>(layer);
  layerRef.current = layer;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const zonesRef = useRef(zones);
  zonesRef.current = zones;

  // Camera control refs exposed to HUD buttons
  const cameraGoalRef = useRef({ yaw: 0.18, pitch: 0.06, zoom: 3.75 });

  useEffect(() => {
    // Automatically orbit smoothly to posterior view when user picks BACK
    if (selected === 'BACK') {
      cameraGoalRef.current.yaw = Math.PI;
    } else if (Math.abs(cameraGoalRef.current.yaw - Math.PI) < 0.7) {
      cameraGoalRef.current.yaw = 0.18;
    }
  }, [selected]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);

    // Clinical Studio Lighting
    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 1.05);
    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.75);
    keyLight.position.set(2.4, 3.6, 3.4);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-2.6, 2.2, -2.8);
    const warmFill = new THREE.PointLight(0xfb7185, 0.85, 6);
    warmFill.position.set(0.4, 1.05, 1.2);
    scene.add(hemi, keyLight, rimLight, warmFill);

    // Root anatomical rig
    const humanRoot = new THREE.Group();
    humanRoot.position.y = -0.35;
    scene.add(humanRoot);

    // Subtle holographic floor grid ring
    const floorRingGeo = new THREE.RingGeometry(0.56, 0.59, 64);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = -0.92;
    humanRoot.add(floorRing);

    const innerRingGeo = new THREE.RingGeometry(0.32, 0.335, 48);
    const innerRing = new THREE.Mesh(innerRingGeo, floorRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = -0.92;
    humanRoot.add(innerRing);

    // Shared materials
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      metalness: 0.08,
      transmission: 0.35,
      transparent: true,
      opacity: 0.42,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
      depthWrite: false,
    });

    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x1e293b,
      emissiveIntensity: 0.2,
      roughness: 0.45,
      metalness: 0.12,
      transparent: true,
      opacity: 0.86,
    });

    const organBaseMat = (hex: number, emissiveHex: number) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        emissive: emissiveHex,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.05,
        clearcoat: 0.65,
        transparent: true,
        opacity: 0.92,
      });

    const pickables: THREE.Object3D[] = [];
    const zoneOrgans = new Map<BodyPartId, THREE.MeshPhysicalMaterial[]>();
    const registerOrgan = (zoneId: BodyPartId, mat: THREE.MeshPhysicalMaterial) => {
      const list = zoneOrgans.get(zoneId) ?? [];
      list.push(mat);
      zoneOrgans.set(zoneId, list);
    };

    const tagMesh = (mesh: THREE.Mesh, zoneId: BodyPartId) => {
      mesh.userData.zoneId = zoneId;
      pickables.push(mesh);
      return mesh;
    };

    // === 1. OUTER SCULPTED ANATOMICAL BODY SHELL ===
    const skinGroup = new THREE.Group();
    humanRoot.add(skinGroup);

    // Head & Jaw
    const cranium = tagMesh(
      new THREE.Mesh(
        makeLathe(
          [
            [0.001, 1.38],
            [0.068, 1.4],
            [0.102, 1.47],
            [0.118, 1.56],
            [0.116, 1.65],
            [0.092, 1.72],
            [0.045, 1.76],
            [0.001, 1.775],
          ],
          32,
          1.12,
        ),
        skinMat,
      ),
      'HEAD',
    );
    skinGroup.add(cranium);

    // Neck
    const neck = tagMesh(
      new THREE.Mesh(
        makeLathe(
          [
            [0.088, 1.24],
            [0.068, 1.3],
            [0.066, 1.37],
            [0.072, 1.41],
          ],
          24,
          0.95,
        ),
        skinMat,
      ),
      'THROAT',
    );
    skinGroup.add(neck);

    // Sculpted Torso (Trapezius -> Chest -> Waist -> Pelvis)
    const torso = tagMesh(
      new THREE.Mesh(
        makeLathe(
          [
            [0.001, 0.44],
            [0.18, 0.48],
            [0.215, 0.57],
            [0.19, 0.69],
            [0.175, 0.79],
            [0.21, 0.94],
            [0.255, 1.1],
            [0.265, 1.19],
            [0.19, 1.25],
            [0.09, 1.28],
          ],
          36,
          0.66,
        ),
        skinMat,
      ),
      'CHEST',
    );
    skinGroup.add(torso);

    // Invisible precision hit-volume for STOMACH & BACK so clicking front/back torso picks accurately
    const hitInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });
    const stomachHit = tagMesh(
      new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.16), hitInvisibleMat),
      'STOMACH',
    );
    stomachHit.position.set(0, 0.74, 0.1);
    humanRoot.add(stomachHit);

    const backHit = tagMesh(
      new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.58, 0.16), hitInvisibleMat),
      'BACK',
    );
    backHit.position.set(0, 0.9, -0.1);
    humanRoot.add(backHit);

    // Arms (Deltoid + Upper Arm + Elbow + Forearm + Hand)
    for (const side of [-1, 1] as const) {
      const zone: BodyPartId = side === -1 ? 'SKIN' : 'GENERAL';
      const shoulder = tagMesh(
        new THREE.Mesh(new THREE.SphereGeometry(0.088, 20, 16), skinMat),
        'JOINTS',
      );
      shoulder.position.set(side * 0.28, 1.16, 0);
      skinGroup.add(shoulder);

      const upperArm = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.28, 10, 18), skinMat),
        zone,
      );
      upperArm.position.set(side * 0.35, 0.97, 0.01);
      upperArm.rotation.z = side * 0.2;
      skinGroup.add(upperArm);

      const forearm = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.28, 10, 18), skinMat),
        zone,
      );
      forearm.position.set(side * 0.44, 0.66, 0.03);
      forearm.rotation.z = side * 0.24;
      skinGroup.add(forearm);

      const hand = tagMesh(
        new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), skinMat),
        zone,
      );
      hand.scale.set(0.75, 1.35, 0.55);
      hand.position.set(side * 0.5, 0.44, 0.05);
      skinGroup.add(hand);
    }

    // Legs (Thigh + Knee + Calf + Foot)
    for (const side of [-1, 1] as const) {
      const thigh = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.38, 12, 20), skinMat),
        'JOINTS',
      );
      thigh.position.set(side * 0.135, 0.22, 0.01);
      thigh.rotation.z = -side * 0.06;
      skinGroup.add(thigh);

      const knee = tagMesh(
        new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), skinMat),
        'JOINTS',
      );
      knee.position.set(side * 0.155, -0.1, 0.025);
      skinGroup.add(knee);

      const calf = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.44, 12, 18), skinMat),
        'JOINTS',
      );
      calf.position.set(side * 0.165, -0.46, -0.01);
      calf.rotation.z = -side * 0.02;
      skinGroup.add(calf);

      const foot = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.13, 8, 14), skinMat),
        'JOINTS',
      );
      foot.rotation.x = Math.PI / 2;
      foot.position.set(side * 0.165, -0.84, 0.065);
      skinGroup.add(foot);
    }

    // === 2. INTERNAL SKELETAL SYSTEM (Spine + Ribcage + Pelvis + Joint Rings) ===
    const skeletonGroup = new THREE.Group();
    humanRoot.add(skeletonGroup);

    // 18 Articulated Vertebrae (Spine)
    const spineMat = organBaseMat(0x38bdf8, 0x0284c7);
    registerOrgan('BACK', spineMat);
    for (let i = 0; i < 18; i++) {
      const y = 0.52 + i * 0.047;
      const z = -0.095 + Math.sin((i / 17) * Math.PI * 1.4) * 0.018;
      const disc = tagMesh(
        new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.03, 14), i < 11 ? spineMat : boneMat),
        'BACK',
      );
      disc.position.set(0, y, z);
      skeletonGroup.add(disc);
    }

    // 7 Pairs of Curved 3D Ribs + Sternum
    for (let i = 0; i < 7; i++) {
      const y = 0.9 + i * 0.046;
      const w = 0.14 + Math.sin(((i + 1) / 8) * Math.PI) * 0.055;
      const d = 0.09 + Math.sin(((i + 1) / 8) * Math.PI) * 0.035;
      for (const side of [-1, 1] as const) {
        const rib = new THREE.Mesh(createCurvedRib(side, y, w, d), boneMat);
        skeletonGroup.add(rib);
      }
    }
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.018), boneMat);
    sternum.position.set(0, 1.05, 0.125);
    skeletonGroup.add(sternum);

    // Clavicles
    for (const side of [-1, 1] as const) {
      const clav = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.18, 6, 10), boneMat);
      clav.rotation.z = Math.PI / 2 - side * 0.14;
      clav.position.set(side * 0.14, 1.22, 0.08);
      skeletonGroup.add(clav);
    }

    // Joint Glow Rings (Knees & Shoulders)
    const jointRingMat = organBaseMat(0x38bdf8, 0x0284c7);
    registerOrgan('JOINTS', jointRingMat);
    for (const side of [-1, 1] as const) {
      const kneeRing = tagMesh(
        new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 12, 28), jointRingMat),
        'JOINTS',
      );
      kneeRing.rotation.x = Math.PI / 2;
      kneeRing.position.set(side * 0.155, -0.1, 0.02);
      skeletonGroup.add(kneeRing);
    }

    // === 3. INTERNAL VITAL ORGANS ===
    const organsGroup = new THREE.Group();
    humanRoot.add(organsGroup);

    // Brain (Left & Right Hemispheres)
    const brainMat = organBaseMat(0xf472b6, 0xbe185d);
    registerOrgan('HEAD', brainMat);
    for (const side of [-1, 1] as const) {
      const lobe = tagMesh(
        new THREE.Mesh(new THREE.SphereGeometry(0.068, 20, 16), brainMat),
        'HEAD',
      );
      lobe.scale.set(0.75, 0.92, 1.18);
      lobe.position.set(side * 0.036, 1.61, 0.005);
      organsGroup.add(lobe);
    }

    // Trachea & Throat
    const throatMat = organBaseMat(0x38bdf8, 0x0369a1);
    registerOrgan('THROAT', throatMat);
    const trachea = tagMesh(
      new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 16), throatMat),
      'THROAT',
    );
    trachea.position.set(0, 1.29, 0.02);
    organsGroup.add(trachea);

    // Lungs (Left & Right)
    const lungMat = organBaseMat(0x60a5fa, 0x1d4ed8);
    registerOrgan('CHEST', lungMat);
    for (const side of [-1, 1] as const) {
      const lung = tagMesh(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.14, 12, 18), lungMat),
        'CHEST',
      );
      lung.scale.set(1.0, 1.0, 0.78);
      lung.position.set(side * 0.095, 1.07, 0.01);
      lung.rotation.z = -side * 0.1;
      organsGroup.add(lung);
    }

    // Beating 3D Heart!
    const heartMat = organBaseMat(0xf43f5e, 0xe11d48);
    registerOrgan('CHEST', heartMat);
    const heartMesh = tagMesh(
      new THREE.Mesh(new THREE.SphereGeometry(0.056, 22, 18), heartMat),
      'CHEST',
    );
    heartMesh.scale.set(0.92, 1.18, 0.85);
    heartMesh.position.set(0.035, 1.04, 0.055);
    heartMesh.rotation.z = -0.3;
    organsGroup.add(heartMesh);

    // Stomach & Liver
    const stomachMat = organBaseMat(0xf59e0b, 0xb45309);
    registerOrgan('STOMACH', stomachMat);
    const stomachMesh = tagMesh(
      new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.09, 10, 16), stomachMat),
      'STOMACH',
    );
    stomachMesh.position.set(0.045, 0.79, 0.04);
    stomachMesh.rotation.z = 0.65;
    organsGroup.add(stomachMesh);

    const liverMesh = tagMesh(
      new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 14), stomachMat),
      'STOMACH',
    );
    liverMesh.scale.set(1.25, 0.72, 0.8);
    liverMesh.position.set(-0.065, 0.84, 0.045);
    organsGroup.add(liverMesh);

    // === 4. INTERACTIVE 3D PULSING PAIN BEACONS ===
    const beacons = new Map<
      BodyPartId,
      { core: THREE.Mesh; halo: THREE.Mesh; coreMat: THREE.MeshBasicMaterial; haloMat: THREE.MeshBasicMaterial }
    >();
    const beaconCoreGeo = new THREE.SphereGeometry(0.034, 16, 16);
    const beaconHaloGeo = new THREE.SphereGeometry(0.062, 16, 16);

    for (const z of zonesRef.current) {
      const pos = ZONE_3D_POSITIONS[z.id];
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const core = tagMesh(new THREE.Mesh(beaconCoreGeo, coreMat), z.id);
      core.position.set(...pos);
      const halo = new THREE.Mesh(beaconHaloGeo, haloMat);
      halo.position.set(...pos);
      humanRoot.add(core, halo);
      beacons.set(z.id, { core, halo, coreMat, haloMat });
    }

    // === POINTER ORBIT + RAYCAST PICKING ===
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const currentCam = { yaw: 0.18, pitch: 0.06, zoom: 3.75 };
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;

    const raycastZone = (clientX: number, clientY: number): BodyPartId | null => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      const first = hits.find((h) => h.object.userData?.zoneId);
      return (first?.object.userData?.zoneId as BodyPartId | undefined) ?? null;
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) moved = true;
        cameraGoalRef.current.yaw -= dx * 0.01;
        cameraGoalRef.current.pitch = Math.max(
          -0.45,
          Math.min(0.55, cameraGoalRef.current.pitch + dy * 0.007),
        );
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }
      if (e.pointerType !== 'touch') {
        const hit = raycastZone(e.clientX, e.clientY);
        setHoveredZone(hit);
        canvas.style.cursor = hit ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging && !moved) {
        const hitId = raycastZone(e.clientX, e.clientY);
        if (hitId) {
          const found = zonesRef.current.find((z) => z.id === hitId);
          if (found) onSelectRef.current(found);
        }
      }
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraGoalRef.current.zoom = Math.max(
        2.3,
        Math.min(4.8, cameraGoalRef.current.zoom + e.deltaY * 0.0025),
      );
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (!visible) return;

      const t = clock.getElapsedTime();

      // Smooth camera inertia
      currentCam.yaw += (cameraGoalRef.current.yaw - currentCam.yaw) * 0.1;
      currentCam.pitch += (cameraGoalRef.current.pitch - currentCam.pitch) * 0.1;
      currentCam.zoom += (cameraGoalRef.current.zoom - currentCam.zoom) * 0.1;

      const r = currentCam.zoom;
      camera.position.set(
        Math.sin(currentCam.yaw) * Math.cos(currentCam.pitch) * r,
        0.22 + Math.sin(currentCam.pitch) * r,
        Math.cos(currentCam.yaw) * Math.cos(currentCam.pitch) * r,
      );
      camera.lookAt(0, 0.18, 0);

      // Layer visibility & translucency
      const curLayer = layerRef.current;
      skinMat.opacity = curLayer === 'xray' ? 0.4 : curLayer === 'organs' ? 0.18 : 0.16;
      organsGroup.visible = curLayer !== 'skeleton';
      skeletonGroup.visible = true;

      // Rhythmic realistic double-beat heart pulse
      const beat =
        1 +
        0.09 * Math.pow(Math.max(0, Math.sin(t * 4.2)), 6) +
        0.05 * Math.pow(Math.max(0, Math.sin(t * 4.2 - 0.55)), 8);
      heartMesh.scale.set(0.92 * beat, 1.18 * beat, 0.85 * beat);

      // Subtle breathing chest lift
      humanRoot.position.y = -0.35 + Math.sin(t * 1.4) * 0.012;

      // Update organ highlights & pulsing pain beacons
      const sel = selectedRef.current;
      zoneOrgans.forEach((mats, zid) => {
        const active = zid === sel;
        for (const m of mats) {
          m.emissiveIntensity = active ? 0.85 + Math.sin(t * 5) * 0.25 : 0.28;
        }
      });

      beacons.forEach((b, zid) => {
        const active = zid === sel;
        b.coreMat.color.setHex(active ? 0xff2a4b : 0x38bdf8);
        b.haloMat.color.setHex(active ? 0xff2a4b : 0x38bdf8);
        const s = active ? 1.25 + Math.sin(t * 5.2) * 0.3 : 0.85;
        b.halo.scale.setScalar(s);
        b.haloMat.opacity = active ? 0.36 : 0.16;
        b.core.scale.setScalar(active ? 1.25 : 0.85);
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m?.dispose());
        }
      });
      renderer.dispose();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };
  }, []);

  const hoveredLabel = hoveredZone
    ? zones.find((z) => z.id === hoveredZone)?.labelTk
    : null;

  return (
    <div className="alada-cinema-dark relative h-[320px] w-full overflow-hidden rounded-3xl border border-sky-400/20 bg-gradient-to-b from-slate-950 via-[#08152e] to-slate-950 sm:h-[380px]">
      <div ref={mountRef} className="h-full w-full" aria-label="3D Adamyň anatomiki beden kartasy" />

      {/* Top HUD: Layer Switcher (X-Ray / Organs / Skeleton) */}
      <div className="pointer-events-auto absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex rounded-full border border-white/15 bg-slate-950/75 p-0.5 backdrop-blur-md">
          {(
            [
              { id: 'xray', label: 'Beden' },
              { id: 'organs', label: 'Organlar' },
              { id: 'skeleton', label: 'Skelet' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
              className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${
                layer === item.id
                  ? 'bg-sky-500 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              cameraGoalRef.current.yaw = 0.18;
              cameraGoalRef.current.pitch = 0.06;
            }}
            className="rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10.5px] font-bold text-slate-200 backdrop-blur-md hover:border-sky-400"
          >
            Öňi
          </button>
          <button
            type="button"
            onClick={() => {
              cameraGoalRef.current.yaw = Math.PI;
              cameraGoalRef.current.pitch = 0.06;
            }}
            className="rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10.5px] font-bold text-slate-200 backdrop-blur-md hover:border-sky-400"
          >
            Arkasy
          </button>
        </div>
      </div>

      {/* Bottom HUD: Hover readout + Zoom controls */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
        <span className="rounded-full border border-white/12 bg-slate-950/75 px-3 py-1 text-[10.5px] font-bold text-sky-200 backdrop-blur-md">
          {hoveredLabel ?? '360° aýlaň · Agyrýan ýere basyň'}
        </span>

        <div className="pointer-events-auto inline-flex gap-1">
          <button
            type="button"
            aria-label="Ýakynlaşdyr"
            onClick={() => {
              cameraGoalRef.current.zoom = Math.max(2.3, cameraGoalRef.current.zoom - 0.45);
            }}
            className="inline-flex size-8 items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-sm font-extrabold text-white backdrop-blur-md hover:border-sky-400"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Uzaklaşdyr"
            onClick={() => {
              cameraGoalRef.current.zoom = Math.min(4.8, cameraGoalRef.current.zoom + 0.45);
            }}
            className="inline-flex size-8 items-center justify-center rounded-full border border-white/15 bg-slate-950/80 text-sm font-extrabold text-white backdrop-blur-md hover:border-sky-400"
          >
            −
          </button>
        </div>
      </div>
    </div>
  );
}
