// 冰封碎城：寒潮一秒冲满街角，楼从底下一层层往上冻住，窗灯一层层灭，外墙挂满冰瀑，招牌闪两下全黑。静一拍。
// 一掌拍地：一道冰环从掌下跑到楼脚、爬上楼，跑到哪儿哪儿的冰就炸；炸开之后时间才慢下来，看冰片悬在半空。
import type { Act, Make } from './core';
import { v3 } from './core';
import type { V3 } from '../core/contracts';
import { buildings, groundAt, slabFog, ss, surface, walls, type House } from './ult';
import { relics } from './relics';
import { field } from './field';
import * as THREE from 'three';

const REACH = 30, SLAM = 1.12, PALM = SLAM + .35, HIT = PALM + .05, WAVE = 175, ICE: V3 = [.62, .70, .80], FOG: V3 = [.52, .61, .74], COLD: V3 = [.60, .80, 1];
interface Face { c: V3; n: V3; t: V3; w: number; h: number; d: number; house: House; /** 正对落点的那面 */ main: boolean }
export const shatter: Make = (ctx, core) => { const R = relics(ctx), F = field(ctx, core), o = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  /** 冲着落点的那几面墙，近的在前 */
  function faces(C: V3): Face[] {
    const out: Face[] = []; for (const h of buildings()) { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), rx = C[0] - h.p[0], rz = C[2] - h.p[2]; if (Math.hypot(rx, rz) > REACH + Math.max(h.size[0], h.size[2]) * .6 || ctx.destruction.standing?.(h.id, [0, h.size[1] * .45, h.size[2] * .4]) === false) continue; const mine: Face[] = [];
      for (const [nx, nz, half, wide] of [[1, 0, h.size[0] / 2, h.size[2]], [-1, 0, h.size[0] / 2, h.size[2]], [0, 1, h.size[2] / 2, h.size[0]], [0, -1, h.size[2] / 2, h.size[0]]]) { const n: V3 = [nx * c + nz * s, 0, -nx * s + nz * c], p: V3 = [h.p[0] + n[0] * half, h.p[1], h.p[2] + n[2] * half], q = (C[0] - p[0]) * n[0] + (C[2] - p[2]) * n[2], d = Math.hypot(C[0] - p[0], C[2] - p[2]); if (q < .5 || d > REACH + 6) continue; mine.push({ c: p, n, t: [n[2], 0, -n[0]], w: wide, h: Math.min(h.size[1], 27), d, house: h, main: false }); }
      mine.sort((a, b) => a.d - b.d); if (mine[0]) mine[0].main = true; out.push(...mine); } return out.sort((a, b) => a.d - b.d);
  }
  return {
  id: 'shatter', name: '빙결 파성', cooldown: 10,
  press() {
    const C = groundAt(ctx, core.aim(120), 6, 34, 15, 8), D = ctx.destruction, fx = ctx.fx, high = C[1] - (D.groundHeight(C[0], C[2]) || 0) > 2.5, gy = (x: number, z: number) => high ? surface(ctx, x, z, C[1] + 1.5) : D.groundHeight(x, z) || 0, P = ctx.player.pos, P0: V3 = v3(P), rnd = ctx.rand, born = ctx.time.now;
    let built = 0; const W: ReturnType<typeof walls> = [], when = (d: number) => .05 + d / 36, dist = Math.hypot(C[0] - P.x, C[2] - P.z) || 1, ux = (C[0] - P.x) / dist, uz = (C[2] - P.z) / dist;
    /** 冰环从掌下出发，跑到 (x,z)、再往上爬到 y 的时刻 */
    const wave = (x: number, z: number, y = 0) => HIT + Math.min(.21, Math.hypot(x - P0[0], z - P0[2]) / WAVE) + Math.max(0, y - C[1]) / 190;
    const cues: Act['cues'] = [], at = (t: number, f: () => void) => cues.push([t, f]), spot = (n: number, r: number, a0: number) => Array.from({ length: n }, (_, i): V3 => { const a = a0 + i / n * 6.283 + .3 * Math.sin(i * 5.7 + a0), d = r * (.85 + .3 * Math.abs(Math.sin(i * 3.3))), x = C[0] + Math.cos(a) * d, z = C[2] + Math.sin(a) * d; return [x, gy(x, z), z]; }), cold = (p: V3) => Math.hypot(p[0] - C[0], p[2] - C[2]);
    // ---------- 一、冻住 ----------
    at(0, () => { ctx.player.pose('hold', 0); ctx.bus.emit('spell', { id: 'shatter', phase: 'charge', pos: C }); F.freeze(C, 28); });
    at(.05, () => ctx.bus.emit('freeze', { pos: C, radius: 8 }));
    at(.14, () => D.damage({ shape: 'sphere', pos: [C[0], C[1] + 2, C[2]], radius: 25, amount: 1.4, kind: 'frost', impulse: 0 }));
    // 地上的霜：好几片叠着往外铺，不是一个大圆
    if (!high) [C, ...spot(5, 11, 1.1), ...spot(8, 21, .5)].forEach((p, i) => at(when(cold(p) * .8), () => ctx.render.decal({ pos: p, normal: [0, 1, 0], radius: i ? 11.5 : 13, kind: 'frost', birth: ctx.time.now, grow: .8 }))); else at(.1, () => ctx.render.decal({ pos: C, normal: [0, 1, 0], radius: 11, kind: 'frost', birth: ctx.time.now, grow: .7 }));
    at(.2, () => fx.spawn('coldFog', { pos: C, radius: 15, duration: 5, intensity: .7, color: FOG }));
    [...spot(4, 13, .3), ...spot(4, 23, .9)].forEach((p, i) => at(when(cold(p)) + i * .017, () => { fx.spawn('frostSpread', { pos: p, radius: i < 4 ? 4.6 : 3.6, duration: 8, intensity: .7 }); if (i % 3 === 0) fx.spawn('coldFog', { pos: p, radius: 9, duration: 4.5, intensity: .5, color: FOG }); }));
    // 几道冰脊从落点往外冲，晶体挤着、朝外倒，越往外越高再收住；其余零散长在车、花箱上。一帧一道，不挤在出手那一帧
    const clump = (p: V3, n: V3, d: number, big: number, count: number, t0: number) => { const g = gy(p[0], p[2]), away = Math.atan2(p[2] - P0[2], p[0] - P0[0]); for (let k = 0; k < count; k++) { const a = rnd() * 6.283, w = k ? .15 + .7 * rnd() : .16 * rnd(), q = big * (k ? .10 + .34 * rnd() : 0), sx = Math.cos(a), sz = Math.sin(a), dir: V3 = [sx * w + n[0], 1, sz * w + n[2]], L = big * (k ? .16 + .62 * rnd() ** 2 : 1), v = 4 + 8 * rnd(), va = away + (rnd() - .5) * 1.5; // 主晶直着，旁边的往外歪
      R.spike([p[0] + sx * q, p[1] - .05, p[2] + sz * q], dir, L, L * (.09 + .15 * rnd()) * (L > 1 ? .75 : 1.1), born + t0 + k * .018, born + wave(p[0], p[2]) + rnd() * .03, [Math.cos(va) * v, 4 + 7 * rnd(), Math.sin(va) * v], g, rnd(), ctx.time.now); } };
    const a0 = rnd() * 6.283; for (let q = 0; q < 6; q++) at(.02 + q * .02, () => { const base = a0 + q * 1.047 + (rnd() - .5) * .5, L = 11 + 11 * rnd(), n = 11; for (let k = 0; k < n; k++) { const u = (k + .3 + .5 * rnd()) / n, d = 1.5 + L * u, a = base + .16 * Math.sin(u * 5 + q * 2) + (rnd() - .5) * .10, x = C[0] + Math.cos(a) * d, z = C[2] + Math.sin(a) * d; if (Math.hypot(x - P.x, z - P.z) < 3.8) continue; const h = D.raycast(o.set(x, C[1] + 5, z), down, 7); if (!h || h.normal.y < .5 || h.point.y > C[1] + 2.2 || h.mat === 'plastic' /* 路锥、垃圾桶尖上不长冰柱 */) continue; clump([x, h.point.y, z], [Math.cos(a) * .45, 1, Math.sin(a) * .45], d, (.45 + 1.75 * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5) * (.7 + .5 * rnd()) * (h.point.y > gy(x, z) + .3 ? .28 : 1), 7, when(d)); } });
    // 车、机器：顶上一层冰壳加几簇短冰
    at(.15, () => { for (const b of D.nearbyBodies(C, 25, 26)) { if (b.mat === 'plastic' && b.size < .6) continue; const d = cold(b.pos), h = D.raycast(o.set(b.pos[0], b.pos[1] + 4, b.pos[2]), down, 6); if (h && h.normal.y > .5) for (let k = 0; k < (b.size > 1.2 ? 4 : 1); k++) { const a = rnd() * 6.283, r = b.size * .55 * (k ? 1 : 0), q = D.raycast(o.set(b.pos[0] + Math.cos(a) * r, b.pos[1] + 4, b.pos[2] + Math.sin(a) * r), down, 6); if (q && q.normal.y > .5) clump([q.point.x, q.point.y, q.point.z], [0, 1, 0], d, .16 + .30 * rnd(), 5, when(d) + .08); } } });
    // 楼：霜从墙根一截截往上爬，爬过哪层，哪层的窗就白了、灯就没了；每层窗台下挂一排冰瀑
    at(.04, () => { if (built) return; built = 1; const L = faces(C); let left = 150; const more: Act['cues'] = [];
      for (const f of L.slice(0, 5)) { const h0 = when(Math.max(0, f.d - 6)), half = f.w / 2 - 1; for (let k = 0, y = 2.5; y < f.h + 2 && k < (f.main ? 5 : 3); k++, y += 5.6) more.push([Math.min(SLAM - .15, h0 + .04 + k * .11), () => D.damage({ shape: 'capsule', pos: [f.c[0] - f.t[0] * half, C[1] + y, f.c[2] - f.t[2] * half], to: [f.c[0] + f.t[0] * half, C[1] + y, f.c[2] + f.t[2] * half], radius: 7, amount: 1.72, kind: 'frost', impulse: 0 })]);
        const bays = Math.max(2, Math.round(f.w / 3)), fl = Math.floor((f.h - 4.6) / 3.2) + 1; for (let y = 0; y < fl; y++) { const q = Math.min(SLAM - .1, h0 + .10 + y * .085), T: [number, number, number, number][] = []; for (let b = 0; b < bays; b++) if (left > 0 && rnd() > (f.main ? .14 : .38)) { left--; const w = f.w / bays * (.75 + .6 * rnd()), x = Math.max(w / 2 - f.w / 2 + .15, Math.min(f.w / 2 - w / 2 - .15, (b + .5 + (rnd() - .5) * .5) / bays * f.w - f.w / 2)), big = rnd() < .16; T.push([x, 4.85 + y * 3.2 + (big ? .5 : 0) + (rnd() - .6) * .7, w * (big ? 1.25 : 1), big ? 4.6 + 2.4 * rnd() : .9 + 2.6 * rnd() ** 1.6]); }
          if (T.length) more.push([q, () => { for (const [x, yy, wide, long] of T) { const p: V3 = [f.c[0] + f.t[0] * x + f.n[0] * .10, f.c[1] + yy, f.c[2] + f.t[2] * x + f.n[2] * .10]; R.curtain(p, f.n, wide, long, ctx.time.now + .02 + rnd() * .1, born + wave(p[0], p[2], p[1]) + rnd() * .03, 9 + 8 * rnd(), gy(p[0] + f.n[0] * 3, p[2] + f.n[2] * 3), rnd(), ctx.time.now); } }]); } }
      more.push([.09, () => { if (built < 2) W.push(...walls(ctx, C, 3.2, 10, REACH + 4)); }], [.11, () => { if (built < 2) W.push(...walls(ctx, C, 9, 10, REACH + 4, .5)); }], [.13, () => { if (built < 2) W.push(...walls(ctx, C, 16, 8, REACH + 4, .25)); lay(); }]);
      // 最近那栋：底柱跟着碎。有柱群的大楼要往里断到第二排，只够着临街一排它站得住
      const near = L.find(f => !f.house.tower && f.main); if (near && near.d < REACH) more.push([wave(near.c[0], near.c[2]) + .03, () => { const half = near.w / 2 - .5, big = near.house.tall, i = big ? 3.4 : 1.6; D.damage({ shape: 'capsule', pos: [near.c[0] - near.n[0] * i - near.t[0] * half, C[1] + 2, near.c[2] - near.n[2] * i - near.t[2] * half], to: [near.c[0] - near.n[0] * i + near.t[0] * half, C[1] + 2, near.c[2] - near.n[2] * i + near.t[2] * half], radius: big ? 6.5 : 5, amount: big ? 7 : 4.5, kind: 'quake', impulse: 6, dir: [near.n[0], .2, near.n[2]] }); }], [wave(near.c[0], near.c[2], C[1] + 9), () => { const p: V3 = [near.c[0] + near.n[0] * 6, C[1] + 7, near.c[2] + near.n[2] * 6]; ctx.lights.flash({ pos: p, color: COLD, intensity: 2000, range: 46, duration: 1.1, curve: t => ss(0, .03, t) * Math.exp(-t * 4.5) }); }]);
      for (const f of L.slice(0, 3)) for (let k = 0; k < (f.main ? 4 : 2); k++) { const p: V3 = [f.c[0] + f.t[0] * (rnd() - .5) * f.w * .8 + f.n[0] * .5, C[1] + 3 + k * 5.5, f.c[2] + f.t[2] * (rnd() - .5) * f.w * .8 + f.n[2] * .5]; more.push([wave(p[0], p[2], p[1]) + .012, () => { fx.spawn('dustPuff', { pos: p, radius: 3 + rnd(), dir: f.n, intensity: .7, color: ICE, vel: [f.n[0] * 6, 1.5, f.n[2] * 6] }); if (k % 2 === 0) fx.spawn('glassBurst', { pos: p, dir: f.n, radius: 2.6, intensity: 1 }); }]); }
      act.cues.push(...more); act.cues.sort((x, y) => x[0] - y[0]); });
    /** 探到的墙：拆不了的楼也挂几片冰，波到了一起崩 */
    const lay = () => { const now = ctx.time.now; W.forEach((w, i) => { if (w.kind === 'piece') return; if (w.kind === 'static' && i % 2 === 0) ctx.render.decal({ pos: w.p, normal: w.n, radius: 5 + 1.5 * rnd(), kind: 'frost', birth: Math.max(now, born + when(w.d) + .02 * w.p[1]), grow: .6 }); /* 拆不了的楼：立面也结一片霜 */ const g = gy(w.p[0] + w.n[0] * .6, w.p[2] + w.n[2] * .6); if (i % 3 !== 2) R.curtain([w.p[0] + w.n[0] * .05, w.p[1] + 1.2, w.p[2] + w.n[2] * .05], w.n, 3 + 1.5 * rnd(), 1.8 + 1.8 * rnd(), Math.max(now + .02, born + when(w.d) + .02 * w.p[1]), born + wave(w.p[0], w.p[2], w.p[1]) + rnd() * .03, 8 + 7 * rnd(), g, rnd(), now); if (w.p[1] < C[1] + 5) clump([w.p[0] + w.n[0] * .5, g, w.p[2] + w.n[2] * .5], [w.n[0] * .35, 1, w.n[2] * .35], w.d, .4 + 1.1 * rnd(), 6, Math.max(now - born + .02, when(w.d) + .1)); });
      if (built > 1) return; built = 2; const more: Act['cues'] = W.filter((_, i) => i % 4 === 0).map((w, i): [number, () => void] => [wave(w.p[0], w.p[2], w.p[1]) + .01, () => { fx.spawn('glassBurst', { pos: [w.p[0] + w.n[0] * .25, w.p[1], w.p[2] + w.n[2] * .25], dir: w.n, radius: 2.4, intensity: .9 }); if (i % 3 === 0) ctx.bus.emit('glass', { pos: w.p, normal: w.n, area: 7, vel: [w.n[0] * 3, 0, w.n[2] * 3] }); }]); act.cues.push(...more); act.cues.sort((x, y) => x[0] - y[0]); };
    // 灯最后一口气：招牌、路灯闪几下全黑，正好静下来
    at(SLAM - .5, () => ctx.bus.emit('blackout', { pos: C, radius: 27, duration: 8 }));
    // ---------- 二、拍地 ----------
    at(SLAM, () => ctx.player.pose('slam'));
    at(PALM, () => { P0[0] = P.x; P0[1] = P.y; P0[2] = P.z; ctx.bus.emit('shake', { pos: v3(P), amount: 1.5, duration: .9 }); fx.spawn('shockwave', { pos: [P.x + ux * .8, P.y + .05, P.z + uz * .8], radius: dist + 12, intensity: 1, color: ICE }); ctx.lights.flash({ pos: [P.x + ux * 1.2, P.y + .7, P.z + uz * 1.2], color: COLD, intensity: 900, range: 24, duration: .8, curve: t => Math.exp(-t * 5) }); });
    // 七道裂缝从掌下辐射出去
    [0, -.34, .30, -.72, .66, -1.15, 1.08].forEach((a, i) => at(PALM + .01 + i * .012, () => { const vx = C[0] - P.x, vz = C[2] - P.z, l = Math.hypot(vx, vz) || 1, c = Math.cos(a), s = Math.sin(a), L = (l + (high ? 5 : 15)) * (1 - Math.abs(a) * .38), x0 = P.x + vx / l * .7, z0 = P.z + vz / l * .7, x = x0 + (vx * c - vz * s) / l * L, z = z0 + (vz * c + vx * s) / l * L; fx.spawn('groundCrack', { pos: [x0, P.y, z0], to: [x, gy(x, z), z], radius: i ? 1.7 : 2.8, intensity: 1, color: ICE }); }));
    // 声音从人和落点之间出来，够近够响
    at(HIT, () => { ctx.bus.emit('spell', { id: 'shatter', phase: 'release', pos: [P.x + ux * Math.min(8, dist * .4), P.y + 1, P.z + uz * Math.min(8, dist * .4)] }); });
    const hit = HIT + Math.min(.12, dist / WAVE);
    at(hit, () => { ctx.bus.emit('shake', { pos: C, amount: 2.6, duration: 1.3 }); D.damage({ shape: 'sphere', pos: [C[0], C[1] + 2, C[2]], radius: 13, amount: 1.8, kind: 'quake', impulse: 9, upBias: .9 }); ctx.lights.flash({ pos: [C[0], C[1] + 4, C[2]], color: COLD, intensity: 5200, range: 60, duration: 1.2, curve: t => Math.exp(-t * 5), shadow: true }); });
    at(hit + .03, () => fx.spawn('groundDust', { pos: C, radius: 20, intensity: 1, color: ICE }));
    at(hit + .06, () => { D.damage({ shape: 'sphere', pos: [C[0], C[1] + 3, C[2]], radius: 24, amount: .30, kind: 'quake', impulse: 4, upBias: .8 }); ctx.bus.emit('impact', { pos: C, normal: [0, 1, 0], energy: 4e5, mat: 'concrete' }); });
    // 大冰块：一拨一拨崩出来，带着高光翻
    for (let q = 0; q < 6; q++) at(hit + .008 + q * .012, () => { const now = ctx.time.now; for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, r = (2 + 15 * rnd()), x = C[0] + Math.cos(a) * r, z = C[2] + Math.sin(a) * r, g = gy(x, z), v = 5 + 10 * rnd(), b = Math.atan2(z - P0[2], x - P0[0]) + (rnd() - .5); R.chunk([x, g + .2, z], .16 + .62 * rnd() ** 2.4, [Math.cos(b) * v, 5 + 10 * rnd(), Math.sin(b) * v], g, rnd(), now + .004, now); } });
    [...spot(3, 5, 1.7), ...spot(4, 13, .2), ...spot(3, 20, 2.2)].forEach((p, i) => at(wave(p[0], p[2]) + .01 + i * .004, () => { fx.spawn('glassBurst', { pos: [p[0], p[1] + .5, p[2]], dir: [0, 1, 0], radius: 2.2, intensity: i < 6 ? 1.3 : .7, vel: [0, 2, 0] }); if (i % 2 === 0) slabFog(ctx, p, i); }));
    // 都炸开了，时间才慢下来
    at(hit + .13, () => ctx.slowmo('shatter', .16, .75));
    at(hit + .6, () => fx.spawn('coldFog', { pos: C, radius: 22, duration: 6, intensity: .7, color: FOG }));
    const act = core.play({ id: 'shatter', dur: 5, cues: cues.sort((a, b) => a[0] - b[0]) });
  },
}; };
