// 引力：按住，准星处光线弯过去，周围的东西先在地上颤，再浮起来往中间聚成一团，越攥越紧、越转越快；团跟着准星走，楼面先裂再一块块撕下来。
// 松手先往回一收，再整团以每秒五六十米打出去，砸中墙就是一个和团差不多大的洞。
import * as THREE from 'three';
import type { FxHandle, V3 } from '../core/contracts';
import type { Act, Make } from './core';
import { Track, clamp, ss, v3 } from './core';

const SHAKE = .32, RISE = 1.15, PULL = .10;
export const gravity: Make = (ctx, core) => {
  core.knob('引力强度', 1, .3, 2.5); core.knob('引力范围', 1, .5, 1.8); core.knob('砸出力度', 1, .3, 2.5);
  const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), P: V3 = [0, 0, 0]; let cur: (Act & { throw?(): void }) | null = null; /** 上一次 centre() 数到的总量（按尺寸立方折算） */ let mass = 0, count = 0;
  /** 准星前方 far 米处，不进墙、不贴地。动着的碎块不算遮挡，不然团会挡住自己 */
  function spot(far: number, out: THREE.Vector3) {
    const c = ctx.render.camera, pl = ctx.player.pos; c.getWorldDirection(d); const s = Math.max(0, (pl.x - c.position.x) * d.x + (pl.y + 1.2 - c.position.y) * d.y + (pl.z - c.position.z) * d.z) + .45; o.copy(c.position).addScaledVector(d, s);
    const h = ctx.destruction.raycast(o, d, far + 3); let m = far; if (h && h.kind !== 'body') m = Math.min(far, Math.max(5, h.distance - (Math.abs(h.normal.y) < .5 ? Math.min(5.5, h.distance * .3) : 0))); /* 离墙几米停住：撕下来的东西要飞过来，团看得清，砸回去也有个冲劲 */ out.copy(o).addScaledVector(d, m); const g = ctx.destruction.groundHeight(out.x, out.z); if (out.y < g + 3.4) out.y = g + 3.4; return out;
  }
  /** 浮着的那一团的重心；没抓到东西返回 false */
  function centre(c: THREE.Vector3, out: THREE.Vector3) {
    let w = 0; mass = 0; count = 0; const D = ctx.destruction; out.set(0, 0, 0); for (const b of D.nearbyBodies(v3(c), 13, 200)) { if (b.pos[1] < D.groundHeight(b.pos[0], b.pos[2]) + 1) continue; const m = Math.min(3, b.size) ** 3; w += m; if (b.size > .35) count++; out.x += b.pos[0] * m; out.y += b.pos[1] * m; out.z += b.pos[2] * m; }
    mass = w; if (w < .5) return false; out.multiplyScalar(1 / w); return true;
  }
  function hold() {
    const a0 = core.aim(60), far = clamp(a0.hit ? ctx.player.pos.distanceTo(a0.point) : 24, 9, 38), at = spot(far, new THREE.Vector3()).clone(), vel = new THREE.Vector3(), hum: V3 = v3(at), track = new Track(), R = 13 * core.tune('引力范围'), A = 33 * core.tune('引力强度');
    const mid = new THREE.Vector3(); let field = 0, lens: FxHandle | null = null, lookAt = 0, gap = 0, ripT = 0, grit = 0, shook = 0, rub = 0, heavy = 0; const D = ctx.destruction, now = () => ctx.time.now, crack: { p: V3; e: V3; t: number }[] = [];
    const a: Act & { throw?(): void } = core.play({ id: 'gravity', dur: 40, held: true, cues: [[.02, () => { const g = D.groundHeight(at.x, at.z); lens = ctx.fx.spawn('lens', { pos: v3(at), radius: 3, intensity: .01, duration: 60 }); ctx.fx.spawn('groundDust', { pos: [at.x, g, at.z], radius: 5, intensity: .35 }); }]],
      start() { field = D.addField({ type: 'attract', pos: v3(at), radius: R, strength: 0, maxMass: 9500, hold: 1.1, pack: .75 }); ctx.bus.emit('spell', { id: 'gravity', phase: 'charge', pos: hum }); },
      stop() { D.removeField(field); field = 0; lens?.stop(.12); ctx.bus.emit('spell', { id: 'gravity', phase: 'end', pos: hum }); },
      tick(age, dt) {
        spot(far, q); q.sub(at); vel.multiplyScalar(Math.exp(-9 * dt)).addScaledVector(q, 42 * dt); const sp = vel.length(); // 跟着准星走，但牵着绳子：团落后太多就等它
        if (age > lookAt) { lookAt = age + .1; gap = age > 1 && centre(at, mid) ? mid.distanceTo(at) : 0; heavy += (clamp(Math.cbrt(mass) / 5, 0, 1) - heavy) * .25; } const cap = clamp(15 - (gap - 4) * 3.5, 3.5, 15) * (1 - .25 * heavy); if (sp > cap) vel.multiplyScalar(cap / sp); at.addScaledVector(vel, dt); hum[0] = at.x; hum[1] = at.y; hum[2] = at.z;
        // 先颤：力一下有一下没有，东西在原地哆嗦；再稳稳往上提；聚拢以后越攥越紧、越转越快
        const up = ss(SHAKE, RISE, age), tight = ss(1, 3.2, age), jit = Math.sin(age * 58) + .6 * Math.sin(age * 91 + 1) > .1 ? 1 : 0, on = age < SHAKE ? jit * ss(0, .18, age) * .9 : 1; D.updateField(field, { pos: v3(at), radius: on ? R * (.60 + .40 * up) : .1, strength: A * (age < SHAKE ? .45 : .70 + .6 * up + .6 * tight), spin: .35 + 1.5 * tight });
        ctx.player.pose('hold', ss(.1, 2, age)); lens?.set({ pos: v3(at), radius: 3.0 + 1.0 * up, intensity: .14 * ss(0, .4, age) + (.06 + .03 * Math.sin(age * 2.3)) * up }); // 只弯团边上那一圈，远处的墙不跟着扭
        if (age > shook) { shook = age + .45; ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: .06 + .08 * up + .16 * tight * (.4 + .6 * heavy), duration: .6 }); }
        if (age > grit && age > .15) { grit = age + .3 + .3 * ctx.rand(); const an = ctx.rand() * 6.28, r = R * .55 * Math.sqrt(ctx.rand()), x = at.x + Math.cos(an) * r, z = at.z + Math.sin(an) * r; ctx.fx.spawn('dustPuff', { pos: [x, D.groundHeight(x, z), z], radius: .7 + .6 * ctx.rand(), intensity: .3, vel: [(at.x - x) * .35, 2.2, (at.z - z) * .35] }); }
        // 攥紧以后：铁皮石头互相磨，缝里迸火星，灰一缕缕往下漏
        if (age > rub && age > 1.1 && mass > 2) { rub = age + .30 - .16 * tight; const an = ctx.rand() * 6.28, y = ctx.rand() * 2 - 1, r = 1.1 + .5 * Math.cbrt(mass) * .5, h = Math.sqrt(1 - y * y) * r, p: V3 = [mid.x + Math.cos(an) * h, mid.y + y * r, mid.z + Math.sin(an) * h]; if (ctx.rand() < .6) ctx.bus.emit('spark', { pos: p, dir: [Math.cos(an) - .6 * Math.sin(an), y - .2, Math.sin(an) + .6 * Math.cos(an)], count: 12 + 22 * tight }); else ctx.fx.spawn('dustPuff', { pos: [p[0], mid.y - r, p[2]], radius: .5 + .4 * ctx.rand(), intensity: .35, vel: [0, -1.6, 0] }); }
        // 撕楼面：先绷出裂缝、掉点灰，隔一小会儿再整块扯下来飞过去，越按越狠
        while (crack.length && age > crack[0].t) { const c = crack.shift()!; D.damage({ shape: 'sphere', pos: c.p, radius: 2.4, amount: 2.4 * core.tune('引力强度'), kind: 'crush', impulse: 6.5, dir: c.e }); }
        if (age > .40 && age > ripT && count < 130 && mass < 170 /* 够大一团了，再多物理线程扛不住 */) { ripT = age + clamp(.19 + .0045 * mass, .19, .7); for (let n = 0; n < 5; n++) { d.set(ctx.rand() - .5, (ctx.rand() - .42) * .9, ctx.rand() - .5).normalize(); const h = D.raycast(at, d, R * .82); if (!h || h.kind !== 'piece') continue; const p = v3(h.point), e: V3 = [-d.x, -d.y + .25, -d.z]; D.damage({ shape: 'sphere', pos: p, radius: 2.1, amount: .45 * core.tune('引力强度'), kind: 'crush', impulse: 0 }); ctx.bus.emit('dust', { pos: [p[0] + e[0] * .3, p[1], p[2] + e[2] * .3], radius: .5, density: .5, vel: [e[0], -1.2, e[2]] }); crack.push({ p, e, t: age + .13 }); break; } }
      },
      draw(age) { if (!ctx.time.rewinding) track.put(now(), at.x, at.y, at.z); track.at(now(), P); const up = ss(.05, RISE, age), tight = ss(1, 3.2, age); core.kit.motes(1, { pos: P, radius: R * (.5 + .35 * up), amount: up, ground: D.groundHeight(P[0], P[2]), size: 4.5, warm: 0, since: a.birth, period: 1.3 - .35 * tight, stop: 1.1 });
        ctx.render.distort({ pos: P, radius: 4.2 - .6 * tight + .25 * Math.sin(age * 5), strength: .17 * up + .09 * tight, kind: 'ring' }); core.eye(-.10 * tight, .25 * tight, -2.5 * up - 2 * tight, .012 * tight); },
    }); a.throw = () => fling(at.clone(), a.dur, vel.clone()); return a;
  }
  /** 松手：先往回一收，再整团朝准星打出去。甩着准星松手会更快 */
  function fling(c: THREE.Vector3, held: number, swing: THREE.Vector3) {
    const k = core.tune('砸出力度'), pw = .55 + .45 * ss(.3, 1.4, held); ctx.render.camera.getWorldDirection(d); const dir = d.clone(), D = ctx.destruction;
    // 甩准星时团会落在后面：从团真正的重心发力
    if (centre(c, q)) c.copy(q); const m0 = mass;
    let to: V3 | null = null, T = 9; const from = v3(c), V = clamp((60 * pw + Math.min(16, swing.length() * 1.1)) * Math.sqrt(k), 18, 95), load = clamp(Math.cbrt(m0) / 4, 0, 1);
    // 准星指着哪就砸哪：从团的外沿往前找落点，把方向从团心重新对过去。飞的时候一团失重带着它们，走直线，不散
    let h = D.raycast(o.copy(c).addScaledVector(dir, 2), dir, 90); for (let i = 0; i < 12 && h && h.kind === 'body' && c.distanceTo(h.point) < 9; i++) h = D.raycast(o.copy(h.point).addScaledVector(dir, .7), dir, 90); /* 跳过团里自己的东西 */ if (h) { to = v3(h.point); T = PULL + Math.max(.02, c.distanceTo(h.point) - 1.2) / V; dir.set(to[0] - c.x, to[1] - c.y, to[2] - c.z).normalize(); } else T = PULL + .9; const n: V3 = h ? v3(h.normal) : [0, 1, 0], wall = !!h && h.kind === 'piece'; let carry = 0;
    const along = (age: number): V3 => { const q = age < PULL ? -1.0 * Math.sin(age / PULL * 1.57) : (Math.min(age, T) - PULL) * V - 1.0 * Math.max(0, 1 - (age - PULL) / .1); return [from[0] + dir.x * q, from[1] + dir.y * q, from[2] + dir.z * q]; }, vee = (age: number): V3 => { const s = age < PULL ? -11 : V; return [dir.x * s, dir.y * s, dir.z * s]; };
    const cues: Act['cues'] = [[0, () => { ctx.player.pose('cast'); ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: .25, duration: .15 }); }], [PULL, () => {
      ctx.bus.emit('spell', { id: 'gravity', phase: 'release', pos: from }); ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: (.55 + .45 * load) * pw, duration: .4 }); ctx.audio.play('whoosh', { pos: from, gain: .9 + .5 * load, rate: .75 - .2 * load }); ctx.audio.play('sub_boom', { pos: from, gain: .35 + .5 * load, rate: 1.35 });
      const g = D.groundHeight(from[0], from[2]); ctx.fx.spawn('groundDust', { pos: [from[0], g, from[2]], radius: 7, intensity: .6 }); if (from[1] - g < 8) ctx.fx.spawn('shockwave', { pos: [from[0], g + .1, from[2]], radius: 6, intensity: .45 * pw });
    }]];
    // 尾巴：一路拖着灰和碎渣
    for (let t = PULL + .02, i = 0; t < Math.min(T, .9); t += .035, i++) cues.push([t, () => { const p = along(t - .03); ctx.fx.spawn('dustPuff', { pos: p, dir: v3(dir), radius: 1.0 + .5 * load + .5 * ctx.rand(), intensity: .45 * pw, vel: [dir.x * 9, dir.y * 9, dir.z * 9] }); if (i % 4 === 2 && m0 > 1) ctx.fx.spawn('debrisSpray', { pos: p, dir: [-dir.x * .4, -.2, -dir.z * .4], radius: .8, intensity: .3 }); }]);
    if (to) { const t1 = Math.max(PULL + .02, T - .012); let big = 0; cues.push([t1, () => { big = slam(to!, n, wall, dir); }], [t1 + .018, () => { if (big) scatter(to!, n, big); }], [t1 + .036, () => { if (big) D.damage({ shape: 'sphere', pos: [to![0] + n[0], to![1], to![2] + n[2]], radius: 5 + 3.5 * big, amount: .2, kind: 'crush', impulse: 0 }); }]); } // 命中的活分三帧做
    core.play({ id: 'gravity', dur: Math.max(T + .1, .6), cues: cues.sort((a, b) => a[0] - b[0]),
      start(age) { if (age < T) carry = D.addField({ type: 'zeroG', pos: along(age), radius: 5.5 + load, strength: 1, damping: 26, vel: vee(age), maxMass: 1e6 }); },
      stop() { if (carry) D.removeField(carry); carry = 0; },
      tick(age) { if (!carry) return; if (age > T) { D.removeField(carry); carry = 0; } else D.updateField(carry, { pos: along(age), vel: vee(age) }); },
      draw(age) { if (age < PULL) { const u = age / PULL; ctx.render.distort({ pos: from, radius: 5 - 2.4 * u, strength: -.5 * u, kind: 'lens' }); } else if (age < PULL + .35) { const u = (age - PULL) / .35; ctx.render.distort({ pos: from, radius: 1.5 + 9 * (1 - (1 - u) ** 2), strength: (1 - u) ** 1.5, kind: 'ring' }); }
        if (age > PULL && age < T) { const p = along(age); ctx.render.distort({ pos: p, radius: 4.2, strength: .8, kind: 'haze' }); ctx.render.distort({ pos: p, radius: 4.6, strength: .5, kind: 'ring' }); }
        const w = age - PULL, e = (w < 0 ? -.5 * (age / PULL) : ss(0, .04, w) * Math.exp(-w * 6)) * (.5 + .5 * load) * pw; core.eye(0, .5 * e, 6 * e, .01 * e); } });
    /** 按到达的那一团有多重、多快给落点补一下：墙破一个和团差不多大的洞，砸过去的车当场报废（报废就会殉爆） */
    function slam(p: V3, n: V3, wall: boolean, dir: THREE.Vector3) {
      let m = 0, metal = 0; for (const b of D.nearbyBodies(along(T - .02), 7, 200)) if (Math.hypot(b.vel[0], b.vel[1], b.vel[2]) > 9) { const w = Math.min(3, b.size) ** 3; m += w; if (b.mat === 'car' || b.mat === 'steel') metal += w; } if (m < .15) return 0; const e = clamp(Math.cbrt(m) * Math.sqrt(V / 60), .8, 3.6);
      ctx.bus.emit('shake', { pos: p, amount: .55 * e, duration: .45 + .12 * e }); ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: .16 * e, duration: .35 }); ctx.bus.emit('impact', { pos: p, normal: n, energy: 4e5 * e * e, mat: 'concrete' }); if (metal > .8) { ctx.bus.emit('impact', { pos: p, normal: n, energy: 3e5 * e, mat: 'car' }); ctx.audio.play('car_crash', { pos: p, gain: .8 + .25 * e, rate: .9 }); ctx.bus.emit('spark', { pos: [p[0] + n[0] * .4, p[1], p[2] + n[2] * .4], dir: n, count: 30 + 30 * e }); } if (e > 1.6) { ctx.audio.play('sub_boom', { pos: p, gain: .35 * e, rate: .9 }); ctx.slowmo('gravity', .3, .06); }
      D.damage({ shape: 'sphere', pos: [p[0] - n[0] * .6, p[1], p[2] - n[2] * .6], radius: 1.9 + 1.15 * e, amount: (wall ? 1.5 : 1.1) * e * Math.sqrt(k), kind: 'crush', impulse: wall ? 10 : 4, dir: [dir.x * .5 - n[0] * .1, dir.y * .5 + .1, dir.z * .5 - n[2] * .1] });
      return e;
    }
    function scatter(p: V3, n: V3, e: number) {
      ctx.bus.emit('dust', { pos: [p[0] + n[0], p[1] + n[1], p[2] + n[2]], radius: 1.4 + e, density: 1, vel: [n[0] * 6, 1, n[2] * 6] }); ctx.fx.spawn('debrisSpray', { pos: [p[0] + n[0] * .4, p[1] + n[1] * .4, p[2] + n[2] * .4], dir: n, radius: 1.5, intensity: .5 * e }); ctx.fx.spawn('shockwave', { pos: [p[0] + n[0] * .3, p[1], p[2] + n[2] * .3], radius: 3 + 2.4 * e, intensity: .5 });
    }
  }
  return {
    id: 'gravity', name: '인력', cooldown: .7,
    press() { cur = hold(); },
    release(_t, cancel) { const a = cur; cur = null; if (!a) return; core.finish(a); if (cancel) { ctx.player.pose('idle'); return; } a.throw!(); },
    warm: () => [[.2, () => { cur = hold(); }], [1.4, () => { const a = cur; cur = null; if (a) { core.finish(a); a.throw!(); } }]],
    charge: () => cur ? ss(.1, 2, ctx.time.now - cur.birth) : 0,
  };
};
