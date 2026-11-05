import * as THREE from 'three';
import { paintDevice, photoAspect, type DevicePhoto } from '../components/lighting/RigPreview';
import type { Rgb, ZoneColors } from '../services/types';

/**
 * The startup sequence's WebGL stage: the user's real Peak Pro (the product photo, lit by the light
 * ring colour) inside a shell of dark chrome tiles that shatters when the user finishes the
 * click-and-hold. Scroll progress moves the device between per-tier poses.
 *
 * The canvas is transparent so the giant DOM type and the app's dithered background sit behind it.
 */

export interface StageInput {
  /** Eased scroll position in tiers (0 = hero … TIERS-1 = ready). */
  progress: number;
  /** Click-and-hold fill, 0..1. */
  hold: number;
  /** performance.now() when the shell shattered, or 0 while intact. */
  shatterAt: number;
  /** performance.now() when the exit flight began, or 0. */
  exitAt: number;
  /** Pointer, -1..1 each axis. */
  px: number;
  py: number;
  reduced: boolean;
}

interface Pose {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rz: number;
  s: number;
}

/**
 * One pose per tier: hero, bluetooth, alerts, music, covers, ready. The device is a photo, so it
 * only tilts a little; distance and placement do the travelling.
 */
const POSES: Pose[] = [
  { x: 0, y: 0.6, rx: 0.04, ry: 0, rz: 0, s: 0.98 },
  { x: 9.5, y: -0.2, rx: 0.05, ry: -0.2, rz: 0.06, s: 1.1 },
  { x: -9.5, y: -0.6, rx: 0.04, ry: 0.22, rz: -0.07, s: 1.02 },
  { x: 8, y: -3.6, rx: 0.08, ry: -0.16, rz: 0.04, s: 1.7 },
  { x: -9, y: -0.2, rx: -0.03, ry: 0.18, rz: -0.09, s: 1.0 },
  { x: 0, y: 0.2, rx: 0.03, ry: 0, rz: 0, s: 0.94 },
];

export const TIER_COUNT = POSES.length;

/** Height of the device in world units; the tile shell's radius is about 10. */
const DEVICE_H = 14.6;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function poseAt(p: number): Pose {
  const c = Math.max(0, Math.min(POSES.length - 1, p));
  const i = Math.min(POSES.length - 2, Math.floor(c));
  const t = smooth(c - i);
  const a = POSES[i]!;
  const b = POSES[i + 1]!;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), rx: lerp(a.rx, b.rx, t), ry: lerp(a.ry, b.ry, t), rz: lerp(a.rz, b.rz, t), s: lerp(a.s, b.s, t) };
}

function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * A dark studio: a night sky band, a black floor and a few hard softbox strips. Chrome reflecting
 * it reads as black glass with crisp light edges, like product photography on black.
 */
