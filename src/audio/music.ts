// 配乐：平时层一直循环，打起来在小节线上淡入战斗层，静几秒退回；按住 R 像磁带一样倒着放；大爆炸时让一让。
// 和音效共用一个 AudioContext，所以暂停、切后台、总音量都自动跟着走。接在末级限幅前，不进总线压缩：音乐不推音效，音效也不会让音乐一抽一抽。
// 战斗强度是游戏时间 now 的函数，倒流回去自然退回平时。素材见 assets-src/music/pack.py：四小节一段，一次解一小段，不顿画面。
import type { Ctx, V3 } from '../core/contracts';

interface Song { name: string; label: string; mode: 'swap' | 'add'; gain: number; hitAt: number; noHit: number[]; bar: number; bars: number; seg: number }
interface Manifest { pre: number; rate: number; songs: Song[] }
type Layer = 'calm' | 'battle';
interface Deck { calm: AudioBufferSourceNode | null; battle: AudioBufferSourceNode | null; cg: GainNode; bg: GainNode; out: GainNode }
/** 一次动静：t 发生的游戏时刻，a 多大 */
interface Heat { t: number; a: number }
interface Span { id: string; t0: number; t1: number }

const NAMES = ['off', 'dusk', 'storm', 'glass'], LABELS = ['끔', '황혼', '폭풍', '유리'], KEY = '声音.配乐';
const SR = 48000, XF = 480, LAYERS: Layer[] = ['calm', 'battle'];
/** 热度每 TAU 秒降到三分之一；到 ON 进战斗，掉到 OFF 以下退回 */
const TAU = 4, ON = 1, OFF = 0.3, N = 96;
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const snap = (t: number) => Math.round(t * SR) / SR;
/** 等主线程有空再做一小块 */
const breath = () => new Promise<void>(r => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => r(), { timeout: 200 }); else setTimeout(r, 16); });

export class Music {
  private ac: AudioContext | null = null; private vol!: GainNode; private duckG!: GainNode; private trim!: GainNode; private lp!: BiquadFilterNode; private fwd!: Deck; private rev!: Deck;
  private man: Manifest | null = null; private song: Song | null = null; private want = 0; private stint = 0; private loading = false; private vNow = -1; private readyT = 0;
  /** 整首的缓冲。换歌时重用，不再要新的 */ private pcm: Partial<Record<Layer, AudioBuffer>> = {}; private back: Partial<Record<Layer, AudioBuffer>> = {}; private has = { calm: false, battle: false, calmR: false, battleR: false }; private hit: AudioBuffer | null = null;
  /** 正放的位置：音频时刻 t0 时在第 p0 秒 */ private t0 = 0; private p0 = 0; private playing = false;
  private inFight = false; /** 换层的那条小节线（音频时刻），0 是没在等 */ private turnAt = 0; private since = 0; private peak = 0;
  private rewinding = false; private rPos = 0; private rRate = 0; private rLast = 0;
  private heat: Heat[] = Array.from({ length: N }, () => ({ t: 1e9, a: 0 })); private hi = 0; private spans: Span[] = []; private x = 0; private y = 0; private z = 0; private failed = '';
  constructor(private g: Ctx, private base: string) {
    const url = g.params.get('music') ?? '1', forced = url === '0' ? 0 : NAMES.indexOf(url);
    g.tuning['vol_music'] ??= { value: 0.5, min: 0, max: 1, label: '음악 음량' };
    g.tuning[KEY] ??= { value: 1, min: 0, max: 3, label: '배경음악', opts: LABELS }; this.forced = forced;
    const b = g.bus, add = (a: number) => this.add(a);
    b.on('explosion', e => { add(clamp(0.8 * Math.sqrt(e.strength), 0.15, 1.6)); if (e.strength > 0.5) this.duck(e.pos, clamp(0.35 + 0.3 * e.strength, 0.4, 0.75)); });
    b.on('collapse', e => { add(clamp(Math.pow(e.mass / 500, 0.4), 0.2, 1.5)); if (e.mass > 60) this.duck(e.pos, clamp(0.35 + e.mass / 2500, 0.4, 0.7)); });
    b.on('lightning', e => { add(0.8); this.duck(e.to, 0.6); }); b.on('quake', e => { add(0.7); this.duck(e.pos, 0.5); });
    b.on('spell', e => { if (g.time.rewinding) return; const t = g.time.now; if (e.phase === 'charge') { add(0.2); this.open(e.id, t); } else if (e.phase === 'release') { add(0.5); this.open(e.id, t); } else for (const s of this.spans) if (s.id === e.id && s.t1 > t) s.t1 = t; });
    b.on('reset', () => { for (const h of this.heat) h.t = 1e9; this.spans.length = 0; });
  }
  private forced: number;
  /** 网址里点名的压过存过的设置，但不改存档；面板里再动就听面板的。要在界面套完存档之后叫 */
  init() { if (this.forced >= 0) this.g.tuning[KEY].value = this.forced; }

