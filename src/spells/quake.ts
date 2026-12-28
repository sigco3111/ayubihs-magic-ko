// 地裂：右掌拍地那一刻起，裂缝沿准星方向约 40 米每秒跑出去。前沿是一道隆起的路面，带着水柱和火花；伤害跟着裂口走。
// 裂缝还没到楼就开始晃、掉灰；到了楼脚，头一排柱子马上炸开，往里一排排断，再往下坐。大楼先是底下两层外皮震落、裂口顺着墙爬上去、大屏闪断，柱脚跟着断光，整栋坐下来；旧的三栋（towers=0）主体不倒，裂缝钻进去几米就收。
import * as THREE from 'three';
import type { V3 } from '../core/contracts';
import { placedList } from '../city';
import { sway, swayCut } from '../destruction/skin';
import type { Act, Make } from './core';
import { ss, v3 } from './core';
import { falls, follow } from './ult';
import { Rift, route } from './rift';

/** 裂缝沿线碰到的一栋：进、出的里程（米），碰到的那面墙的朝外方向和墙面上那一点 */
interface Cross { a: number; b: number; /** 塌得下来 */ soft: boolean; /** 大楼 */ tall: boolean; at: V3; size: V3; yaw: number; n: V3; hit: V3 }
export const quake: Make = (ctx, core) => {
  core.knob('地裂长度', 1, .4, 2); core.knob('地裂强度', 1, .3, 3); const rift = new Rift(ctx), o = new THREE.Vector3(), d3 = new THREE.Vector3();
  ctx.bus.on('rewind', e => { if (!e.active) swayCut(ctx.time.now); }); ctx.bus.on('reset', () => swayCut(-1e9));
  /** 脚下那层面的高度：站在屋顶、桥面上拍，裂缝就在那层上跑（ult.ts 的 follow），到边为止 */
  let G = (x: number, z: number) => ctx.destruction.groundHeight(x, z);
  /** 顺着真正弯弯曲曲的那条路走一遍，看穿过哪几栋。擦着墙边 2 米内过去也算，那一侧的柱子照断 */
  function crossing(at: (q: number) => V3, L: number) {
    const out: Cross[] = []; for (const p of placedList()) {
      if (!/^(zakkyo|tower|rail_seg)/.test(p.item.a)) continue; const [sx, sy, sz] = p.asset.size, hx = sx / 2 + 2, hz = sz / 2 + 2, c = Math.cos(p.item.yaw), s = Math.sin(p.item.yaw); if (Math.hypot(at(0)[0] - p.item.p[0], at(0)[2] - p.item.p[2]) > L + hx + hz) continue; let a = -1, b = -1, n: V3 = [0, 0, 1], hit: V3 = [0, 0, 0];
      for (let q = 0; q <= L; q += .5) { const w = at(q), rx = w[0] - p.item.p[0], rz = w[2] - p.item.p[2], lx = rx * c - rz * s, lz = rx * s + rz * c; if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue; b = q; if (a >= 0) continue; a = q; const X = hx - Math.abs(lx) < hz - Math.abs(lz), nx = X ? Math.sign(lx) : 0, nz = X ? 0 : Math.sign(lz), fx = X ? nx * sx / 2 : Math.max(-sx / 2, Math.min(sx / 2, lx)), fz = X ? Math.max(-sz / 2, Math.min(sz / 2, lz)) : nz * sz / 2; n = [nx * c + nz * s, 0, -nx * s + nz * c]; hit = [p.item.p[0] + fx * c + fz * s, w[1], p.item.p[2] - fx * s + fz * c]; }
      if (b > a + .4) { const tall = /^tower/.test(p.item.a); out.push({ a, b, soft: !tall || falls(p.asset), tall, at: p.item.p, size: [sx, sy, sz], yaw: p.item.yaw, n, hit }); }
    } return out;
  }
  function go() {
    const k = core.tune('地裂强度'), h = core.hand(), t = core.aim(); let dx = t.point.x - h.x, dz = t.point.z - h.z, l = Math.hypot(dx, dz); if (l < 2) { dx = -Math.sin(ctx.player.yaw); dz = -Math.cos(ctx.player.yaw); l = 1; } dx /= l; dz /= l; G = follow(ctx, ctx.player.pos.y); let L = 44 * core.tune('地裂长度'); { const y = G(h.x, h.z); if (y - (ctx.destruction.groundHeight(h.x, h.z) || 0) > 2.5) for (let q = 1; q < L; q++) if (G(h.x + dx * q, h.z + dz * q) < y - 1.2) { L = Math.max(3, q - .6); break; } }
    const O: V3 = [h.x + dx * .9, G(h.x, h.z), h.z + dz * .9], to: V3 = [O[0] + dx * L, O[1], O[2] + dz * L], v = Math.max(18, L / 1.1), D = ctx.destruction, bus = ctx.bus, fx = ctx.fx, R = ctx.rand, cues: Act['cues'] = [], seed = .05 + .9 * R(), pt = route(O, to, seed), step = L / (pt.length - 1), W = .26 * 2.5 * Math.sqrt(k); // 速度公式和特效 groundCrack 一致，裂口走到哪伤害到哪
    const at = (q: number, y = 0): V3 => { const i = Math.max(0, Math.min(pt.length - 1.001, q / step)), j = Math.floor(i), f = i - j, x = pt[j][0] + (pt[j + 1][0] - pt[j][0]) * f, z = pt[j][1] + (pt[j + 1][1] - pt[j][1]) * f; return [x, G(x, z) + y, z]; };
    const cross = crossing(at, L), inside = (q: number) => cross.some(c => q > c.a + 2 && q < c.b - 2), stop = Math.min(L, ...cross.filter(c => !c.soft).map(c => c.a + 5)); /* 大楼地基硬，裂缝钻进去几米就收 */
    cues.push([0, () => {
      fx.spawn('groundCrack', { pos: O, to, radius: 2.6, intensity: Math.min(1.5, 1.05 * Math.sqrt(k)), seed }); // 先放：同一处的地裂事件会并进来，缝和石块走的是同一条路
      bus.emit('spell', { id: 'quake', phase: 'release', pos: O }); bus.emit('quake', { pos: O, dir: [dx, 0, dz], length: L, strength: Math.min(1.6, .8 + .4 * k) }); bus.emit('shake', { pos: O, amount: .95, duration: .5 });
      fx.spawn('shockwave', { pos: [O[0], O[1] + .1, O[2]], radius: 4.6, intensity: .4 }); ctx.render.decal({ pos: O, normal: [0, 1, 0], radius: 1.5, kind: 'crack', birth: ctx.time.now, grow: .12, seed: R() * 100 });
    }]);
    // 石块：和裂口同时顶起来。分到一段段里写，不挤在出手那一帧；进了楼底就不用了
    for (let i = 1; i < pt.length - 1; i++) { const q = i * step; if (q < 1.2 || q > stop || inside(q)) continue; cues.push([q / v, () => rift.heave(pt, i, ctx.time.now + .01, W, Math.sqrt(k), G)]); }
    for (let q = 1.4; q < stop; q += 2.4) cues.push([q / v, () => D.damage({ shape: 'capsule', pos: at(q - 1.2, .1), to: at(q + 1.2, .1), radius: 2.6, amount: .55 * k, kind: 'quake', impulse: 5.6 * Math.sqrt(k), upBias: 2 })]);
    // 前沿：水柱、火花、溅起的碎块。烟尘在后面自己起
    for (let q = 2.4, i = 0; q < stop; q += 3.9, i++) { if (inside(q)) continue; cues.push([q / v + .01, () => { const p = at(q, .1); fx.spawn('waterSplash', { pos: p, radius: i % 2 ? .8 : 1.3, intensity: i % 2 ? .9 : 1.2 }); if (i % 3 === 1) bus.emit('spark', { pos: p, dir: [dx * .4, 1, dz * .4], count: 34 }); }]); }
    for (let q = 8; q < stop; q += 8) cues.push([q / v, () => bus.emit('shake', { pos: at(q), amount: .55, duration: .45 })]);
    // 事后：缝里往外冒汽；半路上断了一根水管，喷几秒
    for (let i = 0; i < 4; i++) { const q = 3 + (Math.min(stop, 30) - 5) * (i + .3 + .4 * R()) / 4; if (!inside(q)) cues.push([q / v + .9 + .3 * i, () => fx.spawn('steam', { pos: at(q, -.1), radius: .8 + .5 * R(), duration: 7 + 5 * R(), intensity: .45 })]); }
    { const q = 6 + 7 * R(); if (q < stop - 1 && !inside(q)) for (let i = 0; i < 9; i++) cues.push([q / v + .2 + i * .27, () => fx.spawn('waterSplash', { pos: at(q + (R() - .5) * .5, 0), radius: 1.35 - .1 * i, intensity: 1.2 - .1 * i })]); }
    for (const c of cross) {
      const t0 = c.a / v, tw = Math.max(0, t0 - .3), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), tx = -c.n[2], tz = c.n[0], W2 = Math.abs(tx * cs - tz * sn) > .7 ? c.size[0] / 2 : c.size[2] / 2, face = (y0: number, y1: number): [V3, V3] => { // 外墙上随便一点和它的朝外方向
        const side = Math.floor(R() * 4), u = (R() - .5) * .94, lx = side < 2 ? (side ? -.5 : .5) : u, lz = side < 2 ? u : side === 2 ? .5 : -.5, x = lx * c.size[0], z = lz * c.size[2], nx = side < 2 ? Math.sign(lx) : 0, nz = side < 2 ? 0 : Math.sign(lz); return [[c.at[0] + x * cs + z * sn, y0 + (y1 - y0) * R(), c.at[2] - x * sn + z * cs], [nx * cs + nz * sn, 0, -nx * sn + nz * cs]]; };
      // 先抖：楼身跟着晃，灰从墙缝里簌簌往下掉，招牌、空调、玻璃零星脱落
      cues.push([tw, () => { sway(c.at[0], c.at[2], Math.hypot(c.size[0], c.size[2]) / 2 + 2.5, c.size[1], ctx.time.now, (c.tall ? .06 : .15) * Math.sqrt(k), c.tall ? 2.6 : 2.2, c.tall ? 17 : 21); bus.emit('shake', { pos: at((c.a + c.b) / 2), amount: .8, duration: 1.7 }); }]);
      for (let i = 0; i < 16; i++) cues.push([tw + .06 + i * .07, () => { const [p, n] = face(3, c.size[1] * .95); bus.emit('dust', { pos: [p[0] + n[0] * .3, p[1], p[2] + n[2] * .3], radius: .5 + .6 * R(), density: .5, vel: [n[0] * 1.2, -3, n[2] * 1.2] }); if (i % 2 === 0) bus.emit('fracture', { pos: p, size: .35, mat: 'concrete', vel: [n[0] * 1.5, -1, n[2] * 1.5], count: 3 }); }]);
      for (let i = 0; i < 7; i++) cues.push([tw + .1 + i * .13, () => { const [p, n] = face(3.5, c.size[1]); D.damage({ shape: 'sphere', pos: p, radius: 2.2, amount: .55 * k, kind: 'quake', impulse: 1.6, dir: [n[0], -.3, n[2]] }); }]);
      if (c.tall) tower(c, t0, tx, tz, W2); if (!c.soft) continue;
      // 再断：炸心压在地面以下，只够着一层柱脚，不把二层也掀了。裂缝一到楼脚头一排就炸，灰从柱脚往四面喷
      let i = 0; for (let q = c.a + .5; q < c.b + 1; q += 2.6, i++) { const T = t0 + .10 + i * .14, j = i; cues.push([T, () => { D.damage({ shape: 'sphere', pos: at(q, -3), radius: 7, amount: 8 * k, kind: 'quake', impulse: 3.2 }); bus.emit('shake', { pos: at(q), amount: .5, duration: .4 }); }]);
        if (j < 4) cues.push([T + .03, () => { const p = at(q, 1.2); for (const s of [-1, 1]) bus.emit('dust', { pos: [p[0] + tx * s * 2.6 + c.n[0] * (j ? 0 : 1.4), p[1], p[2] + tz * s * 2.6 + c.n[2] * (j ? 0 : 1.4)], radius: 1.7, density: 1, vel: [tx * s * 5 + c.n[0] * 5, 1.5, tz * s * 5 + c.n[2] * 5] }); fx.spawn('debrisSpray', { pos: [p[0] + c.n[0], p[1] - .3, p[2] + c.n[2]], dir: [c.n[0], .35, c.n[2]], radius: 1.4, intensity: 1.2 }); }]); }
    }
    /** 大楼：底下两层外皮整片往外掉，裂口顺着墙往上爬到五六层，大屏闪几下 */
    function tower(c: Cross, t0: number, tx: number, tz: number, half: number) {
      const P = (s: number, y: number, off: number): V3 => [c.hit[0] + tx * s + c.n[0] * off, c.hit[1] + y, c.hit[2] + tz * s + c.n[2] * off], fit = (s: number) => { const x = c.hit[0] + tx * s - c.at[0], z = c.hit[2] + tz * s - c.at[2]; return Math.abs(x * tx + z * tz) < half - .4; };
      for (const [y, dt] of [[1.8, .04], [5.6, .20]] as const) for (let j = -3; j <= 3; j++) { const s = j * 2.7; if (!fit(s)) continue; cues.push([t0 + dt + Math.abs(j) * .055, () => { D.damage({ shape: 'sphere', pos: P(s, y, -.3), radius: 2.9, amount: 2.3 * k, kind: 'quake', impulse: 6.5, dir: [c.n[0], -.1, c.n[2]] }); if (j % 2 === 0) bus.emit('dust', { pos: P(s, y, .9), radius: 1.5, density: .9, vel: [c.n[0] * 4, -1, c.n[2] * 4] }); }]); }
      let s = 0; for (let y = 8.4, i = 0; y < Math.min(c.size[1] - 3, 25); y += 1.75, i++) { s += (R() - .5) * 2.4; const u = s, fork = i > 3 && i % 3 === 1 ? (R() < .5 ? -2.6 : 2.6) : 0; if (!fit(u)) continue; // 往上爬，一路崩开，偶尔分岔
        cues.push([t0 + .24 + i * .085, () => { o.set(...P(u, y, 3)); const w = D.raycast(o, d3.set(-c.n[0], 0, -c.n[2]), 7), p: V3 = w ? v3(w.point) : P(u, y, 0); D.damage({ shape: 'sphere', pos: [p[0] - c.n[0] * .2, p[1], p[2] - c.n[2] * .2], radius: 1.75, amount: 1.9 * k, kind: 'quake', impulse: 4.5, dir: [c.n[0], -.2, c.n[2]] }); if (fork && fit(u + fork)) D.damage({ shape: 'sphere', pos: [p[0] + tx * fork, p[1] + .8, p[2] + tz * fork], radius: 1.4, amount: 1.4 * k, kind: 'quake', impulse: 3, dir: [c.n[0], -.2, c.n[2]] });
          if (i % 2 === 0) bus.emit('dust', { pos: [p[0] + c.n[0], p[1], p[2] + c.n[2]], radius: 1.1, density: .8, vel: [c.n[0] * 3, -1.5, c.n[2] * 3] }); if (i % 4 === 1) bus.emit('spark', { pos: [p[0] + c.n[0] * .4, p[1], p[2] + c.n[2] * .4], dir: [c.n[0], -.3, c.n[2]], count: 40 }); }]); }
      cues.push([t0 + .30, () => { bus.emit('blackout', { pos: [c.hit[0] - c.n[0] * 7, 0, c.hit[2] - c.n[2] * 7], radius: 17, duration: 2 }); ctx.audio.play('metal_groan', { pos: P(0, 8, 0), gain: 1.1, rate: .85 }); bus.emit('shake', { pos: P(0, 1, 0), amount: 1.1, duration: 1.2 }); }]);
      cues.push([t0 + .34, () => bus.emit('impact', { pos: P(0, 1, .5), normal: c.n, energy: 3e5, mat: 'concrete' })]);
    }
    core.play({ id: 'quake', dur: 4, cues: cues.sort((a, b) => a[0] - b[0]), draw(age) { const e = ss(0, .3, age) * ss(3, 1.7, age), low = 1 - ss(.3, .6, ctx.player.pitch); /* 仰着头放时不抬高：一抬，蹲着的人就掉出画面底边 */ core.eye(1.1 * e * low, 1.3 * e, 4 * e, -.075 * e * (.4 + .6 * low)); } }); // 镜头抬高、后退一点，看得见整条缝
  }
  return {
    id: 'quake', name: '지진 균열', cooldown: 1.45,
    press() {
      ctx.player.pose('slam'); ctx.bus.emit('spell', { id: 'quake', phase: 'charge', pos: v3(core.hand()) }); const gait = (ctx.player as unknown as { gait?: { slam: number } }).gait;
      // 等掌心真的贴地；人在空中就等落地。5 秒还没拍到就算了
      const wait: Act = core.play({ id: 'quake', dur: 5, held: true, cues: [], tick(age) { if (age < .12 || (gait ? gait.slam < 0 : age < .3)) return; core.finish(wait); go(); } });
    },
    update() { rift.update(); }, warm: () => [[1.7, go]],
  };
};
