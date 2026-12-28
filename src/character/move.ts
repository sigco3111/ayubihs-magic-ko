// 移动层：按键 → 胶囊速度 → 全身动作。停步、掉头、跳、落地、翻滚、跨越用动捕片段，按走过的距离放（脚不滑）；走跑侧退蹲是一个连续混合的步态空间。
// 片段由 assets-src/character/move.py 生成。姿势里的倾身直接写进 Out.p，不用 Out.lean/side/tf/ts。
import { Vector3 } from 'three';
import { BI, planted, type Body, type Kit, type Move, type Out, type Sense, type Take } from './act';
import { createHover } from './move_air';
import { Push, dipAt } from './move_push';
import { arch, look, phaseAt, prepare, reach, sample, tilt, turnBone, yawAt, type One } from './move_clip';
import type { Ground } from './legs';
import { clamp, damp, noise1, qmul, qnlerp, qrot, smooth, wrap } from './qmath';
import { newPose, type Pose } from './rig';

/** 踩一脚换向时的减速度（米/秒²） */
const CUT = 17;
export const enum St { LOCO, STOP, TURN, SPIN, AIR, LAND, ROLL, HOVER, OVER, VAULT }
const NAME = ['走跑', '停步', '转向', '原地转', '腾空', '落地', '翻滚', '悬停', '跨过', '翻越'], G = 9.81, D90 = Math.PI / 2;
/** 一次性的段，存盘用下标 */
const ONES = ['m_stop', 'm_stop1', 'm_stopw', 'm_u180', 'm_t135', 'm_t90', 'm_jump', 'm_rjump', 'm_drop', 'm_land', 'm_land2', 'm_roll', 'm_over', 'm_vault', 'm_spin'] as const;
const enum C { STOP, STOP1, STOPW, U180, T135, T90, JUMP, RJUMP, DROP, LAND, LAND2, ROLL, OVER, VAULT, SPIN }
/** 转向段：从哪一秒切入的窗口、放到哪一秒接回跑步 */
const TURN: Record<number, [number, number, number]> = { [C.U180]: [.1, .5, 1.6], [C.T135]: [.08, .4, 1.82], [C.T90]: [.08, .42, 1.5] };