function studioScene(): THREE.Scene {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#3a3f4c');
  sky.addColorStop(0.42, '#171922');
  sky.addColorStop(0.5, '#0b0b10');
  sky.addColorStop(0.62, '#040406');
  sky.addColorStop(1, '#0d0f14');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff';
  for (const [x, w] of [
    [90, 30],
    [380, 14],
    [610, 44],
    [880, 20],
  ] as const) {
    g.fillRect(x, 80, w, 220);
  }
  g.fillStyle = '#8b5cf6';
  g.fillRect(0, 300, 1024, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
  return scene;
}

const toRgb = (c: THREE.Color, k: number): Rgb => [Math.min(255, c.r * 255 * k), Math.min(255, c.g * 255 * k), Math.min(255, c.b * 255 * k)];

export class PeakStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private device = new THREE.Group();
  private photo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private photoCanvas = document.createElement('canvas');
  private photoLayer = document.createElement('canvas');
  private photoTex: THREE.CanvasTexture;
  private photoId: DevicePhoto = 'pearl';
  private photoKey = '';
  private floorGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private halo: THREE.Sprite;
  private tiles: THREE.InstancedMesh;
  private tileData: Array<{ dir: THREE.Vector3; base: THREE.Quaternion; spin: THREE.Vector3; speed: number; delay: number }> = [];
  private ringColor = new THREE.Color('#eef1f7');
  private ringTarget = new THREE.Color('#eef1f7');
  private ringI = 0.4;
  private ringITarget = 0.4;
  private raf = 0;
  private t0 = performance.now();
  private disposed = false;
  private dummy = new THREE.Object3D();
  /** Read every frame; the React layer mutates it. */
  readonly input: StageInput = { progress: 0, hold: 0, shatterAt: 0, exitAt: 0, px: 0, py: 0, reduced: false };
  /** Called once the first frame with the device photo has rendered. */
  onReady: (() => void) | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const studio = studioScene();
    this.scene.environment = pmrem.fromScene(studio, 0.02).texture;
    studio.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.MeshBasicMaterial | undefined)?.map?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    pmrem.dispose();

    const key = new THREE.DirectionalLight('#ffffff', 1.2);
    key.position.set(6, 12, 10);
    const rim = new THREE.DirectionalLight('#b9a8ff', 1.6);
    rim.position.set(-10, 4, -8);
    this.scene.add(key, rim, new THREE.AmbientLight('#c9cce0', 0.2));

    this.camera.position.set(0, 0, 48);

    // --- The device: the real product photo on a plane ------------------------------------------
    this.photoCanvas.width = 560;
    this.photoCanvas.height = 1500;
    this.photoTex = new THREE.CanvasTexture(this.photoCanvas);
    this.photoTex.colorSpace = THREE.SRGBColorSpace;
    this.photoTex.anisotropy = 4;
    this.photo = new THREE.Mesh(
      new THREE.PlaneGeometry(1, DEVICE_H),
      new THREE.MeshBasicMaterial({ map: this.photoTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    );
    this.photo.renderOrder = 2;
    this.device.add(this.photo);

    // Glow behind the glass and the pool the light ring throws on the floor.
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#eef1f7', transparent: true, depthWrite: false, opacity: 0.3, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.set(11, 11, 1);
    this.halo.position.set(0.6, 2.4, -0.4);
    this.halo.renderOrder = 1;
    this.device.add(this.halo);
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, color: '#eef1f7', opacity: 0.6, toneMapped: false, blending: THREE.AdditiveBlending }),
    );
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.y = -DEVICE_H / 2 + 0.05;
    this.device.add(this.floorGlow);

    this.scene.add(this.device);
    this.setPhoto('pearl');

    // --- Tile shell: dark chrome ---------------------------------------------------------------
    const tileMat = new THREE.MeshStandardMaterial({ color: '#30333c', metalness: 1, roughness: 0.1, envMapIntensity: 1.4 });
    const dirs: THREE.Vector3[] = [];
    for (let lat = -78; lat <= 78; lat += 13) {
      const phi = THREE.MathUtils.degToRad(lat);
      const n = Math.max(6, Math.round((Math.cos(phi) * 2 * Math.PI * 10) / 1.85));
      const offset = Math.random() * Math.PI;
      for (let k = 0; k < n; k++) {
        const th = offset + (k / n) * Math.PI * 2;
        dirs.push(new THREE.Vector3(Math.cos(phi) * Math.cos(th), Math.sin(phi), Math.cos(phi) * Math.sin(th)));
      }
    }
    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, 1.55, 0.16), tileMat, dirs.length);
    const look = new THREE.Object3D();
    for (const dir of dirs) {
      look.position.copy(dir);
      look.lookAt(0, 0, 0);
      this.tileData.push({
        dir,
        base: look.quaternion.clone(),
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        speed: 0.6 + Math.random() * 1.4,
        delay: Math.random() * 0.18,
      });
    }
    this.tiles.renderOrder = 0;
    this.scene.add(this.tiles);

    this.resize();
  }

  /** Which finish to show: Onyx, Pearl or Plasma, each from its real photo. */
  setPhoto(id: DevicePhoto): void {
    if (id === this.photoId && this.photoKey) return;
    this.photoId = id;
    this.photoKey = '';
    const aspect = photoAspect(id);
    this.photoCanvas.width = Math.round(this.photoCanvas.height * aspect);
    this.photo.scale.x = DEVICE_H * aspect;
    // A new canvas size needs a fresh GPU texture.
    this.photoTex.dispose();
  }

  /** Light ring colour and brightness (0..1). Eased over ~0.4 s. */
  setRing(hex: string, intensity: number): void {
    this.ringTarget.set(hex);
    this.ringITarget = intensity;
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    const loop = (): void => {
      if (this.disposed) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Re-lights the photo when the ring colour or brightness has visibly changed. */
  private paint(level: number): boolean {
    const ring = toRgb(this.ringColor, level);
    const key = `${this.photoId}|${ring.map((v) => Math.round(v / 3)).join(',')}`;
    if (key === this.photoKey) return true;
    const zones: ZoneColors = { base: ring, glass: ring, logo: ring, mid: toRgb(this.ringColor, level * 0.6) };
    if (!paintDevice(this.photoCanvas, this.photoLayer, this.photoId, zones)) return false;
    this.photoKey = key;
    this.photoTex.needsUpdate = true;
    return true;
  }

  private frame(): void {
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    const inp = this.input;
    const motion = inp.reduced ? 0 : 1;

    // Light ring.
    this.ringColor.lerp(this.ringTarget, 0.08);
    this.ringI += (this.ringITarget - this.ringI) * 0.08;
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4) * motion;
    const level = Math.min(1, 0.2 + this.ringI * 0.8 * pulse);
    const painted = this.paint(level);
    this.floorGlow.material.color.copy(this.ringColor);
    this.floorGlow.material.opacity = 0.12 + this.ringI * 0.55;
    this.halo.material.color.copy(this.ringColor);
    this.halo.material.opacity = 0.06 + this.ringI * 0.22 * pulse;

    // Device pose: tier keyframes + idle sway + pointer parallax.
    const pose = poseAt(inp.progress);
    const aspectK = Math.min(1, this.camera.aspect / 1.58);
    const exit = inp.exitAt ? Math.min(1, (now - inp.exitAt) / 1100) : 0;
    const e = exit * exit * (3 - 2 * exit);
    const shake = inp.hold > 0 && !inp.shatterAt ? inp.hold * 0.12 * motion : 0;
    this.device.position.set(
      pose.x * aspectK + (Math.random() - 0.5) * shake,
      pose.y + Math.sin(t * 0.9) * 0.25 * motion + (Math.random() - 0.5) * shake + e * 3,
      e * 26,
    );
    this.device.rotation.set(
      pose.rx + inp.py * 0.06 * motion,
      pose.ry + Math.sin(t * 0.45) * 0.06 * motion + inp.px * 0.12 * motion,
      pose.rz,
    );
    this.device.scale.setScalar(pose.s * (1 + inp.hold * 0.04));
    this.photo.material.opacity = 1 - e;

    // Shell: trembles while holding, bursts on shatter.
    const sh = inp.shatterAt ? (now - inp.shatterAt) / 1000 : 0;
    this.tiles.visible = sh < 2.2;
    if (this.tiles.visible) {
      const q = new THREE.Quaternion();
      for (let i = 0; i < this.tileData.length; i++) {
        const d = this.tileData[i]!;
        const local = Math.max(0, sh - d.delay);
        const burst = inp.shatterAt ? 1 - Math.exp(-local * 2.6) : 0;
        const r = 10.2 + inp.hold * 0.9 * d.speed + burst * 26 * d.speed;
        const jitter = (inp.hold * 0.25 + 0.03) * motion;
        this.dummy.position.copy(d.dir).multiplyScalar(r);
        this.dummy.position.x += Math.sin(t * 7 + i) * jitter;
        this.dummy.position.y += Math.cos(t * 6 + i * 1.7) * jitter;
        q.setFromAxisAngle(d.spin, (Math.sin(t * 0.8 + i) * 0.12 + inp.hold * 0.9 + burst * 6) * d.speed);
        this.dummy.quaternion.copy(d.base).multiply(q);
        this.dummy.scale.setScalar(Math.max(0.001, 1 - burst * 1.05));
        this.dummy.updateMatrix();
        this.tiles.setMatrixAt(i, this.dummy.matrix);
      }
      this.tiles.instanceMatrix.needsUpdate = true;
      this.tiles.rotation.y = t * 0.15 * motion;
      this.tiles.position.copy(this.device.position);
    }

    this.renderer.render(this.scene, this.camera);
    if (this.onReady && painted) {
      const cb = this.onReady;
      this.onReady = null;
      cb();
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
    });
    this.photoTex.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
