// 声音模块入口：解锁、加载、监听者、环境声、脚步兜底。
import type { Audio3, Ctx, V3 } from '../core/contracts';
import { Bank } from './bank';
import { Engine, type Voice } from './engine';
import { Director } from './director';
import { ALIAS } from './table';
import { streetIR } from './ir';
import { Music } from './music';
import layout from '../city/layout.json';
import * as THREE from 'three';

export interface AudioLab { bank: Bank; occl(p: V3): number; engine(): Engine | null; director(): Director | null; music: Music }
export function create(g: Ctx): Audio3 & { lab: AudioLab } {
  const base = new URL('assets/audio/', document.baseURI).href, bank = new Bank(base); /** 核少的机器一开始就省着来，不等断音 */ const floor = (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 0; let ac: AudioContext | null = null, en: Engine | null = null, di: Director | null = null, ready = false, wantUnlock = false, lazy = false, settled = false;
  const f = new THREE.Vector3(), u = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let city: Voice | null = null, drip: Voice | null = null, cross: Voice | null = null, vm = -1, va = -1, ve = -1, slowT = 0;
  let ur = 0, urT = 0, calmT = 0; const under = () => (ac as unknown as { playbackStats?: { underrunDuration: number } } | null)?.playbackStats?.underrunDuration ?? 0; /** 提示音从离出生点最近的那根信号灯上来 */ const crossPos: V3 = nearSignal(); let px = 0, pz = 0, walked = 0, manualStep = false;
  g.tuning['vol_master'] ??= { value: 0.9, min: 0, max: 1, label: '전체 음량' }; g.tuning['vol_fx'] ??= { value: 1, min: 0, max: 1.5, label: '효과음 음량' }; g.tuning['vol_amb'] ??= { value: 1, min: 0, max: 2, label: '환경음 음량' };
  const mu = new Music(g, base + 'music/');
  const cars = (c: V3, r: number, out: V3) => { try { const b = g.destruction.nearbyBodies(c, r, 48).filter(x => x.mat === 'car'); if (!b.length) return false; const k = b[Math.floor((en?.rand() ?? 0) * b.length)]; out[0] = k.pos[0]; out[1] = k.pos[1]; out[2] = k.pos[2]; return true; } catch { return false; } };
  // 楼挡没挡住：听者到声源拉两条线（直线和抬高 5 米），离声源 5 米内的不算（那是它自己的墙），飞着的碎块不算。按 3 米格缓存 0.4 秒，每帧最多真算 3 次
  const oc = new Map<number, { t: number; v: number }>(), o0 = new THREE.Vector3(), dv = new THREE.Vector3(); let ocN = 0;
  const occl = (c: V3) => {
    const d = Math.hypot(c[0] - p.x, c[1] - p.y, c[2] - p.z); if (d < 14) return 0; const k = Math.round(c[0] / 3) * 73856093 ^ Math.round(c[1] / 3) * 19349663 ^ Math.round(c[2] / 3) * 83492791, h = oc.get(k), now = g.time.real; if (h && (now - h.t < 0.4 || ocN >= 3)) return h.v; if (ocN >= 3) return 0; ocN++;
    let v = 0; try { for (const up of [0, 5]) { o0.copy(p); dv.set(c[0], Math.max(1, c[1] + up), c[2]).sub(p); const L = dv.length(); dv.multiplyScalar(1 / L); const r = g.destruction.raycast(o0, dv, L); if (r && r.kind !== 'ground' && r.kind !== 'body' && r.distance < L - 5) v += 0.5; } } catch { v = 0; } if (oc.size > 200) oc.clear(); oc.set(k, { t: now, v }); return v;
  };
  /** 脚下是什么：踩在碎块上换碎石声，人行道换混凝土声，车道是湿沥青 */
  const down = new THREE.Vector3(0, -1, 0); const surface = (c: V3) => { try { const h = g.destruction.raycast(o0.set(c[0], c[1] + 0.5, c[2]), down, 1.2); if (h && (h.kind === 'piece' || h.kind === 'body')) return h.mat === 'steel' || h.mat === 'car' || h.mat === 'wood' ? 'step_concrete' : 'step_gravel'; return c[1] > 0.12 ? 'step_concrete' : 'step_wet'; } catch { return 'step_wet'; } };
  /** 解锁前别的模块就要的循环声，先记着 */
  const early: { name: string; o: { pos?: V3; gain?: number; rate?: number }; h: { stop(f?: number): void } | null; dead: boolean }[] = [];
  function boot() {
    if (en || !ready) return; ac = new AudioContext({ sampleRate: 48000, latencyHint: floor ? 0.1 : 0.05 }) /* 10 毫秒缓冲在核少的机器上会断续，50 毫秒听不出差别；四核以下抢得厉害，再宽一倍 */; en = new Engine(ac, bank, 8); en.setLite(floor); { const more = () => { if (en!.grow(4)) setTimeout(more, 90); }; setTimeout(more, 250); } en.master.gain.value = 0; di = new Director(en, { time: g.time, cars, occl }, g.bus); mu.start(ac, en.lim); for (const x of early) if (!x.dead) x.h = di.loop(x.name, x.o.pos, x.o.gain, x.o.rate); early.length = 0;
    void ac.resume(); if (!lazy) { lazy = true; /* 其余变体晚一点再解，别和点击那一下挤在一起 */ setTimeout(() => void bank.loadAll({ par: 2 }).then(() => setTimeout(() => { settled = true; }, 1500)), 1800); }
    document.addEventListener('visibilitychange', () => { if (document.hidden) void ac!.suspend(); else if (!held) void ac!.resume(); });
  }
  const unlock = () => { wantUnlock = true; boot(); if (ac && ac.state === 'suspended' && !document.hidden && !held) void ac.resume(); };
  /** 暂停页开着：整个声音挂起，继续时从断的地方接着响 */ let held = false;
  function ambient() {
    if (!en) return; const alive = (v: Voice | null, n: string) => v && v.state === 1 && v.name === n;
    if (!alive(city, 'amb_city')) city = en.start('amb_city', { fadeIn: 2.5, force: true }); if (!alive(drip, 'amb_drip')) drip = en.start('amb_drip', { fadeIn: 3, force: true });
    const out = di!.dark(crossPos), dark = di!.dark([p.x, p.y, p.z]); if (!out && !alive(cross, 'crossing')) cross = en.start('crossing', { pos: crossPos, fadeIn: 0.4, force: true }); else if (out && alive(cross, 'crossing')) { en.kill(cross!, 0.05); cross = null; } if (city && alive(city, 'amb_city')) en.setVol(city, dark ? 0.6 : 1, 0.6);
  }
  // 创建时就开始取，和别的模块的加载并行；init 里等到每个名字都有一个变体能放，一点击就什么都能响
  const opening = bank.open().then(() => bank.loadAll({ first: true })); opening.catch(() => {});
  const idle: (f: () => void) => void = typeof requestIdleCallback === 'function' ? f => void requestIdleCallback(f, { timeout: 400 }) : f => void setTimeout(f, 30); let pumping = false; const pump = () => { pumping = false; bank.pump(); };
  const sys: Audio3 & { lab: AudioLab } = {
    name: 'audio', lab: { bank, occl, engine: () => en, director: () => di, music: mu },
    async init() {
      mu.init();
      streetIR(48000); // 混响响应先算好，点击时只接线
      const go = () => unlock(); for (const k of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(k, go, { capture: true, passive: true });
      try { await Promise.race([opening, new Promise(r => setTimeout(r, 8000))]); if (!bank.names().length) throw new Error('超时'); ready = true; } catch (e) { console.warn('声音清单加载失败，静音运行', String(e)); return; }
      if (wantUnlock) boot(); // 其余变体解锁后在后台补齐
    },
    play(name, o = {}) {
      if (name.startsWith('step') || name.startsWith('foot')) manualStep = true; if (name === 'step_wet' && o.pos && en) name = surface(o.pos); const base = name.split('#')[0], real = bank.info[base] ? base : ALIAS[base], loop = o.loop ?? !!(real && bank.info[real]?.loop);
      if (!en || !di) { if (!loop) return { stop() {} }; const x: (typeof early)[number] = { name, o, h: null, dead: false }; early.push(x); return { stop(f = 0.4) { x.dead = true; x.h?.stop(f); } }; }
      if (loop) return di.loop(name, o.pos, o.gain, o.rate, o.delay ?? 0); di.at(name, o.pos ?? null, { gain: o.gain, rate: o.rate }, o.delay ?? 0); return { stop() {} };
    },
    unlock, pause(on) { held = on; if (ac) void (on ? ac.suspend() : ac.resume()); },
    late(_c, dt) {
      if (!en || !di || !ac) return; const cam = g.render.camera; cam.updateMatrixWorld(); cam.matrixWorld.decompose(p, q, s); f.set(0, 0, -1).applyQuaternion(q); u.set(0, 1, 0).applyQuaternion(q);
      const t = g.tuning, m = t.vol_master.value, a = t.vol_amb.value, x = t.vol_fx.value; if (m !== vm) { vm = m; en.master.gain.setTargetAtTime(m, ac.currentTime, 0.15); } if (a !== va || x !== ve) { va = a; ve = x; en.volAmb.gain.setTargetAtTime(a, ac.currentTime, 0.1); en.volFx.gain.setTargetAtTime(x, ac.currentTime, 0.1); }
      if (ac.state !== 'running') { di.idle(); return; } en.listener(p, f, u); ocN = 0; di.update(); mu.update(p); if (!pumping && bank.revPending) { pumping = true; idle(pump); } urT += g.time.realDt; if (urT > 1) { const n = under(), k = (n - ur) / urT; ur = n; urT = 0; if (!settled || mu.busy) { /* 素材还在后台解码，起步的断续不算数 */ } else if (k > 0.03) { calmT = 0; if (en.lite < 2) en.setLite(en.lite + 1); } else if (en.lite > floor && ++calmT > 40) { calmT = 0; en.setLite(en.lite - 1); } } // 音频线程跟不上就降级，稳住 40 秒再升回
      slowT += g.time.realDt; if (slowT > 0.05) { slowT = 0; en.follow(); ambient(); }
      // 角色模块没有自己播脚步时的兜底：按水平位移每 0.72 米一步
      if (!manualStep && g.player && dt > 0) { const P = g.player.pos, d = Math.hypot(P.x - px, P.z - pz); px = P.x; pz = P.z; if (d < 1) walked += d; if (walked > 0.72) { walked = 0; const w: V3 = [P.x, P.y + 0.05, P.z]; di.at(surface(w), w, { gain: 0.8 + Math.min(0.5, d * 4), rate: en.jitter(0.08) }); if (en.rand() < 0.5) di.at('cloth', w, { gain: 0.7, rate: en.jitter(0.15) }, 0.05); } }
    },
    stats: () => ({ 声部: en ? en.active() : 0, 已播: en?.nStart ?? 0, 抢占: en?.nSteal ?? 0, 丢弃: en?.nDrop ?? 0, 素材: `${bank.count} 个 ${(bank.loadedKB / 1024).toFixed(1)}MB 解码 ${bank.pcmMB.toFixed(0)}MB 倒放 ${bank.revMB.toFixed(0)}MB`, 欠载秒: +under().toFixed(2), 降级: en?.lite ?? 0, 状态: ac?.state ?? '未解锁', 配乐: mu.stats() }),
  };
  return sys;
}
function nearSignal(): V3 { const [x, , z] = layout.spawn.p; let b: V3 = [9, 3, 9], bd = 1e9; for (const i of layout.items) if (i.a === 'signal') { const d = Math.hypot(i.p[0] - x, i.p[2] - z); if (d < bd) { bd = d; b = [i.p[0], 2.6, i.p[2]]; } } return b; }
