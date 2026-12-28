// 陨石：抬手，天暗一档，云被撕开透出火光、街灯发虚；岩块拖着火尾从看得见的那边斜着压过来，影子和火光扫过街面，玻璃先一扇扇震裂；
// 落地前一口气声音抽空，然后是全场最大的一下。重活沿着慢镜头那半秒一件件摊开，不挤在白闪那一帧。
import * as THREE from 'three';
import type { Act, Make } from './core';
import { v3 } from './core';
import type { FxHandle, FxParams, V3 } from '../core/contracts';
import { applySky, blocked, buildings, clamp, groundAt, initSky, loadBoxes, mix, scanBoxes, sky, ss, surface, walls } from './ult';
import { relics } from './relics';
import { field } from './field';

const LAND = 3.2, SEEN = .72, R = 7, HUSH = .15;
/** 离落点还有 u 秒时，沿路线还有多少米：最后一秒多走得慢一点，看得清它压过来 */
const away = (u: number) => u * (46 + 22 * u);
/** 它压过来的时候镜头退几米、放低一点、放宽一点。人至少占画面高的四分之一：退远了人缩成一个点，混在底边的图标里；放低了才能多仰几度看天，人还留在画面里 */
const BACK = 1.2, UP = -.5, WIDE = 12;
/** 落点离大楼的外墙不到这么多米才把它放倒；再远只震碎玻璃、掉外皮 */
const NEAR = 14;
export const meteor: Make = (ctx, core) => {
  void loadBoxes(); initSky(ctx); field(ctx, core); core.knob('陨石威力', 1, .3, 2); const B = relics(ctx), o = new THREE.Vector3(), f = new THREE.Vector3(); interface Shot { a: Act; hole: THREE.Vector3; lift: number; T: V3 } let hum: V3 | null = null; const shots: Shot[] = [];
  interface Pick { s: number; a: number; e: number; lift: number }
  /** 挑从哪边来。每个方向看最后 1.2 秒里的六个时刻：在不在画面里、有没有被楼挡住；路线本身也不许擦着楼。只跟楼的大盒子比，一次几微秒 */
  const WHEN: [number, number][] = [[1.2, .8], [.95, .9], [.75, 1.1], [.55, 1.3], [.40, 1.3], [.27, 1.2], [.15, 1]]; const eye = new THREE.Vector3(); let back = BACK, most = .48;
  /** 镜头到时候会在哪 */
  function stand() { const c = ctx.render.camera, Y = ctx.player.yaw; f.set(Math.sin(Y), .15, Math.cos(Y)).normalize(); const h = ctx.destruction.raycast(c.position, f, BACK + 1); back = h ? Math.max(0, h.distance - .6) : BACK; eye.copy(c.position).addScaledVector(f, back); eye.y += UP;
    /* 最多再仰这么多，头不低过画面中心以下 15% */ const P = ctx.player.pos; most = clamp(Math.atan2(P.y + 1.6 - eye.y, Math.hypot(P.x - eye.x, P.z - eye.z)) + Math.atan(.28 * Math.tan((c.fov + WIDE) * Math.PI / 360)) - ctx.player.pitch, 0, .48); }
  function rate(T: V3, a: number, e: number, best: Pick) {
    const c = ctx.render.camera, C = eye, dx = -Math.sin(a) * Math.cos(e), dy = Math.sin(e), dz = -Math.cos(a) * Math.cos(e), Y = ctx.player.yaw, tv = Math.tan((c.fov + WIDE) * Math.PI / 360) * .95, th = tv * c.aspect; const q = away(.8), up = Math.atan2(T[1] + dy * q - C.y, Math.hypot(T[0] + dx * q - C.x, T[2] + dz * q - C.z)), lift = clamp(up - ctx.player.pitch - .18, 0, most); let s = 0;
    for (const [u, w] of WHEN) { const l = away(u), x = T[0] + dx * l, y = T[1] + dy * l, z = T[2] + dz * l, p = ctx.player.pitch + lift * ss(0, .5, u), rx = x - C.x, ry = y - C.y, rz = z - C.z, fw = -rx * Math.sin(Y) - rz * Math.cos(Y), sd = rx * Math.cos(Y) - rz * Math.sin(Y), F = fw * Math.cos(p) + ry * Math.sin(p), V = -fw * Math.sin(p) + ry * Math.cos(p); if (F < 4 || Math.abs(sd) > F * th || V > F * tv || V < -F * tv) continue; const k = Math.sqrt(rx * rx + ry * ry + rz * rz), m = Math.max(0, (k - R) / k); if (blocked(C.x, C.y, C.z, C.x + rx * m, C.y + ry * m, C.z + rz * m)) continue; s += w; }
    if (s <= best.s - 2) return; // 擦楼的不要；斜着横穿画面的比正对着来的好看；太平的像炮弹；云洞也在画面里更好
    const r = R * .72, t0 = 12; if (blocked(T[0] + dx * t0, T[1] + dy * t0, T[2] + dz * t0, T[0] + dx * 150, T[1] + dy * 150, T[2] + dz * 150, r)) s -= 4; let g = Math.abs(a - Y) % 6.283; if (g > Math.PI) g = 6.283 - g; s += .6 * Math.sin(Math.min(g, 2.2)) - Math.abs(e - .8) * .4 - lift * .5 + (g < .75 && e < 1.05 ? .9 : 0); if (s > best.s) { best.s = s; best.a = a; best.e = e; best.lift = lift; }
  }
  /** 点 at 到楼 b 的外墙有多远（水平），side：离侧墙比离前后墙更远，s：在正的还是负的那一边 */
  function gap(b: ReturnType<typeof buildings>[number], at: V3) {
    const c = Math.cos(b.yaw), q = Math.sin(b.yaw), x = at[0] - b.p[0], z = at[2] - b.p[2], lx = x * c - z * q, lz = x * q + z * c, ox = Math.abs(lx) - b.size[0] / 2, oz = Math.abs(lz) - b.size[2] / 2, side = ox > oz;
    return { d: Math.hypot(Math.max(ox, 0), Math.max(oz, 0)), side, s: Math.sign(side ? lx : lz) || 1 };
  }
  /** 塌得下来的大楼。主体打不倒的不算 */
  const falling = (b: ReturnType<typeof buildings>[number]) => b.tall && !b.tower;
  /** 落点跟前（NEAR 米内）最近的一栋要是塌得下来的大楼，给出它朝落点那一面的柱脚：离外墙 3.4 米、和墙一样长的一条 */
  function feet(T: V3) {
    const L = buildings().filter(b => ctx.destruction.standing?.(b.id, [0, b.size[1] * .45, b.size[2] * .4]) !== false).map(b => ({ b, ...gap(b, T) })).sort((a, b) => a.d - b.d)[0];
    if (!L || L.d > NEAR || !falling(L.b)) return null;
    const { b: { p, yaw, size }, side, s } = L, c = Math.cos(yaw), q = Math.sin(yaw), e = s * (size[side ? 0 : 2] / 2 - 3.4), w = size[side ? 2 : 0] / 2 - .5;
    const at = (x: number, z: number): V3 => [p[0] + x * c + z * q, p[1] + 2, p[2] - x * q + z * c];
    return { pos: side ? at(e, -w) : at(-w, e), to: side ? at(e, w) : at(w, e), dir: (side ? [-s * c, .1, s * q] : [-s * q, .1, -s * c]) as V3 };
  }
  /** 撞上去之后，一件一件错开。慢镜头里这 0.13 秒要走半秒多，看不出先后 */
  function after(T: V3, dir: THREE.Vector3, W: ReturnType<typeof walls>, high: boolean): Act['cues'] {
    const c: Act['cues'] = [], D = ctx.destruction, fx = ctx.fx, k = () => core.tune('陨石威力'), base = D.groundHeight(T[0], T[2]) || 0, at = (t: number, f: () => void) => c.push([LAND + t, f]), ring = (n: number, r: number, a0: number): V3[] => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 6.283 + Math.sin(i * 7.3 + a0) * .25, d = r * (.8 + .35 * Math.abs(Math.sin(i * 3.1 + a0))), x = T[0] + Math.cos(a) * d, z = T[2] + Math.sin(a) * d; return [x, high ? surface(ctx, x, z, T[1] + 1.5) : base ? D.groundHeight(x, z) || 0 : 0, z]; });
    // 白闪那一帧：只有光、震、慢镜头，和石头身下六米
    at(0, () => { (ctx.render as { calm?: number }).calm = 5; ctx.bus.emit('explosion', { pos: [T[0], T[1] + 1, T[2]], radius: 26, strength: 26 }); ctx.bus.emit('shake', { pos: T, amount: 3.4, duration: 1.7 }); });
    at(.05, () => ctx.slowmo('meteor', .15, .75)); // 白光退下去才慢，看得见火球鼓起来、楼被掀开
    at(.006, () => D.damage({ shape: 'capsule', pos: [T[0] - dir.x * 24, T[1] - dir.y * 24, T[2] - dir.z * 24], to: high ? [T[0], base + 1, T[2]] : T, radius: 6.2, amount: 10 * k(), kind: 'blast', impulse: 20, dir: v3(dir), upBias: .1 }));
    at(.014, () => { const n = ctx.time.now, r = ctx.rand; if (!high) { B.crater(T, 6.6, 1.05, r(), n, n); B.boulder([T[0] + .5, T[1] + .55, T[2] - .3], 1.9, r(), 1.15, n, n); } for (let i = 0; i < 9 && !high; i++) { const a = i * 2.4 + r(), d = i < 5 ? 1.6 + 2.2 * r() : 7 + 7 * r(), x = T[0] + Math.cos(a) * d, z = T[2] + Math.sin(a) * d, q = i < 5 ? .55 + .65 * r() : .28 + .4 * r(); B.boulder([x, (D.groundHeight(x, z) || 0) + q * .35, z], q, r(), .75 + .4 * r(), n, n); } });
    at(.022, () => D.damage({ shape: 'sphere', pos: [T[0], T[1] + 1, T[2]], radius: 12.5, amount: 8.5 * k(), kind: 'blast', impulse: 24 * k(), upBias: .45 }));
    at(.030, () => fx.spawn('groundDust', { pos: T, radius: 24, intensity: 1 })); at(.036, () => fx.spawn('debrisSpray', { pos: [T[0], T[1] + .5, T[2]], radius: 3, intensity: 3 })); at(.042, () => { if (high) return; const n = ctx.time.now, r = ctx.rand; for (let i = 0; i < 46; i++) { const a = i * 2.4 + r(), d = 4.4 + 7.5 * r() ** 1.5, x = T[0] + Math.cos(a) * d, z = T[2] + Math.sin(a) * d, q = .10 + .42 * r() ** 2.5; B.boulder([x, (D.groundHeight(x, z) || 0) + (d < 9 ? .75 * Math.exp(-(((d - 6.6) / 1.9) ** 2)) : 0) + q * .3, z], q, r(), 0, n, n); } });
    // 四圈冲击：每圈隔几帧，一圈比一圈轻
    [15, 18, 21.5, 25].forEach((q, i) => at(.052 + i * .013, () => D.damage({ shape: 'sphere', pos: [T[0], T[1] + 2, T[2]], radius: q, amount: 1.15 - .13 * i, kind: 'quake', impulse: 9 - i, upBias: .3 })));
    at(.058, () => fx.spawn('heatHaze', { pos: [T[0], T[1] + 6, T[2]], radius: 13, duration: 9 }));
    // 最近的那栋：沿着它朝向落点的那一面把底柱扫掉。大楼离得远就不扫，扫一下也会整栋塌
    const near = W.filter(w => w.kind === 'piece').sort((a, b) => a.d - b.d)[0];
    const spare = near && near.d > NEAR && buildings().some(b => falling(b) && gap(b, near.p).d < 1);
    if (near && near.d < 34 && !high && !spare) at(.10, () => { const [x, , z] = near.p, tx = -near.n[2], tz = near.n[0]; D.damage({ shape: 'capsule', pos: [x - near.n[0] * 1.5 - tx * 6, T[1] + 3, z - near.n[2] * 1.5 - tz * 6], to: [x - near.n[0] * 1.5 + tx * 6, T[1] + 3, z - near.n[2] * 1.5 + tz * 6], radius: 5.5, amount: 9, kind: 'blast', impulse: 15, dir: [-near.n[0], .1, -near.n[2]] }); });
    // 砸在大楼跟前：它朝落点那一面的头两排柱脚整排断掉（只断第一排它站得住）。隔半拍，火球先盖住楼脚，楼再往下坐
    const foot = high ? null : feet(T); if (foot) at(.16, () => D.damage({ shape: 'capsule', ...foot, radius: 6.5, amount: 7 * k(), kind: 'blast', impulse: 8 }));
    at(.115, () => D.damage({ shape: 'sphere', pos: [T[0], T[1] + 6, T[2]], radius: 95, amount: .6, kind: 'wind', impulse: 0 })); // 物理线程自己按波速由近到远推
    at(.065, () => ctx.bus.emit('blackout', { pos: T, radius: 62, duration: 18 }));
    ring(5, 8.5, .4).forEach((p, i) => at(.075 + i * .022, () => fx.spawn('fireball', { pos: [p[0], p[1] + .8, p[2]], radius: 4.6 + 1.8 * Math.abs(Math.sin(i * 2.7)), intensity: .8, seed: .13 + i * .117, dark: true } as FxParams)));
    ring(8, high ? 7 : 19, .15).forEach((p, i) => at(.024 + i * .011, () => fx.spawn('groundCrack', { pos: [mix(T[0], p[0], .12), T[1], mix(T[2], p[2], .12)], to: p, radius: 2.6, intensity: 1 })));
    at(.018, () => ctx.render.decal({ pos: T, normal: [0, 1, 0], radius: 17, kind: 'scorch', birth: ctx.time.now, grow: .5 })); at(.026, () => { for (const [x, z] of [[-7, 2], [5, 6], [3, -8], [-4, -7], [9, -1]]) ctx.render.decal({ pos: [T[0] + x, T[1], T[2] + z], normal: [0, 1, 0], radius: 5, kind: 'crack', birth: ctx.time.now, grow: .1 }); });
    at(.13, () => fx.spawn('embers', { pos: [T[0], T[1] + 5, T[2]], radius: 11, intensity: 4, duration: 6 }));
    // 气浪沿街推过去：贴地一道尘墙，到哪儿哪儿的立面炸玻璃
    at(.09, () => fx.spawn('shockwave', { pos: [T[0], T[1] + .1, T[2]], radius: 48, intensity: 1 }));
    W.forEach((w, i) => at(.06 + w.d / 210, () => { if (i % 3 === 1) fx.spawn('glassBurst', { pos: [w.p[0] + w.n[0] * .3, w.p[1], w.p[2] + w.n[2] * .3], dir: w.n, radius: 2.4, intensity: 1 }); if (i % 6 === 0) ctx.bus.emit('glass', { pos: w.p, normal: w.n, area: 6, vel: [w.n[0] * 3, 0, w.n[2] * 3] }); }));
    // 长烟柱和四处的火
    at(1.0, () => fx.spawn('smokeColumn', { pos: [T[0], T[1] + 2, T[2]], radius: 4.2, duration: 34, intensity: 1 })); at(.5, () => fx.spawn('fire', { pos: [T[0], T[1] + .1, T[2]], radius: 3.4, duration: 26 }));
    ring(5, 12.5, 1.1).forEach((p, i) => at(.55 + i * .16, () => fx.spawn('fire', { pos: p, radius: 1 + .8 * Math.abs(Math.sin(i * 1.9)), duration: 14 + i * 3, intensity: i < 2 ? 1 : 0 })));
    return c.sort((a, b) => a[0] - b[0]);
  }
  /** 崩出去的火块：带烟尾的抛物线，落地起一小片火 */
  function ejecta(T: V3, seed: number) { const n = 6; return Array.from({ length: n }, (_, i) => { const a = seed * 6.28 + i / n * 6.283 + Math.sin(i * 5.1 + seed * 40) * .4, v = 15 + 11 * Math.abs(Math.sin(i * 3.7 + seed * 9)), vy = 13 + 10 * Math.abs(Math.sin(i * 2.3 + seed * 5)), x = Math.cos(a) * v, z = Math.sin(a) * v, dur = 2 * vy / 13.5, p: V3 = [0, 0, 0]; return { dur, at(t: number) { p[0] = T[0] + x * t; p[1] = T[1] + 1 + vy * t - 6.75 * t * t; p[2] = T[2] + z * t; return p; } }; }); }
  return {
    id: 'meteor', name: '운석', cooldown: 12,
    press() {
      const T = groundAt(ctx, core.aim(150), 6, 62, 20, 11), D = ctx.destruction, base = D.groundHeight(T[0], T[2]) || 0, high = T[1] - base > 2.5; // 不往自己脑袋上砸；指着屋顶就砸屋顶
      const yaw = ctx.player.yaw, best: Pick = { s: -1e9, a: yaw + .8, e: .6, lift: 0 }, hole = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(0, -1, 0), out = new THREE.Vector3(0, 1, 0), pos: V3 = [...T], hear: V3 = [...T], seed = ctx.rand(), rocks = ejecta(T, seed), bits: (FxHandle | null)[] = rocks.map(() => null); let h: FxHandle | null = null, ready = false, built = 0; const W: ReturnType<typeof walls> = [];
      const lum = { pos: [...T] as V3, l: null as null | { intensity: number; stop(): void } }, put = (p: V3, l: number) => { for (let k = 0; k < 3; k++) p[k] = T[k] + (k === 0 ? out.x : k === 1 ? out.y : out.z) * l; return p; };
      /** 路线定下来：只算一次，倒流回来再放还是这一颗 */
      const plan = () => { if (ready) return; ready = true; out.set(-Math.sin(best.a) * Math.cos(best.e), Math.sin(best.e), -Math.cos(best.a) * Math.cos(best.e)); dir.copy(out).negate(); shot.lift = best.lift; o.set(...T).addScaledVector(out, away(LAND - SEEN)); hole.copy(o).sub(ctx.render.camera.position).normalize(); };
      const tries: [number, number][] = []; for (const e of [.48, .68, .88, 1.05, 1.2]) for (let k = -9; k <= 9; k++) tries.push([yaw + k * .3, e]);
      const act = core.play({ id: 'meteor', dur: LAND + 16, cues: [
        [.015, () => { if (!ready) { scanBoxes(ctx); stand(); } }], ...Array.from({ length: 7 }, (_, i): [number, () => void] => [.03 + i * .03, () => { if (!ready) for (let q = i; q < tries.length; q += 7) rate(T, tries[q][0], tries[q][1], best); }]), [.25, () => plan()], [.30, () => { if (!built) W.push(...walls(ctx, T, 5, 11, 60)); }], [.34, () => { if (!built) W.push(...walls(ctx, T, 14, 11, 60, .5)); }], [.38, () => { if (built) return; built = 1; act.cues.push(...after(T, dir, W, high)); act.cues.sort((x, y) => x[0] - y[0]); }],
        [0, () => { ctx.player.pose('raise'); ctx.bus.emit('spell', { id: 'meteor', phase: 'charge', pos: hear }); }],
        [SEEN, () => { put(pos, away(LAND - SEEN)); h = ctx.fx.spawn('meteorTrail', { pos, radius: R, duration: 30, intensity: 1 }); lum.l = ctx.lights.flash({ pos: lum.pos, color: [1, .50, .2], intensity: 1, range: 210, duration: 60, curve: t => { const u = LAND - SEEN - t, q = clamp(1 - u / (LAND - SEEN)); return u < 0 ? 0 : (.35 + 6.5 * q * q * q) * Math.max(Math.min(80, away(u)), 26) ** 2 * ss(0, .5, t); } }); }],
        [1.45, () => ctx.bus.emit('spell', { id: 'meteor', phase: 'release', pos: hear })],
        // 越近越抖得厉害；玻璃从落点附近先一扇扇震裂
        ...[1.2, 1.55, 1.9, 2.2, 2.45, 2.7, 2.9].map((t, i): [number, () => void] => [t, () => ctx.bus.emit('shake', { pos: v3(ctx.player.pos), amount: .10 + .085 * i, duration: .75 })]),
        ...[2.25, 2.55, 2.8, 2.95].map((t, i): [number, () => void] => [t, () => { const w = W[(i * 5 + 2) % Math.max(1, W.length)]; if (!w) return; D.damage({ shape: 'sphere', pos: [w.p[0], w.p[1] + i * 1.5, w.p[2]], radius: 3 + i * .8, amount: .2, kind: 'crush', impulse: 0 }); if (w.kind === 'static') ctx.bus.emit('glass', { pos: w.p, normal: w.n, area: 3, vel: [w.n[0], 0, w.n[2]] }); }]),
        [2.2, () => ctx.player.pose('idle')],
        [LAND - HUSH, () => ctx.bus.emit('spell', { id: 'meteor', phase: 'end', pos: T })],
        [LAND, () => { h?.stop(.2); lum.l?.stop(); }],
        [LAND + .07, () => rocks.forEach((r, i) => { bits[i] = ctx.fx.spawn('meteorTrail', { pos: r.at(.07), radius: .42 + .06 * i, duration: r.dur + .4, intensity: .12 }); })],
        ...rocks.map((r, i): [number, () => void] => [LAND + r.dur, () => { bits[i]?.stop(.3); const p = r.at(r.dur), y = D.groundHeight(p[0], p[2]) || 0, at: V3 = [p[0], y, p[2]]; ctx.bus.emit('impact', { pos: at, normal: [0, 1, 0], energy: 60000, mat: 'concrete' }); if (i % 2 === 0) ctx.fx.spawn('fire', { pos: at, radius: .8, duration: 11, intensity: i ? 0 : 1 }); }]),
      ].sort((x, y) => (x[0] as number) - (y[0] as number)) as Act['cues'], tick(t) {
        if (t >= SEEN && t < LAND) { put(pos, away(LAND - t)); for (let k = 0; k < 3; k++) hear[k] = pos[k]; h?.set({ pos }); }
        const s = t - LAND; if (s > .07 && s < 5) for (let i = 0; i < rocks.length; i++) if (s < rocks[i].dur) bits[i]?.set({ pos: rocks[i].at(s) });
      }, linger: 0, draw(t) {
        const pull = ss(.35, 1.5, t) * (1 - ss(LAND + 1.4, LAND + 3.2, t)); core.eye(UP * pull, BACK * pull, WIDE * pull, shot.lift * (ss(.35, 1.2, t) - ss(LAND - .55, LAND - .02, t))); // 看天：镜头轻轻抬起来，落地前放回去。只由年龄算，倒流、重置自己归零
        if (t < SEEN || t > LAND) return; put(lum.pos, Math.min(80, away(LAND - t)) + 7); /* 灯在石头身后七米：照得着街，光晕不糊在石头脸上 */
      } });
      const shot: Shot = { a: act, hole, lift: 0, T }; shots.push(shot); if (shots.length > 6) shots.shift();
    },
    // 天空完全由年龄决定，倒流时照样每帧算
    update() {
      const now = ctx.time.now; B.at(now); let dark = 0, open = 0, heat = 0, s0: Shot | null = null; for (const s of shots) { if (!core.acts.includes(s.a)) continue; const t = now - s.a.birth; if (t < 0 || t > LAND + 16) continue; dark = Math.max(dark, ss(0, .9, t) * (1 - ss(LAND + 3, LAND + 12, t))); const k = ss(.28, 1.3, t) * (1 - ss(LAND + 3.5, LAND + 14, t)); if (k > open) { open = k; s0 = s; heat = (ss(.3, 1.2, t) * (1 - ss(LAND - .3, LAND + 6, t) * .85)) * (1 + .12 * Math.sin(t * 7) + .08 * Math.sin(t * 13)); sky.heat.value.y = t; } }
      if (s0) sky.hole.value.set(s0.hole.x, s0.hole.y, s0.hole.z, open); else sky.hole.value.w = 0; sky.heat.value.x = heat; sky.dark = dark; applySky(ctx);
      // 云洞一开，街灯跟着发虚，一明一暗
      let z: Shot | null = null, dim = 1; for (const s of shots) if (core.acts.includes(s.a)) { const t = now - s.a.birth; if (t > .5 && t < LAND) { z = s; dim = 1 - ss(.5, 1.2, t) * (.30 + .22 * Math.abs(Math.sin(Math.floor(t * 13) * 12.9898) * 43758.5453 % 1)); } } if (hum && (!z || hum[0] !== z.T[0] || hum[2] !== z.T[2])) { ctx.render.setPower(hum, 57, 1); hum = null; } if (z) { hum = z.T; ctx.render.setPower(hum, 57, dim); }
    },
  };
};