  // 战斗强度
  private add(a: number) {
    const t = this.g.time; if (t.rewinding) return; const l = this.heat[(this.hi + N - 1) % N]; if (t.now >= l.t && t.now - l.t < 0.25) { l.a = Math.min(2, l.a + a); return; }
    const h = this.heat[this.hi]; this.hi = (this.hi + 1) % N; h.t = t.now; h.a = a;
  }
  private open(id: string, t: number) { for (const s of this.spans) if (s.id === id && s.t1 > t) return; if (this.spans.length >= 24) this.spans.shift(); this.spans.push({ id, t0: t, t1: t + 25 }); /* 最长 25 秒，防止漏发 end */ }
  private level() { const t = this.g.time.now; let s = 0; for (const h of this.heat) if (h.t <= t && t - h.t < 30) s += h.a * Math.exp((h.t - t) / TAU); s = Math.min(3, s); for (const p of this.spans) if (t >= p.t0 && t < p.t1) { s += 0.6; break; } return s; }

  // 接线
  start(ac: AudioContext, to: AudioNode) {
    if (this.ac) return; this.ac = ac; const G = (v: number, d: AudioNode) => { const n = ac.createGain(); n.gain.value = v; n.connect(d); return n; };
    this.vol = G(0, to); this.duckG = G(1, this.vol); this.trim = G(0, this.duckG); this.lp = ac.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 6500; this.lp.Q.value = 0; this.lp.connect(this.trim);
    const deck = (d: AudioNode): Deck => { const out = G(0, d); return { calm: null, battle: null, cg: G(1, out), bg: G(0, out), out }; }; this.fwd = deck(this.trim); this.rev = deck(this.lp);
  }
  private get len() { return this.song!.bar * this.song!.bars / SR; }
  private get bar() { return this.song!.bar / SR; }
  /** 正放到第几秒（没取模） */
  private pos(t: number) { return this.p0 + (t - this.t0); }
  private spin(d: Deck, l: Layer, buf: AudioBuffer, t: number, off: number) { const s = this.ac!.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = this.len; s.connect(l === 'calm' ? d.cg : d.bg); s.start(t, off); d[l] = s; return s; }
  private halt(d: Deck, t: number) { for (const l of LAYERS) { const s = d[l]; if (s) { s.stop(t); s.onended = () => s.disconnect(); d[l] = null; } } }
  /** 两层的比例。swap 是整轨交替，add 是叠上去 */
  private mix(d: Deck, w: number, t: number, ramp: number) { for (const [p, v] of [[d.cg.gain, this.song!.mode === 'swap' ? 1 - w : 1], [d.bg.gain, w]] as [AudioParam, number][]) { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, ramp / 3); } }
  /** 从第 p 秒接着正放。ramp 秒内磁带从慢到正常 */
  private roll(p: number, ramp: number, fight: boolean) {
    const ac = this.ac!, L = this.len, t = snap(ac.currentTime + 0.03), r0 = 0.35, off = snap(((p % L) + L) % L); this.halt(this.fwd, t);
    for (const l of LAYERS) if (this.has[l]) { const s = this.spin(this.fwd, l, this.pcm[l]!, t, off); if (ramp) { s.playbackRate.setValueAtTime(r0, t); s.playbackRate.linearRampToValueAtTime(1, t + ramp); } }
    this.t0 = t + ramp; this.p0 = off + ramp * (1 + r0) / 2; if (!ramp) this.p0 = off; this.inFight = fight && this.has.battle; this.turnAt = 0; this.since = t; this.peak = 0; this.mix(this.fwd, this.inFight ? 1 : 0, t, 0.02);
    const g = this.fwd.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1, t, ramp ? 0.08 : 0.9); this.playing = true;
  }

  // 加载
  private file(n: string) { return fetch(this.base + n).then(r => { if (!r.ok) throw new Error(n + ' ' + r.status); return r; }); }
  private async load(i: number) {
    const my = ++this.stint, ac = this.ac!, gone = () => my !== this.stint; this.loading = true; this.failed = '';
    try {
      if (this.song) { const t = ac.currentTime; this.trim.gain.cancelScheduledValues(t); this.trim.gain.setTargetAtTime(0, t, 0.12); this.halt(this.fwd, t + 0.6); this.halt(this.rev, t + 0.6); this.playing = false; await new Promise(r => setTimeout(r, 750)); if (gone()) return; } // 等声音线程放下旧的再写缓冲
      this.song = null; this.has = { calm: false, battle: false, calmR: false, battleR: false }; this.hit = null; if (!i) { this.pcm = {}; this.back = {}; return; }
      this.man ??= await (await this.file('music.json')).json() as Manifest; if (gone()) return; const s = this.man.songs.find(x => x.name === NAMES[i])!, most = Math.max(...this.man.songs.map(x => x.bar * x.bars)), pre = this.man.pre;
      const dec = async (n: string) => ac.decodeAudioData(await (await this.file(n)).arrayBuffer());
      for (const l of LAYERS) {
        const big = this.pcm[l] ??= new AudioBuffer({ numberOfChannels: 2, length: most, sampleRate: SR }), k = s.bars * s.bar / s.seg, head = [new Float32Array(XF), new Float32Array(XF)];
        for (let j = 0; j < k; j++) {
          const b = await dec(`${s.name}_${l}_${j}.opus`); if (gone()) return;
          for (let c = 0; c < 2; c++) { await breath(); if (gone()) return; const q = b.getChannelData(c), d = big.getChannelData(c), at = j * s.seg; d.set(q.subarray(pre, pre + s.seg), at); if (j) blend(d, at - XF, q, pre - XF); else head[c].set(q.subarray(pre - XF, pre)); if (j === k - 1) blend(d, k * s.seg - XF, head[c], 0); }
        }
        this.has[l] = true;
        if (l === 'calm') { this.song = s; this.trim.gain.cancelScheduledValues(0); this.trim.gain.setValueAtTime(s.gain, ac.currentTime); this.rewinding = false; this.roll(0, 0, false); const h = await dec(s.name + '_hit.opus'); if (gone()) return; this.hit = h; }
        else if (this.playing && !this.rewinding) { const t = snap(ac.currentTime + 0.05), L = this.len; this.spin(this.fwd, l, big, t, snap(this.pos(t) % L)); }
      }
      // 倒放的那份存一半采样率：倒带本来就闷，内存省一半
      for (const l of LAYERS) {
        const L = s.bar * s.bars, H = L / 2, r = this.back[l] ??= new AudioBuffer({ numberOfChannels: 2, length: most / 2, sampleRate: SR / 2 }), step = 65536;
        for (let c = 0; c < 2; c++) for (let a = 0; a < H; a += step) { await breath(); if (gone()) return; const q = this.pcm[l]!.getChannelData(c), d = r.getChannelData(c), e = Math.min(H, a + step); for (let i = a; i < e; i++) { const m = L - 1 - 2 * i; d[i] = 0.25 * q[m === L - 1 ? 0 : m + 1] + 0.5 * q[m] + 0.25 * q[m - 1]; } }
        this.has[l === 'calm' ? 'calmR' : 'battleR'] = true;
      }
    } catch (e) { if (!gone()) { this.failed = String(e); console.warn('配乐没加载上，接着玩', this.failed); } } finally { if (!gone()) this.loading = false; }
  }

  /** 大动静时音乐让一让，声音走到耳边才让。k 压掉多少，近的压得多 */
  private duck(p: V3, k: number) {
    if (!this.ac || !this.playing || this.g.time.rewinding) return; const d = Math.hypot(p[0] - this.x, p[1] - this.y, p[2] - this.z), t = this.ac.currentTime + d / 340, g = this.duckG.gain, v = 1 - k / (1 + Math.max(0, d - 30) / 60);
    g.cancelScheduledValues(t); g.setTargetAtTime(v, t, 0.02); g.setTargetAtTime(1, t + 0.35, 0.5);
  }

  /** 每帧，声音在跑的时候才叫 */
  update(at: { x: number; y: number; z: number }) {
    const ac = this.ac; if (!ac) return; const g = this.g, T = g.tuning, t = ac.currentTime; this.x = at.x; this.y = at.y; this.z = at.z;
    const v = T.vol_music.value; if (v !== this.vNow) { this.vNow = v; this.vol.gain.setTargetAtTime(v, t, 0.1); }
    // 进了游戏、开场那一下过去了才去拿文件，载入时间一点不加
    if (!(window as unknown as { __game?: { ready: boolean } }).__game?.ready) return; if ((this.readyT += g.time.realDt) < 1.2) return;
    const pick = clamp(Math.round(T[KEY].value), 0, 3); if (pick !== this.want && (this.want || v > 0.005 || !pick)) { this.want = pick; void this.load(pick); }
    if (!this.playing) return; const rw = g.time.rewinding;
    if (rw !== this.rewinding) { this.rewinding = rw; if (rw) this.reel(t); else this.drop(t); }
    if (rw) this.wind(t); else this.steer(t);
  }
  /** 正放：在小节线上换层 */
  private steer(t: number) {
    if (this.turnAt) { if (t < this.turnAt) return; this.turnAt = 0; this.inFight = !this.inFight; this.since = t; this.peak = 0; }
    const h = this.level(), s = this.song!; this.peak = Math.max(this.peak, h); if (!this.has.battle || t < this.t0) return;
    const go = !this.inFight ? h >= ON : h < OFF && t - this.since > 2 * this.bar; if (!go) return;
    const p = this.pos(t), n = Math.floor((p + 0.06) / this.bar) + 1, line = t + n * this.bar - p; this.turnAt = line;
    if (!this.inFight) { const f = Math.min(0.3, line - t - 0.01); this.slide(1, line - f, f); return; }
    const big = this.hit && this.peak > 1.8 && !s.noHit.includes(n % s.bars); this.slide(0, line, big ? 0.05 : this.bar * 0.75);
    if (big) { const x = this.ac!.createBufferSource(); x.buffer = this.hit; x.connect(this.fwd.out); x.onended = () => x.disconnect(); x.start(Math.max(t, line - s.hitAt)); } // 打得够大才收一锤
  }
  /** 直线淡到 w。从 t 开始，用 f 秒 */
  private slide(w: number, t: number, f: number) { const swap = this.song!.mode === 'swap'; for (const [p, a, b] of [[this.fwd.cg.gain, swap ? w : 1, swap ? 1 - w : 1], [this.fwd.bg.gain, 1 - w, w]]as [AudioParam, number, number][]) { p.cancelScheduledValues(t); p.setValueAtTime(a, t); p.linearRampToValueAtTime(b, t + f); } }

  // 倒带
  private reel(t: number) {
    const L = this.len, p = this.pos(t), f = this.fwd; for (const l of LAYERS) { const r = f[l]?.playbackRate; if (r) { r.cancelScheduledValues(t); r.setValueAtTime(1, t); r.linearRampToValueAtTime(0.08, t + 0.22); } }
    const o = f.out.gain; o.cancelScheduledValues(t); o.setTargetAtTime(0, t + 0.08, 0.04); this.halt(f, t + 0.32); this.turnAt = 0; this.duckG.gain.cancelScheduledValues(t); this.duckG.gain.setTargetAtTime(1, t, 0.1);
    this.rPos = ((p % L) + L) % L; this.rRate = 0.3; this.rLast = t; const s0 = snap(t + 0.1), d = this.rev; this.halt(d, t); this.mix(d, this.inFight ? 1 : 0, t, 0.02);
    if (this.has.calmR) for (const l of LAYERS) if (this.has[l === 'calm' ? 'calmR' : 'battleR']) this.spin(d, l, this.back[l]!, s0, L - this.rPos >= L ? 0 : L - this.rPos).playbackRate.setValueAtTime(0.3, s0); this.rLast = s0;
  }
  private wind(t: number) {
    const g = this.g.time, d = this.rev; if (!d.calm) return; const dt = t - this.rLast; if (dt <= 0) return; this.rLast = t;
    // 倒到头了就停带；倒得越快转得越快，带一点点抖
    const still = g.dt === 0, sp = g.realDt > 0 ? -g.dt / g.realDt : 1, to = still ? 0 : clamp(0.85 + 0.2 * sp, 0.9, 1.8) * (1 + 0.012 * Math.sin(t * 5.6) + 0.004 * Math.sin(t * 39)), tau = 0.1, r1 = to + (this.rRate - to) * Math.exp(-dt / tau);
    this.rPos -= to * dt + (this.rRate - to) * tau * (1 - Math.exp(-dt / tau)); this.rRate = r1; for (const l of LAYERS) d[l]?.playbackRate.setTargetAtTime(to, t, tau);
    d.out.gain.setTargetAtTime(still ? 0 : 0.85, t, still ? 0.12 : 0.06); const w = this.has.battleR && this.level() > 0.6 ? 1 : 0; d.cg.gain.setTargetAtTime(this.song!.mode === 'swap' ? 1 - w : 1, t, 0.35); d.bg.gain.setTargetAtTime(w, t, 0.35);
  }
  private drop(t: number) {
    const d = this.rev; for (const l of LAYERS) d[l]?.playbackRate.setTargetAtTime(0.2, t, 0.05); d.out.gain.cancelScheduledValues(t); d.out.gain.setTargetAtTime(0, t, 0.04); this.halt(d, t + 0.25);
    const now = this.g.time.now; for (const h of this.heat) if (h.t > now) h.t = 1e9; this.spans = this.spans.filter(s => s.t0 <= now); // 倒掉的动静作废
    this.roll(this.rPos, 0.35, this.level() > 0.6);
  }
  /** 正在后台解码：这时的断续不算音频线程跟不上 */
  get busy() { return this.loading; }
  /** 检验用 */
  get info() { const t = this.ac?.currentTime ?? 0, s = this.song; let mb = 0; for (const b of [this.pcm.calm, this.pcm.battle, this.back.calm, this.back.battle, this.hit]) if (b) mb += b.length * b.numberOfChannels * 4 / 1048576;
    return { song: s?.name ?? 'off', playing: this.playing, loading: this.loading, failed: this.failed, rewinding: this.rewinding, fight: this.inFight, heat: +this.level().toFixed(2), bar: s ? +(((this.rewinding ? this.rPos : this.pos(t)) % this.len + this.len) % this.len / this.bar).toFixed(2) : 0, rate: this.rewinding ? +(-this.rRate).toFixed(2) : 1, mb: Math.round(mb), has: { ...this.has }, w: this.ac ? +(this.rewinding ? this.rev : this.fwd).bg.gain.value.toFixed(2) : 0, duck: this.ac ? +this.duckG.gain.value.toFixed(2) : 1 }; }
  /** 离线核对用：拼好的整条 */
  pcmOf(l: Layer) { return this.has[l] ? this.pcm[l]! : null; } tap() { return this.vol; }
  stats() { const i = this.info; return i.song === 'off' ? (i.failed ? '没加载上' : i.loading ? '加载中' : '关') : `${i.song} ${i.rewinding ? '倒放' : i.fight ? '战斗' : '平时'} 第 ${Math.floor(i.bar) + 1} 小节 热度 ${i.heat} ${i.mb}MB`; }
}
/** 把前一段的末尾和这一段多带的开头叠起来 */
function blend(d: Float32Array, at: number, q: Float32Array, from: number) { for (let i = 0; i < XF; i++) { const w = (i + 0.5) / XF; d[at + i] = d[at + i] * (1 - w) + q[from + i] * w; } }
