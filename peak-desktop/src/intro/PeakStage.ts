import * as THREE from 'three';
import type { Colorway } from './useIntro';

/**
 * The startup sequence's WebGL stage: a procedural Puffco Peak Pro (base, light ring, chamber,
 * glass with liquid, ball cap) inside a shell of chrome tiles that shatters when the user
 * finishes the click-and-hold. Scroll progress drives the device between per-tier poses.
 *
 * The canvas is transparent so the giant DOM type sits behind the device. Glass therefore uses a
 * fresnel shader instead of transmission (transmission can't refract DOM, it would read as black).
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
  /** How far the glass floats above the base (exploded view). */
  lift: number;
}

/** One pose per tier: hero, bluetooth, alerts, sound, atmosphere, ready. */
const POSES: Pose[] = [
  { x: 0, y: 1.7, rx: 0.1, ry: 0, rz: 0, s: 0.9, lift: 0 },
  { x: 9.5, y: -0.4, rx: 0.14, ry: -0.75, rz: 0.1, s: 1.05, lift: 0 },
  { x: -9.5, y: -1.8, rx: 0.12, ry: 1.0, rz: -0.12, s: 0.98, lift: 2.8 },
  { x: 8, y: -4.6, rx: 0.22, ry: 2.4, rz: 0.06, s: 1.8, lift: 0.7 },
  { x: -9, y: -0.2, rx: -0.08, ry: 3.8, rz: -0.16, s: 0.95, lift: 0 },
  { x: 0, y: 0.4, rx: 0.08, ry: Math.PI * 2, rz: 0, s: 0.92, lift: 0 },
];

export const TIER_COUNT = POSES.length;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function poseAt(p: number): Pose {
  const c = Math.max(0, Math.min(POSES.length - 1, p));
  const i = Math.min(POSES.length - 2, Math.floor(c));
  const t = smooth(c - i);
  const a = POSES[i]!;
  const b = POSES[i + 1]!;
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    rx: lerp(a.rx, b.rx, t),
    ry: lerp(a.ry, b.ry, t),
    rz: lerp(a.rz, b.rz, t),
    s: lerp(a.s, b.s, t),
    lift: lerp(a.lift, b.lift, t),
  };
}

const GLASS_VERT = /* glsl */ `
  varying vec3 vWN;
  varying vec3 vWP;
  varying float vY;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz;
    vY = position.y;
    vWN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLASS_FRAG = /* glsl */ `
  uniform vec3 uTint;
  uniform vec3 uRing;
  uniform float uRingI;
  uniform float uBase;
  varying vec3 vWN;
  varying vec3 vWP;
  varying float vY;
  void main() {
    vec3 N = normalize(vWN);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWP);
    float ndv = abs(dot(N, V));
    float f = pow(1.0 - ndv, 2.4);
    vec3 R = reflect(-V, N);
    // Two soft studio strip lights and a bright top bounce.
    // Two narrow vertical softbox reflections and one horizon line.
    float strip = smoothstep(0.975, 0.999, sin(R.x * 3.2 + 0.6) * 0.5 + 0.5) * smoothstep(-0.2, 0.4, R.y);
    float strip2 = smoothstep(0.985, 1.0, sin(R.x * 3.2 + 2.9) * 0.5 + 0.5) * smoothstep(-0.1, 0.5, R.y) * 0.6;
    float top = smoothstep(0.35, 1.0, R.y);
    vec3 irid = 0.55 + 0.45 * cos(6.2831 * (f * 1.15 + vec3(0.0, 0.33, 0.67)) + 2.2);
    vec3 col = mix(uTint, irid, 0.5 * f) + (strip + strip2) * 0.9 + top * 0.18;
    // Light ring glow travelling up the glass from the base.
    float glow = uRingI * exp(-max(vY - uBase, 0.0) * 0.9);
    col += uRing * glow * 0.8;
    float a = clamp(0.05 + f * 0.7 + (strip + strip2) * 0.45 + top * 0.05 + glow * 0.22, 0.0, 0.92);
    gl_FragColor = vec4(col * a, a);
  }
