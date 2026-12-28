// 爆炎：掌心一亮、空气一缩，压成一团火推出去，命中处爆开。单击一发；按住蓄力分三级，半径最大约 2.2 倍，雨水和小石子被吸到掌心。
// 破坏分层：中心炸穿 → 近处掀翻 → 玻璃按冲击波走到的时刻一圈圈碎。车身被打烂的车零点几秒后殉爆、起火（不管是谁打烂的），火跟着烧焦的车架走。
import * as THREE from 'three';
import type { V3 } from '../core/contracts';
import { placedList } from '../city';
import type { Act, Make } from './core';
import { Track, clamp, ss, v3 } from './core';

const WIND = 0.07, SPEED = 115, WAVE = 62, FULL = 1.5, CLICK = 0.16, STEP = [.5, 1.05, CLICK + FULL];
const grow = (age: number) => { const c = clamp((age - CLICK) / FULL, 0, 1); return c * (2 - c); };
/** 蓄力的三级：到点猛地跳一下，不是慢慢变 */
const jump = (age: number) => (ss(STEP[0], STEP[0] + .07, age) + ss(STEP[1], STEP[1] + .07, age) + ss(STEP[2], STEP[2] + .07, age)) / 3;
/** 每一级刚跳上去那一下的冲劲 */
const punch = (age: number) => { let p = 0; for (const t of STEP) if (age > t) p += Math.exp(-(age - t) * 9); return p; };
/** 按住时掌上那团火多大：蓄满直径五十来厘米，一只手托得住 */
const held = (age: number) => 1.25 * (.050 + .035 * grow(age) + .055 * jump(age) + .035 * punch(age)) * ss(0, .06, age);
/** 火托在指尖上方多高：镜头在背后，贴着掌心就整个让手背和小臂挡住了。刚点着时火小，再多抬一点 */
const above = (age: number) => held(age) * .64 + .05 * ss(0, .1, age) * (1 - ss(.3, .6, age));
export const blast: Make = (ctx, core) => {
  core.knob('爆炸力度', 1, 0.3, 3); core.knob('蓄力倍数', 2.2, 1, 3);
  const hv = new THREE.Vector3(), dl = new THREE.Vector3(), P: V3 = [0, 0, 0]; let cur: Act | null = null, lastT = -99; const lastP: V3 = [0, 0, 0];

  /** 按住时掌心那团火 */
  function hold() {
    const track = new Track(), P0: V3 = v3(core.palm(hv, .04)), hum: V3 = [...P0], foot: V3 = [0, 0, 0]; let light: { stop(): void } | null = null, told = false; const hums: { stop(f?: number): void }[] = [];
    /** 上一级：脚边的积水被压出一圈，碎石蹦起来，镜头一顿，低频加厚 */
    const up = (n: number) => () => {
      const p = ctx.player.pos, g = ctx.destruction.groundHeight(p.x, p.z); foot[0] = p.x; foot[1] = g; foot[2] = p.z; if (p.y - g < .5) { ctx.fx.spawn('shockwave', { pos: [p.x, g + .05, p.z], radius: 1.7 + .9 * n, intensity: .30 + .10 * n }); ctx.fx.spawn('groundDust', { pos: [p.x, g, p.z], radius: 1.4 + .5 * n, intensity: .16 }); }
      ctx.fx.spawn('sparks', { pos: [...hum], dir: [0, 1, 0], radius: .3, intensity: .16 + .16 * n }); ctx.bus.emit('shake', { pos: v3(p), amount: .10 + .10 * n, duration: .3 });
      ctx.audio.play('fire_ignite', { pos: hum, gain: .35 + .2 * n, rate: 1.25 - .2 * n }); if (n < 2) hums.push(ctx.audio.play('gravity_loop', { pos: hum, gain: .22 + .16 * n, rate: .62 + .22 * n, loop: true })); else { ctx.audio.play('metal_hit', { pos: hum, gain: .5, rate: 1.7 }); ctx.audio.play('sub_boom', { pos: hum, gain: .4, rate: 1.5 }); } // 蓄满：一声清楚的“咔”
    };
    const rumble: [number, () => void][] = []; for (let t = .4; t < 12; t += .35) rumble.push([t, () => ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: .05 + .20 * clamp((t - .4) / 1.3, 0, 1), duration: .5 })]);
    const a: Act = core.play({ id: 'blast', dur: 30, held: true, cues: [...rumble, [STEP[0], up(0)] as [number, () => void], [STEP[1], up(1)] as [number, () => void], [STEP[2], up(2)] as [number, () => void]].sort((a, b) => a[0] - b[0]),
      start() { light?.stop(); light = ctx.lights.flash({ pos: P0, color: [1, .52, .2], intensity: 1, range: 24, duration: 30, curve: g => (14 + 90 * grow(g) + 460 * jump(g) + 260 * punch(g)) * ss(0, .07, g) * (1 + .12 * Math.sin(g * 47) + .08 * Math.sin(g * 83 + 1)) }); },
      // 倒流收掉以后骨架会再调一次：声音和灯会把“停在以后”撤销成没停，所以每次都要真的再停一遍，不能只在第一次发 end
      stop() { light?.stop(); for (const h of hums) h.stop(.12); if (told) ctx.bus.emit('spell', { id: 'blast', phase: 'end', pos: hum }); },
      tick(age) { const c = grow(age); if (age > CLICK) { if (!told) { told = true; ctx.bus.emit('spell', { id: 'blast', phase: 'charge', pos: hum }); } ctx.player.pose('hold', c * .55); } },
      draw(age) {
        const now = ctx.time.now; if (!ctx.time.rewinding) { core.palm(hv, .02 + held(age) * .76); hv.y += above(age); track.put(now, hv.x, hv.y, hv.z); } track.at(now, P0); hum[0] = P0[0]; hum[1] = P0[1]; hum[2] = P0[2];
        const c = grow(age), j = jump(age), k = punch(age), r = held(age) * (1 + (.05 + .05 * j) * Math.sin(age * (39 + 26 * j))); core.kit.fire(P0[0], P0[1], P0[2], r, .6 + .3 * c + 1.1 * j + .8 * k, 0, 1, 0, .5 + c * .5, .37);
        if (c > .01) { const g = ctx.destruction.groundHeight(P0[0], P0[2]); core.kit.motes(0, { pos: P0, radius: 1.5 + 1.6 * c + 1.6 * j, amount: ss(0, .35, c) * (.5 + .5 * j), ground: g, size: 1 + .5 * j, warm: 1, since: a.birth + CLICK, period: .75 - .2 * j, stop: r * 1.4 }); ctx.render.distort({ pos: P0, radius: .5 + 1.2 * c, strength: 1.1 * ss(0, .4, c) + .6 * j, kind: 'haze' }); ctx.render.distort({ pos: P0, radius: .30 + .40 * c, strength: -.30 * c, kind: 'lens' }); }
        core.eye(0, -.22 * c - .16 * j + .05 * k, -1.5 * c - 3 * j + 1.2 * k); // 镜头慢慢凑近，每一级往里一顿
      } }); return a;
  }

  /** 出手：缩一下 → 飞出去 → 炸。s 是半径倍数 */
  function fire(s: number, lift = 0) {
    const from: V3 = [0, 0, 0], to: V3 = [0, 0, 0], n: V3 = [0, 1, 0], lamp: V3 = [0, 0, 0], palm = new Track(), dir: V3 = [0, 0, 0], r = .16 + .14 * (s - 1), big = clamp((s - 1) / 1.2, 0, 1), r0 = .085 + .08 * big, blown = new Track(), B: V3 = [0, 0, 0]; /* r 是飞出去以后的大小，r0 是还在掌前压着的大小 */ let wall = false, solid = false, fly = -1;
    ctx.player.pose('cast');
    core.play({ id: 'blast', dur: 3, cues: [[WIND, function (this: void) {
      if (fly < 0) { // 目标只定一次：倒流回来再放，还是这一发
        const h = core.palm(hv, .02 + r0 * .9); let t = core.aim(90); if (!t.hit) t = core.aim(48); /* 朝天打：近一点炸，看得清 */ v3to(from, h); v3to(to, t.point); v3to(n, t.normal); solid = !!t.hit; wall = solid && Math.abs(n[1]) < .5; const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1; for (let k = 0; k < 3; k++) dir[k] = (to[k] - from[k]) / d; fly = d / SPEED; const T = WIND + fly;
         // 玻璃分四圈碎。刚在同一处炸过的，近圈早碎光了，只补最外一圈，省得物理线程白扫几遍
        const again = ctx.time.now - lastT < 1.5 && Math.hypot(to[0] - lastP[0], to[1] - lastP[1], to[2] - lastP[2]) < 7; lastT = ctx.time.now; cp(lastP, to); burst(a.cues, T, s, to, n, wall, solid, again); for (const q of again ? [24] : [8, 13.5, 20.5, 30]) { const R = q * Math.pow(s, .55); a.cues.push([T + (R - 4) / WAVE, () => ctx.destruction.damage({ shape: 'sphere', pos: [to[0] + n[0], to[1] + n[1], to[2] + n[2]], radius: R * 2, amount: .2, kind: 'crush', impulse: 0 })]); } a.cues.sort((x, y) => x[0] - y[0]);
      }
      cp(lamp, from); ctx.lights.flash({ pos: lamp, color: [1, .56, .22], intensity: 700 * s * s, range: 18 + 6 * s, duration: fly + .02 });
      ctx.bus.emit('spell', { id: 'blast', phase: 'release', pos: [...from] }); ctx.bus.emit('shake', { pos: [...from], amount: .16 * s + .2 * big, duration: .18 + .12 * big }); if (big > .4) ctx.audio.play('sub_boom', { pos: [...from], gain: .5 * big, rate: 1.25 });
      ctx.fx.spawn('embers', { pos: [...from], radius: .2, intensity: .25 * s, duration: .1 });
    }]],
      tick(age, dt) { // 蓄满的一发有后坐：人被推着退半步
        const u = age - WIND; if (big < .25 || u < 0 || u > .2 || fly < 0 || ctx.player.pos.y - ctx.destruction.groundHeight(ctx.player.pos.x, ctx.player.pos.z) > .4) return; const w = 3.4 * big * (1 - u / .2) * Math.max(dt, 0), l = Math.hypot(dir[0], dir[2]) || 1; ctx.destruction.moveCapsule(ctx.player.pos, dl.set(-dir[0] / l * w, -.01, -dir[2] / l * w), .30, 1.70);
      },
      draw(age) {
        { const u = age - WIND, k = (.35 + .65 * big) * (u < 0 ? 0 : ss(0, .035, u) * Math.exp(-u * 7)); core.eye(.02 * k, .55 * k, 5.5 * k, .012 * k); } // 出手的后坐：镜头往后一弹，视角张开再收
        if (age < WIND) { if (!ctx.time.rewinding) { core.palm(hv, .02 + r0 * (1.3 - .5 * age / WIND)); hv.y += lift * (1 - ss(0, WIND * .8, age)); palm.put(ctx.time.now, hv.x, hv.y, hv.z); } palm.at(ctx.time.now, P); const u = age / WIND; core.kit.fire(P[0], P[1], P[2], r0 * (1.3 - .5 * u), .9 + 2.4 * u * u, 0, 1, 0, .3, .37); ctx.render.distort({ pos: P, radius: .6 * s * (1.15 - u), strength: .55 * u, kind: 'ring' }); return; }
        const u = age - WIND; if (u < .16 && fly >= 0) { const q = u / .16; /* 出手那口火和气浪环跟着掌心走：人横着跑时留在原地就成了从后脑勺冒出来 */ if (!ctx.time.rewinding) { core.palm(hv, .02 + r0 * .9); blown.put(ctx.time.now, hv.x, hv.y, hv.z); } blown.at(ctx.time.now, B); ctx.render.distort({ pos: B, radius: .3 + 2.2 * s * q, strength: .42 * (1 - q) * (1 - q), kind: 'ring' }); const e = r0 * (1 + 1.6 * q), f = e * 1.4 * q; /* 掌前那口火往前喷着散，不往后裹住手 */ core.kit.fire(B[0] + dir[0] * f, B[1] + dir[1] * f, B[2] + dir[2] * f, e, 1.7 * (1 - q) ** 3, dir[0], dir[1], dir[2], .2, .7); }
        if (u > fly || fly < 0) return; const d = u * SPEED; for (let k = 0; k < 3; k++) P[k] = lamp[k] = from[k] + dir[k] * d; const g = (r0 + (r - r0) * ss(0, .07, u)) * (1.2 + 1.5 * ss(0, .22, u) + .1 * Math.sin(age * 90)) + Math.min(.5, d * .009); /* 越飞越胀，远处也看得见一团火，不是一个亮点 */ core.kit.fire(P[0], P[1], P[2], g, 2, dir[0], dir[1], dir[2], Math.min(8, d / g), .37); ctx.render.distort({ pos: P, radius: 1.1 * s, strength: .9, kind: 'haze' });
      } }); const a = core.acts[core.acts.length - 1];
  }

  /** 命中。活分到后面几帧：当帧只有火球、光、中心那一下；气浪、焦痕、屋里起火各晚一点，本来也该有先后 */
  function burst(cues: Act['cues'], T: number, s: number, to: V3, n: V3, wall: boolean, solid: boolean, again: boolean) {
    const D = ctx.destruction, off = wall ? .8 : solid ? .35 : 0, p: V3 = [to[0] + n[0] * off, to[1] + n[1] * off, to[2] + n[2] * off], K = () => core.tune('爆炸力度'), C = () => Math.cbrt(K());
    // 打墙时炸心放在墙皮里面一点，碎块朝外崩，不是全推进屋里
    const q: V3 = wall ? [to[0] - n[0] * .7, to[1] - n[1] * .7, to[2] - n[2] * .7] : [to[0], to[1] - (solid ? .5 : 0), to[2]];
    cues.push([T, () => { const k = K(), c = C(); ctx.bus.emit('explosion', { pos: p, radius: 5.5 * s * c, strength: s * s * s * k, ...(wall ? { normal: n } : {}) }); ctx.bus.emit('shake', { pos: p, amount: .95 * s * c, duration: .45 + .25 * s }); if (s > 1.7) ctx.slowmo('blast', .22, .07);
      D.damage({ shape: 'sphere', pos: q, radius: 4.8 * s * c, amount: 3.3 * k * Math.pow(s, .25), kind: 'blast', impulse: 15 * c * Math.sqrt(s), upBias: wall ? .2 : .5 }); }],
    // 气浪掀东西。连着炸同一处时缩小一圈：一大片停稳的碎块每次都叫醒，物理线程扛不住
    [T + .04, () => { const c = C(); D.damage({ shape: 'sphere', pos: p, radius: (again ? 7.5 : 11) * s * c, amount: .32, kind: 'crush', impulse: 7 * c * Math.sqrt(s), upBias: .3 }); }],
    [T + .07, () => { if (wall) ctx.render.decal({ pos: [...to], normal: [...n], radius: 3.4 * s * C(), kind: 'scorch', birth: ctx.time.now, grow: .2, seed: ctx.rand() * 100 }); if (s > 1.6) { ctx.audio.play('explosion_far', { pos: p, gain: .8, rate: .72 }); ctx.audio.play('sub_boom', { pos: p, gain: 1.1, rate: .7 }); } }]);
    // 屋里东西着起来：找洞里面最近的楼板。楼板后来没了，火会跟着掉下去（core.burn）
    if (wall && s > 1.05) cues.push([T + .45, () => { hv.set(to[0] - n[0] * 1.8, to[1] + .4, to[2] - n[2] * 1.8); const h = D.raycast(hv, DOWN, 4); if (h) core.burn('blast', v3(h.point), .7 * s, 9 + 5 * s); }]);
  }

  // ---------------- 殉爆 ----------------
  let cars: number[] | null = null; const cooked = new Map<number, number>(), wrecks: { p: V3; t: number }[] = [];
  ctx.bus.on('fracture', e => { if (e.mat === 'car' && e.size > 1.3 && !ctx.time.rewinding) wrecks.push({ p: [...e.pos], t: ctx.time.now }); });
  /** 事件到的那一刻碎块的位置还没插值出来，下一帧再认是哪辆 */
  function claim() {
    const now = ctx.time.now; if (!cars?.length) cars = placedList().filter(p => /^(car_|bus$)/.test(p.item.a)).map(p => p.id);
    for (const w of wrecks.splice(0)) { if (w.t > now) continue; let id = -1, bd = 5; for (const c of cars) if (ctx.destruction.bodyPos(c, hv)) { const d = Math.hypot(hv.x - w.p[0], hv.y - w.p[1], hv.z - w.p[2]); if (d < bd) { bd = d; id = c; } } if (id < 0 || (cooked.get(id) ?? 1e9) <= now) continue; cooked.set(id, now); cook(w.p); }
  }
  ctx.bus.on('reset', () => { cooked.clear(); wrecks.length = 0; cur = null; lastT = -99; }); ctx.bus.on('rewind', e => { lastT = -99; if (!e.active) for (const [k, t] of cooked) if (t > ctx.time.now) cooked.delete(k); });
  /** 先崩火星，零点几秒后油箱炸开、车架蹦起来；带着火摔回地上，就在它落下的地方一直烧。火只跟着一块车架走，找不到了就原地掉到地上 */
  function cook(at: V3) {
    const T = .6 + .5 * ctx.rand(), G = (p: V3) => ctx.destruction.groundHeight(p[0], p[2]), last: V3 = [...at], vel: V3 = [0, 0, 0], path = new Track(), q: V3 = [0, 0, 0], q0: V3 = [0, 0, 0]; let seen = -9, size = 0, down = Infinity, was = -1;
    /** 那块车架现在在哪。第一次挑身边最大的一块，以后只认同样大小、离预计位置最近的 */
    const look = () => { const now = ctx.time.now, dt = clamp(now - seen, 0, .5); let best = -1, bs = -1; const L = ctx.destruction.nearbyBodies([last[0] + vel[0] * dt, last[1] + vel[1] * dt, last[2] + vel[2] * dt], size ? 3 + dt * 6 : 4.5, 80);
      for (let k = 0; k < L.length; k++) { const b = L[k]; if (b.mat !== 'car' || (size && Math.abs(b.size - size) > size * .12)) continue; const v = size ? 9 - Math.hypot(b.pos[0] - last[0] - vel[0] * dt, b.pos[1] - last[1] - vel[1] * dt, b.pos[2] - last[2] - vel[2] * dt) : b.size; if (v > bs) { bs = v; best = k; } }
      seen = now; if (best >= 0) { cp(last, L[best].pos); cp(vel, L[best].vel); size ||= L[best].size; return true; } last[1] = Math.max(G(last) + .2, last[1] - 4.9 * dt * (dt + .2)); vel.fill(0); return false; };
    /** 这一刻的位置：两次查找之间按速度和重力推 */
    const put = (o: V3) => { const d = clamp(ctx.time.now - seen, 0, .3), air = last[1] > G(last) + 1.2; o[0] = last[0] + vel[0] * d; o[2] = last[2] + vel[2] * d; o[1] = Math.max(G(o) + .12, last[1] + vel[1] * d - (air ? 4.9 * d * d : 0)); return o; };
    core.play({ id: 'blast', dur: 5, cues: [[.12, () => { look(); ctx.bus.emit('spark', { pos: [...put(q)], dir: [0, 1, 0], count: 45 }); }], [T, () => {
      look(); const p = put([0, 0, 0]), k = core.tune('爆炸力度'); p[1] += .4; ctx.bus.emit('explosion', { pos: p, radius: 4.6, strength: .7 }); ctx.bus.emit('shake', { pos: p, amount: .75, duration: .5 });
      // 往上顶，不往四面八方轰：大块车架蹦起一两米再砸回原处，车门轮子照样飞散
      ctx.destruction.damage({ shape: 'sphere', pos: [p[0], p[1] - 1, p[2]], radius: 3.6, amount: 2.5 * k, kind: 'blast', impulse: 7.5, dir: [0, 1, 0], upBias: .2 });
    }], [T + .05, () => ctx.destruction.damage({ shape: 'sphere', pos: [...put(q)], radius: 20, amount: .2, kind: 'crush', impulse: 0 })]],
      tick(age) { const now = ctx.time.now; if (age < was) { path.at(now, last); vel.fill(0); seen = now; if (age < down) down = Infinity; } was = age; if (age < T) return; if (now - seen > .1) look(); put(q); path.put(now, q[0], q[1], q[2]);
        if (down === Infinity && age > T + .35 && (Math.hypot(vel[0], vel[1], vel[2]) < 1.2 || age > T + 3) && q[1] < G(q) + 1.6) { down = age; const p: V3 = [...q], g = G(p); if (p[1] - g < 1.2) p[1] = g + .05; ctx.render.decal({ pos: [p[0], g, p[2]], normal: [0, 1, 0], radius: 2.1, kind: 'scorch', birth: now, grow: 3, seed: ctx.rand() * 100 }); core.burn('blast', p, 1.15, 14 + 5 * ctx.rand(), o => { if (ctx.time.now - seen > .5) look(); const z = put(q); o[0] = z[0]; o[2] = z[2]; const gy = G(z); o[1] = z[1] - gy < 1.2 ? gy + .05 : z[1];}); } },
      // 还在天上的时候：一团拖着尾巴的火跟着它
      draw(age) { if (age < T || age > down + .4) return; path.at(ctx.time.now, q); path.at(ctx.time.now - .06, q0); let x = q[0] - q0[0], y = q[1] - q0[1], z = q[2] - q0[2]; const l = Math.hypot(x, y, z), v = l / .06; if (l > 1e-4) { x /= l; y /= l; z /= l; } else { x = z = 0; y = 1; } const k = ss(T, T + .12, age) * (down < Infinity ? 1 - ss(down, down + .4, age) : 1); core.kit.fire(q[0], q[1] + .15, q[2], .42, 1.05 * k, v > 1 ? x : 0, v > 1 ? y : 1, v > 1 ? z : 0, clamp(v * .3, .5, 4), .61); core.kit.fire(q[0] + .3, q[1] + .3, q[2] - .2, .3, .8 * k, v > 1 ? x : 0, v > 1 ? y : 1, v > 1 ? z : 0, clamp(v * .35, .5, 4), .13); } });
  }

  return {
    id: 'blast', name: '폭염', cooldown: .3,
    press() { cur = hold(); ctx.player.pose('hold', 0); },
    release(_t, cancel) { const a = cur; if (!a) return; const s = 1 + (core.tune('蓄力倍数') - 1) * grow(ctx.time.now - a.birth), lift = above(ctx.time.now - a.birth); core.finish(a); cur = null; if (cancel) { ctx.player.pose('idle'); return; } fire(s, lift); },
    update() { if (wrecks.length && !ctx.time.rewinding) claim(); },
    warm: () => [[0, () => fire(1)], [.5, () => { cur = hold(); }], [1.1, () => { const a = cur; cur = null; if (a) core.finish(a); fire(1.9); }]],
    charge: () => cur ? grow(ctx.time.now - cur.birth) : 0,
  };
};
const DOWN = new THREE.Vector3(0, -1, 0);
const v3to = (o: V3, p: THREE.Vector3) => { o[0] = p.x; o[1] = p.y; o[2] = p.z; }, cp = (o: V3, p: V3) => { o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; };