export function createMove(kit: Kit): Move | null {
  const { rig, cut } = kit, R = rig.clips; if (!R.m_stop) return null;
  const A = newPose(), B = newPose(), idle0 = newPose(), con = new Float32Array(4), gr: Ground = { y: 0, sx: 0, sz: 0 }, rc = (n: string) => R[n] as Take, hover = createHover(rig);
  rig.sample(R.idle, 0, idle0); const one: One[] = ONES.map((n, i) => prepare(rig, n, rc(i === C.STOPW || i === C.OVER ? 'walk' : 'run'), A));
  // ---- 状态（save/load 存的就是这些）
  let st: St = St.LOCO, ci = 0, tc = 0, mir = false, phase = 0, h0 = 0, ho = 0, k0 = 1, dn = 0, t0 = 0, cr = 0, idleT = 0, slow = 0, wS = 0, wB = 0, resid = 0;
  // ---- 过一会儿自己会恢复的
  let hv = 0, sgn = 1, bk = false, stag = 0, lvx = 0, lvz = 0, wasE = false, fresh = true, ax = 0, az = 0, warp = 1, sq = 0, sqv = 0, peak = 0, kind = 0, tgo = 1, tick = 0, still = 0, slope = 0, spinW = 0, since = 0, rush = 0, throwW = 0, throwL = .3, rough = 0, roughV = 0, rside = 0, y0 = 0, y1 = 0, arc = 0, len = 1, gone = 0, tdir = 0, rx = 0, ry = 0, rz = 0, grace = 0;
  /** 按早了先记着的跳和起飞（剩几秒）、蹲起的速度、头顶有没有东西、停步时身体落在胶囊后面多少、停步那段的几个比例 */
  let up1 = 0, off0 = 0, offR = 0, jb = 0, eb = 0, crv = 0, roof = 0, lag = 0, lagM = 0, r0 = 1, kap = 1, up2 = 0, first = 0, /* 翻滚：按早了记着的、滚完歇多久 */ rb = 0, rcd = 0, /* 入滚时站着的程度 */ sunk = 0, /* 走着横挪了多久、往哪边 */ lat = 0, latS = 0; const from = newPose(); const push = new Push(rig), knob = (): number => kit.ctx.tuning['角色.出手后不减速']?.value ?? 1;
  kit.ctx.tuning['角色.出手后不减速'] ??= { value: 1, min: 0, max: 1, label: '달리며 쏘면 발사 후 바로 전속력' }; // 按住蓄力的照旧限速
  const go = (n: St, hl: number) => { st = n; since = first = 0; cut(hl); }, enter = (n: St, c: number, t: number, m: boolean, hl: number) => { ci = c; tc = t0 = t; mir = m; go(n, hl); };
  const cyc = (x: number) => x - Math.round(x), ph = () => { phase = phaseAt(one[ci], tc) + (mir ? .5 : 0); phase -= Math.floor(phase); };
  /** 在窗口里挑一帧（连同左右镜像），双脚的位置和现在最接近 */
  let bt = 0, bm = false; const pick = (c: number, a: number, b: number, like = (a + b) / 2) => { const o = one[c], f = (o.c.n - 1) / o.c.dur; let e = 1e9; for (let i = Math.round(a * f); i <= Math.round(b * f); i++) for (let m = 0; m < 2; m++) { const q = Math.abs(cyc(o.ph[i] + m * .5 - phase)) + Math.abs(i / f - like) * .22; if (q < e) { e = q; bt = i / f; bm = m === 1; } } return bt; };
  const spring = (b: Body, tgt: number, w: number, dt: number) => { const e = wrap(tgt - b.heading); hv += (e * w * w - 2 * w * hv) * Math.min(dt, .04); hv = clamp(hv, -11, 11); b.heading = wrap(b.heading + hv * dt); };
  /** 停步：每一段走到哪一秒算收完；急转：原来方向上的速度在哪一秒归零 */
  const zero = (i: number) => { const o = one[i], n = o.c.n; for (let k = 3; k < n; k++) if (o.v[k] * Math.cos(o.dir[k] - o.dir[3]) < .12) return k / (n - 1) * o.c.dur; return o.c.dur * .5; }, ZERO = ONES.map((_, i) => i === C.U180 || i === C.T135 || i === C.T90 ? zero(i) : 0);
  /** 离收尾还剩 r 米时是哪一秒 */
  const left = (o: One, r: number) => { const n = o.c.n, S = o.s[n - 1]; for (let k = n - 1; k > 0; k--) if (S - o.s[k - 1] >= r) { const a = S - o.s[k], b = S - o.s[k - 1]; return (k - (b > a ? (r - a) / (b - a) : 0)) / (n - 1) * o.c.dur; } return 0; };
  /** 段内朝向 → 世界：以进入时的行进方向为准，转角按需要缩放 */
  const mapped = (t: number) => { const o = one[ci], s = mir ? -1 : 1; return h0 + s * k0 * (yawAt(o, t) - look(o, o.dir, t0)); };
  const clipHeading = (b: Body, dt: number, rate = 9) => { if (dt <= 0) return; const m = mapped(tc); hv = clamp(hv + clamp(wrap(m + ho * Math.exp(-rate * dt) - b.heading) / dt - hv, -130 * dt, 130 * dt), -11, 11); b.heading = wrap(b.heading + hv * dt); ho = wrap(b.heading - m); }; // 转身的快慢也是连着变的，切进来那一帧不甩
  const hold = (b: Body) => { ho = wrap(b.heading - mapped(tc)); };

  // ================================================================ 移动
  function drive(dt: number, s: Sense, b: Body) {
    const v = b.vel, any = s.wx !== 0 || s.wz !== 0, busy = s.busy > .35 && !(grace > 0 && s.gest.name === 'idle'), D = kit.ctx.destruction; b.landT += dt; since += dt; if (grace > 0) grace -= dt; if (off0 > 0) off0 -= dt; tick++; if (s.jump) jb = .2; if (s.roll) rb = .2; else if (rb > 0 && !(s.plant && !s.gest.wait)) rb -= dt; /* 手还按在地上时先记着，双脚一放开就滚 */ if (rcd > 0 && st !== St.ROLL) rcd -= dt; if (fresh) { fresh = false; hv = 0; lvx = v.x; lvz = v.z; }
    // 外面推了一把（气浪）：先踉跄着，半秒内收回控制
    if (Math.hypot(v.x - lvx, v.z - lvz) > .45) { stag = .55; if (st === St.STOP || st === St.TURN || st === St.SPIN) { ph(); go(St.LOCO, .08); } } if (stag > 0) stag -= dt;
    const sp = Math.hypot(v.x, v.z), want = Math.atan2(s.wx, s.wz), mh = sp > .2 ? Math.atan2(v.x, v.z) : b.heading, free = !busy && stag <= 0 && !s.plant, off = any && sp > .2 ? Math.abs(wrap(want - mh)) : 0, eNow = s.hoverKey && !wasE; wasE = s.hoverKey; if (eNow) eb = .12; const eDown = eb > 0;
    // ---- 蹲
if (cr > .5 && b.grounded) { if (tick % 4 === 0) { const h = (k: number) => s.ray(b.pos.x - v.x * k, b.pos.y + 1.0, b.pos.z - v.z * k, 0, 1, 0, .8) >= 0; roof = +(h(0) || (sp > .2 && h(.3 / sp))); } } else roof = 0; const low = s.crouch || roof > 0;
    { const w = low ? 13 : 8.5, g = low && b.grounded && st !== St.ROLL ? 1 : 0, h = Math.min(dt, .04); crv += ((g - cr) * w * w - 2 * w * crv) * h; cr = clamp(cr + crv * h, 0, 1); } // 二阶：起步从零加速，不是一下弹起来
    // ---- 起跳、翻越、腾空
    const locked = (st === St.ROLL && since < (gone > .5 ? .52 : .45)) || (st === St.LAND && ci === C.LAND && since < .12) || st === St.VAULT || st === St.OVER, slam = s.gest.name === 'slam' && !s.gest.wait;
    if (b.launch >= 0 && slam) { b.launch = -1; go(St.LOCO, .06); } // 正要起飞时拍地：不飞了，留在地上拍
    const edge = !b.grounded && st === St.AIR && kind === 2 && b.airT < .1 && !b.hovering && !s.gest.wait; // 刚跨出边缘还算在地上
    if (jb > 0 && (b.grounded || edge) && b.launch < 0 && !s.plant && !locked) { jb = 0; if (!(any && b.grounded && probe(s, b, true))) { ph1(); kind = sp > 1.6 ? 1 : 0; const f = b.lastFoot; push.drop(); if (kind) { pick(C.RJUMP, .16, .27, .27); enter(St.AIR, C.RJUMP, .2, bm, .05); } else if (cr > .4 || s.gest.name === 'slam' || st === St.ROLL || st === St.TURN || sp > 1 || (st === St.LAND && ci !== C.JUMP) || !b.grounded) enter(St.AIR, C.JUMP, .36, f === 1, .06); else { ci = C.JUMP; tc = t0 = .3; mir = f === 1; st = St.AIR; since = 0; first = 1; push.grab(b, -1); } /* 不喊 cut：惯性会把下蹲拖晚两三帧，air() 里自己从上一帧的姿势接 */ h0 = b.heading; v.y = 4.9; b.grounded = false; b.airT = 0; b.landT = 9; b.launch = -1; peak = 0; y0 = b.pos.y; } }
    else if (jb > 0 && !locked && !(slam && s.gest.age > .29)) jb -= dt; // 锁着的时候（翻滚、翻越、手还按在地上）先记着，一放开就跳
    if (eDown && b.grounded && b.launch < 0 && b.energy > .3 && !s.plant && !(st === St.ROLL && since < .3) && st !== St.VAULT) { eb = 0; b.launch = 0; enter(St.HOVER, C.JUMP, .3, false, .045); hover.reset(v.x, v.z); } else if (eb > 0 && !(st === St.ROLL && since < .3)) eb -= dt;
    if (b.launch >= 0) { b.launch += dt; if (b.launch > .17) { b.launch = -1; b.grounded = false; b.airT = 0; v.y = Math.max(v.y, 7.5); s.splash(1); cut(.09); } }
    if (st === St.VAULT && eNow && b.energy > .1 && s.hoverKey) { eb = 0; b.grounded = false; b.airT = 0; v.y = Math.max(v.y, 3); st = St.AIR; } // 翻到一半起飞
    b.hovering = s.hoverKey && !s.gest.wait && !b.grounded && st !== St.VAULT; if (b.hovering && st !== St.HOVER) { go(St.HOVER, .11); hover.reset(v.x, v.z); }
    // ---- 主动翻滚：朝按着的方向，没按就朝脸朝的方向。空中、悬停、被推着踉跄、手按在地上时不滚；面前就是墙也不滚
    if (rb > 0 && b.grounded && b.launch < 0 && !s.plant && stag <= 0 && rcd <= 0 && !locked && st !== St.ROLL && st !== St.HOVER) { rb = 0; const a = any ? want : b.heading; if (!wall(s, b, a, 1.25)) { ph1(); push.drop(); if (slam) { pick(C.ROLL, .12, .24, .18); s.gest.set('idle'); } else pick(C.ROLL, 0, .12, .05); /* 拍完地还蹲着：从已经压低的那几格切进去，收势当场作废 */ { const e = wrap(a - b.heading); if (sp < 1 && Math.abs(e) > .4) bm = e > 0; } /* 站着往旁边滚：往哪边滚就先跨哪边的脚，不并着腿倒下去 */ enter(St.ROLL, C.ROLL, bt, bm, .08); sunk = slam ? 0 : 1 - smooth(1, 2.6, sp); h0 = a; k0 = 1; gone = 1; dn = clamp(sp, 4.3, 5.6); rcd = .25; } }
    // ---- 地面上换状态
    if (b.grounded && b.launch < 0) {
      if (st === St.HOVER) go(St.LOCO, .1);
      if (st === St.LOCO || st === St.STOP || st === St.SPIN || (st === St.LAND && any && (ci !== C.LAND || since > .12)) || (st === St.ROLL && any && (gone > .5 ? tc > 1.52 : since > .45))) {
        const ok = free && cr < .4;
        if (!any) { if (st === St.LOCO && ok && sp > .9 && Math.abs(wrap(mh - b.heading)) < .8) { const c = sp > 4.3 ? C.STOP : sp > 2.5 ? C.STOP1 : C.STOPW; r0 = sp * sp / 2 / (c === C.STOPW ? 6 : 9.5); const m = left(one[c], r0 * .98); pick(c, Math.max(0, m - .24), Math.min(one[c].c.dur - .3, m + .2), m); enter(St.STOP, c, bt, bm, .105); { const o = one[c], q = o.s[o.c.n - 1] - look(o, o.s, bt); kap = r0 / Math.max(.05, q); lagM = Math.min(.3, r0 * .2); lag = 0; } h0 = mh; k0 = 1; hold(b); } }
        else if (off > (st === St.LOCO ? 1.8 : 1.05) && sp > 2.5 && ok) { const d = wrap(want - mh), a = Math.abs(d), c = a > 2.72 ? C.U180 : a > 1.95 ? C.T135 : C.T90; if (st !== St.LOCO) ph(); { /* 从片段里“还要滑这么远才停住”的那一刻切进去：慢跑掉头就从后半截开始 */ const o = one[c], e = Math.hypot((s.run ? 5.6 : 2) * Math.cos(d) - sp, (s.run ? 5.6 : 2) * Math.sin(d)), T = sp / (CUT * Math.max(.2, (sp - (s.run ? 5.6 : 2) * Math.cos(d)) / e)), rem = sp * T / 2, z = ZERO[c], Sz = look(o, o.s, z); let m = .1; while (m < z - .12 && Sz - look(o, o.s, m) > rem * .9) m += .02; WN[0] = Math.max(.08, m - .15); WN[1] = Math.min(z - .1, m + .15); pick(c, WN[0], WN[1], m); } const w = [WN[0], WN[1], TURN[c][2]]; const o = one[c], full = look(o, o.dir, w[2]) - look(o, o.dir, bt); /* 段本身往哪边转定了镜像，别被相位挑反 */ const m = Math.sign(full) !== Math.sign(d); if (m !== bm) { let e = 9; const f = (o.c.n - 1) / o.c.dur; for (let i = Math.round(w[0] * f); i <= w[1] * f; i++) { const q = Math.abs(cyc(o.ph[i] + (m ? .5 : 0) - phase)); if (q < e) { e = q; bt = i / f; } } } enter(St.TURN, c, bt, m, .115); h0 = mh; k0 = a / Math.abs(look(o, o.dir, w[2]) - look(o, o.dir, bt)); dn = sp / Math.max(.5, look(o, o.v, bt)); tdir = want; hold(b); }
        else if (sp < 1.3 && !s.run && ok && crab(s, b, want)) { if (st !== St.LOCO) go(St.LOCO, .1); if (sp < .4 && still > .12) phase = wrap(want - b.heading) > 0 ? .53 : .87; }
        else if (ok && sp < 1.3 && (st === St.LOCO || st === St.SPIN || st === St.LAND || (st === St.STOP && sp < 1.3))) { if (off0 <= 0 && (sp < .55 || st !== St.LOCO)) { const e = wrap(want - b.heading), l = Math.abs(e) > .3 ? e < 0 : b.lastFoot === 0; if (st !== St.LOCO) go(St.LOCO, .1); else cut(.08); phase = l ? .15 : .65; off0 = OFF; offR = s.run ? 1 : 0; } else if (st !== St.LOCO) go(St.LOCO, .1); }
        else if (st === St.ROLL || st === St.LAND || st === St.STOP || st === St.SPIN) { if (st !== St.SPIN) ph(); go(St.LOCO, st === St.ROLL && gone > .5 ? .13 : .1); }
      }
      if (st === St.STOP && (busy || cr > .4)) { ph(); go(St.LOCO, .12); }
      if ((st === St.ROLL || st === St.LAND) && slam && s.plant) { ph(); go(St.LOCO, .08); } // 滚着、落地时拍地：把滑动交给下面的急刹
      if (st === St.LOCO && any && sp > 1 && cr < .3 && stag <= 0 && !s.plant && tick % 3 === 0) probe(s, b, false);
    }
    // ---- 水平速度
    const q = kit.ctx.spells?.current, tapped = s.gest.name === 'cast' && q !== 'wind' && q !== 'firestorm' && q !== 'gravity'; /* 按住的那几个收势要转身、甩臂，仍限速 */ const free1 = busy && knob() > .5 && (s.gest.name === 'idle' || (tapped && s.gest.age > .3)); let vm = any ? cr > .5 ? 1.4 : s.run ? busy && !free1 ? knob() > .5 && tapped ? 4.4 : 3.3 : 5.6 : busy && !free1 ? 1.65 : 2 : 0; if (s.plant && b.grounded) vm = 0; if (stag > 0) vm *= .3; else if (!s.run && b.grounded) vm *= 1 - .22 * smooth(.3, .5, Math.abs(slope)); const px = b.pos.x, pz = b.pos.z, ox = v.x, oz = v.z; let path = false;
    if (st === St.TURN && b.grounded && (!free || !any || Math.abs(wrap(want - tdir)) > 1.05)) { ph(); go(St.LOCO, .1); } // 途中改主意：当帧就听
    if (st === St.ROLL && any) { if (off > 1.9) k0 = damp(k0, .45, 9, dt); else if (gone > .5 && tc < 1.3) h0 = wrap(h0 + clamp(wrap(want - h0), -1.6 * dt, 1.6 * dt)); } // 滚着时按反方向：往前冲得少一点
    if ((st === St.ROLL || st === St.LAND) && b.grounded) { const o = one[ci], me = st === St.ROLL && gone > .5, rate = me ? tc < .5 ? 1.5 + .8 * smooth(.02, .12, since) : tc < 1.25 ? 2.15 : 2.5 : st === St.ROLL ? 1.75 : 1.15, t9 = tc; tc += dt * rate; if (me) for (const [t, g] of THUD) if (t9 < t && tc >= t) { s.step(b.pos.x + Math.sin(h0) * .4, b.pos.z + Math.cos(h0) * .4, g); if (g > .8) s.punch(-.12); } if (st === St.LAND && tick % 3 === 0) { const e = s.ray(b.pos.x + Math.sin(b.heading) * .45, b.pos.y + .5, b.pos.z + Math.cos(b.heading) * .45, 0, -1, 0, 1.2); up2 = e < 0 ? 1 : 0; } /* 前面是空的就原地缓冲，不许滑下楼顶 */ let q = me ? dn * k0 * (1 - (any ? .3 : 1) * smooth(any ? .9 : 1, any ? 1.5 : 1.62, tc)) : ci === C.JUMP || (st === St.LAND && up2) ? 0 : look(o, o.v, tc) * rate * (st === St.ROLL ? dn * k0 : 1), a = st === St.ROLL ? h0 : h0 + (mir ? -1 : 1) * look(o, o.dir, tc) * .5; if (st === St.ROLL) { const d = wall(s, b, a, 1.9); if (d) q = Math.min(q, Math.max(0, d - (tc < .3 || tc > 1.45 ? .5 : .95)) * 11); } /* 手和头伸在前面：离墙一米就停住，原地滚完 */ v.x = Math.sin(a) * q; v.z = Math.cos(a) * q; path = true; if (tc >= o.c.dur - .03) { ph(); go(St.LOCO, .12); } }
    else if (st === St.OVER || st === St.VAULT) { path = true; }
    else {
      const f = b.hovering ? 7 : vm, tx = s.wx * f, tz = s.wz * f, ex = tx - v.x, ez = tz - v.z, e = Math.hypot(ex, ez) || 1; let acc = b.grounded ? any ? sp > 2 ? 6.5 : 8 : 9.5 : any ? 5 : .6; if (stag > 0) acc = b.grounded ? 5 : 1; else if (b.hovering) acc = 9; else if (b.grounded && any && off > 1.2) acc = sp > 2.5 ? CUT : 10; else if (b.grounded && any && (st === St.TURN || (off > .2 && sp > 2.5 && st === St.LOCO))) acc = 13; else if (b.grounded && s.plant && !s.gest.wait) acc = 17; /* 跑着砸地：砸下去之前就刹住，不跪着往前滑 */
      if (st === St.STOP && !any) { // 速度只由减速度定；片段放到哪由“还要滑多远”反查，身体的余势在胶囊停住以后收完
        const o = one[ci], S = o.s[o.c.n - 1], dec = ci === C.STOPW ? 6 : 9.5, n = Math.max(0, sp - dec * dt), k = sp > 1e-3 ? n / sp : 0; v.x *= k; v.z *= k; const r = n * n / 2 / dec, u = clamp(r / r0, 0, 1), g = n > 0 ? left(o, lagM / kap * (1 - u) + (S - look(o, o.s, t0)) * u) : 9; tc += clamp(g - tc, dt * (n > 0 ? .7 : 1.15), dt * (n > 0 ? 3 : 1.15)); lag += clamp(clamp((S - look(o, o.s, tc)) * kap - r, -.05, lagM + .05) - lag, -2.5 * dt, 2.5 * dt); }
      else { const q = Math.min(e, acc * dt); v.x += ex / e * q; v.z += ez / e * q; if (st === St.STOP) tc += dt; }
      if (st === St.TURN) { // 原来方向上的速度几秒后归零，片段就在那时演到踩住的那一下；过了以后跟着实际速度放
        const o = one[ci], end = TURN[ci][2], z = ZERO[ci], ux = Math.sin(h0), uz = Math.cos(h0), u0 = v.x * ux + v.z * uz, de = -(ex * ux + ez * uz) / e * acc, n = Math.hypot(v.x, v.z); tc += dt * (tc < z ? clamp((z - tc) / Math.max(dt, u0 / Math.max(2, de)), ci === C.T90 ? 1 : 2, 3) : clamp(n / 1.15 / Math.max(.6, look(o, o.v, tc)), ci === C.T90 ? 1.2 : 1.75, 2.4)); if (tc >= end) { ph(); go(St.LOCO, .1); } }
      if (st === St.STOP && (tc >= one[ci].c.dur - .02 || (!any && Math.hypot(v.x, v.z) < .29))) { ph(); go(St.LOCO, .10); sqv += .25; } // 人一停住就收脚站直，别斜着戳在那儿等片段放完
    }
    // ---- 竖直、胶囊
    if (st === St.OVER || st === St.VAULT) { cross(dt, s, b); lvx = v.x; lvz = v.z; ax = az = 0; return; }
    if (b.hovering) { const up = b.energy > 0; v.y += clamp((up ? 9.5 : -1.9) - v.y, -30 * dt, (up ? 17 : 34) * dt); b.energy = Math.max(0, b.energy - dt / 3); } else if (!b.grounded) { v.y -= (s.gest.wait ? 46 : v.y < 0 ? 15.5 : 13) * dt; v.y = Math.max(v.y, -28); } if (b.grounded) b.energy = Math.min(1, b.energy + dt / 1.2);
    // 摔得太快时魔法兜一下，但仍要翻滚才卸得掉
    if (!b.grounded && !b.hovering && !s.gest.wait && v.y < -15 && tgo < .4) v.y = damp(v.y, -14, 9, dt);
    if (b.grounded) v.y = Math.min(v.y, 0) - 2; const yb = b.pos.y, vy = v.y, was = b.grounded; dl.set(v.x * dt, v.y * dt, v.z * dt); const res = D.moveCapsule(b.pos, dl, .30, cr > .6 || (st === St.ROLL && gone > .5) ? 1.15 : 1.70); b.grounded = res.grounded && v.y <= .5;
    if (was && !b.grounded && v.y <= 0) { const h = s.ray(b.pos.x, b.pos.y + .3, b.pos.z, 0, -1, 0, .75); if (h >= 0 && s.rayN[1] > .5) { b.pos.y += .3 - h; b.grounded = true; } }
    if (b.grounded) { if (!was) touch(s, b, -vy, any, want, sp); v.y = 0; b.airT = 0; } else {
      if (was) { ph1(); if (st !== St.AIR && st !== St.HOVER) { enter(St.AIR, C.DROP, .3, b.lastFoot === 1, .12); kind = 2; peak = 0; y0 = yb; } } b.airT += dt; if (v.y > 0 && b.pos.y - yb < vy * dt * .2) v.y = 0; peak = Math.max(peak, b.pos.y);
      if (tick % 2 === 0 || b.airT < .03) { const h = s.ray(b.pos.x, b.pos.y + .3, b.pos.z, 0, -1, 0, 18), d = h < 0 ? 18 : Math.max(0, h - .3); tgo = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * 15.5 * d))) / 15.5; } else tgo -= dt;
      if (st === St.HOVER && !b.hovering && b.launch < 0) { enter(St.AIR, C.DROP, .3, hover.lead() === 1, .13); kind = 2; } if (st === St.AIR && kind < 2 && b.airT > .6 && tgo > .45) { enter(St.AIR, C.DROP, .3, mir, .15); kind = 2; }
    }
    if (dt > 0) { const qx = (b.pos.x - px) / dt, qz = (b.pos.z - pz) / dt, a = Math.hypot(qx, qz), n = Math.hypot(v.x, v.z); if (n > .3 && a < n * .6) { v.x = damp(v.x, qx, path ? 6 : 12, dt); v.z = damp(v.z, qz, path ? 6 : 12, dt); if (a < n * .25 && st === St.TURN) { ph(); go(St.LOCO, .1); } } const k = 1 - Math.exp(-22 * dt), sx = path || stag > 0 ? 0 : (v.x - ox) / dt, sz = path || stag > 0 ? 0 : (v.z - oz) / dt; ax += (sx - ax) * k; az += (sz - az) * k; }
    if (b.pos.y < -30) { b.pos.set(0, 0, 0); v.set(0, 0, 0); }
    lvx = v.x; lvz = v.z;
  }
  const dl = new Vector3(), /** 翻滚里手、背、脚挨地的时刻和轻重 */ THUD: [number, number][] = [[.56, .4], [.92, .95], [1.38, .7]];
  /** 前面这么远之内有没有墙（膝盖、胸口两个高度），有就给距离 */
  const wall = (s: Sense, b: Body, a: number, r: number) => { const x = Math.sin(a), z = Math.cos(a), p = s.ray(b.pos.x, b.pos.y + .55, b.pos.z, x, 0, z, r), q = s.ray(b.pos.x, b.pos.y + 1.05, b.pos.z, x, 0, z, r); return p < 0 && q < 0 ? 0 : Math.max(.01, p < 0 ? q : q < 0 ? p : Math.min(p, q)); };
  /** 走着往左右挪：脸还朝着镜头那边时用侧步，不整个人转过去 */
  const crab = (s: Sense, b: Body, to: number) => { const ha = s.yaw + Math.PI, a = Math.abs(wrap(to - ha)); return a > .95 && a < 2.2 && (lat > 0 || Math.abs(wrap(b.heading - ha)) < .9); };
  /** 一次性的段中途离开，先记下相位 */
  const ph1 = () => { if (st === St.STOP || st === St.TURN || st === St.LAND || st === St.ROLL) ph(); };
  /** 着地 */
  function touch(s: Sense, b: Body, lv: number, any: boolean, want: number, sp: number) {
    b.landT = 0; b.landV = lv; if (lv > 3) { s.step(b.pos.x, b.pos.z, Math.min(1.4, lv / 7)); if (lv > 7) s.splash(lv / 14); s.punch(-Math.min(.9, lv * .05)); } if (s.gest.wait) { s.gest.wait = false; b.landV = 0; go(St.LOCO, .08); return; }
    push.drop(); if (jb > 0 && !s.plant && lv <= 9 && !(lv > 8 && any)) { sqv += .5; go(St.LOCO, .05); return; } // 落地前已经按了跳：不演落地，下一帧就起
    if (lv > 8 && any && !s.plant) { enter(St.ROLL, C.ROLL, .5, b.lastFoot === 1, .08); gone = 0; h0 = want; dn = clamp(sp / 3.4, .8, 1.5); k0 = 1; return; }
    if (lv > 6.2) { enter(St.LAND, lv > 9 ? C.LAND : C.LAND2, lv > 9 ? .07 : .15, b.lastFoot === 1, .045); h0 = b.heading; k0 = 1; return; }
    sqv += clamp(lv, 0, 7) * .19; if (sp > 1.1 || any) { if (kind === 1 && st === St.AIR && sp > 2) { tc = Math.max(tc, .74); ph(); b.lastFoot = mir ? 0 : 1; } go(St.LOCO, .07); return; }
    enter(St.LAND, C.JUMP, .97, false, .05); h0 = b.heading; k0 = 1;
  }

  // ================================================================ 跨过、翻越
  /** 正前方有没有能过去的东西。jump：按了空格，找齐腰的栏杆翻过去；否则只找小腿高的跨过去 */
  function probe(s: Sense, b: Body, jump: boolean) {
    const v = b.vel, sp = Math.hypot(v.x, v.z), { x, y, z } = b.pos, reach = jump ? .75 + sp * .16 : .85; let d = s.ray(x, y + (jump ? .62 : .27), z, s.wx, 0, s.wz, reach); if (d < 0 && jump) d = s.ray(x, y + .9, z, s.wx, 0, s.wz, reach); if (d < 0 || Math.abs(s.rayN[1]) > .5) return false;
    if (s.ray(x, y + 1.32, z, s.wx, 0, s.wz, d + 1.2) >= 0) return false; const px = x + s.wx * d, pz = z + s.wz * d, down = (k: number) => { const h = s.ray(px + s.wx * k, y + 1.3, pz + s.wz * k, 0, -1, 0, 3.2); return h < 0 ? -9 : 1.3 - h; }; const top = Math.max(down(.04), down(.1)); if (jump ? top < .5 || top > 1.17 : top < .2 || top > .52) return false;
    let far = 0, back = 0; for (let k = .15; k < 1; k += .15) { const h = down(k); if (h < top - .18) { far = k; back = h; break; } } if (!far || far > (jump ? .82 : .62) || back < -1.5 || back > .25) return false; back = down(far + .45); if (back < -1.5 || back > .3) return false;
    if (jump) { pick(C.VAULT, .1, .27, .2); enter(St.VAULT, C.VAULT, .24, bm, .05); len = d + far + .5; gone = 0; y0 = y; y1 = y + back; arc = Math.max(.22, top - .32); k0 = 1; h0 = Math.atan2(s.wx, s.wz); hold(b); dn = clamp(Math.max(sp, 2.6) / 3, .95, 1.6); const e = mir ? -1 : 1; /* 撑在栏杆上的那一点：靠支撑手一侧 */ rx = px + s.wx * Math.min(.06, far * .5) + s.wz * .3 * e; ry = y + top + .03; rz = pz + s.wz * Math.min(.06, far * .5) - s.wx * .3 * e; }
    else { const o = one[C.OVER], dist = d + far * .5; let e = 9; const f = (o.c.n - 1) / o.c.dur; for (let i = 1; i < .5 * f; i++) for (let m = 0; m < 2; m++) { const q = Math.abs(look(o, o.s, .56) - o.s[i] - dist) * 1.4 + Math.abs(cyc(o.ph[i] + m * .5 - phase)); if (q < e) { e = q; bt = i / f; bm = m === 1; } } enter(St.OVER, C.OVER, bt, bm, .07); len = Math.max(dist + .75, look(o, o.s, 1.05) - look(o, o.s, bt)); gone = 0; y0 = y; y1 = y + back; k0 = 1; h0 = Math.atan2(s.wx, s.wz); hold(b); dn = clamp(Math.max(sp, 1.4) / 2.1, .7, 1.7); }
    return true;
  }
  function cross(dt: number, s: Sense, b: Body) {
    const o = one[ci], vt = st === St.VAULT, end = vt ? .9 : 1.05, S0 = look(o, o.s, t0), S1 = look(o, o.s, end); tc += dt * dn; const g = clamp((look(o, o.s, tc) - S0) / (S1 - S0), 0, 1) * len, d = Math.max(0, g - gone); gone = g; const sx = Math.sin(h0), sz = Math.cos(h0), v = b.vel;
    if (s.ray(b.pos.x, b.pos.y + 1.35, b.pos.z, sx, 0, sz, .34 + d) >= 0) { enter(St.AIR, C.DROP, .35, mir, .1); kind = 2; b.grounded = false; v.set(0, 0, 0); return; } // 突然有东西挡住：改成普通坠落
    const u = clamp((tc - t0) / (end - t0), 0, 1), y = y0 + (y1 - y0) * smooth(.25, 1, u) + (vt ? arc * 4 * u * (1 - u) : 0); v.y = dt > 0 ? (y - b.pos.y) / dt : 0; b.pos.x += sx * d; b.pos.z += sz * d; b.pos.y = y; const q = dt > 0 ? d / dt : 0; v.x = sx * q; v.z = sz * q; b.grounded = !vt || u > .97; b.airT = 0; if (vt && b.hovering) { go(St.HOVER, .1); return; }
    if (tc >= end) { ph(); const m = Math.max(1.6, Math.min(q, 5)); v.set(sx * m, 0, sz * m); if (vt) { sqv += .7; b.landT = 0; b.landV = 4; s.step(b.pos.x, b.pos.z, .9); } b.grounded = true; go(St.LOCO, .08); }
  }

  // ================================================================ 姿势
  const FW: [string, number][] = [['idle', 0], ['walk', 1.45], ['brisk', 2], ['jog', 3.07], ['run', 4.04], ['m_dash', 5.0]];
  const mixCon = (c: ArrayLike<number>, w: number, first = false) => { for (let i = 0; i < 4; i++) { if (first) con[i] = c[i]; else { const d = c[i] - con[i]; con[i] += (i & 1 ? d : d - Math.round(d)) * w; } } }, sl = (n: string) => R[n].speed * R[n].dur;
  /** 走、跑、侧移、后退、蹲：共用一个相位的连续混合 */
  function loco(dt: number, s: Sense, b: Body, o: Out) {
    const v = b.vel, sp = Math.hypot(v.x, v.z), p = o.p, ha = s.yaw + Math.PI, mh = sp > .2 ? Math.atan2(v.x, v.z) : b.heading, aim = s.busy > .3 && !(grace > 0 && s.gest.name === 'idle') && s.gest.name !== 'hover', fast = smooth(1.9, 2.7, slow); idleT += dt;
    // 朝向：平时朝行进方向；瞄准时朝准星，胯按速度往行进方向拧一部分；被推着走时不转
    if (sp > .25) {
      still = 0; if (stag > 0) hv = damp(hv, 0, 14, dt); else if (aim || cr > .5 && aim) { const ra = wrap(mh - ha), b0 = bk; if (Math.abs(ra) > 1.9) bk = true; else if (Math.abs(ra) < 1.4) bk = false; if (bk !== b0 && fast > .5) cut(.1); const rb = bk ? wrap(ra + Math.PI) : ra, a = Math.abs(ra), side = smooth(.75, 1.15, a) * (1 - smooth(2.0, 2.4, a)) * (1 - fast); spring(b, ha + rb * (.62 - .52 * side), 11, dt); } else { lat = !s.run && cr < .5 && b.grounded && (s.wx !== 0 || s.wz !== 0) && crab(s, b, mh) ? lat + dt : 0; if (lat > 0) { const ra = wrap(mh - ha), g = ra < 0 ? -1 : 1; if (g !== latS) { latS = g; if (lat < 1) lat = dt; } /* 来回挪：每次换边重新数，还是侧步 */ spring(b, ha + ra * (.16 + .84 * smooth(.24, .62, lat)), 8, dt); } else spring(b, mh, 11, dt); } /* 挪一两步是侧步，一直走才慢慢转过去正着走 */
    } else { const e = wrap(ha - b.heading), a = Math.abs(e); still += dt; if (aim) { if (a > .8) spin(b, e); else hv = damp(hv, 0, 14, dt); } else { hv = damp(hv, 0, 14, dt); if (a > .95 && a < 2.1 && still > .5 && Math.abs(wrap(s.yaw - lead0)) < .004) spinW += dt; else spinW = 0; if (spinW > .45) { spinW = 0; spin(b, e); } } lead0 = s.yaw; b.heading = wrap(b.heading + hv * dt); if (st === St.SPIN) { spinPose(dt, b, o); return; } }
    slow = damp(slow, sp, 14, dt); const rel = sp > .25 ? wrap(mh - b.heading) : 0, a = Math.abs(rel), q = fast * (1 - cr); if (a > .5 && a < 2.7 && Math.sign(rel) !== sgn && sp > .3) { sgn = Math.sign(rel); if (wS > .2) cut(.1); }
    const tS = a > .25 ? smooth(.55, 1.1, a) * (1 - smooth(2.0, 2.5, a)) * (1 - q) * (1 - cr) : 0, tB = q > .5 || cr > .5 ? a > D90 ? 1 : 0 : smooth(2.0, 2.5, a); if (sp > .3) { wS = damp(wS, tS, 13, dt); wB = damp(wB, tB, 13, dt); } const wF = Math.max(0, 1 - wS - wB);
    // 正向。冲刺刚提速、换向后重新提速时步子还慢，姿势先用更快的跑法（步幅按比例缩短），不然是走路的上身在加速
    rush = damp(rush, s.run && !aim && s.wx * v.x + s.wz * v.z > .5 * sp && b.grounded ? 1 : 0, 10, dt); const up = rush * 1.5 * smooth(.9, 1.8, slow) * (1 - smooth(3.4, 5, slow)) * (1 - cr);
    let k = 0; const x = slow, z0 = x + up; while (k < FW.length - 2 && z0 > FW[k + 1][1]) k++; const c0 = FW[k], c1 = FW[k + 1], w = clamp((z0 - c0[1]) / (c1[1] - c0[1]), 0, 1), m = k === 0 ? .55 + .45 * w : 1; let S = k === 0 ? sl('walk') : sl(c0[0]) + (sl(c1[0]) - sl(c0[0])) * w, W = up > .01 ? m * Math.sqrt(x / z0) : m; mixCon(R[k ? c0[0] : 'walk'].con, 1, true); mixCon(R[c1[0]].con, w);
    let mv = k === 0 ? smooth(0, 1, w) : 1; if (wF > .01 || wS + wB < .5) { if (k === 0) rig.sample(R.walk, phase * R.walk.n, p); else { rig.sample(R[c0[0]], phase * R[c0[0]].n, A); rig.sample(R[c1[0]], phase * R[c1[0]].n, B); rig.mix(p, A, B, w); } }
    // 侧移、后退叠进来
    let dir = 0; if (wS > .01) { const c = rc(sgn > 0 ? 'm_rl' : 'm_rr'), u = wS / Math.max(.01, wF + wS), g = Math.pow(clamp(x / c.speed, .25, 3), .55); rig.sample(c, phase * c.n, A); rig.mix(p, p, A, u); mixCon(c.con, u); S += (c.speed * c.dur - S) * u; W += (Math.min(g, .76) - W) * u; mv += (smooth(0, 1, x / 1.1) - mv) * u; dir = Math.abs(c.dir) * Math.PI / 180 * u * sgn; }
    if (wB > .01) { const c = rc('m_bw'), d = rc('m_br'), u = wB / Math.max(.01, wF + wS + wB), g = clamp((x - c.speed) / (d.speed - c.speed), 0, 1), z = clamp(x / c.speed, .4, 1); rig.sample(c, phase * c.n, A); rig.sample(d, phase * d.n, B); rig.mix(A, A, B, g); rig.mix(p, p, A, u); mixCon(c.con, u * (1 - g)); mixCon(d.con, u * g / Math.max(.01, 1 - u * (1 - g)) * 1); S += (c.speed * c.dur + (d.speed * d.dur - c.speed * c.dur) * g - S) * u; W += ((g > 0 ? 1.08 : z) - W) * u; mv += (smooth(0, 1, x / .9) - mv) * u; dir += ((rel < 0 ? -Math.PI : Math.PI) - dir) * u; }
    // 蹲
    if (cr > .01) { const c = rc('m_cw'), z = Math.pow(clamp(x / c.speed, .3, 2), .5); rig.sample(c, phase * c.n, A); rig.sample(c, 7, B); const sq = rc('m_squat'), D = tmp; rig.sample(sq, (Math.sin(idleT * 1.6) * .5 + .5) * (sq.n - 1), D); rig.mix(B, B, D, .42); rig.mix(A, B, A, smooth(0, .8, x)); mixCon(c.con, cr); S += (c.speed * c.dur - S) * cr; W += (z - W) * cr; rig.mix(p, p, A, cr * (mv + (1 - mv))); mv += (1 - mv) * cr; }
    if (mv < .999) { rig.sample(R.idle, idleT / R.idle.dur * R.idle.n, A); rig.mix(p, A, p, mv); }
    // 按着冲刺、人还慢（站着起冲、来回点按速度过零）：上身不许退回走路那套垂着的胳膊，借冲刺那段的手一前一后抡；起冲时胯先坐下去一点再送出去
    runA = damp(runA, s.run && !aim && (s.wx !== 0 || s.wz !== 0) ? 1 : 0, 14, dt); if (runA > .01 && slow < 3.4) { const T = off0 > 0 ? OFF - off0 : 9, w1 = runA * smooth(0, .10, T) * (1 - smooth(2.2, 3.4, slow)) * (1 - cr); rig.sample(R.m_dash, phase * R.m_dash.n, A); { /* 头一步别把手甩到脸前面去：幅度收三成，肘多弯一点，手到胸口高 */ const u = 1 - smooth(1.6, 3, slow); for (const i of ARMS) qnlerp(A, 3 + i * 4, A, 3 + i * 4, armM, 3 + i * 4, .55 * u); turnBone(A, BI.uparmL, 1, 0, 0, .30 * u); turnBone(A, BI.uparmR, 1, 0, 0, .16 * u); turnBone(A, BI.loarmL, 1, 0, 0, -.34 * u); turnBone(A, BI.loarmR, 1, 0, 0, -.42 * u); } for (const i of ARMS) qnlerp(p, 3 + i * 4, p, 3 + i * 4, A, 3 + i * 4, w1); for (const i of [BI.spine2, BI.chest]) qnlerp(p, 3 + i * 4, p, 3 + i * 4, A, 3 + i * 4, w1 * .6); }
    if (off0 > 0 && !aim) { const T = OFF - off0; offR = damp(offR, s.run && (s.wx !== 0 || s.wz !== 0) ? 1 : 0, 14, dt); p[1] -= (.02 + .035 * offR) * smooth(0, .09, T) * (1 - smooth(.12, .36, T)); }
    // 头颈前倾太多的动捕拉回来
    const nk = 1 - cr * .3; qnlerp(p, 19, p, 19, idle0, 19, .55 * nk); qnlerp(p, 23, p, 23, idle0, 23, .7 * nk); throwW = damp(throwW, aim ? 1 : 0, aim ? 14 : 4, dt); if (sp > 1) sprint(dt, s, b, o, aim, mh, wF * (1 - cr) * smooth(3, 4.6, slow));
    if (throwW > .02) { /* 横着跑、胯朝准星：步子收短、换得快一点，不然是背对镜头劈叉 */ const e = Math.abs(wrap(mh - ha)); W *= 1 - .27 * throwW * smooth(.6, 1.3, Math.min(e, Math.PI - e)) * smooth(2.4, 4, slow) * (1 - cr); } W *= (1 - .15 * clamp(rough * 3, 0, 1)) * (1 - .42 * smooth(.2, .5, Math.abs(slope))); phase += sp / (S * W) * dt; phase -= Math.floor(phase); warp = W; if (sp > .25) { let r = wrap(rel - dir); r = clamp(r, -.75, .75); resid += clamp(wrap(r - resid), -9 * dt, 9 * dt); } else resid = damp(resid, 0, 8, dt);
    o.foot = 0; o.con.set(con); o.phase = phase; o.warp = warp; o.resid = resid; ground(dt, s, b, p); body(dt, b, p, 1);
  }
  let runA = 0, fist = 0; /** 冲刺那段两条胳膊的平均姿势 */ const armM = newPose(); if (R.m_dash) for (let k = 0; k < R.m_dash.n; k++) { rig.sample(R.m_dash, k, A); for (const i of [BI.clavL, BI.uparmL, BI.loarmL, BI.handL, BI.clavR, BI.uparmR, BI.loarmR, BI.handR]) qnlerp(armM, 3 + i * 4, armM, 3 + i * 4, A, 3 + i * 4, 1 / (k + 1)); }
  const OFF = .6, ARMS = [BI.clavL, BI.uparmL, BI.loarmL, BI.handL, BI.clavR, BI.uparmR, BI.loarmR, BI.handR], WN = [0, 0]; let lead0 = 0; const tmp = newPose(), qt = new Float32Array(12), NECK = [BI.neck, BI.head];
  /** 冲刺的上半身。没施法：头稳住（躯干前倾、肩来回拧都不带着头走），眼睛主要看要跑去的地方；边跑边放：施法层会把躯干整个换掉，前倾和反拧从倾倒通道补回来，朝着跑的方向倒，不管胸口朝哪 */
  function sprint(dt: number, s: Sense, b: Body, o: Out, aim: boolean, mh: number, w: number) {
    const p = o.p; if (throwW > .02) { const u = smooth(1.9, 3.2, slow) * throwW * (1 - cr), r = wrap(mh - b.heading), P = rig.P, H = rig.core[BI.hips] * 3, N = rig.core[BI.neck] * 3, now = Math.atan2((P[N] - P[H]) * Math.sin(mh) + (P[N + 2] - P[H + 2]) * Math.cos(mh), P[N + 1] - P[H + 1]); throwL = damp(throwL, clamp(.27 - now + throwL * u, .04, .3), 7, dt); /* 片段自己往那边倒了多少就少补多少 */ const f = Math.cos(r) * throwL * u, l = Math.sin(r) * throwL * u, c = Math.cos((phase - .078) * 2 * Math.PI) * u; o.tf += f * .3; o.ts -= l * .3; o.lean += f * .7; o.side -= l * .7 - Math.cos((phase - .2031) * 2 * Math.PI) * .05 * u; o.twist += c * .2 * Math.cos(r); }
    if (aim || w < .01) return; for (let i = 0; i < 4; i++) qt[i] = p[3 + i]; for (let i = 1; i < 4; i++) { qmul(qt, 4, qt, 0, p, 3 + i * 4); for (let k = 0; k < 4; k++) qt[k] = qt[4 + k]; }
    qrot(qt, 8, qt, 0, 0, 1, 0); const y = 2 * Math.atan2(qt[1], qt[3]) * w, r = Math.atan2(-qt[8], qt[9]) * w, f = (Math.atan2(qt[10], qt[9]) - .12) * w; for (const i of NECK) { turnBone(p, i, 0, 1, 0, -y * .45); turnBone(p, i, 0, 0, 1, -r * .45); turnBone(p, i, 1, 0, 0, -f * .45); }
    o.lookYaw = mh + wrap(s.yaw + Math.PI - mh) * .3; o.lookPitch = 0; o.lookW = w * .9;
  }
  /** 从蹲着站起来：重心先往前压到脚掌上，胯起、胸晚一点、头最后抬 */
  let rs = 0; function rise(dt: number, p: Pose) { const r = clamp(-crv / 3.1, 0, 1); rs = damp(rs, r, 14, dt); if (rs + r < .01) return; p[2] += .05 * r; turnBone(p, BI.spine1, 1, 0, 0, .20 * r); turnBone(p, BI.chest, 1, 0, 0, .16 * rs); turnBone(p, BI.neck, 1, 0, 0, .14 * rs); turnBone(p, BI.head, 1, 0, 0, .10 * rs); }
  /** 原地转身：头先到，肩胯跟上，脚迈两步 */
  function spin(b: Body, e: number) { ci = C.SPIN; t0 = tc = .02; mir = e < 0; h0 = b.heading; dn = clamp(Math.abs(e) * .97, .5, 2.2); st = St.SPIN; since = 0; cut(.07); }
  function spinPose(dt: number, b: Body, o: Out) { const q = one[C.SPIN], end = 1.12, full = yawAt(q, end) - yawAt(q, .02); tc = Math.min(end, tc + dt * clamp(2.6 - dn * .35, 1.7, 2.4)); b.heading = wrap(h0 + (mir ? -1 : 1) * dn * (yawAt(q, Math.min(tc, end)) - yawAt(q, .02)) / full); hv = 0; sample(rig, q, Math.min(tc, end), mir, o.p); feetOf(o, Math.min(tc, end)); body(dt, b, o.p, 1); }
  const feetOf = (o: Out, t: number) => { const c = one[ci].c; o.foot = 2; o.plant[0] = planted(c, mir ? 1 : 0, t); o.plant[1] = planted(c, mir ? 0 : 1, t); if (st === St.TURN) for (let i = 0; i < 2; i++) o.plant[i] *= planted(c, (mir ? 1 - i : i) as 0 | 1, t + .22) > .9 ? 1.2 : 1.08; /* 大于 1：这只脚踩死；1.2：而且一时半会儿不抬，另一只可以放心换步 */ o.warp = warp; o.resid = resid; o.phase = phase; o.con.set(con); };
  /** 踩在碎石、坡、台阶上：重心下沉、往反方向晃、手臂找平衡、上坡前倾 */
  let g0 = 0, was0 = 0; function ground(dt: number, s: Sense, b: Body, p: Pose) {
    const v = b.vel, sp = Math.hypot(v.x, v.z); if (sp > .4) { const ux = v.x / sp, uz = v.z / sp, side = cyc(phase - con[0]) > -con[1] && cyc(phase - con[0]) < con[1] ? 1 : -1; if (side !== was0) { was0 = side; const sh = Math.sin(b.heading), ch = Math.cos(b.heading); s.ground(b.pos.x + ch * .1 * side + ux * .12, b.pos.z - sh * .1 * side + uz * .12, gr); const d = gr.y - g0 - clamp(slope, -.7, .7) * sp * .3; g0 = gr.y; const k = clamp(Math.abs(d) - .035, 0, .25) + clamp(Math.hypot(gr.sx, gr.sz) - .27, 0, .5) * .25; if (Math.abs(d) < .5) { roughV += k * 5; rside = side * (d < 0 ? 1 : -1); sqv += clamp(-d - .05, 0, .2) * 2.2; } }
      if (tick % 5 === 0) { s.ground(b.pos.x + ux * .5, b.pos.z + uz * .5, gr); const y = gr.y; s.ground(b.pos.x - ux * .3, b.pos.z - uz * .3, gr); const k = clamp((y - gr.y) / .8, -.8, .8); slope += (k - slope) * .22; } } else slope = damp(slope, 0, 4, dt);
    roughV += (-rough * 30 - roughV * 8) * dt; rough = clamp(rough + roughV * dt, 0, .5); const n = noise1(phase * 2 + idleT * .7, 7) * rough; if (rough > .005) { tilt(p, 0, rside * rough * .35 + n * .3, 0); turnBone(p, BI.uparmL, 0, 0, 1, (rside < 0 ? 1.8 : 1.1) * rough); turnBone(p, BI.uparmR, 0, 0, 1, -(rside > 0 ? 1.8 : 1.1) * rough); turnBone(p, BI.head, 1, 0, 0, rough * .5); }
    if (Math.abs(slope) > .02) { const u = slope > 0 ? slope * .42 : slope * .2; turnBone(p, BI.spine1, 1, 0, 0, u * .6); turnBone(p, BI.spine2, 1, 0, 0, u * .4); turnBone(p, BI.neck, 1, 0, 0, -u * .5); }
  }
  /** 惯性：倾斜只由加速度和转弯来，匀速时归零。胯先压过去，腰背一节一节往回弯，头几乎不歪；每一节都是带一点过冲的弹簧，不是一根棍子整体倒 */
  function body(dt: number, b: Body, p: Pose, w: number) {
    const sh = Math.sin(b.heading), ch = Math.cos(b.heading), af = ax * sh + az * ch, al = ax * ch - az * sh, fast = smooth(1.2, 3, slow), t0l = b.grounded ? clamp(Math.atan(al / G) * .8, -.36, .36) * smooth(1, 3.2, slow) * w : 0, ex = t0l - clamp(t0l, -.13, .13), tl = t0l - lz, tf = b.grounded ? clamp(Math.atan(af / G) * (.22 + .26 * fast), (-.12 - .16 * fast) * (1 - .8 * throwW), .15 + .15 * fast) * w : 0; /* 边跑边放要减速，那时不往后仰 */
    cw = damp(cw, w === 1 ? smooth(.08, .28, Math.abs(t0l)) : 0, w === 1 && Math.abs(t0l) > .2 ? 16 : 6, dt); lz = damp(lz, ex, Math.abs(ex) > .01 ? 9 : 14, dt); /* 急转时胯只猛压一下，十几分之一秒后就收回来；一直转着弯才留一点 */ const n = dt > .017 ? 2 : 1, h = dt / n; for (let k = 0; k < n; k++) { osc(0, tl, 13, .52, h); osc(1, SPR[0], 14, .5, h); osc(2, tf, 13, .6, h); osc(3, SPR[4], 12, .5, h); osc(4, clamp(hv, -7, 7) * smooth(1, 3, slow) * w, 10, .7, h); }
    const L = SPR[0], C1 = SPR[2], F = SPR[4], C2 = SPR[6], Y = SPR[8]; tilt(p, F > 0 ? F * .4 : F, L, 1); if (F > .01) { /* 提速：胯只带一小半，其余由腰背卷出来；整个人绕脚往前倒的话，后腿会跟着甩平，又成一根斜棍 */ turnBone(p, BI.spine1, 1, 0, 0, F * .24); turnBone(p, BI.spine2, 1, 0, 0, F * .16); if (st !== St.ROLL) arch(p, .38, .6 * smooth(.01, .1, F)); } p[1] -= Math.abs(L) * .10 + Math.max(0, -F) * .16;
    turnBone(p, BI.spine1, 0, 0, 1, C1 * .34 - (C1 - L) * .4); turnBone(p, BI.spine2, 0, 0, 1, C1 * .32 - (C1 - L) * .4); turnBone(p, BI.chest, 0, 0, 1, C1 * .16); turnBone(p, BI.neck, 0, 0, 1, C1 * .10); turnBone(p, BI.head, 0, 0, 1, C1 * .08);
    { const e = F < 0 ? -C2 * .5 : C2 * .28; /* 提速：背再往前卷一点；刹车：腿伸在前面，上身往前折着顶住 */ turnBone(p, BI.spine1, 1, 0, 0, e * .5); turnBone(p, BI.spine2, 1, 0, 0, e * .5); turnBone(p, BI.neck, 1, 0, 0, -e * .4 - F * .3); turnBone(p, BI.head, 1, 0, 0, -e * .3 - F * .3); }
    turnBone(p, BI.spine2, 0, 1, 0, Y * .016); turnBone(p, BI.chest, 0, 1, 0, Y * .018); turnBone(p, BI.head, 0, 1, 0, Y * .03); // 转弯时胸和头先转过去
    if (cw > .02 && st !== St.ROLL) arch(p, .05, .68 * cw); // 急转那几步胸口立起来，胯和腿斜着：人是折着的，不是一条斜线
    if (st === St.LOCO && runA > .02 && slow < 2.8) arch(p, .10, .6 * runA * (1 - smooth(1.6, 2.8, slow))); // 冲刺还没提起速：腰背立着，不跟后腿连成一条斜线
    sqv += (-sq * 160 - sqv * 17) * dt; sq = clamp(sq + sqv * dt, -.02, .22); if (sq !== 0) { p[1] -= sq; turnBone(p, BI.spine1, 1, 0, 0, sq * 1.1); turnBone(p, BI.uparmL, 0, 0, 1, sq * 1.2); turnBone(p, BI.uparmR, 0, 0, 1, -sq * 1.2); }
  }
  /** 一串弹簧：[值, 速度]×5。胯侧倾、胸侧倾、胯前倾、胸前倾、转弯快慢 */
  let lz = 0, cw = 0; const SPR = new Float32Array(10), osc = (i: number, to: number, w: number, z: number, h: number) => { const v = SPR[i * 2 + 1] + ((to - SPR[i * 2]) * w * w - 2 * z * w * SPR[i * 2 + 1]) * h; SPR[i * 2 + 1] = v; SPR[i * 2] += v * h; };
  function pose(dt: number, s: Sense, b: Body, o: Out) {
    const v = b.vel, p = o.p, ha = s.yaw + Math.PI, sp = Math.hypot(v.x, v.z), mh = sp > .25 ? Math.atan2(v.x, v.z) : b.heading, q = one[ci]; o.warp = 1; o.resid = 0; o.plant[0] = o.plant[1] = 0;
    if (st !== St.LOCO) { warp = damp(warp, 1, 14, dt); resid = damp(resid, 0, 14, dt); if (st !== St.SPIN) slow = damp(slow, sp, 14, dt); } // 步幅缩放和脚的偏转也慢慢还掉，换片那一帧脚不横着蹦
    /* 跑着手指半握，起步、换向、刹车都一样，不张着五指往前伸 */ fist = damp(fist, s.busy < .3 && (s.run && (s.wx !== 0 || s.wz !== 0) || sp > 2.6) && st !== St.AIR && st !== St.HOVER && st !== St.ROLL ? 1 : 0, 9, dt); if (fist > .02) for (let i = 0; i < 8; i += 4) { o.fing[i] = .5; o.fing[i + 1] = .68; o.fing[i + 2] = 0; o.fing[i + 3] = fist; }
    switch (st) {
      case St.LOCO: loco(dt, s, b, o); rise(dt, p); return; case St.SPIN: /* 换源和 cut 必须在取姿势之前，不然过渡量到的差是零 */ if (sp > .25 || tc >= 1.12) { if (sp > .25) ph(); go(St.LOCO, .12); loco(dt, s, b, o); } else spinPose(dt, b, o); return;
      case St.STOP: { sample(rig, q, tc, mir, p); { const e = (yawAt(q, q.c.dur) - look(q, q.dir, t0)) * (mir ? -1 : 1), u = smooth(t0 + .3, q.c.dur, tc); ho *= Math.exp(-9 * dt); const h = wrap(mapped(tc) + ho - e * u); hv = 0; b.heading = h; } if (sp < .02 && s.wx === 0 && s.wz === 0) lag = Math.max(-.02, lag); { const e = wrap(h0 - b.heading); p[0] -= Math.sin(e) * lag; p[2] -= Math.cos(e) * lag; } feetOf(o, tc); neck(p, .3); { const u = smooth(2.4, .5, sp); arch(p, .22 - .14 * u, .55 + .3 * u); } /* 快停住时上身先立直，不和后腿连成一条斜线 */ body(dt, b, p, .3); return; }
      case St.TURN: { sample(rig, q, tc, mir, p); clipHeading(b, dt); feetOf(o, tc); kick(b, p); body(dt, b, p, 0); return; }
      case St.ROLL: { sample(rig, q, tc, mir, p); if (gone > .5 && sunk > .02 && since < .3) { /* 站着入滚：先屈膝沉下去、朝那边跨出一只脚，再扎，不是一根木桩倒下去 */ const u = sunk * smooth(0, .07, since) * (1 - smooth(.12, .28, since)), L = mir ? BI.thighL : BI.thighR; p[1] -= .12 * u; turnBone(p, L, 1, 0, 0, -.55 * u); turnBone(p, L + 1, 1, 0, 0, .35 * u); for (const i of [BI.spine1, BI.spine2, BI.chest]) turnBone(p, i, 1, 0, 0, -.10 * u); } ho = 0; spring(b, h0, gone > .5 ? 20 : 16, dt); if (gone < .5) p[1] += .13 * smooth(.04, .12, since) * (1 - smooth(.14, .34, since)); /* 从高处砸下来那一下姿势还在过渡，先托着，别陷进地里 */ { /* 扎进去那几帧还带着跑的姿势，头和手可能比片段低：照上一帧实际多深托起来 */ const P = rig.P, e = Math.max(.12 - P[rig.id.head * 3 + 1], .035 - P[rig.id.handL * 3 + 1], .035 - P[rig.id.handR * 3 + 1]); if (since < .04) up1 = 0; else if (e > 0 && since < .5) up1 = Math.min(.3, up1 + Math.min(e, 9 * dt)); else up1 = damp(up1, 0, 6, dt); p[1] += up1 + (gone > .5 ? .035 * smooth(.09, .18, since) * (1 - smooth(.22, .40, since)) : 0); } feetOf(o, tc); if (tc > .6 && tc < 1.22) o.foot = 3; body(dt, b, p, 0); return; }
      case St.LAND: { sample(rig, q, tc, mir, p); if (ci !== C.JUMP) { const h = wrap(h0 + (mir ? -1 : 1) * yawAt(q, Math.min(tc, 1.75))); b.heading = wrap(b.heading + wrap(h - b.heading) * Math.min(1, 10 * dt)); } hv = 0; feetOf(o, tc); body(dt, b, p, 0); return; }
      case St.OVER: { sample(rig, q, tc, mir, p); { const h = wrap(h0 + (mir ? -1 : 1) * (yawAt(q, tc) - look(q, q.dir, .5)) * .6); b.heading = wrap(b.heading + wrap(h - b.heading) * Math.min(1, 12 * dt)); hv = 0; } feetOf(o, tc); neck(p, .5); body(dt, b, p, 0); return; }
      case St.VAULT: { sample(rig, q, tc, mir, p); spring(b, h0, 12, dt); o.foot = 3; tilt(p, 0, (mir ? -1 : 1) * .2 * smooth(.25, .5, tc) * (1 - smooth(.65, .9, tc)), 0); { const sh = Math.sin(b.heading), ch = Math.cos(b.heading), dx = rx - b.pos.x, dz = rz - b.pos.z; if (ry > -9) reach(rig, p, mir ? 1 : 0, dx * ch - dz * sh, ry - b.pos.y, dx * sh + dz * ch, smooth(.26, .4, tc) * (1 - smooth(.62, .76, tc))); } body(dt, b, p, 0); return; }
      case St.HOVER: { if (b.launch >= 0) { sample(rig, one[C.JUMP], .28 + b.launch / .17 * .25, false, p); feetOf(o, .3); body(dt, b, p, 0); hv = damp(hv, 0, 14, dt); return; } const rel = sp > 1.5 ? wrap(mh - ha) : 0, tw = Math.abs(rel) < 1.9 ? rel * .4 : wrap(rel - Math.PI) * .25; spring(b, s.busy > .35 || sp > 1.5 ? ha + (s.busy > .35 ? tw * .4 : tw) : b.heading, 5, dt); sample(rig, one[C.JUMP], .64, false, A); hover.pose(dt, s, b, p, A, idle0); o.foot = 3; body(dt, b, p, 0); return; }
      case St.AIR: air(dt, s, b, o);
    }
  }
  /** 踩住换向那半秒：胯先往新方向送、压低一下就顶起来，胸和头晚一拍才甩过去，两条手臂一前一后抡过来。每一格都在变，不许定住 */
  function kick(b: Body, p: Pose) {
    const T = since, g = smooth(1.8, 4, dn * Math.max(.5, look(one[ci], one[ci].v, t0))) * (ci === C.T90 ? .5 : 1), a = wrap(tdir - b.heading), fa = Math.cos(a), la = Math.sin(a), u = .17 * smooth(.03, .19, T) * (1 - smooth(.32, .56, T)) * g, h = .12 * smooth(.08, .30, T) * (1 - smooth(.34, .56, T)) * g;
    { const y = p[1]; tilt(p, fa * u, la * u, 1); p[1] += (y - p[1]) * .7; } p[0] += la * h; p[2] += fa * h; p[1] += (-.02 * smooth(.05, .17, T) * (1 - smooth(.18, .30, T)) + .05 * smooth(.22, .36, T) * (1 - smooth(.42, .58, T))) * g; arch(p, .2 - .12 * smooth(.16, .32, T) * g, .42 + .43 * smooth(.16, .32, T) * g);
    const lagC = (-.34 * smooth(.03, .15, T) * (1 - smooth(.15, .29, T)) + .14 * smooth(.20, .33, T) * (1 - smooth(.38, .58, T))) * g; for (const [i, k] of BACK) { turnBone(p, i, 1, 0, 0, fa * lagC * k); turnBone(p, i, 0, 0, 1, -la * lagC * k); }
    const s = mir ? -1 : 1, y = (-.30 * smooth(.02, .14, T) * (1 - smooth(.14, .30, T)) + .22 * smooth(.20, .34, T) * (1 - smooth(.40, .6, T))) * g * s; turnBone(p, BI.spine2, 0, 1, 0, y * .5); turnBone(p, BI.chest, 0, 1, 0, y * .5);
    const w1 = .4 * smooth(.05, .16, T) * (1 - smooth(.17, .30, T)) - (ci === C.U180 ? .6 : .3) * smooth(.19, .33, T) * (1 - smooth(.38, .56, T)), A1 = mir ? BI.uparmR : BI.uparmL, A2 = mir ? BI.uparmL : BI.uparmR; turnBone(p, A1, 1, 0, 0, w1 * g); turnBone(p, A2, 1, 0, 0, -w1 * (w1 > 0 ? .7 : .25) * g); /* 蹬出去那几格肘就开始弯起来，不垂着一根直胳膊 */ const eb = (ci === C.U180 ? .85 : .5) * smooth(.14, .30, T) * g; turnBone(p, BI.loarmL, 1, 0, 0, -eb); turnBone(p, BI.loarmR, 1, 0, 0, -eb);
  }
  const BACK: [number, number][] = [[BI.spine1, .4], [BI.spine2, .35], [BI.chest, .25], [BI.neck, -.2], [BI.head, -.2]];
  const neck = (p: Pose, w: number) => { qnlerp(p, 19, p, 19, idle0, 19, w); qnlerp(p, 23, p, 23, idle0, 23, w); };
  function air(dt: number, s: Sense, b: Body, o: Out) {
    const p = o.p, vy = b.vel.y, q = one[ci], ha = s.yaw + Math.PI; if (s.gest.wait || s.busy > .5) spring(b, ha, 9, dt); else { hv = damp(hv, 0, 5, dt); b.heading = wrap(b.heading + hv * dt); } o.foot = 3;
    if (kind === 0) { // 原地跳：蹬地段照动捕放（下蹲、摆臂），胯按 move_push 的曲线走，脚钉到蹬直为止；到顶收腿，下落再伸脚够地
      if (first === 1) { from.set(p); first = 2; } const T = b.airT, up = q.c.at.up, dn = q.c.at.dn, t = T < .13 ? .3 + (up - .3) * T / .13 : up + (dn - up) * (vy > 0 ? (1 - vy / 4.9) * .5 : .5 + .5 * clamp(1 - tgo / .36, 0, 1)); tc += clamp(Math.min(t, dn) - tc, 0, 2.6 * dt); sample(rig, q, Math.max(.24, tc - .045), mir, A); sample(rig, q, tc, mir, p); for (let k = 59; k < 75; k++) p[k + 0] = A[k]; { /* 手臂：先往身后摆，蹬地时甩过肩，到顶向两侧张开找平衡；左右差半拍 */ const bk = smooth(0, .05, T) * (1 - smooth(.05, .12, T)), hi = smooth(.07, .15, T) * (1 - smooth(.22, .42, T)), hr = smooth(.09, .18, T) * (1 - smooth(.20, .40, T)), op = smooth(.18, .40, T) * smooth(-.05, .16, tgo); turnBone(p, BI.uparmL, 1, 0, 0, 1.0 * bk - .42 * hi + .42 * op); turnBone(p, BI.uparmR, 1, 0, 0, .85 * bk - .24 * hr + .52 * op); turnBone(p, BI.uparmL, 0, 0, 1, .12 * hi + .46 * op); turnBone(p, BI.uparmR, 0, 0, 1, -.10 * hr - .30 * op); turnBone(p, BI.loarmL, 1, 0, 0, -.35 * op); turnBone(p, BI.loarmR, 1, 0, 0, -.45 * op); turnBone(p, BI.chest, 0, 1, 0, .10 * op); } neck(p, .3);
      const w = 1 - smooth(.22, .38, T); { const u = first > 0 ? smooth(-.01, .085, T) : 1; if (u < 1) for (let i = 0; i < 22; i++) qnlerp(p, 3 + i * 4, from, 3 + i * 4, p, 3 + i * 4, u); if (u < 1) { p[0] = from[0] + (p[0] - from[0]) * u; p[2] = from[2] + (p[2] - from[2]) * u; } } if (w > 0) p[1] += (.955 - dipAt(T) - p[1]) * w; const k = smooth(.15, .34, T) * smooth(.10, .30, tgo); turnBone(p, BI.thighL, 1, 0, 0, -.62 * k); turnBone(p, BI.calfL, 1, 0, 0, 1.0 * k); turnBone(p, BI.thighR, 1, 0, 0, -.44 * k); turnBone(p, BI.calfR, 1, 0, 0, .86 * k); turnBone(p, BI.spine1, 1, 0, 0, .14 * k); }
    else if (kind === 1) { // 跑跳：蹬地和落地两头按动捕原速，中间多出来的零点二秒两腿剪一下、手臂划圈
      const T = b.airT, up = q.c.at.up, dn = q.c.at.dn, a = up - .07 + Math.min(T, .27) + Math.max(0, T - .27) * .35, k = smooth(.12, .28, T) * smooth(.02, .16, tgo), g = mir ? 1 : 0; tc = Math.max(tc, Math.min(Math.max(a, dn - tgo), dn)); sample(rig, q, tc, mir, p); neck(p, .3); const L1 = g ? BI.thighR : BI.thighL, R1 = g ? BI.thighL : BI.thighR; p[1] -= dipAt(T) * .3;
      const u = T / (T + Math.max(.02, tgo)), m = smooth(.34, .80, u), top = 4 * u * (1 - u), c = Math.sin(T * 9.5); /* 到顶不许定住：后腿一直往前收，前腿往下伸去够地，两臂从张开压下来，胸和胯错着拧 */
      turnBone(p, L1, 1, 0, 0, (-.80 + .66 * m) * k); turnBone(p, L1 + 1, 1, 0, 0, (.75 - .72 * m) * k); turnBone(p, R1, 1, 0, 0, (.34 - .72 * top + .30 * m) * k); turnBone(p, R1 + 1, 1, 0, 0, (.05 + .85 * top) * k); turnBone(p, BI.uparmL, 0, 0, 1, (.24 + .10 * c - .75 * m) * k); turnBone(p, BI.uparmR, 0, 0, 1, -(.30 - .10 * c - .75 * m) * k); const w = (m - .5) * 1.3 * (g ? -1 : 1); turnBone(p, BI.uparmL, 1, 0, 0, (.20 * c + w) * k); turnBone(p, BI.uparmR, 1, 0, 0, (-.22 * c - w) * k); turnBone(p, BI.loarmL, 1, 0, 0, -(.45 + .35 * top) * k); turnBone(p, BI.loarmR, 1, 0, 0, -(.55 + .35 * top) * k); turnBone(p, BI.spine2, 0, 1, 0, (g ? -1 : 1) * (.16 - .34 * m) * k); turnBone(p, BI.spine1, 1, 0, 0, (.16 * m + .05 * top) * k); }
    else { // 往下掉：身体张开兜风，快落地时伸腿去够地
      const t = tgo > .42 ? .3 + Math.min(.16, b.airT * .12) : .46 + (.68 - .46) * (1 - tgo / .42); tc += clamp(t - tc, -2 * dt, 2.2 * dt); sample(rig, q, tc, mir, p); neck(p, .4); const w = smooth(.25, .9, b.airT) * smooth(.12, .45, tgo), c = s.clock; for (const [i, k, f, e] of FLAIL) turnBone(p, i, k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0, noise1(c * f, i + 3) * e * w); tilt(p, .12 * w * clamp(-vy / 14, 0, 1), noise1(c * .9, 31) * .10 * w, 0); }
    body(dt, b, p, 0); if (kind === 0 && b.airT < .24) { const n = +push.on[0] + +push.on[1]; push.pose(p, b); if (+push.on[0] + +push.on[1] < n) cut(.07); /* 踮到头放开脚：剩下的差慢慢收 */ o.plant[0] = push.on[0] ? 2 : 0; o.plant[1] = push.on[1] ? 2 : 0; } else push.drop();
  }
  const FLAIL: [number, number, number, number][] = [[BI.uparmL, 0, 1.7, .5], [BI.uparmR, 0, 1.5, .5], [BI.uparmL, 2, 1.1, .25], [BI.uparmR, 2, 1.3, .25], [BI.loarmL, 1, 1.9, .3], [BI.loarmR, 1, 1.6, .3], [BI.thighL, 0, 1.5, .28], [BI.thighR, 0, 1.4, .28], [BI.calfL, 0, 1.6, .25], [BI.calfR, 0, 1.8, .25], [BI.chest, 0, 1.0, .10]];
  const layer: Move = {
    drive, pose, reset() { st = St.LOCO; cr = rush = runA = fist = throwW = slow = wS = wB = resid = stag = hv = sq = sqv = ax = az = rough = roughV = slope = 0; tgo = 1; SPR.fill(0); lz = cw = 0; rcd = rb = lat = off0 = 0; fresh = true; wasE = false; jb = eb = crv = roof = lag = 0; first = 0; push.drop(); },
    save(o, i) { const x = st === St.OVER || st === St.VAULT; o[i] = st; o[i + 1] = ci; o[i + 2] = tc; o[i + 3] = +mir; o[i + 4] = phase; o[i + 5] = h0; o[i + 6] = st === St.LOCO ? resid : k0; o[i + 7] = dn; o[i + 8] = t0; o[i + 9] = cr; o[i + 10] = x ? len : idleT; o[i + 11] = x ? y0 : slow; o[i + 12] = x ? y1 : wS * sgn; o[i + 13] = x ? arc : wB; o[i + 14] = kind + (bk ? 8 : 0); o[i + 15] = st === St.STOP || st === St.TURN ? ho : gone; },
    load(o, i) { st = o[i] as St; ci = o[i + 1]; tc = o[i + 2]; mir = o[i + 3] > .5; phase = o[i + 4]; h0 = o[i + 5]; k0 = o[i + 6]; resid = st === St.LOCO ? k0 : 0; warp = 1; dn = o[i + 7]; t0 = o[i + 8]; cr = o[i + 9]; const x = st === St.OVER || st === St.VAULT; if (x) { len = o[i + 10]; y0 = o[i + 11]; y1 = o[i + 12]; arc = o[i + 13]; } else { idleT = o[i + 10]; slow = o[i + 11]; wS = Math.abs(o[i + 12]); sgn = o[i + 12] < 0 ? -1 : 1; wB = o[i + 13]; } kind = o[i + 14] & 7; bk = o[i + 14] > 7; ho = st === St.STOP || st === St.TURN ? o[i + 15] : 0; gone = x || st === St.ROLL ? o[i + 15] : 0; since = 1; stag = rush = runA = throwW = 0; grace = .7; fresh = true; rx = ry = rz = 0; ry = -99; tdir = h0 + Math.PI; sq = sqv = 0; hv = 0; jb = eb = crv = roof = lag = 0; r0 = kap = 1; lagM = .1; first = 0; push.drop(); },
    stats: () => `${NAME[st]} ${st === St.LOCO ? slow.toFixed(1) : ONES[ci] + ' ' + tc.toFixed(2)}`,
  };
  (rig as { layer?: Move }).layer = layer; return layer; // 自检从骨架上找到它
}