`;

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
 * A photo-studio environment: warm-white sky, a dark floor band and a few hard softbox strips.
 * Chrome reflecting it reads as crisp black-and-white bands, like product photography.
 */
function studioScene(): THREE.Scene {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#ffffff');
  sky.addColorStop(0.42, '#ece6d8');
  sky.addColorStop(0.5, '#1a1922');
  sky.addColorStop(0.62, '#08080c');
  sky.addColorStop(1, '#1c1912');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff';
  for (const [x, w] of [
    [90, 46],
    [380, 22],
    [610, 70],
    [880, 30],
  ] as const) {
    g.fillRect(x, 70, w, 240);
  }
  g.fillStyle = '#0b0b10';
  for (const x of [250, 520, 760]) g.fillRect(x, 40, 34, 230);
  g.fillStyle = '#d8b46a';
  g.fillRect(0, 300, 1024, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
  return scene;
}

const v2 = (r: number, y: number): THREE.Vector2 => new THREE.Vector2(r, y);

export class PeakStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private device = new THREE.Group();
  private glassGroup = new THREE.Group();
  private bodyMat: THREE.MeshPhysicalMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private logoMat: THREE.MeshBasicMaterial;
  private glassUniforms: Record<string, THREE.IUniform>;
  private floorGlow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private tiles: THREE.InstancedMesh;
  private tileData: Array<{ dir: THREE.Vector3; base: THREE.Quaternion; spin: THREE.Vector3; speed: number; delay: number }> = [];
  private ringColor = new THREE.Color('#d8b46a');
  private ringTarget = new THREE.Color('#d8b46a');
  private ringI = 0.4;
  private ringITarget = 0.4;
  private raf = 0;
  private t0 = performance.now();
  private disposed = false;
  private dummy = new THREE.Object3D();
  /** Read every frame; the React layer mutates it. */
  readonly input: StageInput = { progress: 0, hold: 0, shatterAt: 0, exitAt: 0, px: 0, py: 0, reduced: false };
  /** Called once the first frame has rendered (shaders compiled). */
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

    const key = new THREE.DirectionalLight('#ffffff', 1.6);
    key.position.set(6, 12, 10);
    const rim = new THREE.DirectionalLight('#e8c98a', 2.2);
    rim.position.set(-10, 4, -8);
    this.scene.add(key, rim, new THREE.AmbientLight('#ece6d8', 0.35));

    this.camera.position.set(0, 0, 48);

    // --- Base -----------------------------------------------------------------------------
    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#141418',
      metalness: 0.55,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    const baseProfile = [
      v2(0, 0),
      v2(2.35, 0),
      v2(2.6, 0.06),
      v2(2.74, 0.28),
      v2(2.8, 0.7),
      v2(2.86, 2.6),
      v2(2.86, 4.6),
      v2(2.78, 6.3),
      v2(2.62, 6.9),
      v2(2.32, 7.16),
      v2(1.7, 7.24),
      v2(0, 7.24),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 112), this.bodyMat);
    this.device.add(base);

    // Light ring around the foot, and the logo button on the front.
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#d8b46a', toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.66, 0.075, 12, 128), this.ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    this.device.add(ring);

    this.logoMat = new THREE.MeshBasicMaterial({ color: '#d8b46a', toneMapped: false });
    const logo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 10, 48), this.logoMat);
    logo.position.set(0, 4.7, 2.87);
    const logoDot = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), this.logoMat);
    logoDot.position.set(0, 4.7, 2.875);
    this.device.add(logo, logoDot);

    // Chrome chamber collar, visible through the glass.
    const chrome = new THREE.MeshStandardMaterial({ color: '#e8e8ee', metalness: 1, roughness: 0.14 });
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.32, 0.9, 64, 1, true), chrome);
    chamber.position.y = 7.6;
    this.device.add(chamber);
    const chamberLip = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.07, 10, 64), chrome);
    chamberLip.rotation.x = Math.PI / 2;
    chamberLip.position.y = 8.05;
    this.device.add(chamberLip);

    // --- Glass ----------------------------------------------------------------------------
    this.glassUniforms = {
      uTint: { value: new THREE.Color('#f3ecdc') },
      uRing: { value: new THREE.Color('#d8b46a') },
      uRingI: { value: 0.4 },
      uBase: { value: 7.4 },
    };
    const glassMat = (side: THREE.Side) =>
      new THREE.ShaderMaterial({
        uniforms: this.glassUniforms,
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        side,
      });
    const glassProfile = [
      v2(1.3, 7.35),
      v2(1.55, 7.55),
      v2(1.95, 7.95),
      v2(2.38, 8.7),
      v2(2.58, 9.55),
      v2(2.52, 10.35),
      v2(2.22, 11.05),
      v2(1.66, 11.62),
      v2(1.06, 12.0),
      v2(0.8, 12.4),
      v2(0.76, 13.5),
      v2(0.86, 13.66),
    ];
    const glassGeo = new THREE.LatheGeometry(glassProfile, 96);
    const back = new THREE.Mesh(glassGeo, glassMat(THREE.BackSide));
    const front = new THREE.Mesh(glassGeo, glassMat(THREE.FrontSide));
    back.renderOrder = 1;
    front.renderOrder = 2;
    this.glassGroup.add(back, front);

    // Mouthpiece, angled out of the bulb toward the viewer's right.
    const mouthGeo = new THREE.CylinderGeometry(0.46, 0.62, 3.6, 40, 1, true);
    const mouthBack = new THREE.Mesh(mouthGeo, glassMat(THREE.BackSide));
    const mouthFront = new THREE.Mesh(mouthGeo, glassMat(THREE.FrontSide));
    mouthBack.renderOrder = 1;
    mouthFront.renderOrder = 2;
    const mouth = new THREE.Group();
    mouth.add(mouthBack, mouthFront);
    mouth.position.set(2.9, 11.4, 0);
    mouth.rotation.z = -0.95;
    this.glassGroup.add(mouth);

    // Liquid in the bulb: opaque so it reads through the fresnel glass.
    const liquid = new THREE.Mesh(
      new THREE.LatheGeometry([v2(0, 8.05), v2(1.85, 8.05), v2(2.24, 8.65), v2(2.38, 9.25), v2(0, 9.25)], 72),
      new THREE.MeshPhysicalMaterial({
        color: '#e0b25c',
        roughness: 0.12,
        clearcoat: 1,
        iridescence: 0.8,
        iridescenceIOR: 1.35,
        emissive: '#8c5a12',
        emissiveIntensity: 0.18,
      }),
    );
    this.glassGroup.add(liquid);

    // Ball cap: iridescent pearl.
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.98, 48, 32),
      new THREE.MeshPhysicalMaterial({
        color: '#f5efe2',
        roughness: 0.08,
        metalness: 0.1,
        clearcoat: 1,
        iridescence: 1,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [200, 900],
      }),
    );
    cap.position.y = 14.45;
    const capStem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 0.6, 32), chrome);
    capStem.position.y = 13.65;
    this.glassGroup.add(cap, capStem);
    this.device.add(this.glassGroup);

    // Center the device on its own origin so poses rotate around the middle.
    for (const child of this.device.children) child.position.y -= 7.3;

    // Floor glow tinted by the light ring.
    this.floorGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 13),
      new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, color: '#d8b46a', opacity: 0.6, toneMapped: false }),
    );
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.y = -7.25;
    this.device.add(this.floorGlow);

    this.scene.add(this.device);

    // --- Tile shell -----------------------------------------------------------------------
    const tileMat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.06, envMapIntensity: 1.2 });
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
    this.scene.add(this.tiles);

    this.resize();
  }

  setColorway(c: Colorway): void {
    this.bodyMat.color.set(c.body);
    this.bodyMat.metalness = c.metalness;
    this.bodyMat.roughness = c.roughness;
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

  private frame(): void {
    const now = performance.now();
    const t = (now - this.t0) / 1000;
    const inp = this.input;
    const motion = inp.reduced ? 0 : 1;

    // Light ring.
    this.ringColor.lerp(this.ringTarget, 0.08);
    this.ringI += (this.ringITarget - this.ringI) * 0.08;
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.4) * motion;
    const ringOut = this.ringColor.clone().multiplyScalar(0.25 + this.ringI * 1.1 * pulse);
    this.ringMat.color.copy(ringOut);
    this.logoMat.color.copy(ringOut);
    this.floorGlow.material.color.copy(this.ringColor);
    this.floorGlow.material.opacity = 0.15 + this.ringI * 0.6;
    (this.glassUniforms.uRing!.value as THREE.Color).copy(this.ringColor);
    this.glassUniforms.uRingI!.value = this.ringI * pulse;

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
      pose.rx + inp.py * 0.12 * motion,
      pose.ry + Math.sin(t * 0.45) * 0.22 * motion + inp.px * 0.35 * motion + t * 0.12 * motion + e * 2.4,
      pose.rz,
    );
    this.device.scale.setScalar(pose.s * (1 + inp.hold * 0.04));
    this.glassGroup.position.y = -7.3 + pose.lift +Math.sin(t * 1.3) * 0.12 * motion * Math.min(1, pose.lift);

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
    if (this.onReady) {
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
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
