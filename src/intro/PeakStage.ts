import * as THREE from 'three';
import { paintDevice, photoAspect, type DevicePhoto } from '../components/lighting/RigPreview';
import type { Rgb, ZoneColors } from '../services/types';

/**
 * The startup sequence's WebGL stage: the user's real Peak Pro (the product photo, lit by the light
 * ring colour) inside a cage of translucent, white-edged panes. Holding charges the cage: arcs of
 * electricity crawl between the panes and the device. Finishing the click-and-hold discharges it:
 * a flash, a shockwave, the panes flicker out into sparks. Scroll progress moves the device between
 * per-tier poses.
 *
 * The canvas is transparent so the giant DOM type and the app's dithered background sit behind it.
 * The electricity is drawn on a second, 2D canvas (`fx`) laid over it, where glow is cheap.
 */

export interface StageInput {
  /** Eased scroll position in tiers (0 = hero … TIERS-1 = ready). */
  progress: number;
  /** Click-and-hold fill, 0..1. */
  hold: number;
  /** performance.now() when the charge discharged (the hold completed), or 0 while charging. */
  zapAt: number;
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
 * One cage pane: almost clear glass with a crisp white edge. Drawn additively, so the fill only
 * lifts what is behind it a little and the edges read as fine white lines.
 */
function paneTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const fill = g.createLinearGradient(0, 0, 128, 128);
  fill.addColorStop(0, 'rgba(236,240,255,0.16)');
  fill.addColorStop(0.45, 'rgba(210,218,255,0.04)');
  fill.addColorStop(1, 'rgba(236,240,255,0.11)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 12;
  g.strokeRect(6, 6, 116, 116);
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 124, 124);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Cheap repeatable noise in 0..1 for flicker. */
const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** A jagged lightning path from a to b by midpoint displacement, as flat [x0, y0, x1, y1, …]. */
function bolt(ax: number, ay: number, bx: number, by: number, rough: number): number[] {
  let pts = [ax, ay, bx, by];
  let amp = Math.hypot(bx - ax, by - ay) * rough;
  for (let level = 0; level < 5; level++) {
    const next: number[] = [];
    for (let i = 0; i < pts.length - 2; i += 2) {
      const x0 = pts[i]!;
      const y0 = pts[i + 1]!;
      const x1 = pts[i + 2]!;
      const y1 = pts[i + 3]!;
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const off = (Math.random() - 0.5) * amp;
      next.push(x0, y0, (x0 + x1) / 2 + (-(y1 - y0) / len) * off, (y0 + y1) / 2 + ((x1 - x0) / len) * off);
    }
    next.push(pts[pts.length - 2]!, pts[pts.length - 1]!);
    pts = next;
    amp *= 0.55;
  }
  return pts;
}

interface Arc {
  pts: number[];
  /** performance.now() when it was struck and when it goes. */
  at: number;
  until: number;
  width: number;
  power: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  life: number;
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

/** The colour of the charge: a cold blue-white. */
const ELECTRIC = new THREE.Color('#bcd4ff');

const toRgb = (c: THREE.Color, k: number): Rgb => [Math.min(255, c.r * 255 * k), Math.min(255, c.g * 255 * k), Math.min(255, c.b * 255 * k)];

export class PeakStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private device = new THREE.Group();
  private photo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Writes the photo's opaque silhouette into the depth buffer, so panes behind the device hide. */
  private photoDepth: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private photoCanvas = document.createElement('canvas');
  private photoLayer = document.createElement('canvas');
  private photoTex: THREE.CanvasTexture;
  private photoId: DevicePhoto = 'pearl';
  private photoKey = '';
  private floorGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private halo: THREE.Sprite;
  private tiles: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private tileData: Array<{ dir: THREE.Vector3; base: THREE.Quaternion; spin: THREE.Vector3; speed: number; delay: number; near: number; r: number; popped: boolean }> = [];
  private ringColor = new THREE.Color('#eef1f7');
  private ringTarget = new THREE.Color('#eef1f7');
  private ringI = 0.4;
  private ringITarget = 0.4;
  private raf = 0;
  private t0 = performance.now();
  private disposed = false;
  private dummy = new THREE.Object3D();
  private tint = new THREE.Color();
  private v = new THREE.Vector3();
  // Electricity, drawn in screen space on the 2D canvas.
  private fxCtx: CanvasRenderingContext2D | null;
  private fxDirty = false;
  private arcs: Arc[] = [];
  private sparks: Spark[] = [];
  private nextArc = 0;
  private lastFx = 0;
  /** Read every frame; the React layer mutates it. */
  readonly input: StageInput = { progress: 0, hold: 0, zapAt: 0, exitAt: 0, px: 0, py: 0, reduced: false };
  /** Called once the first frame with the device photo has rendered. */
  onReady: (() => void) | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private fx: HTMLCanvasElement | null = null,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.fxCtx = fx?.getContext('2d') ?? null;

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
    const plane = new THREE.PlaneGeometry(1, DEVICE_H);
    this.photoDepth = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: this.photoTex, alphaTest: 0.55, colorWrite: false, side: THREE.DoubleSide }));
    this.photoDepth.renderOrder = 1;
    this.device.add(this.photoDepth);
    this.photo = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: this.photoTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.photo.renderOrder = 2;
    this.device.add(this.photo);

    // Glow behind the glass and the pool the light ring throws on the floor.
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#eef1f7', transparent: true, depthWrite: false, opacity: 0.3, toneMapped: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.set(11, 11, 1);
    this.halo.position.set(0.6, 2.4, -0.4);
    this.halo.renderOrder = 0;
    this.device.add(this.halo);
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, color: '#eef1f7', opacity: 0.6, toneMapped: false, blending: THREE.AdditiveBlending }),
    );
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.y = -DEVICE_H / 2 + 0.05;
    this.floorGlow.renderOrder = 0;
    this.device.add(this.floorGlow);

    this.scene.add(this.device);
    this.setPhoto('pearl');

    // --- The cage: translucent panes with white edges -------------------------------------------
    const paneMat = new THREE.MeshBasicMaterial({ map: paneTexture(), transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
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
    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, 1.55, 0.08), paneMat, dirs.length);
    const look = new THREE.Object3D();
    dirs.forEach((dir, i) => {
      look.position.copy(dir);
      look.lookAt(0, 0, 0);
      // The nearest other pane: tile-to-tile arcs jump between neighbours.
      let near = (i + 1) % dirs.length;
      let best = Infinity;
      dirs.forEach((o, j) => {
        const d = j === i ? Infinity : o.distanceToSquared(dir);
        if (d < best) {
          best = d;
          near = j;
        }
      });
      this.tileData.push({
        dir,
        base: look.quaternion.clone(),
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        speed: 0.6 + Math.random() * 1.4,
        delay: Math.random() * 0.32,
        near,
        r: 10.2,
        popped: false,
      });
      this.tiles.setColorAt(i, this.tint.setRGB(1, 1, 1));
    });
    this.tiles.renderOrder = 3;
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
    this.photoDepth.scale.x = DEVICE_H * aspect;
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
    const dpr = Math.min(window.devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.fx) {
      this.fx.width = Math.round(w * dpr);
      this.fx.height = Math.round(h * dpr);
      this.fxCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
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
  private paint(level: number, color: THREE.Color): boolean {
    const ring = toRgb(color, level);
    const key = `${this.photoId}|${ring.map((v) => Math.round(v / 3)).join(',')}`;
    if (key === this.photoKey) return true;
    const zones: ZoneColors = { base: ring, glass: ring, logo: ring, mid: toRgb(color, level * 0.6) };
    if (!paintDevice(this.photoCanvas, this.photoLayer, this.photoId, zones)) return false;
    this.photoKey = key;
    this.photoTex.needsUpdate = true;
    return true;
  }

  /** World point → CSS pixels on the canvas. */
  private screen(p: THREE.Vector3): [number, number, number] {
    this.v.copy(p).project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return [((this.v.x + 1) / 2) * w, ((1 - this.v.y) / 2) * h, this.v.z];
  }

  /** Where pane `i` is on screen right now. */
  private paneOnScreen(i: number): [number, number, number] {
    const d = this.tileData[i]!;
    return this.screen(this.v.copy(d.dir).multiplyScalar(d.r).applyMatrix4(this.tiles.matrixWorld));
  }

  /** The heater, where the arcs come from: a little above the middle of the photo. */
  private core(): [number, number, number] {
    return this.screen(this.v.set(0.4, 0.8, 0).applyMatrix4(this.device.matrixWorld));
  }

  private strike(now: number, ax: number, ay: number, bx: number, by: number, power: number, life: number, rough = 0.28): void {
    this.arcs.push({ pts: bolt(ax, ay, bx, by, rough), at: now, until: now + life, width: 0.8 + power * 1.6, power });
    // A fork now and then.
    if (Math.random() < 0.35 * power) {
      const t = 0.3 + Math.random() * 0.4;
      const mx = ax + (bx - ax) * t;
      const my = ay + (by - ay) * t;
      const ang = Math.atan2(by - ay, bx - ax) + (Math.random() - 0.5) * 1.6;
      const len = Math.hypot(bx - ax, by - ay) * (0.2 + Math.random() * 0.25);
      this.arcs.push({ pts: bolt(mx, my, mx + Math.cos(ang) * len, my + Math.sin(ang) * len, rough), at: now, until: now + life * 0.8, width: 0.6 + power * 0.8, power: power * 0.7 });
    }
  }

  /** Charging, discharge and the aftershocks: which arcs and sparks exist this frame. */
  private electrify(now: number, hold: number, zap: number): void {
    this.arcs = this.arcs.filter((a) => a.until > now);
    this.sparks = this.sparks.filter((s) => now - s.at < s.life);
    if (this.input.reduced || !this.fxCtx || !this.tiles.visible) return;
    const n = this.tileData.length;
    const [cx, cy] = this.core();

    if (!zap && hold > 0.02 && now >= this.nextArc) {
      // Charging: arcs from the heater out to the cage, and crackle between neighbouring panes.
      this.nextArc = now + 55 + Math.random() * 70 * (1.2 - hold);
      for (let k = 0; k < Math.ceil(hold * 3); k++) {
        const i = Math.floor(Math.random() * n);
        const [px, py, pz] = this.paneOnScreen(i);
        if (pz > this.core()[2] + 0.02 && Math.random() < 0.6) continue; // mostly the near side
        this.strike(now, cx, cy, px, py, 0.35 + hold * 0.65, 70 + Math.random() * 90);
      }
      for (let k = 0; k < Math.ceil(hold * 5); k++) {
        const i = Math.floor(Math.random() * n);
        const [ax, ay] = this.paneOnScreen(i);
        const [bx, by] = this.paneOnScreen(this.tileData[i]!.near);
        this.strike(now, ax, ay, bx, by, 0.25 + hold * 0.4, 60 + Math.random() * 60, 0.4);
      }
    }

    if (zap) {
      const sh = (now - zap) / 1000;
      // The discharge: a crown of bolts out past the cage, all at once, re-struck for a beat.
      if (sh < 0.5 && now >= this.nextArc) {
        this.nextArc = now + 50;
        const w = this.canvas.clientWidth || window.innerWidth;
        const reach = Math.max(w, this.canvas.clientHeight || window.innerHeight) * (0.3 + sh * 0.8);
        const count = sh < 0.18 ? 12 : 6;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + Math.random() * 0.5;
          this.strike(now, cx, cy, cx + Math.cos(ang) * reach, cy + Math.sin(ang) * reach * 0.8, 1 - sh * 1.4, 110, 0.22);
        }
      }
      // Each pane sparks as it burns out.
      this.tileData.forEach((d, i) => {
        if (d.popped || sh < d.delay + 0.36) return;
        d.popped = true;
        const [px, py, pz] = this.paneOnScreen(i);
        if (pz > 1) return;
        for (let k = 0; k < 2; k++) {
          const ang = Math.atan2(py - cy, px - cx) + (Math.random() - 0.5) * 1.2;
          const sp = 260 + Math.random() * 520;
          this.sparks.push({ x: px, y: py, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, at: now, life: 380 + Math.random() * 420 });
        }
      });
      // Aftershocks: small arcs over the device, fading out.
      if (sh > 0.3 && sh < 1.8 && Math.random() < 0.18 * (1.8 - sh)) {
        const ang = Math.random() * Math.PI * 2;
        const len = 30 + Math.random() * 60;
        this.strike(now, cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len * 1.6, 0.4, 70, 0.45);
      }
    }
  }

  private drawFx(now: number, zap: number): void {
    const g = this.fxCtx;
    if (!g) return;
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    const sh = zap ? (now - zap) / 1000 : -1;
    const ring = sh >= 0 && sh < 0.8;
    if (!this.arcs.length && !this.sparks.length && !ring) {
      this.lastFx = 0;
      if (this.fxDirty) {
        g.clearRect(0, 0, w, h);
        this.fxDirty = false;
      }
      return;
    }
    g.clearRect(0, 0, w, h);
    this.fxDirty = true;
    g.globalCompositeOperation = 'lighter';
    g.lineJoin = 'round';
    g.lineCap = 'round';

    // Shockwave.
    if (ring && !this.input.reduced) {
      const [cx, cy] = this.core();
      const e = 1 - Math.pow(1 - sh / 0.8, 3);
      const r = e * Math.max(w, h) * 0.8;
      const a = 1 - sh / 0.8;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.strokeStyle = `rgba(139,92,246,${0.25 * a})`;
      g.lineWidth = 26 * a + 2;
      g.stroke();
      g.strokeStyle = `rgba(214,226,255,${0.7 * a})`;
      g.lineWidth = 1.5;
      g.stroke();
    }

    for (const arc of this.arcs) {
      const life = (arc.until - now) / (arc.until - arc.at);
      const a = arc.power * (0.55 + 0.45 * Math.random()) * Math.min(1, life * 2.5);
      g.beginPath();
      g.moveTo(arc.pts[0]!, arc.pts[1]!);
      for (let i = 2; i < arc.pts.length; i += 2) g.lineTo(arc.pts[i]!, arc.pts[i + 1]!);
      g.strokeStyle = `rgba(139,92,246,${0.18 * a})`;
      g.lineWidth = arc.width * 7;
      g.stroke();
      g.strokeStyle = `rgba(150,186,255,${0.45 * a})`;
      g.lineWidth = arc.width * 2.6;
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${Math.min(1, a * 1.2)})`;
      g.lineWidth = arc.width;
      g.stroke();
    }

    const dt = Math.min(0.05, (now - (this.lastFx || now)) / 1000);
    this.lastFx = now;
    for (const s of this.sparks) {
      const k = (now - s.at) / s.life;
      s.vx *= 0.94;
      s.vy = s.vy * 0.94 + 9;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      g.beginPath();
      g.moveTo(s.x, s.y);
      g.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      g.strokeStyle = `rgba(222,232,255,${1 - k})`;
      g.lineWidth = 1.4;
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  private frame(): void {
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    const inp = this.input;
    const motion = inp.reduced ? 0 : 1;
    const sh = inp.zapAt ? (now - inp.zapAt) / 1000 : 0;

    // Light ring; the discharge surges it to electric white for a moment.
    this.ringColor.lerp(this.ringTarget, 0.08);
    this.ringI += (this.ringITarget - this.ringI) * 0.08;
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4) * motion;
    const surge = inp.zapAt && sh < 1.2 ? Math.pow(1 - sh / 1.2, 2) : 0;
    const charge = inp.zapAt ? 0 : inp.hold;
    const flicker = charge > 0 && motion ? 0.75 + 0.25 * hash(Math.floor(now / 40), 3) : 1;
    const level = Math.min(1, Math.max(0.2 + this.ringI * 0.8 * pulse, surge) * flicker);
    const lit = surge > 0 ? this.tint.copy(this.ringColor).lerp(ELECTRIC, surge) : this.ringColor;
    const painted = this.paint(level, lit);
    this.floorGlow.material.color.copy(lit);
    this.floorGlow.material.opacity = 0.12 + this.ringI * 0.55 + surge * 0.4;
    this.halo.material.color.copy(lit);
    this.halo.material.opacity = 0.06 + this.ringI * 0.22 * pulse + surge * 0.5 + charge * 0.2 * flicker;

    // Device pose: tier keyframes + idle sway + pointer parallax.
    const pose = poseAt(inp.progress);
    const aspectK = Math.min(1, this.camera.aspect / 1.58);
    const exit = inp.exitAt ? Math.min(1, (now - inp.exitAt) / 1100) : 0;
    const e = exit * exit * (3 - 2 * exit);
    const shake = (charge * 0.12 + surge * 0.35) * motion;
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
    this.device.scale.setScalar(pose.s * (1 + charge * 0.04));
    this.photo.material.opacity = 1 - e;
    this.photoDepth.visible = e === 0;

    // Cage: hums and tints electric while charging; on discharge each pane flickers, swells with the
    // wave and burns out (no tumbling glass).
    this.tiles.visible = sh < 1.4;
    if (this.tiles.visible) {
      const q = new THREE.Quaternion();
      for (let i = 0; i < this.tileData.length; i++) {
        const d = this.tileData[i]!;
        const local = Math.max(0, sh - d.delay);
        const wave = inp.zapAt ? 1 - Math.exp(-local * 5) : 0;
        const gone = inp.zapAt ? Math.min(1, Math.max(0, (local - 0.36) / 0.12)) : 0;
        // The panes ride the energy wave a little way out, then short out where they are.
        d.r = 10.2 + charge * 0.5 * d.speed + wave * 1.1 * d.speed;
        const jitter = (charge * 0.18 + 0.03) * motion;
        this.dummy.position.copy(d.dir).multiplyScalar(d.r);
        this.dummy.position.x += Math.sin(t * 7 + i) * jitter;
        this.dummy.position.y += Math.cos(t * 6 + i * 1.7) * jitter;
        q.setFromAxisAngle(d.spin, (Math.sin(t * 0.8 + i) * 0.12 + charge * 0.25) * d.speed);
        this.dummy.quaternion.copy(d.base).multiply(q);
        this.dummy.scale.setScalar(Math.max(0.001, (1 + wave * 0.08) * (1 - gone * 0.6)));
        this.dummy.updateMatrix();
        this.tiles.setMatrixAt(i, this.dummy.matrix);

        // Brightness: steady white at rest; electric and flickering under charge; strobing as it dies.
        let b = 0.85;
        let k = charge;
        if (charge > 0 && motion) b = 0.7 + 0.6 * charge * hash(i, Math.floor(now / 50));
        if (inp.zapAt) {
          k = 1;
          b = motion ? (hash(i, Math.floor(now / 33)) > 0.35 ? 1.6 : 0.25) * (1 - gone) : 1 - gone;
        }
        this.tint.setRGB(1, 1, 1).lerp(ELECTRIC, k * 0.8).multiplyScalar(b);
        this.tiles.setColorAt(i, this.tint);
      }
      this.tiles.instanceMatrix.needsUpdate = true;
      if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
      this.tiles.rotation.y = t * 0.15 * motion;
      this.tiles.position.copy(this.device.position);
      this.tiles.updateMatrixWorld();
    }

    this.renderer.render(this.scene, this.camera);
    this.electrify(now, charge, inp.zapAt);
    this.drawFx(now, inp.zapAt);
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
      (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => {
        (x as THREE.MeshBasicMaterial).map?.dispose();
        x.dispose();
      });
    });
    this.photoTex.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
