// 火龙卷：按住起风，火从地面被抽上去拧成火柱，跟着准星走。遇到楼停在墙外，火舌贴着墙往上爬，一扇扇窗点着、一片片熏黑，墙真塌穿了才往里挤。
// 松手：柱子猛地一缩，炸开一圈火浪，把卷着的东西甩出去，剩下的拔地散掉，余烬往下飘。
import type { Act, Make } from './core';
import type { FxHandle, FxParams, V3 } from '../core/contracts';
import { buildings, clamp, groundAt, mix, ss, surface, walls, windows, type Wall, type Win } from './ult';
import { field } from './field';
import { Inferno } from './inferno';

const IGNITE = .75, LEAST = 2.4, LONGEST = 10, SQUEEZE = .85, FADE = 1.9, BIG = 5.2, KEEP = 1.22;
interface Storm { a: Act; /** 收尾开始的年龄 */ out: number; pos: V3; /** 走过的路：年龄,x,y,z,已走米数 */ log: number[]; vx: number; vz: number; field: number; wind: FxHandle | null; fire: FxHandle | null; beat: number; seed: number; /** 刚探到的墙，几帧里攒一圈 */ near: { w: Wall; t: number }[]; /** 贴着墙烤了多久 */ lean: number; /** 点过的窗、熏过的墙：哪一处、几时 */ lit: Map<string, number>; flames: number; turn: number }
export const firestorm: Make = (ctx, core) => {
  field(ctx, core); const column = new Inferno(ctx); core.knob('火龙卷粗细', 1, .5, 1.6); let cur: Storm | null = null; const all: Storm[] = [], D = () => ctx.destruction;
  const size = (s: Storm, t: number) => { const g = 1.5 + (BIG * core.tune('火龙卷粗细') - 1.5) * ss(IGNITE, IGNITE + 1.9, t), u = clamp((t - s.out) / SQUEEZE); return mix(g, g * .34, u * u * (3 - 2 * u)); };
  /** 走过的地上留一条烧过的弧线，隔一段留一小片火（不带灯，灯只跟着柱子） */
  function mark(s: Storm, n: number, R: number) {
    const p: V3 = [...s.pos]; ctx.render.decal({ pos: p, normal: [0, 1, 0], radius: R * 1.05, kind: 'scorch', birth: ctx.time.now, grow: .8, seed: (s.seed + n * .137) % 1 });
    const a = n * 2.4 + s.seed * 6, r = R * (.25 + .5 * Math.abs(Math.sin(n * 1.7))), x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r, q: V3 = [x, surface(ctx, x, z, p[1] + 1.5), z]; if (n % 6 === 3) ctx.bus.emit('ignite', { pos: q, radius: 1, duration: 11 }); else if (n % 2 === 0) ctx.fx.spawn('fire', { pos: q, radius: .7 + .7 * Math.abs(Math.sin(n * 2.9)), duration: 8 + 4 * Math.abs(Math.sin(n * 1.1)), intensity: 0 });
  }
  const once = (s: Storm, k: string) => { const now = ctx.time.now, t = s.lit.get(k); if (t !== undefined && t <= now) return false; s.lit.set(k, now); return true; };
  /** 一扇窗着了：火舌从窗洞里往外舔、往上卷，上方熏出一条黑。楼板没了火就灭 */
  function flame(s: Storm, w: Win) {
    const k = s.flames++, h = ctx.rand(), dur = 12 + 6 * h, base: V3 = [w.p[0] + w.n[0] * .12, w.p[1] - w.h * .85, w.p[2] + w.n[2] * .12]; let f: FxHandle | null = null, sm: FxHandle | null = null, at = 0;
    core.play({ id: 'firestorm', dur: dur + 1, cues: [[.02, () => { f = ctx.fx.spawn('fire', { pos: base, radius: Math.min(1.3, w.w * 1.05 + .35), duration: dur, intensity: k < 2 ? 1.5 : 0, vel: [w.n[0], 0, w.n[2]] }); if (k % 3 === 0) ctx.audio.play('fire_ignite', { pos: base, gain: .8, rate: .9 + .3 * h }); }], [.5, () => ctx.render.decal({ pos: [w.p[0], w.p[1] + w.h + 1.3, w.p[2]], normal: w.n, radius: 1.9 + .6 * h, kind: 'scorch', birth: ctx.time.now, grow: 4 })], [1.2, () => { if (k === 1 || k === 6) sm = ctx.fx.spawn('smokeColumn', { pos: [base[0] + w.n[0] * .5, base[1] + 1.6, base[2] + w.n[2] * .5], radius: .34, duration: dur - 1, intensity: .5 }); }]],
      tick(t) { if (t < at + .35 && t > at) return; at = t; if (D().standing?.(w.id, w.slab) === false) { f?.stop(.5); sm?.stop(1.5); } } });
  }
  /** 火燎过的立面：够得着的窗挨个点着，墙上熏黑，由低到高往上走 */
  function lick(s: Storm, t: number, R: number) {
    const [x, y, z] = s.pos, reach = R * 2.1, high = y + 3 + 7 * (t - IGNITE); let best: Win | null = null, bs = -1e9;
    if (s.flames < 8) { for (const h of buildings()) { if (Math.hypot(h.p[0] - x, h.p[2] - z) > 24) continue; for (const w of windows(h)) { const dx = x - w.p[0], dz = z - w.p[2], d = dx * w.n[0] + dz * w.n[2], q = Math.hypot(dx, dz); if (d < 0 || q > reach || w.p[1] > high || w.p[1] < y) continue; const k = `w${w.id}:${w.p[0].toFixed(1)},${w.p[1].toFixed(1)},${w.p[2].toFixed(1)}`, l = s.lit.get(k); if (l !== undefined && l <= ctx.time.now) continue; const v = -q * .3 - w.p[1] * .12 + 2.5 * Math.abs(Math.sin(w.p[0] * 7.1 + w.p[1] * 3.3 + s.seed * 50)); if (v > bs) { bs = v; best = w; } } } if (best) { const w = best as Win; once(s, `w${w.id}:${w.p[0].toFixed(1)},${w.p[1].toFixed(1)},${w.p[2].toFixed(1)}`); flame(s, w); } }
    for (const { w } of s.near) { const c = Math.round((w.p[0] * w.n[2] - w.p[2] * w.n[0]) / 4.5), f = Math.floor((high - y) / 5.5); for (let k = 0; k <= Math.min(f, 3); k++) if (once(s, `s${c}:${k}:${Math.round(Math.atan2(w.n[0], w.n[2]) * 2)}`)) { ctx.render.decal({ pos: [w.p[0], y + 2.2 + k * 5.2, w.p[2]], normal: w.n, radius: 4.1, kind: 'scorch', birth: ctx.time.now, grow: 2.2 }); return; } } // 一拍只熏一块
  }
  ctx.bus.on('reset', () => { cur = null; all.length = 0; });
  ctx.bus.on('rewind', e => { if (e.active) { cur = null; return; } const now = ctx.time.now; for (let i = all.length - 1; i >= 0; i--) { const s = all[i], t = now - s.a.birth; if (t < 0) { all.splice(i, 1); continue; } const L = s.log; while (L.length > 5 && L[L.length - 5] > t) L.length -= 5; if (L.length) { s.pos[0] = L[L.length - 4]; s.pos[1] = L[L.length - 3]; s.pos[2] = L[L.length - 2]; } s.vx = s.vz = 0; s.near.length = 0; s.beat = Math.floor(t / .24); let n = 0; for (const [k, q] of s.lit) if (q > now) s.lit.delete(k); else if (k[0] === 'w') n++; s.flames = n; if (s.out > t) { s.out = Math.max(t + .5, IGNITE + 1.2); s.a.dur = s.out + FADE; s.a.cues.length = 3; ending(s); } } }); // 倒回到它还在转的时候：手已经不在了，再转半秒自己散
  function ending(s: Storm) {
    const T = s.out, ring = (r: number, n: number, a0: number, k: number) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, x = s.pos[0] + Math.cos(a) * r, z = s.pos[2] + Math.sin(a) * r, y = surface(ctx, x, z, s.pos[1] + 1.5); if (Math.abs(y - s.pos[1]) < 2) ctx.fx.spawn('fire', { pos: [x, y, z], radius: 1.5 * k, duration: .28 + .2 * ctx.rand(), intensity: 0 }); } };
    s.a.cues.push([T, () => { ctx.player.pose('cast'); ctx.audio.play('whoosh', { pos: s.pos, gain: 2.4, rate: .5 }); }],
      // 一缩之后：火浪贴地推出去，卷着的东西全甩开
      [T + SQUEEZE, () => { const p = s.pos; ctx.bus.emit('spell', { id: 'firestorm', phase: 'end', pos: s.pos }); ctx.fx.spawn('fireball', { pos: [p[0], p[1] + 1.5, p[2]], radius: 4.6, intensity: .9, dark: true } as FxParams); ctx.lights.flash({ pos: [p[0], p[1] + 3, p[2]], color: [1, .55, .22], intensity: 5200, range: 44, duration: .9, curve: t => Math.exp(-t * 5), shadow: true }); /* 自己先放一团不留烟的，事件就不再出大黑烟，看得见烧过的墙 */ ctx.bus.emit('explosion', { pos: [p[0], p[1] + 1.5, p[2]], radius: 6.5, strength: .9 }); ctx.bus.emit('shake', { pos: [...p], amount: 1.3, duration: .8 }); s.fire?.stop(.9); }],
      [T + SQUEEZE + .02, () => { const p = s.pos; D().damage({ shape: 'sphere', pos: [p[0], p[1] + 5, p[2]], radius: 20, amount: .24, kind: 'wind', impulse: 27, upBias: .22 }); ring(4.5, 7, s.seed * 6, 1); }],
      [T + SQUEEZE + .07, () => ring(7.6, 9, s.seed * 9, .85)], [T + SQUEEZE + .13, () => ring(11, 11, s.seed * 4, .6)],
      [T + SQUEEZE + .05, () => ctx.fx.spawn('embers', { pos: [s.pos[0], s.pos[1] + 14, s.pos[2]], radius: 10, intensity: 4, duration: 3.5, vel: [0, -1, 0] })],
      [T + SQUEEZE + .7, () => ctx.fx.spawn('embers', { pos: [s.pos[0], s.pos[1] + 7, s.pos[2]], radius: 13, intensity: 3, duration: 3, vel: [0, -1, 0] })]); s.a.cues.sort((a, b) => a[0] - b[0]);
  }
  return {
    id: 'firestorm', name: '불 회오리', cooldown: 7,
    press() {
      const G = groundAt(ctx, core.aim(110), BIG * KEEP + .5, 34, 17, 7.5);
      const s: Storm = { a: null as never, out: Infinity, pos: G, log: [], vx: 0, vz: 0, field: 0, wind: null, fire: null, beat: 0, seed: ctx.rand(), near: [], lean: 0, lit: new Map(), flames: 0, turn: 0 };
      s.a = core.play({ id: 'firestorm', dur: Infinity, cues: [
        [0, () => { ctx.player.pose('hold', 0); ctx.bus.emit('spell', { id: 'firestorm', phase: 'charge', pos: s.pos }); s.wind = ctx.fx.spawn('tornado', { pos: s.pos, radius: 2.6, duration: 120 }); ctx.fx.spawn('paper', { pos: [s.pos[0], s.pos[1] + .3, s.pos[2]], radius: 4, intensity: 1.5, vel: [0, 3, 0] }); }],
        [IGNITE, () => { ctx.bus.emit('spell', { id: 'firestorm', phase: 'release', pos: s.pos }); s.fire = ctx.fx.spawn('fireTornado', { pos: s.pos, radius: BIG, duration: 120, vel: [1.1, 0, 0] }); s.fire.set({ radius: size(s, IGNITE) }); for (let k = 0; k < 6; k++) { const a = k * 1.047 + s.seed * 6, x = s.pos[0] + Math.cos(a) * 2.8, z = s.pos[2] + Math.sin(a) * 2.8; ctx.fx.spawn('fire', { pos: [x, surface(ctx, x, z, s.pos[1] + 1.5), z], radius: 1.5, duration: .6, intensity: 0 }); } ctx.bus.emit('shake', { pos: s.pos, amount: 1, duration: .9 }); }],
        [IGNITE + .5, () => s.wind?.stop(1.4)],
      ],
      start: () => { s.field = D().addField({ type: 'vortex', pos: s.pos, radius: 14, height: 38, strength: 12, maxMass: 3600 }); }, stop: () => { D().removeField(s.field); },
      tick(t, dt) {
        const R = size(s, t), u = clamp((t - s.out) / SQUEEZE), held = cur === s, now = ctx.time.now;
        if (held) ctx.player.pose('hold', clamp(t / 1.6));
        if (t < s.out) { // 跟准星：有惯性，越大越慢
          let wx = 0, wz = 0; if (held) { const g = groundAt(ctx, core.aim(110), R * KEEP + .5, 62, 12, 7.5), dx = g[0] - s.pos[0], dz = g[2] - s.pos[2], l = Math.hypot(dx, dz) || 1, v = Math.min(17, l * 2.2); wx = dx / l * v; wz = dz / l * v; } const k = 1 - Math.exp(-dt * 3.2); s.vx += (wx - s.vx) * k; s.vz += (wz - s.vz) * k;
          // 离墙不许近过 1.2 倍半径。一帧探四个方向、两种高度轮着来，攒四分之一秒；墙塌穿了射线打到更里面，自然就能往里挤
          s.turn += .381966; const keep = R * KEEP; for (const w of walls(ctx, s.pos, (s.turn * 7 | 0) & 1 ? 2.6 : 8.4, 4, keep + 1.2, s.turn % 1)) if (w.kind !== 'ground') s.near.push({ w, t: now }); while (s.near.length && now - s.near[0].t > .25) s.near.shift(); let touch = false;
          for (const { w } of s.near) { const d = (s.pos[0] - w.p[0]) * w.n[0] + (s.pos[2] - w.p[2]) * w.n[2], pen = keep - d; if (pen < 0) continue; touch = true; const into = s.vx * w.n[0] + s.vz * w.n[2], push = Math.min(7, pen * 3.5); if (into < push) { s.vx += w.n[0] * (push - into) * .5; s.vz += w.n[2] * (push - into) * .5; } }
          s.lean = touch ? s.lean + dt : Math.max(0, s.lean - dt * .5);
          s.pos[0] += s.vx * dt; s.pos[2] += s.vz * dt; s.pos[1] = mix(s.pos[1], surface(ctx, s.pos[0], s.pos[2], s.pos[1] + 2), 1 - Math.exp(-dt * 6));
        } else if (t > s.out + SQUEEZE) s.pos[1] += dt * 30 * clamp((t - s.out - SQUEEZE) / .9) ** 1.5; // 拔地
        const L = s.log, n = L.length, went = n ? L[n - 1] + Math.hypot(s.pos[0] - L[n - 4], s.pos[2] - L[n - 2]) : 0; if (!n || t - L[n - 5] > 1 / 40) L.push(t, s.pos[0], s.pos[1], s.pos[2], went);
        if (t > IGNITE + .4 && t < s.out && n && Math.floor(went / 3.4) !== Math.floor(L[n - 1] / 3.4) || (n && t > IGNITE + .5 && L[n - 5] <= IGNITE + .5)) mark(s, Math.floor(went / 3.4), R);
        s.wind?.set({ pos: s.pos }); s.fire?.set({ pos: s.pos, radius: R, intensity: 1 + 1.7 * u });
        D().updateField(s.field, { pos: s.pos, radius: 4 + R * 1.9, strength: t > s.out + SQUEEZE ? .01 : 12 + 27 * ss(IGNITE, IGNITE + 1.6, t) });
        const b = Math.floor(t / .24); if (b === s.beat) return; s.beat = b; if (t < IGNITE + .2 || u > .5) return;
        const [x, y, z] = s.pos, H = Math.min(R * 5, 24);
        if (b % 2) D().damage({ shape: 'capsule', pos: [x, y + 1, z], to: [x, y + H, z], radius: R * 2.35, amount: b % 4 === 1 ? 1.05 : .58, kind: 'heat', impulse: 0 }); // 熏黑、烤裂，墙不倒。小于 0.6 的不记伤痕：主线程记一遍要十来毫秒，一秒记一次就够
        else { D().damage({ shape: 'capsule', pos: [x, y + 1, z], to: [x, y + H, z], radius: R * 1.9, amount: .62, kind: 'wind', impulse: 2.2, upBias: .7 }); // 扯招牌、刮碎窗
          // 贴着同一面墙烤够两秒，烤酥了的外墙才一片片往里塌
          if (s.lean > 1.8 && s.near.length) { const w = s.near[(b >> 1) % s.near.length].w; D().damage({ shape: 'sphere', pos: [w.p[0], y + 2 + (b * 2.7) % 9, w.p[2]], radius: 3.6, amount: 2.1, kind: 'wind', impulse: 5, dir: [-w.n[0] * .4, .5, -w.n[2] * .4] }); } }
        if (b % 2) ctx.bus.emit('shake', { pos: s.pos, amount: .5, duration: 1 }); if (b % 2 === 0) lick(s, t, R);
        if (s.out === Infinity && t > LONGEST) { s.out = t; s.a.dur = t + FADE; ending(s); if (held) cur = null; }
      } }); cur = s; all.push(s); if (all.length > 6) all.shift();
    },
    release(_t, cancel) { const s = cur; if (!s) return; cur = null; if (ctx.time.rewinding) return; const t = ctx.time.now - s.a.birth; if (cancel && t < IGNITE) { s.wind?.stop(.6); core.finish(s.a); s.out = t; return; } if (s.out < Infinity) return; s.out = Math.max(t, LEAST); s.a.dur = s.out + FADE; ending(s); },
    charge: () => cur ? clamp((ctx.time.now - cur.a.birth) / 3.3) : 0,
    update() { column.begin(); },
  };
};
