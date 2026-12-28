// 寒潮：掌前白光一爆，一圈贴地的寒气撞出去，霜的前沿贴着地冲到准星，再往外铺、往墙上爬，一秒内盖住两三层楼。
// 前沿扫过的当场有反应：玻璃长冰花、几块小玻璃冻裂掉下来，招牌和窗灯闪两下变暗，积水啪地变白，屋檐、招牌、空调底下长冰柱。
// 冻透那一刻有一声脆响和一下轻震：可以打了。伤害跟着霜的前沿走，构件变脆，一直脆着；冻过的地方再被打碎，多迸一把冰碴和白霜气。
import * as THREE from 'three';
import type { V3 } from '../core/contracts';
import { Track, ss, v3, type Act, type Make } from './core';
import { Volumes } from './volume';
import { Icicles } from './icicles';

const SPEED = 36, CREEP = 15, T0 = .1, MIST: V3 = [.62, .67, .72], FOGS = 4;
interface Cast { act: Act; foot: V3; p: V3; n: V3; wall: boolean; R: number; t1: number; done: number }
export const frost: Make = (ctx, core) => {
  ctx.tuning['寒潮范围'] = { value: 11, min: 4, max: 17, label: '한파 범위(m)' }; ctx.tuning['寒潮脆化'] = { value: .8, min: .2, max: 1, label: '한파 취성' };
  const zones: { t: number; p: V3; r: number }[] = [], casts: Cast[] = [], D = ctx.destruction, ice = new Icicles(ctx), fog = new Volumes(ctx, 'fog', FOGS, 8); let round = 0, used = 0, warm = 3, flick: V3 | null = null, flickR = 0;
  ctx.bus.on('reset', () => { zones.length = casts.length = 0; }); ctx.bus.on('rewind', e => { if (e.active) return; const n = ctx.time.now; for (let i = zones.length - 1; i >= 0; i--) if (zones[i].t > n) zones.splice(i, 1); for (let i = casts.length - 1; i >= 0; i--) if (casts[i].act.birth > n) casts.splice(i, 1); });
  const frozen = (p: V3) => { const now = ctx.time.now; for (const z of zones) if (now > z.t + .3 && now < z.t + 90 && (p[0] - z.p[0]) ** 2 + (p[1] - z.p[1]) ** 2 + (p[2] - z.p[2]) ** 2 < z.r * z.r) return true; return false; };
  ctx.bus.on('fracture', e => {
    if (ctx.time.rewinding || !zones.length || !frozen(e.pos)) return; const now = ctx.time.now; if (now - round > .25 || now < round) { round = now; used = 0; } if (used++ > 5) return;
    ctx.fx.spawn('glassBurst', { pos: [...e.pos], radius: Math.min(1.6, .5 + e.size * .6), intensity: .75, vel: [e.vel[0] * .5, Math.max(1, e.vel[1] * .5), e.vel[2] * .5] }); ctx.fx.spawn('dustPuff', { pos: [...e.pos], radius: Math.min(2, .7 + e.size * .5), intensity: .45, color: MIST, vel: [e.vel[0] * .25, .4, e.vel[2] * .25] });
  });
  return {
    id: 'frost', name: '한파', cooldown: 1.3,
    press() {
      ctx.player.pose('cast'); const { point, normal } = core.aim(60), R = core.tune('寒潮范围'), amt = core.tune('寒潮脆化'), P = ctx.player.pos, n = v3(normal), wall = normal.y < .5, p = v3(point), gy = (x: number, z: number) => D.groundHeight(x, z) || 0;
      const dx = p[0] - P.x, dz = p[2] - P.z, L = Math.max(.5, Math.hypot(dx, dz)), ux = dx / L, uz = dz / L, T1 = T0 + L / SPEED, tg = R / CREEP, cues: Act['cues'] = [], hand = core.palm(new THREE.Vector3(), .12), aim = point.clone().sub(hand).normalize(), seed = ctx.rand();
      const hurt = (q: V3, r: number, a: number) => D.damage({ shape: 'sphere', pos: q, radius: r, amount: a, kind: 'frost', impulse: 0 }), mark = (q: V3, r: number) => { zones.push({ t: ctx.time.now, p: q, r }); if (zones.length > 40) zones.shift(); };
      /** 离中心 d 米的地方，霜几时到 */
      const when = (d: number) => T1 + tg * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, d / R))));
      // 掌前白爆：光、贴地一圈、震一下
      let out = false, /* 左手的气浪环往掌心外侧让，不画在头上 */ shy = 0, bx = P.x, bz = P.z; const ran = new Track(), off: V3 = [0, 0, 0]; cues.push([.02, () => ctx.bus.emit('spell', { id: 'frost', phase: 'charge', pos: v3(core.hand()) })], [T0, () => {
        /* 按下时手还垂着：寒气从哪出、朝哪去，要等掌心真推到身前这一刻才定，倒回来再放还是这一发 */ if (!out) { out = true; core.palm(hand, .12); aim.copy(point).sub(hand).normalize(); if (core.left) shy = .12; bx = P.x; bz = P.z; } const h = v3(hand), g = gy(P.x + ux, P.z + uz); ctx.bus.emit('spell', { id: 'frost', phase: 'release', pos: h }); ctx.lights.flash({ pos: [h[0] + ux * 1.2, h[1] + .2, h[2] + uz * 1.2], color: [.66, .84, 1], intensity: 900, range: 26, duration: .5, curve: a => Math.exp(-a * 13) }); ctx.bus.emit('shake', { pos: h, amount: .55, duration: .4 });
        ctx.fx.spawn('shockwave', { pos: [P.x + ux * 1.6, Math.max(g, P.y - .5) + .3, P.z + uz * 1.6], radius: 7, intensity: .38 }); for (let i = 0; i < 3; i++) { const v = 26 - i * 5, j = () => (ctx.rand() - .5) * 3; ctx.fx.spawn('dustPuff', { pos: [h[0] + aim.x * (.2 + i * .4), h[1] + aim.y * (.2 + i * .4) - .06 * i, h[2] + aim.z * (.2 + i * .4)], dir: [aim.x, aim.y - .15, aim.z], radius: .26 + .13 * i, intensity: .24, color: MIST, vel: [ux * v + j(), Math.min(0, aim.y * v) - 5.5, uz * v + j()] }); } }]);
      // 一路铺过去：由窄到宽，首尾搭着
      const m = Math.min(8, Math.floor(L / 2.1)); for (let i = 0; i < m; i++) { const u = (i + .6) / m, d = 1.6 + (L - 3) * u, s = (ctx.rand() - .5) * 1.4 * (.4 + u), x = P.x + ux * d - uz * s, z = P.z + uz * d + ux * s, r = 1.25 + 2.4 * u + .7 * ctx.rand(), q: V3 = [x, gy(x, z), z]; cues.push([T0 + d / SPEED, () => { ctx.fx.spawn('frostSpread', { pos: q, radius: r, duration: 8, intensity: .35, vel: [CREEP, 0, 0] }); if (i % 2) hurt([q[0], q[1] + .6, q[2]], r * 1.5, amt); mark(q, r * 1.2); }]); }
      // 主霜面：地上一片、墙上一片
      const foot: V3 = wall ? [p[0] + n[0] * .8, gy(p[0] + n[0] * .8, p[2] + n[2] * .8), p[2] + n[2] * .8] : p, low = p[1] - foot[1] < R * .8;
      cues.push([T1, () => { if (wall) ctx.fx.spawn('frostSpread', { pos: p, dir: n, radius: R * 1.08, duration: 8, intensity: .4, vel: [CREEP, 0, 0] }); if (!wall || low) ctx.fx.spawn('frostSpread', { pos: foot, radius: wall ? R * .85 : R, duration: 8, intensity: .45, vel: [CREEP, 0, 0] }); ctx.bus.emit('freeze', { pos: wall && !low ? p : foot, radius: R }); mark(p, R); ctx.bus.emit('shake', { pos: p, amount: .3, duration: .5 });
        ctx.lights.flash({ pos: [p[0] + n[0] * 2, p[1] + n[1] * 2 + .6, p[2] + n[2] * 2], color: [.62, .8, 1], intensity: 420, range: 30, duration: 1.2, curve: a => Math.min(1, a * 20) * Math.exp(-a * 5) }); }]);
      const spots: [V3, number][] = [], N = 6; for (let i = 1; i <= N; i++) { const f = i / N; cues.push([when(R * f), () => hurt([p[0], p[1] + (wall ? 0 : .5), p[2]], R * f + .9, amt)]); }
      // 霜爬到墙根就往墙上爬
      if (!wall) { const o = new THREE.Vector3(p[0], p[1] + 1.1, p[2]), d = new THREE.Vector3(), got: V3[] = []; for (let i = 0; i < 16 && got.length < 6; i++) { const a = i * .3927 + .2; d.set(Math.cos(a), 0, Math.sin(a)); const h = D.raycast(o, d, R); if (!h || Math.abs(h.normal.y) > .3 || (h.kind !== 'piece' && h.kind !== 'static') || got.some(g => Math.hypot(g[0] - h.point.x, g[2] - h.point.z) < 3)) continue; const q = v3(h.point), w = v3(h.normal), r = Math.min(7, (R - h.distance) * .95 + 2.6); got.push(q); q[1] = p[1] + r * .42; cues.push([when(h.distance) + .06, () => { ctx.fx.spawn('frostSpread', { pos: q, dir: w, radius: r, duration: 8, intensity: .4, vel: [CREEP, 0, 0] }); hurt(q, r * .7, amt * .8); }], [T1 + tg + .35, () => hurt(q, r * 1.15, amt * .8)]); spots.push([q, r]); } }
      // 冰柱：下一帧再挑下沿，不挤在出手那一帧。出生时刻跟着前沿
      const birth = ctx.time.now; cues.push([T0 + .05, () => ice.grow(p, R * .95, d => birth + when(d) + .12, 420)]);
      // 几块小玻璃冻裂掉下来：霜到了那儿，愣一下，啪
      cues.push([T0 + .08, () => { for (const [i, g] of ice.panes(p, R * .9, 5, seed).entries()) { const d = Math.hypot(g[0] - p[0], g[1] - p[1], g[2] - p[2]); act.cues.push([Math.max(when(d) + .16 + .07 * i, T0 + .1), () => D.damage({ shape: 'sphere', pos: g, radius: .35, amount: .12, kind: 'crush', impulse: .7, dir: n })]); } }]);
      cues.push([T1 + tg * .5, () => { for (const [q, r] of spots) mark(q, r); }], [T1 + tg + .05, () => { ctx.audio.play('ice_shatter', { pos: p, gain: .5, rate: 1.35 }); ctx.bus.emit('shake', { pos: p, amount: .42, duration: .22 }); ctx.bus.emit('spell', { id: 'frost', phase: 'end', pos: p }); }]); cues.sort((a, b) => a[0] - b[0]);
      const act = core.play({ id: 'frost', dur: T1 + tg + 1, cues, draw: a => { const u = a - T0; if (u > 0 && u < .5) { core.eye(0, .28 * Math.exp(-u / .12), 5 * Math.exp(-u / .1)); if (u < .22) { /* 人跑着，环带着人这零点几秒挪的那段一起走 */ if (!ctx.time.rewinding) ran.put(ctx.time.now, P.x - bx, 0, P.z - bz); ran.at(ctx.time.now, off); ctx.render.distort({ pos: [hand.x + off[0] + aim.x * (.15 + 34 * u) + aim.z * shy, hand.y + aim.y * (.15 + 34 * u) - .3 * ss(0, .1, u), hand.z + off[2] + aim.z * (.15 + 34 * u) - aim.x * shy], radius: .3 + 5 * u, strength: .14 * (1 - u / .22), kind: 'ring' }); } } } });
      casts.push({ act, foot, p, n, wall: wall && low, R, t1: T1, done: T1 + tg }); if (casts.length > 30) casts.shift();
    },
    update() {
      ice.update(); if (warm > 0 && !ctx.time.rewinding && --warm === 0) ice.warm(); const now = ctx.time.now; let k = 0, fl: Cast | null = null, la = 0;
      for (let i = casts.length - 1; i >= 0; i--) {
        const c = casts[i], a = now - c.act.birth - c.t1 + .15; if (a > 0 && a < 1.1 && !fl) { fl = c; la = a; } if (a <= 0 || a > 11 || k >= FOGS) continue; const m = fog.mesh[k], out = ss(11, 4, a) * (k === FOGS - 1 ? .5 : 1), R = c.R * 1.12 * (1 - Math.exp(-a / .42)) + a * .18, top = c.wall ? Math.min(c.R * .95, c.p[1] - c.foot[1] + c.R * .6) : 0; m.visible = true;
        fog.v3(k, 'uC').set(c.foot[0], c.foot[1], c.foot[2]); fog.v4(k, 'uF').set(a, 1.25 * out * ss(0, .25, a), R, .55 + .25 * Math.exp(-a / 1.2)); fog.v4(k, 'uW').set(c.p[0], c.p[2], c.n[0], c.n[2]); const w = Math.hypot(c.n[0], c.n[2]) || 1, W = fog.v4(k, 'uW'); W.z /= w; W.w /= w; fog.v4(k, 'uK').set(c.wall ? ss(.05, .6, a) * ss(8, 3, a) : 0, c.R * .72, top, 1.5 + a * 7);
        const r = Math.max(R + 2.5, c.wall ? c.R * 1.1 : 0); fog.v3(k, 'uLo').set(c.foot[0] - r, c.foot[1] - .3, c.foot[2] - r); fog.v3(k, 'uHi').set(c.foot[0] + r, c.foot[1] + Math.max(2, top), c.foot[2] + r); k++;
      }
      while (k < FOGS) fog.mesh[k++].visible = false;
      // 前沿扫过时招牌和窗灯闪两下（之后由霜盖着变暗）
      if (fl) { const h = Math.sin(Math.floor(la * 22) * 127.1 + fl.act.birth * 13) * 43758.5453, q = h - Math.floor(h); if (flick && flick !== fl.p) ctx.render.setPower(flick, flickR, 1); flick = fl.p; flickR = fl.R * .9; ctx.render.setPower(flick, flickR, q > .45 + la * .4 ? .18 : .96); } else if (flick) { ctx.render.setPower(flick, flickR, 1); flick = null; }
    },
  };
};
