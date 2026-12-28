// 落雷：先兆 0.34 秒（空气发蓝、梯级先导往下爬、尖角上冒出发丝般的上行先导、招牌轻闪），然后亮一下、黑一下、再弱闪两下。
// 单击一道；按住不放，后面再跟四道小的：打地面就沿街往前走，打墙就往四周爬。朝天放找前方最高的东西劈，不会劈在空气里。
// 光从雷柱自己来：先兆时就点着一盏投影灯，回击时六面影子已经画好，街上每根杆子、每辆车都朝外甩一道硬影。
// 主干、火花、碎屑、灯由特效模块的 lightningBolt 出；这里自己画的是先导、回击时主干外面那层辉光和看得清的分叉、劈中后在湿地上乱爬的电弧。
import * as THREE from 'three';
import type { V3 } from '../core/contracts';
import { mulberry } from '../core/bus';
import { Ring } from '../fx/ribbon';
import { boltCurve } from '../fx/kinds';
import { placedList } from '../city';
import { v3, type Act, type Make } from './core';

const T = 0.34, DOWN = new THREE.Vector3(0, -1, 0), D3 = new THREE.Vector3(), O3 = new THREE.Vector3();

/** 细电弧：一次写入，按年龄长出来、抖动、熄灭。每段 = 前一点,出生 | 起点,宽 | 终点,亮 | 后一点,种类（0 平稳，1 一跳一跳，2 回击：和特效的主干同一套回闪时刻）| 长到这里的时刻,熄灭时刻,种子,余辉秒 */
class Arcs {
  readonly ring = new Ring(9000, 20, 3); readonly mesh: THREE.Mesh; readonly u = { uNow: { value: 0 }, uPx: { value: .001 } }; private v = new Float32Array(20);
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.ring.attrs(g, 'c'); g.instanceCount = this.ring.n;
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */`precision highp float; in vec3 position; in vec4 c0, c1, c2, c3, c4; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 cameraPosition; uniform float uNow, uPx; out vec3 vQ; flat out vec2 vI; out float vW;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() { float t = uNow - c0.w, a = t - c4.x; gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || a < 0. || t > c4.y) return;
  float fl = h(floor(t * 48.) + c4.z * 91.), k = exp(-a / .014) * 1.6 + (.16 + .84 * exp(-a / c4.w)) * mix(1., step(.35, fl) * (.4 + fl), min(c3.w, 1.)); k *= smoothstep(c4.y, c4.y - .05, t);
  if (c3.w > 1.5) { k = 0.; for (int i = 0; i < 3; i++) { float s = float(i) * .102, m = i == 0 ? 1. : (i == 1 ? .5 : .28) * (.7 + .6 * fract(c4.z * float(i + 1) * 3.7)); if (a >= s) k += m * exp(-(a - s) / (c4.w + .012 * float(i))); } k += .035 * exp(-a / .11); }
  bool e = position.y > .5; vec3 p = e ? c2.xyz : c1.xyz, d = normalize(e ? c3.xyz - c1.xyz : c2.xyz - c0.xyz); vec4 q = viewMatrix * vec4(p, 1.); float z = max(-q.z, .1), w = max(c1.w * 12., uPx * z * 7.);
  vec3 r = normalize(cross(d, normalize(cameraPosition - p))); gl_Position = projectionMatrix * viewMatrix * vec4(p + r * position.x * w, 1.); vQ = vec3(position.xy, z); k *= smoothstep(430., 150., p.y); vI = vec2(k * c2.w, max(c1.w, uPx * z * .7) / w); vW = min(1., c1.w / (uPx * z * .7)); }`,
      fragmentShader: /* glsl */`precision highp float; in vec3 vQ; flat in vec2 vI; in float vW; out vec4 o;
void main() { float r = abs(vQ.x), c = exp(-r * r / (vI.y * vI.y) * 1.2), g = pow(max(0., 1. - r), 3.) * .05; o = vec4((vec3(.80, .88, 1.) * c * vW + vec3(.30, .45, 1.) * g) * vI.x, 0.); }` }));
    this.mesh.name = 'spell.arcs'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 29; this.mesh.visible = false; this.mesh.layers.set(2); this.mesh.userData.reflect = false;
  }
  /** at(u) 给出沿程 u 处被点亮的时刻 */
  line(l: V3[], w0: number, w1: number, br: number, at: (u: number) => number, end: number, seed: number, tau: number, step: number, birth: number) {
    const n = l.length - 1, v = this.v; for (let i = 0; i < n; i++) { const u = i / n, p = l[Math.max(0, i - 1)], q = l[i], r = l[i + 1], s = l[Math.min(n, i + 2)];
      v[0] = p[0]; v[1] = p[1]; v[2] = p[2]; v[3] = 0; v[4] = q[0]; v[5] = q[1]; v[6] = q[2]; v[7] = w0 + (w1 - w0) * u; v[8] = r[0]; v[9] = r[1]; v[10] = r[2]; v[11] = br * (1 - .5 * u); v[12] = s[0]; v[13] = s[1]; v[14] = s[2]; v[15] = step; v[16] = at(u); v[17] = end; v[18] = step > 1.5 ? seed : seed + i * .013; v[19] = tau; this.ring.push(v, birth, birth + end, birth); }
  }
}
/** 场上那一套细电弧，field.ts（电沿积水窜、风里闪）也往里画 */
export const arcs = { on: null as Arcs | null };
/** 中点位移折线 */
export const jag = (R: () => number, p: V3, q: V3, n: number, amp: number, more = 0) => { let l: V3[] = [p, q]; for (let k = 0; k < n; k++) { const o: V3[] = [l[0]]; for (let i = 1; i < l.length; i++) { const s = l[i - 1], e = l[i], d = Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]) * (amp + more * k); o.push([(s[0] + e[0]) / 2 + (R() - .5) * d, (s[1] + e[1]) / 2 + (R() - .5) * d * .5, (s[2] + e[2]) / 2 + (R() - .5) * d], e); } l = o; } return l; };

