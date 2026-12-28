// 狂风：按住左键先起风（纸片、积水、尘贴地打转），0.7 秒后轰地起柱，跟着准星慢慢走；松手把卷着的东西顺准星甩出去，砸到楼上按大小补伤害，再转两三秒散掉。
// 柱子本身是 volume.ts 里沿视线积分的漏斗，水珠、纸片、小碎块借特效模块 tornado 的那一套（intensity 0 = 只要小东西，不要它的面片）。
// 倒流：位置全程记进 track，按年龄取；倒回去再松开，风从那一刻接着转，按原来松手的时刻散。
import * as THREE from 'three';
import type { FxHandle, V3 } from '../core/contracts';
import { ss, v3, type Act, type Make } from './core';
import { Volumes } from './volume';

const RISE = .7, TAIL = 3, TALL = 8.5, DOWN = new THREE.Vector3(0, -1, 0), O3 = new THREE.Vector3(), D3 = new THREE.Vector3();
interface Storm { act: Act; pos: V3; R: number; vx: number; vz: number; vy: number; track: number[]; rel: number; fx: FxHandle | null; field: number; beat: number; /** 三个探点各自的承托高度 */ sup: V3; probe: number }
export const wind: Make = (ctx, core) => {
  ctx.tuning['狂风强度'] = { value: 1, min: .4, max: 2, label: '광풍 강도' }; ctx.tuning['狂风粗细'] = { value: 3.8, min: 1.5, max: 6, label: '광풍 굵기(m)' };
  const live: Storm[] = [], vol = new Volumes(ctx, 'funnel', 3, 9); let cur: Storm | null = null; const D = ctx.destruction;
  ctx.bus.on('reset', () => { live.length = 0; cur = null; });
  ctx.bus.on('rewind', e => { if (!e.active) { const n = ctx.time.now; for (let i = live.length - 1; i >= 0; i--) if (live[i].act.birth > n) live.splice(i, 1); } });
  const seek = (s: Storm, age: number) => { const q = s.track; let n = q.length - 4; while (n > 0 && q[n] > age) n -= 4; if (n >= 0) { const m = n + 4 < q.length ? n + 4 : n, u = m > n ? Math.max(0, Math.min(1, (age - q[n]) / (q[m] - q[n]))) : 0; for (let k = 0; k < 3; k++) s.pos[k] = q[n + 1 + k] + (q[m + 1 + k] - q[n + 1 + k]) * u; } return n; };
  /** 0..1：起风慢慢上来，松手后落下去 */
  const power = (s: Storm, age: number) => { const up = age < RISE ? .30 * age / RISE : .30 + .70 * Math.min(1, (age - RISE) / 1.1); return age < s.rel ? up : up * .42 * Math.max(0, 1 - (age - s.rel) / (TAIL - .3)); };
  const ring = (s: Storm, r: number, a: number): V3 => { const x = s.pos[0] + Math.cos(a) * r, z = s.pos[2] + Math.sin(a) * r, g = D.groundHeight(x, z) || 0; return [x, Math.max(g, s.pos[1] - 1) + .15, z]; };
  /** 贴地卷起一把纸片树叶：切向加一点向里、向上 */
  const litter = (s: Storm, r: number, k: number, up: number) => { const a = ctx.rand() * 6.283, p = ring(s, r, a), c = Math.cos(a), z = Math.sin(a); ctx.fx.spawn('paper', { pos: p, radius: 2.2, intensity: k, dir: [0, 1, 0], vel: [-z * 7 - c * 3, up, c * 7 - z * 3] }); };
  /** 这一点脚下最近的承托面：楼顶、桥面、地面都算，会动的东西不算 */
  const under = (x: number, y: number, z: number) => { const g = D.groundHeight(x, z) || 0, h = D.raycast(O3.set(x, Math.max(y, g) + 2.2, z), DOWN, 80); return h && h.kind !== 'body' && h.normal.y > .6 ? Math.max(g, h.point.y) : g; };
  /** 准星指着的地方。指着墙就退到墙外，太近就推远，别把自己卷进去。y 是那儿大概多高 */
  const goal: V3 = [0, 0, 0]; const aim = (r: number) => {
    const a = ctx.player.aim(85), P = ctx.player.pos, w = a.normal.y < .5 ? r + .8 : 0; let x = a.point.x + a.normal.x * w - P.x, z = a.point.z + a.normal.z * w - P.z; const d = Math.hypot(x, z) || 1, m = Math.max(r * 2.6, Math.min(70, d)); x *= m / d; z *= m / d; goal[0] = P.x + x; goal[1] = a.hit ? a.point.y : P.y; goal[2] = P.z + z; return goal;
  };
  return {
    id: 'wind', name: '광풍', cooldown: 1.2,
    press() {
      ctx.player.pose('hold', .25); const R = core.tune('狂风粗细'), g = aim(R), y = Math.min(under(g[0], g[1], g[2]), under(g[0] + 1.2, g[1], g[2]), under(g[0], g[1], g[2] + 1.2)), pos: V3 = [g[0], y, g[2]];
      const s: Storm = { act: null as unknown as Act, pos, R, vx: 0, vz: 0, vy: 0, track: [0, ...pos], rel: Infinity, fx: null, field: 0, beat: -1, sup: [y, y, y], probe: 0 }; cur = s; live.push(s); if (live.length > 24) live.shift();
      s.act = core.play({ id: 'wind', dur: Infinity,
        cues: [[RISE * .75, () => { s.fx = ctx.fx.spawn('tornado', { pos: s.pos, radius: R * .6, duration: 3600, intensity: 0 }); }],
          // 起柱：地上轰地炸开一圈
          [RISE, () => { ctx.bus.emit('spell', { id: 'wind', phase: 'release', pos: s.pos }); ctx.bus.emit('shake', { pos: [...s.pos], amount: .8, duration: .55 }); ctx.fx.spawn('groundDust', { pos: [...s.pos], radius: R * 2.6, intensity: .8, color: [.26, .25, .235] }); for (let i = 0; i < 3; i++) litter(s, R * (.6 + i * .5), .6, 6); ctx.fx.spawn('waterSplash', { pos: ring(s, 0, 0), radius: 1.9, intensity: 1.2 }); ctx.render.distort({ pos: s.pos, radius: R * 2, strength: .2, kind: 'ring' }); }]],
        start(age) {
          const n = seek(s, age); if (n >= 0) s.track.length = n + 4; s.vx = s.vz = s.vy = 0; s.beat = Math.floor(age / .3); ctx.bus.emit('spell', { id: 'wind', phase: age < RISE ? 'charge' : 'release', pos: s.pos });
          s.field = D.addField({ type: 'vortex', pos: s.pos, radius: R * 5.6, height: R * 7, strength: .1, hold: R * .9, maxMass: 5200, band: [5.5, 13] });
        },
        stop() { D.removeField(s.field); s.field = 0; ctx.bus.emit('spell', { id: 'wind', phase: 'end', pos: s.pos }); },
        draw(age) { const w = ss(.6, 1.5, age) * (age < s.rel ? 1 : 1 - ss(0, .9, age - s.rel)); if (w > .01) core.eye(.2 * w, .8 * w, 4 * w); }, // 退半步，让柱子整根进画面
        tick(age, dt) {
          const k = core.tune('狂风强度'), pw = power(s, age), now = ctx.time.now; let tx = s.pos[0], ty = s.pos[1], tz = s.pos[2]; if (s === cur) { const q = aim(R); tx = q[0]; ty = q[1]; tz = q[2]; }
          // 慢慢跟：速度有上限、有惯性，路线自己会扭
          const wob = age < RISE ? 0 : 1.5, dx = tx - s.pos[0] + Math.sin(now * .9) * wob, dz = tz - s.pos[2] + Math.cos(now * 1.27) * wob, d = Math.hypot(dx, dz) || 1, v = Math.min(7.5, d * 1.1), e = 1 - Math.exp(-dt * 2.4); s.vx += (dx / d * v - s.vx) * e; s.vz += (dz / d * v - s.vz) * e;
          s.pos[0] += s.vx * dt; s.pos[2] += s.vz * dt; const i = s.probe = (s.probe + 1) % 3; s.sup[i] = under(s.pos[0] + (i === 1 ? 1.2 : 0), Math.max(ty, s.pos[1]), s.pos[2] + (i === 2 ? 1.2 : 0)); // 三个探点取最低的：路灯杆、招牌边这种细东西骗不了它
          const gy = Math.min(s.sup[0], s.sup[1], s.sup[2]), dy = gy - s.pos[1]; s.pos[1] += Math.max(-26 * dt, Math.min(16 * dt, dy * (1 - Math.exp(-dt * 5)))); if (age - s.track[s.track.length - 4] > 1 / 30) s.track.push(age, ...s.pos);
          if (s.field) D.updateField(s.field, age < s.rel ? { pos: s.pos, strength: 34 * k * pw + .01 } : { pos: s.pos, strength: 12 * k * pw + .01, band: undefined }); // 一松手就不再攥着大件，让它们飞出去
          if (s.fx?.alive) s.fx.set({ pos: s.pos, radius: R * (.6 + .45 * Math.min(1, Math.max(0, age - RISE) / 1.6)) });
          // 离得近，人也被往风眼里拽
          if (pw > .3 && age < s.rel) { const P = ctx.player.pos, qx = s.pos[0] - P.x, qz = s.pos[2] - P.z, l = Math.hypot(qx, qz), f = Math.max(0, 1 - l / (R * 4)) * pw * k; if (f > .02 && l > R * 1.1 && Math.abs(P.y - s.pos[1]) < 6) { D3.set((qx / l - qz / l * .5) * f * 2.6 * dt, 0, (qz / l + qx / l * .5) * f * 2.6 * dt); D.moveCapsule(P, D3, .3, 1.75); } }
          if (age > s.rel) return hits(s, age);
          const b = Math.floor(age / .3); if (b === s.beat) return; s.beat = b; ctx.bus.emit('shake', { pos: [...s.pos], amount: age < RISE ? .12 + .1 * age / RISE : .2 + .38 * pw, duration: .75 });
          if (age < RISE + .4) { litter(s, R * (1.6 + ctx.rand()), .55, 2.5); litter(s, R * (.8 + 1.4 * ctx.rand()), .4, 3.5); ctx.fx.spawn('waterSplash', { pos: ring(s, R * (.6 + ctx.rand()), ctx.rand() * 6.283), radius: .7, intensity: .7 }); return; }
          if (b % 2 === 0) { const q = ring(s, R * (.5 + .7 * ctx.rand()), ctx.rand() * 6.283); if (Math.abs(q[1] - s.pos[1]) < 1 && s.pos[1] < 1) ctx.fx.spawn('waterSplash', { pos: q, radius: 1 + .6 * ctx.rand(), intensity: .8 * pw }); } else litter(s, R * (1.4 + ctx.rand()), .32, 4);
          if (b % 3 === 0) // 扯招牌、刮碎窗：只伤挂件和玻璃，墙不动
            D.damage({ shape: 'capsule', pos: [s.pos[0], s.pos[1] + 1, s.pos[2]], to: [s.pos[0], s.pos[1] + R * 5.5, s.pos[2]], radius: R * 2.7, amount: .46 * k * pw, kind: 'wind', impulse: 3 * k * pw, dir: [0, 1, 0] });
        } });
    },
    release(_t, cancel) {
      const s = cur; if (!s) return; cur = null; ctx.player.pose('idle'); const rel = Math.max(ctx.time.now - s.act.birth, RISE + .15), k = core.tune('狂风强度'), R = s.R; s.rel = rel; s.act.dur = rel + TAIL; if (cancel) { s.act.cues.push([rel + .3, () => s.fx?.stop(TAIL - .9)]); return; }
      const cast = core.aim(110), to = v3(cast.point); thrown.set(s, { to, n: 0, at: 0 });
      s.act.cues.push([rel + .03, () => {
        ctx.player.pose('cast'); const p = s.pos, dx = to[0] - p[0], dz = to[2] - p[2], l = Math.hypot(dx, dz), P = ctx.player.pos, ax = l > 4 ? dx / l : (p[0] - P.x) / (Math.hypot(p[0] - P.x, p[2] - P.z) || 1), az = l > 4 ? dz / l : (p[2] - P.z) / (Math.hypot(p[0] - P.x, p[2] - P.z) || 1), up = Math.max(-.25, Math.min(.5, (to[1] - p[1] - 9) / Math.max(l, 12) + .16));
        // 顺着准星甩：先整团推出去，不是四散
        D.damage({ shape: 'sphere', pos: [p[0], p[1] + 8, p[2]], radius: R * 6.5, amount: .12, kind: 'wind', impulse: 46 * k, dir: [ax, up, az] }); ctx.bus.emit('shake', { pos: [...p], amount: .95, duration: .6 }); ctx.fx.spawn('groundDust', { pos: [...p], radius: R * 2.4, intensity: .55, color: [.27, .26, .24] });
        for (let i = 0; i < 5; i++) { const a = i * 1.257 + ctx.rand(), q = ring(s, R * .8, a); ctx.fx.spawn('paper', { pos: [q[0], q[1] + 2 + 5 * ctx.rand(), q[2]], radius: 2, intensity: .4, dir: [ax, .3, az], vel: [ax * 13 + Math.cos(a) * 3, 2, az * 13 + Math.sin(a) * 3] }); }
      }], [rel + .5, () => s.fx?.stop(TAIL - 1.1)]);
    },
    charge: () => cur ? Math.min(1, (ctx.time.now - cur.act.birth) / 2) : 0,
    update() {
      if (ctx.time.rewinding) for (const s of live) { const a = ctx.time.now - s.act.birth; if (a >= 0 && a <= s.act.dur) seek(s, a); }
      let n = 0; for (let i = live.length - 1; i >= 0; i--) {
        const s = live[i], age = ctx.time.now - s.act.birth; if (age <= 0 || age > s.act.dur || n >= vol.mesh.length) continue; const m = vol.mesh[n], p = s.pos, R = s.R, H = R * TALL, k = Math.sqrt(core.tune('狂风强度')), out = age < s.rel ? 0 : (age - s.rel) / TAIL;
        const grow = ss(.42, 1.25, age), w = R * (.80 + .20 * ss(RISE, 2.2, age)) * (1 + .5 * out) * (.9 + .1 * k), wet = p[1] < 1 && D.groundHeight(p[0], p[2]) < 1 ? 1 : 0; m.visible = true;
        vol.v3(n, 'uBase').set(p[0], p[1], p[2]); vol.v4(n, 'uF').set(age, (1 - ss(.12, 1, out)) * Math.min(1.25, k), H, w); vol.v4(n, 'uG').set(grow * 1.05, R * .85, wet, ss(.05, .75, age) * (1 - ss(.2, .8, out)));
        vol.v3(n, 'uLo').set(p[0] - R * 3.4, p[1] - .2, p[2] - R * 3.4); vol.v3(n, 'uHi').set(p[0] + R * 3.4, p[1] + Math.max(5, H * 1.06 * Math.min(1, grow * 1.3 + .05)), p[2] + R * 3.4); n++;
      }
      while (n < vol.mesh.length) vol.mesh[n++].visible = false;
    },
  };
  /** 甩出去的车和大件撞上东西：按大小补一记，墙会破 */
  function hits(s: Storm, age: number) {
    const h = thrown.get(s); if (!h || age > s.rel + 2.2 || h.n >= 7 || age < h.at) return; h.at = age + .05; const p = s.pos, m: V3 = [(p[0] + h.to[0]) / 2, (p[1] + h.to[1]) / 2 + 3, (p[2] + h.to[2]) / 2];
    for (const b of D.nearbyBodies(m, Math.min(45, Math.hypot(h.to[0] - p[0], h.to[2] - p[2]) / 2 + 14), 160)) {
      const v = Math.hypot(b.vel[0], b.vel[1], b.vel[2]); if (b.size < 1 || v < 9) continue; D3.set(b.vel[0] / v, b.vel[1] / v, b.vel[2] / v); const q = D.raycast(O3.set(b.pos[0] + D3.x * b.size * .9, b.pos[1] + D3.y * b.size * .9, b.pos[2] + D3.z * b.size * .9), D3, 1.2 + v * .05); if (!q || q.kind === 'body' || q.kind === 'ground') continue;
      const c = v3(q.point), n = v3(q.normal), e = Math.min(2.6, b.size) * Math.min(1.4, v / 20); h.n++; h.at = age + .09; ctx.bus.emit('shake', { pos: c, amount: .34 * e, duration: .45 }); ctx.bus.emit('impact', { pos: c, normal: n, energy: 1.2e5 * e * e, mat: b.mat }); ctx.bus.emit('dust', { pos: [c[0] + n[0], c[1] + n[1], c[2] + n[2]], radius: 1 + e, density: .8, vel: [n[0] * 4, 1, n[2] * 4] });
      D.damage({ shape: 'sphere', pos: [c[0] - n[0] * .4, c[1], c[2] - n[2] * .4], radius: 1.5 + .9 * e, amount: 1.15 * e * core.tune('狂风强度'), kind: 'crush', impulse: 6, dir: v3(D3) }); break;
    }
  }
};
const thrown = new WeakMap<Storm, { to: V3; n: number; at: number }>();
