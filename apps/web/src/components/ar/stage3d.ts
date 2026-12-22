import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { couchPotato, hitTheNail, pieceOfCake, spilledMilk, type IdiomModel } from "@/lib/ar/idiomModels";
import type { ModelKey } from "@/lib/ar/models3d";
import { overlayCamera } from "@/lib/ar/overlayCamera";
import type { ArPose } from "./engine";

/** Phần vẽ 3D của trang AR. Tệp này kéo cả three.js nên chỉ được nạp bằng `import()`, khi có mô hình cần vẽ. */

interface Spec {
  make: () => IdiomModel;
  background: string;
  /** Độ đậm của bóng trên nền; nền sẫm cần đậm hơn. */
  shade: number;
  look: [number, number, number];
  from: [number, number, number];
  halfWidth: number;
}
const SPECS: Record<ModelKey, Spec> = {
  "couch-potato": { make: couchPotato, background: "#e8ad3f", shade: 0.24, look: [-0.15, 1.15, 0.2], from: [1.5, 2.6, 6.8], halfWidth: 3.7 },
  "piece-of-cake": { make: pieceOfCake, background: "#a9d3c4", shade: 0.24, look: [0.55, 1.0, 0.2], from: [2.4, 3.3, 6.6], halfWidth: 3.45 },
  "hit-the-nail": { make: hitTheNail, background: "#17514a", shade: 0.42, look: [0.65, 2.1, 0], from: [-0.4, 3.85, 7.2], halfWidth: 3.75 },
  "spilled-milk": { make: spilledMilk, background: "#c4473a", shade: 0.24, look: [0, 0.75, -0.1], from: [0.9, 3.0, 6.8], halfWidth: 3.5 },
};

const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Cảnh có đèn, bóng và một mô hình; dùng chung cho khung xem và lớp đè trên tranh. */
function setUp(canvas: HTMLCanvasElement, key: ModelKey, transparent: boolean) {
  const spec = SPECS[key];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: transparent });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.55;
  room.dispose();
  pmrem.dispose();
  if (!transparent) scene.background = new THREE.Color(spec.background);

  const sun = new THREE.DirectionalLight("#fff1d8", 2.6);
  sun.position.set(4.5, 8, 5.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 24 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  const rim = new THREE.DirectionalLight("#dbeaff", 0.9);
  rim.position.set(-5, 4, -5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: spec.shade }));
  floor.receiveShadow = true;
  const model = spec.make();
  scene.add(sun, rim, floor, model.root);

  const dispose = () => {
    renderer.setAnimationLoop(null);
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        m.dispose();
      }
    });
    scene.environment?.dispose();
    sun.dispose();
    renderer.dispose();
    // Trình duyệt chỉ cho mở ít khung WebGL cùng lúc: trả lại ngay, không đợi dọn rác.
    renderer.forceContextLoss();
  };
  return { spec, renderer, scene, model, dispose };
}

/** Đồng hồ của mô hình: không nhảy cóc sau khi trang bị ẩn; máy đặt giảm chuyển động thì đứng yên cho tới khi được bấm. */
function clock(model: IdiomModel) {
  const still = calm();
  let last = 0;
  let t = still ? 1 : 0;
  return (now: number) => {
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 0;
    last = now;
    if (!still) t += dt;
    model.update(t, dt);
    return still ? 0 : dt;
  };
}

export interface Viewer {
  act: () => void;
  /** Quay quanh trục đứng, tính bằng radian. */
  turn: (angle: number) => void;
  dispose: () => void;
}

/** Khung xem trên trang: kéo ngang để xoay, chạm vào vật để nó cử động. Vuốt dọc vẫn cuộn trang, con lăn không phóng to. */
export function openViewer(canvas: HTMLCanvasElement, key: ModelKey): Viewer {
  const { spec, renderer, scene, model, dispose } = setUp(canvas, key, false);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, enableZoom: false, minPolarAngle: 0.35, maxPolarAngle: 1.5, autoRotate: !calm(), autoRotateSpeed: 0.9 });
  canvas.style.touchAction = "pan-y";
  controls.target.set(...spec.look);
  const away = new THREE.Vector3(...spec.from).sub(controls.target).normalize();
  const settle = () => (controls.autoRotate = false);
  controls.addEventListener("start", settle);

  const fit = () => {
    const [w, h] = [canvas.clientWidth || 1, canvas.clientHeight || 1];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max((spec.halfWidth * 0.86) / half, (spec.halfWidth * 1.13) / (half * camera.aspect));
    const dir = camera.position.lengthSq() ? camera.position.clone().sub(controls.target).normalize() : away;
    camera.position.copy(controls.target).addScaledVector(dir, distance);
  };
  fit();
  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);

  let down: [number, number] | null = null;
  const press = (e: PointerEvent) => (down = [e.clientX, e.clientY]);
  const lift = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const box = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    if (ray.intersectObject(model.root, true).length) model.act();
  };
  canvas.addEventListener("pointerdown", press);
  canvas.addEventListener("pointerup", lift);

  const tick = clock(model);
  const draw = (now: number) => {
    tick(now);
    controls.update();
    renderer.render(scene, camera);
  };
  draw(0);
  // Khuất khỏi màn hình thì ngừng vẽ, đỡ tốn pin.
  const seen = new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry?.isIntersecting ? draw : null));
  seen.observe(canvas);

  return {
    act: () => model.act(),
    turn: (angle) => {
      settle();
      camera.position.sub(controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), angle).add(controls.target);
    },
    dispose: () => {
      seen.disconnect();
      sizes.disconnect();
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("pointerup", lift);
      controls.dispose();
      dispose();
    },
  };
}

export interface Overlay {
  /** Chỗ tranh đang nằm trên khung camera; `null` = mất dấu, ngừng vẽ. */
  place: (pose: ArPose | null) => void;
  act: () => void;
  dispose: () => void;
}

/** Mô hình đứng ngay trên bức tranh camera đang thấy. Khung vẽ nằm chồng khít lên video (cùng cỡ khung, cùng `object-fit`). */
export function openOverlay(canvas: HTMLCanvasElement, key: ModelKey): Overlay {
  const { spec, renderer, scene, model, dispose } = setUp(canvas, key, true);
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = false;
  const spin = new THREE.Group();
  const [x, , z] = spec.look;
  spin.position.set(x, 0, z);
  model.root.position.x -= x;
  model.root.position.z -= z;
  scene.add(spin);
  spin.add(model.root);

  const tick = clock(model);
  const draw = (now: number) => {
    spin.rotation.y += tick(now) * 0.5;
    renderer.render(scene, camera);
  };
  let size = "";
  return {
    place: (pose) => {
      if (!pose) return void renderer.setAnimationLoop(null);
      const wanted = `${pose.inputWidth}x${pose.inputHeight}`;
      if (size !== wanted) {
        size = wanted;
        renderer.setPixelRatio(Math.min(2, Math.max(1, 1280 / Math.max(pose.inputWidth, pose.inputHeight))));
        renderer.setSize(pose.inputWidth, pose.inputHeight, false);
      }
      const found = overlayCamera(pose.world, pose.projection, pose.markerWidth, pose.markerHeight, spec.halfWidth, spec.look);
      camera.projectionMatrix.copy(found.projection);
      camera.projectionMatrixInverse.copy(found.projection).invert();
      camera.matrix.copy(found.view).invert();
      camera.matrixWorldNeedsUpdate = true; // matrixAutoUpdate tắt thì three không tự biết ma trận vừa đổi
      renderer.setAnimationLoop(draw);
    },
    act: () => model.act(),
    dispose,
  };
}