/** 每段再折两下：主干近看有细碎的拐角，不是一根光滑的管子 */
const fine = (l: V3[], seed: number) => { const R = mulberry(seed * 9e5 | 0), o: V3[] = [l[0]]; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = Math.min(.8, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * .22); for (const u of [.36, .7]) o.push([a[0] + (b[0] - a[0]) * u + (R() - .5) * d, a[1] + (b[1] - a[1]) * u + (R() - .5) * d * .6, a[2] + (b[2] - a[2]) * u + (R() - .5) * d]); o.push(b); } return o; };

interface Strike { act: Act; p: V3; main: boolean }
export const lightning: Make = (ctx, core) => {
  ctx.tuning['落雷威力'] = { value: 1, min: .3, max: 2.5, label: '낙뢰 위력' }; ctx.tuning['停电秒数'] = { value: 9, min: 0, max: 30, label: '정전 시간(초)' };
  const bolts = arcs.on = new Arcs(), strikes: Strike[] = [], FR = 46, zone: V3 = [0, 0, 0]; let flick = false; ctx.render.scene.add(bolts.mesh);
  ctx.bus.on('rewind', e => { if (e.active) return; const n = ctx.time.now; bolts.ring.purge(n); for (let i = strikes.length - 1; i >= 0; i--) if (strikes[i].act.birth > n) strikes.splice(i, 1); });
  ctx.bus.on('reset', () => { bolts.ring.purge(-1e9); strikes.length = 0; });

  /** 梯级先导，和等会儿要亮的主干、分叉走同一条路 */
  function leader(a: V3, b: V3, n: V3, seed: number, now: number, big = 1) {
    // 打墙时离墙太近的拐点往外推，雷柱不会钻进楼里又钻出来
    const out = (l: V3[]) => { if (n[1] < .5) for (const p of l) { const h = Math.max(0, p[1] - b[1]), s = (p[0] - b[0]) * n[0] + (p[2] - b[2]) * n[2], w = Math.min(5, .25 + h * .16) * Math.min(1, h * 2) - s; if (w > 0) { p[0] += n[0] * w; p[2] += n[2] * w; } } return l; };
    const R = mulberry(seed * 1e6 | 0), main = out(jag(R, a, b, 6, .15, .065)), when = (u: number) => .03 + (T - .05) * (1 - (1 - u) ** 1.35); for (let i = 1; i < main.length; i++) R();
    bolts.line(main, .03, .04, 15, when, T, seed, .06, 1, now); bolts.line(fine(main, seed), .17 * big, .21 * big, 95, () => T, T + .75, seed, .03, 2, now); const H = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    { const H2 = 300, e: V3 = [a[0] + (a[0] - b[0]) * .9 + (R() - .5) * 90, a[1] + H2, a[2] + (a[2] - b[2]) * .9 + (R() - .5) * 90]; bolts.line(fine(jag(R, a, e, 5, .16, .06), seed), .21 * big, .21 * big, 95, () => T, T + .6, seed, .03, 2, now); } // 往上一直接进云里，抬头看不到断头
    for (let i = 0; i < 9; i++) { const k = 4 + Math.floor(R() * (main.length - 14)), p = main[k], L = H * (.10 + .24 * R()) * (1 - k / main.length * .5), an = R() * 6.283, q: V3 = [p[0] + Math.cos(an) * L * .75, p[1] + (b[1] - a[1]) / H * L * (.5 + .5 * R()), p[2] + Math.sin(an) * L * .75], bl = out(jag(R, p, q, 4, .42)), u = k / main.length; for (let j = 1; j < bl.length; j++) R();
      bolts.line(bl, .02, .01, 9, x => when(Math.min(1, u + x * .3)), T, seed + i, .08, 1, now); bolts.line(fine(bl, seed + i), .06 * big, .018, 34, () => T, T + .6, seed, .03, 2, now); if (R() < .7) { const m = bl[5 + Math.floor(R() * 6)], l = L * .4, a2 = R() * 6.283, s = jag(R, m, [m[0] + Math.cos(a2) * l, m[1] - l * .6, m[2] + Math.sin(a2) * l], 3, .45); for (let j = 1; j < s.length; j++) R(); bolts.line(s, .03, .01, 20, () => T, T + .5, seed, .03, 2, now); } }
  }
  /** 上行先导：落点和周围高处的尖角各冒出一两根往上够的细丝 */
  function streamers(p: V3, n: V3, a: V3, seed: number, now: number, N = 9) {
    const R = mulberry(seed * 7e5 | 0), one = (s: V3, len: number, t0: number, br: number) => { const x = a[0] - s[0], y = a[1] - s[1], z = a[2] - s[2], l = Math.hypot(x, y, z) || 1, e: V3 = [s[0] + (x / l * .8 + (R() - .5) * .7) * len, s[1] + len * (.7 + .3 * R()), s[2] + (z / l * .8 + (R() - .5) * .7) * len], L = jag(R, s, e, 4, .4); bolts.line(L, .010, .004, br * 4, u => t0 + (T - t0) * u, T + .02, seed + s[0], .07, 1, now);
      for (let k = 0; k < 3; k++) { const m = L[4 + Math.floor(R() * 9)], q = len * (.15 + .25 * R()), an = R() * 6.283; bolts.line(jag(R, m, [m[0] + Math.cos(an) * q * .6, m[1] + q, m[2] + Math.sin(an) * q * .6], 3, .45), .006, .002, br * 2.4, u => t0 + (T - t0) * (.4 + .6 * u), T + .02, seed + k, .07, 1, now); } };
    one([p[0] + n[0] * .05, p[1] + n[1] * .05, p[2] + n[2] * .05], 3.5 + 2 * R(), .1, 3.2);
    for (let k = 0; k < N; k++) { const an = R() * 6.283, d = 2.5 + 11 * R(), x = p[0] + n[0] * 2 + Math.cos(an) * d, z = p[2] + n[2] * 2 + Math.sin(an) * d, h = ctx.destruction.raycast(O3.set(x, p[1] + 9, z), DOWN, 40); if (h && h.point.y > (ctx.destruction.groundHeight(x, z) || 0) - .1) one(v3(h.point), h.kind === 'ground' ? .5 + .6 * R() : 1.1 + 1.8 * R(), .14 + .1 * R(), 1.6); }
  }
  /** 劈中后的电弧：贴着湿路面（或墙面）往四下乱窜，一闪一闪地断掉 */
  function crawl(p: V3, n: V3, seed: number, now: number, amt = 1) {
    const R = mulberry(seed * 3e5 | 0), flat = n[1] > .6, U: V3 = flat ? [1, 0, 0] : [-n[2], 0, n[0]], V: V3 = flat ? [0, 0, 1] : [0, 1, 0];
    const run = (x: number, y: number, a: number, steps: number, w: number, t0: number, br: number, lev: number) => { const l: V3[] = [], st = .22 + .12 * R(); let b = a; for (let i = 0; i <= steps; i++) { const X = p[0] + U[0] * x + V[0] * y, Z = p[2] + U[2] * x + V[2] * y; l.push(flat ? [X, (ctx.destruction.groundHeight(X, Z) || 0) + .025 + (R() < .15 ? .12 * R() : 0), Z] : [X + n[0] * .06, p[1] + y, Z + n[2] * .06]); b = a + (R() - .5) * 2.1; x += Math.cos(b) * st; y += Math.sin(b) * st; if (lev < 2 && i > 1 && R() < .16) run(x, y, a + (R() < .5 ? -1 : 1) * (.5 + .6 * R()), Math.round(steps * .45), w * .55, t0 + i * .004, br * .6, lev + 1); }
      bolts.line(l, w, w * .3, br, u => t0 + u * steps * .004, t0 + .16 + .3 * R() * (lev ? .6 : 1), seed + a, .05, 1, now); };
    const N = Math.round(8 * amt); for (let k = 0; k < N; k++) run(0, 0, (k + R() * .8) / N * 6.283, 9 + Math.floor(13 * R()), .012, .01 + .05 * R(), 34, 0); for (let k = 0; k < 4 * amt; k++) run(0, 0, R() * 6.283, 7 + Math.floor(8 * R()), .008, .14 + .12 * R(), 20, 1);
  }

  /** 预热：开场头几十帧（在加载画面后面）把找路、射线、撒电弧的代码各跑几遍，第一次施法时主线程不顿 */
  let warm = 24; const warmUp = () => { warm--; if (strikes.length || bolts.ring.live(ctx.time.now)) return; const s = (warm + .5) / 25, p: V3 = [40 * Math.cos(warm), .05, 40 * Math.sin(warm)], n: V3 = [0, 1, 0], a: V3 = [p[0] + 9, 128, p[2] - 7]; if (warm % 3 === 0) leader(a, p, n, s, -50); else if (warm % 3 === 1) streamers(p, n, a, s, -50); else crawl(p, n, s, -50);
    for (let i = 0; i < 4; i++) ctx.destruction.raycast(O3.set(p[0], 1.2, p[2]), D3.set(Math.cos(i * 1.57 + warm), 0, Math.sin(i * 1.57 + warm)), 12); bolts.ring.purge(-1e9); };
  interface Aim { p: V3; n: V3; kind: string; mat: string }
  /** 准星落在哪儿。朝天放：在前方四十到六十多米里挑最高的楼顶、灯杆或地面 */
  function target(): Aim {
    const { point, normal, hit } = core.aim(150); if (hit) return { p: v3(point), n: v3(normal), kind: hit.kind, mat: hit.mat };
    const P = ctx.player.pos, l = Math.hypot(point.x - P.x, point.z - P.z), yaw = ctx.player.yaw, fx = l > 1 ? (point.x - P.x) / l : -Math.sin(yaw), fz = l > 1 ? (point.z - P.z) / l : -Math.cos(yaw); let best: Aim | null = null;
    for (const d of [42, 52, 62]) for (const q of [0, -7, 7]) { const x = P.x + fx * d - fz * q, z = P.z + fz * d + fx * q, h = ctx.destruction.raycast(O3.set(x, 140, z), DOWN, 160); if (h && (!best || h.point.y > best.p[1] + (q ? 2 : 0))) best = { p: v3(h.point), n: v3(h.normal), kind: h.kind, mat: h.mat }; }
    return best ?? { p: [P.x + fx * 45, ctx.destruction.groundHeight(P.x + fx * 45, P.z + fz * 45) || 0, P.z + fz * 45], n: [0, 1, 0], kind: 'ground', mat: 'asphalt' };
  }
  /** 一道雷。big 1 = 正主，小于 1 = 连劈里的小雷（少撒东西，不再停电） */
  function strike(t: Aim, big: number) {
    const k = core.tune('落雷威力') * big, main = big > .9, seed = ctx.rand(), wall = t.n[1] < .5; let { p, n, kind, mat } = t;
    // 从街上空劈下来：打墙时起点往外偏，免得穿楼；打地面时上头有桥有棚就劈在桥上棚上
    const from: V3 = [p[0] + n[0] * 40 + (ctx.rand() - .5) * 30, Math.max(p[1] + 62, 128), p[2] + n[2] * 40 + (ctx.rand() - .5) * 30];
    if (!wall) { O3.set(...from); D3.set(p[0], p[1], p[2]).sub(O3); const L = D3.length(), h = ctx.destruction.raycast(O3, D3.divideScalar(L), L); if (h && h.distance < L - 1.2) { p = v3(h.point); n = v3(h.normal); kind = h.kind as string; mat = h.mat; } }
    const metal = mat === 'car' || mat === 'steel' || mat === 'plastic' || mat === 'glass', elec = metal || (n[1] < .5 && kind === 'static'), car = mat === 'car' ? carAt(p) : null, up: V3 = [p[0] + n[0] * 2, p[1] + 3, p[2] + n[2] * 2], out: V3 = [n[0] * .8, Math.max(n[1], .35), n[2] * .8], at = new THREE.Vector3(), R = Math.cbrt(k), D = ctx.destruction, floor = n[1] > .6;
    /** 雷柱这盏灯：先兆里一点蓝，回击时和闪光同一套时刻 */
    const lamp: V3 = [p[0] + n[0] * (floor ? 0 : 5) + (from[0] - p[0]) * .05, p[1] + (floor ? 6.5 : 4), p[2] + n[2] * (floor ? 0 : 5) + (from[2] - p[2]) * .05], glow = (a: number) => a < T ? .016 * (a / T) ** 1.5 * (.6 + .4 * Math.sin(a * 130 + seed * 9) * Math.sin(a * 47)) + 1e-4 : Math.max(0, boltCurve(a - T, seed) - .012); // 掉到看不见就真的关掉，投影灯不白画
    const cues: Act['cues'] = [
      [0, () => { const now = ctx.time.now; ctx.bus.emit('spell', { id: 'lightning', phase: 'charge', pos: up }); leader(from, p, n, seed, now, .55 + .45 * big); streamers(p, n, from, seed, now, main ? 9 : 1); ctx.lights.flash({ pos: lamp, color: [.66, .79, 1], intensity: 11000 * Math.min(1.25, .35 + .65 * R), range: 95, duration: T + .36, curve: glow, shadow: true });
        if (main) ctx.lights.flash({ pos: [p[0] + n[0] * 26, p[1] + 38, p[2] + n[2] * 26], color: [.26, .40, 1], intensity: 20000, range: 120, duration: T, curve: a => Math.min(1, a / T) ** 1.3 * (.65 + .35 * Math.sin(a * 130 + seed * 9) * Math.sin(a * 47)) }); }],
      [T, () => {
        ctx.bus.emit('spell', { id: 'lightning', phase: 'release', pos: up }); ctx.bus.emit('spell', { id: 'lightning', phase: 'end', pos: up });
        ctx.fx.spawn('lightningBolt', { pos: from, to: p, dir: n, radius: 1, intensity: Math.min(1.3, .4 + .3 * k), seed }); ctx.bus.emit('lightning', { from, to: p, strength: k }); // 先放再发事件，只出一次，路径和先导对得上
        ctx.lights.skyFlash(main ? 1 : .5, .3, [from[0] - p[0], from[1] - p[1], from[2] - p[2]], [from[0] + (from[0] - p[0]) * 1.2, from[1] + 160, from[2] + (from[2] - p[2]) * 1.2]); ctx.bus.emit('shake', { pos: p, amount: (main ? 1.25 : .62) * R, duration: main ? .75 : .4 });
        D.damage({ shape: 'sphere', pos: p, radius: 3.6 * R, amount: 3.4 * k, kind: 'blast', impulse: (car ? 5 : 11) * Math.sqrt(k), upBias: .45 }); if (main) D.damage({ shape: 'sphere', pos: p, radius: 14 * R, amount: .22, kind: 'blast', impulse: 1.6, upBias: .1 });
        ctx.fx.spawn('sparks', { pos: p, dir: out, radius: 1.6, intensity: (elec ? 3.4 : 1.8) * big });
      }],
      // 余下的拆到后面两三帧放：街上正白着，看不出先后，主线程不会挤在一帧里
      [T + .012, () => { crawl(p, n, seed, ctx.time.now, main ? 1 : .5); ctx.render.decal({ pos: p, normal: n, radius: (floor ? 4.2 : 5.6) * (main ? 1 : .6) * R, kind: 'bolt', birth: ctx.time.now, grow: .22, seed }); ctx.fx.spawn('scorch', { pos: p, dir: n, radius: 1.5 * R, duration: 5, seed }); if (floor && main) ctx.render.decal({ pos: p, normal: n, radius: 2.4, kind: 'crack', birth: ctx.time.now, grow: .08, seed }); }],
      [T + .028, () => { ctx.fx.spawn('debrisSpray', { pos: p, dir: out, radius: 1.7, intensity: 2.4 * big }); if (elec && !car && main) ctx.bus.emit('glass', { pos: [p[0] + n[0] * .3, p[1], p[2] + n[2] * .3], normal: out, area: 5, vel: [n[0] * 3, 0, n[2] * 3] }); }],
      // 尘不是一张平盘：五六团大小不一的往外翻
      [T + .044, () => { const N = main ? 6 : 2; for (let i = 0; i < N; i++) { const a = (i + ctx.rand() * .7) / N * 6.283, c = Math.cos(a), z = Math.sin(a), v = 3 + 4 * ctx.rand(), e = floor ? [c, .35, z] : [n[0] * .8 - n[2] * c * .8, z * .6 + .2, n[2] * .8 + n[0] * c * .8]; ctx.fx.spawn('dustPuff', { pos: [p[0] + e[0] * .7, p[1] + .2 + e[1] * .5, p[2] + e[2] * .7], dir: e as V3, radius: (.7 + .9 * ctx.rand()) * (main ? 1.25 : .8), intensity: .62, vel: [e[0] * v, e[1] * v * .7, e[2] * v] }); }
        if (kind === 'ground' && floor) ctx.fx.spawn('waterSplash', { pos: p, radius: 1.8 * (.5 + .5 * big), intensity: 1.4 }); if (main) ctx.fx.spawn('steam', { pos: p, radius: 1.1, duration: 6, intensity: .8 }); }],
    ];
    if (main) cues.push([T + .06, () => { const s = ctx.tuning['停电秒数'].value; if (s > 0) ctx.bus.emit('blackout', { pos: p, radius: 64, duration: s }); }]);
    // 通电的东西断断续续地冒火花，越来越稀
    if (elec) for (const t of main ? [.22, .41, .55, .93, 1.4, 1.52, 2.4, 3.7] : [.3, .8]) cues.push([T + t + .1 * ((seed * 97 * t) % 1), () => { const j = (x: number) => ((seed * 311 * t * x) % 1 - .5) * 1.6; ctx.bus.emit('spark', { pos: [p[0] + n[0] * .15 + j(3), p[1] + j(5), p[2] + n[2] * .15 + j(7)], dir: [n[0] * .6, -.25, n[2] * .6], count: 70 / (1 + t) }); }]);
    // 车身打烂的话 blast.ts 会让它殉爆、接着烧；威力调小、车还整着，就一直烧，火跟着车走
    if (car) { const whole = 3.4 * k < 2.3; cues.push([T + .14, () => { const id = car.id; core.burn('lightning', p, 1.15, whole ? 24 : .9, o => { if (D.bodyPos(id, at)) { o[0] = at.x; o[1] = at.y + .7; o[2] = at.z; } }); }]); }
    cues.sort((a, b) => a[0] - b[0]);
    const act = core.play({ id: 'lightning', dur: 6, cues, draw: a => { const u = a - T, w = main ? 1 : .4; if (u > 0 && u < .5) core.eye(0, 0, -5 * w * Math.exp(-u / .09), .012 * w * Math.exp(-u / .12) * Math.cos(u * 60)); } }); strikes.push({ act, p, main }); if (strikes.length > 40) strikes.shift(); return { p, n };
  }
  let chain: { p: V3; n: V3; fx: number; fz: number; i: number; side: number } | null = null;
  return {
    id: 'lightning', name: '낙뢰', cooldown: .7, hint: '한 번 누르면 한 줄기, 누르고 있으면 연속으로 내리칩니다. 근처는 정전됩니다',
    press() { ctx.player.pose('cast'); const t = target(), P = ctx.player.pos, h = strike(t, 1), l = Math.hypot(h.p[0] - P.x, h.p[2] - P.z) || 1; chain = { ...h, fx: (h.p[0] - P.x) / l, fz: (h.p[2] - P.z) / l, i: 0, side: ctx.rand() < .5 ? -1 : 1 }; },
    /** 按住：半秒后起，每隔 0.21 秒一道，共四道 */
    hold(t) {
      const c = chain; if (!c || c.i >= 4 || t < .48 + c.i * .21) return; c.i++; c.side = -c.side; const D = ctx.destruction, j = () => ctx.rand() - .5; let a: Aim | null = null; if (c.i === 1) ctx.player.pose('cast');
      if (c.n[1] < .5) { const u = c.side * (1.8 + 1.5 * c.i + j()), y = c.p[1] + 1.5 * c.i * (c.i & 1 ? 1 : -.4) + 1.5 * j(), h = D.raycast(O3.set(c.p[0] + c.n[0] * 5 - c.n[2] * u, Math.max(1.2, y), c.p[2] + c.n[2] * 5 + c.n[0] * u), D3.set(-c.n[0], 0, -c.n[2]).normalize(), 12); if (h) a = { p: v3(h.point), n: v3(h.normal), kind: h.kind, mat: h.mat }; }
      // 往前走，前面是墙就劈墙上
      if (!a) { const y = c.p[1] + 1.5 + 5.5 * ctx.rand(), h = D.raycast(O3.set(c.p[0], y, c.p[2]), D3.set(c.fx, 0, c.fz), 5.2 * c.i + 1.5); if (h && Math.abs(h.normal.y) < .5 && h.kind !== 'body') { const s = c.side * (.8 + 2.5 * ctx.rand()), q = D.raycast(O3.set(h.point.x + h.normal.x * 4 - h.normal.z * s, y, h.point.z + h.normal.z * 4 + h.normal.x * s), D3.set(-h.normal.x, 0, -h.normal.z), 9) ?? h; a = { p: v3(q.point), n: v3(q.normal), kind: q.kind, mat: q.mat }; } }
      if (!a) { const d = 5.2 * c.i + j() * 2, q = c.side * (1.2 + 1.8 * ctx.rand()), x = c.p[0] + c.fx * d - c.fz * q, z = c.p[2] + c.fz * d + c.fx * q, g = D.groundHeight(x, z) || 0, h = D.raycast(O3.set(x, Math.max(c.p[1], g) + 14, z), DOWN, 60); a = h ? { p: v3(h.point), n: v3(h.normal), kind: h.kind, mat: h.mat } : { p: [x, g, z], n: [0, 1, 0], kind: 'ground', mat: 'asphalt' }; }
      strike(a, .5);
    },
    release() { chain = null; },
    update() {
      if (warm > 0 && !ctx.time.rewinding) warmUp();
      const now = ctx.time.now, cam = ctx.render.camera; bolts.u.uNow.value = now; bolts.mesh.visible = bolts.ring.live(now); bolts.u.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(ctx.render.renderer.domElement.height * ctx.quality.scale, 270);
      // 先兆：附近的招牌电压不稳
      let s: Strike | null = null; for (let i = strikes.length - 1; i >= 0; i--) { const a = now - strikes[i].act.birth; if (a >= 0 && a < T && strikes[i].main) { s = strikes[i]; break; } }
      if (s) { const a = now - s.act.birth, h = Math.sin(Math.floor(a * 34) * 127.1 + s.act.birth * 13) * 43758.5453, r = h - Math.floor(h); if (flick && (zone[0] !== s.p[0] || zone[2] !== s.p[2])) ctx.render.setPower(zone, FR, 1); zone[0] = s.p[0]; zone[2] = s.p[2]; ctx.render.setPower(zone, FR, r > .62 - a * .7 ? .55 + .3 * r : .97); flick = true; } else if (flick) { ctx.render.setPower(zone, FR, 1); flick = false; }
    },
  };
  function carAt(p: V3) { const q = new THREE.Vector3(); let best: { id: number } | null = null, bd = 9; for (const c of placedList()) { if (!/^(car_|bus$)/.test(c.item.a) || !ctx.destruction.bodyPos(c.id, q)) continue; const d = (q.x - p[0]) ** 2 + (q.z - p[2]) ** 2; if (d < bd) { bd = d; best = c; } } return best; }
};
