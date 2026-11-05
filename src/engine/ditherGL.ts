/**
 * WebGL2 renderer for the dither background. Same look as the Canvas2D path in
 * ditherEngine.ts (Bayer threshold, ripple, soft-light tint, bloom, vignette)
 * but computed per pixel on the GPU, so the CPU cost per frame is a handful of
 * uniform writes instead of ~9,000 Path2D arcs and a canvas blur.
 */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uCells;    // nearest: rgb = cell colour, a = keep ? lum : 0
uniform sampler2D uCellsLin; // same data, linear: a smooth field for the glow
uniform sampler2D uBack;     // blurred, colour-adjusted photo with mipmaps
uniform vec2 uRes;           // CSS px
uniform float uDpr;
uniform vec2 uGrid;          // cols, rows
uniform float uCell;
uniform float uPhase;
uniform float uAmp;
uniform float uPulse;
uniform int uStyle;          // 0 ripple, 1 wave, 2 pulse
uniform vec2 uEpi;
uniform float uDensity;
uniform float uBgOpacity;
uniform vec3 uTint;
uniform float uTintA;
uniform float uBloom;
uniform float uVignette;
in vec2 vUv;
out vec4 outColor;

const float K = 0.035;
const int BAYER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);

float bayer(ivec2 p) { return float(BAYER[(p.y & 3) * 4 + (p.x & 3)]) / 16.0; }

float waveAt(vec2 c) {
  if (uStyle == 1) return sin(c.x * K * 0.6 + c.y * K * 0.2 - uPhase) * uAmp;
  if (uStyle == 2) return uPulse * uAmp;
  float d = length(c - uEpi);
  return sin(d * K - uPhase) * uAmp * (0.35 + 0.65 * exp(-d / 600.0));
}

// Dots sit brighter than the backdrop, quantised to 4 bits per channel like the 2D path.
vec3 dotColor(vec3 rgb, float k) {
  vec3 c = min(vec3(1.0), rgb * (1.25 + 0.6 * k) + (26.0 / 255.0) * k);
  return floor(c * 15.0 + 0.0001) / 15.0;
}

float softLight1(float b, float s) {
  if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}
vec3 softLight(vec3 b, vec3 s) { return vec3(softLight1(b.r, s.r), softLight1(b.g, s.g), softLight1(b.b, s.b)); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 uv = px / uRes;
  vec3 col = texture(uBack, uv).rgb * uBgOpacity;

  ivec2 cell = ivec2(floor(px / uCell));
  cell = clamp(cell, ivec2(0), ivec2(uGrid) - 1);
  vec4 cd = texelFetch(uCells, cell, 0);
  if (cd.a > 0.0) {
    float lum = (cd.a * 255.0 - 1.0) / 254.0;
    vec2 c = (vec2(cell) + 0.5) * uCell;
    float thr = (lum + waveAt(c)) * 1.25 - bayer(cell) + uDensity;
    if (thr > 0.0) {
      float k = min(1.0, thr);
      float r = max(0.6, k * uCell * 0.5);
      float a = clamp(r - length(px - c) + 0.5, 0.0, 1.0);
      col = mix(col, dotColor(cd.rgb, k), a);
    }
  }

  vec3 tint = uTint;
  col = mix(col, softLight(col, tint), uTintA);

  // Bloom: a smooth estimate of the blurred frame, screen-blended.
  vec4 lin = texture(uCellsLin, px / (uGrid * uCell));
  float lumL = (lin.a * 255.0 - 1.0) / 254.0;
  float kL = clamp((lumL + waveAt(px)) * 1.25 - 0.47 + uDensity, 0.0, 1.0);
  float area = 0.785 * kL * kL;
  vec3 glow = textureLod(uBack, uv, 4.0).rgb * uBgOpacity * (1.0 - area) + dotColor(lin.rgb, kL) * area;
  glow = mix(glow, softLight(glow, tint), uTintA);
  col = 1.0 - (1.0 - col) * (1.0 - glow * uBloom);

  float rMax = length(uRes) * 0.5;
  float d = length(px - uRes * 0.5);
  col *= 1.0 - uVignette * clamp((d - 0.3 * rMax) / (0.7 * rMax), 0.0, 1.0);

  outColor = vec4(col, 1.0);
}`;

export interface GLFrame {
  w: number;
  h: number;
  dpr: number;
  phase: number;
  amp: number;
  pulse: number;
  style: 0 | 1 | 2;
  epicenter: { x: number; y: number };
  density: number;
  bgOpacity: number;
  tint: readonly [number, number, number]; // 0–255
  tintAlpha: number;
  bloom: number;
  vignette: number;
  cellSize: number;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader compile failed');
  return s;
}

export class DitherGL {
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private cells: WebGLTexture;
  private cellsLin: WebGLTexture;
  private back: WebGLTexture;
  private grid = [1, 1];
  private u: Record<string, WebGLUniformLocation | null> = {};

  /** Throws if WebGL2 or the shaders are unavailable; the caller falls back to Canvas2D. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link failed');
    this.prog = prog;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const n of ['uCells', 'uCellsLin', 'uBack', 'uRes', 'uDpr', 'uGrid', 'uCell', 'uPhase', 'uAmp', 'uPulse', 'uStyle', 'uEpi', 'uDensity', 'uBgOpacity', 'uTint', 'uTintA', 'uBloom', 'uVignette']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    const tex = (filter: number): WebGLTexture => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.cells = tex(gl.NEAREST);
    this.cellsLin = tex(gl.LINEAR);
    this.back = tex(gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(this.u.uCells!, 0);
    gl.uniform1i(this.u.uCellsLin!, 1);
    gl.uniform1i(this.u.uBack!, 2);
  }

  /** Per-cell data: rgb 0–255 and a = keep ? 1 + lum·254 : 0. */
  setCells(data: Uint8Array, cols: number, rows: number): void {
    const gl = this.gl;
    this.grid = [cols, rows];
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const t of [this.cells, this.cellsLin]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    }
  }

  setBackdrop(src: HTMLCanvasElement): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.back);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  draw(f: GLFrame): void {
    const { gl, u } = this;
    const W = Math.round(f.w * f.dpr);
    const H = Math.round(f.h * f.dpr);
    if (gl.canvas.width !== W || gl.canvas.height !== H) {
      gl.canvas.width = W;
      gl.canvas.height = H;
    }
    gl.viewport(0, 0, W, H);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cells);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.cellsLin);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.back);
    gl.uniform2f(u.uRes!, f.w, f.h);
    gl.uniform1f(u.uDpr!, f.dpr);
    gl.uniform2f(u.uGrid!, this.grid[0]!, this.grid[1]!);
    gl.uniform1f(u.uCell!, f.cellSize);
    gl.uniform1f(u.uPhase!, f.phase);
    gl.uniform1f(u.uAmp!, f.amp);
    gl.uniform1f(u.uPulse!, f.pulse);
    gl.uniform1i(u.uStyle!, f.style);
    gl.uniform2f(u.uEpi!, f.epicenter.x, f.epicenter.y);
    gl.uniform1f(u.uDensity!, f.density);
    gl.uniform1f(u.uBgOpacity!, f.bgOpacity);
    gl.uniform3f(u.uTint!, f.tint[0] / 255, f.tint[1] / 255, f.tint[2] / 255);
    gl.uniform1f(u.uTintA!, f.tintAlpha);
    gl.uniform1f(u.uBloom!, f.bloom);
    gl.uniform1f(u.uVignette!, f.vignette);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
