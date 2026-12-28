// 界面：准星、底部图标、倒流提示、体力条、暂停页、调节面板。只在数值变了时才碰 DOM，平时每帧几乎不花时间。
import type { Ctx, SpellId, System } from '../core/contracts';
import { RING, icon, reticle } from './icons';
import { createPanel } from './panel';
import { saved, scan } from './settings';

/** 一句操作提示。法术自己写了 hint 就用它的 */
const HINT: Record<SpellId, string> = {
  blast: '한 번 누르면 발사, 누르고 있으면 두 배까지 모입니다', quake: '땅을 쳐서 조준점 쪽으로 균열을 찢어 보냅니다. 건물 아래로 지나가면 무너집니다', gravity: '누르고 있으면 물체를 한 덩어리로 끌어 모으고, 놓으면 던집니다', lightning: '조준점에 내리칩니다. 근처는 정전됩니다', wind: '누르고 있으면 회오리가 생겨 조준점을 따라갑니다. 놓으면 휘둘러 날립니다. 불을 바람에 넣어 보세요',
  frost: '조준점에서 서리가 번집니다. 얼어붙은 것은 한 대면 부서집니다. 얼린 뒤 폭염을 날려 보세요', firestorm: '누르고 있으면 불 회오리가 나가 조준점을 따라갑니다. 놓으면 터집니다', shatter: '길모퉁이를 통째로 얼린 뒤 한 손으로 부숩니다', meteor: '조준점으로 운석을 불러 떨어뜨립니다. 멀리 서세요',
};
const KEYS: [string, string][] = [['왼쪽 버튼', '마법 사용, 일부는 누르고 있어야 합니다'], ['1~9, 휠', '마법 바꾸기'], ['W A S D', '이동, Shift를 누르면 달리기'], ['스페이스', '점프'], ['Q', '이동 방향으로 구르기'], ['E', '누르면 떠오르기'], ['R', '누르고 있으면 시간 역행'], ['Backspace', '거리 전체를 원래대로'], ['Tab', '조절 패널'], ['H', '인터페이스 숨기기(사진용)'], ['F11', '전체 화면'], ['Esc', '일시정지']];

const HELLO = '왼쪽 버튼 마법　숫자키 마법 변경　R 누르고 시간 역행　Tab 조절';
/** 还没好就点：准星缩一下、抖一下 */
const NO = [{ transform: 'none' }, { transform: 'scale(.66)' }, { transform: 'translateX(-3px) scale(.8)' }, { transform: 'translateX(3px) scale(.92)' }, { transform: 'none' }];

export interface Ui extends System {
  /** 暂停中：主循环不推进也不画 */
  readonly paused: boolean;
  /** 玩家点了开始：显示界面。real=false 是测试，不锁鼠标 */
  begin(real: boolean): void;
  pause(): void;
  /** 等点击的时候先把界面各层以看不见的浓度画一遍：第一次上色要编译、传贴图，留到点击那一下就是一顿 */
  prep(): void;
}

export function create(ctx: Ctx): Ui {
  const root = document.getElementById('ui')!, app = document.getElementById('app')!; root.className = 'off';
  root.innerHTML = `<div class="rew"><p><svg viewBox="0 0 24 24" fill="currentColor"><path d="M11 6v12l-8-6zM20 6v12l-8-6z"/></svg><b>0.0</b><span> 초</span></p></div>
<div class="aim"><svg class="dot" viewBox="0 0 64 64"><circle cx="32" cy="32" r="2.4" fill="#000" fill-opacity=".35"/><circle cx="32" cy="32" r="1.4" fill="currentColor"/></svg><div class="ret"></div><svg class="ring" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="17" stroke="#fff" stroke-opacity=".16" stroke-width="1.6"/><circle class="arc" cx="32" cy="32" r="17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" transform="rotate(-90 32 32)" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/></svg><div class="fly"><b></b></div></div>
<div class="bar"><p class="now"><b></b><span></span></p><div class="cells"></div></div><p class="tip"></p><p class="again">화면을 눌러 계속</p><p class="fps"></p>`;
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!, rew = $('.rew'), rewN = $('.rew b'), rewI = $('.rew span'), ret = $('.ret'), aim = $('.aim'), arc = $<SVGCircleElement>('.arc'), fly = $('.fly'), flyB = $('.fly b'), bar = $('.bar'), cells = $('.cells'), nowB = $('.now b'), nowS = $('.now span'), tip = $('.tip'), again = $('.again'), fps = $('.fps');
  const stop = document.createElement('section'); stop.className = 'pause'; stop.innerHTML = `<div><h2>일시정지</h2><button class="go">계속</button><p class="how">화면 아무 곳이나 누르거나 Enter·Space</p><dl>${KEYS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><p class="by">Ayubihs Magic　© 2026 YOLOW92</p></div>`; root.append(stop);

  // 自己登记的旋钮
  ctx.tuning['时间.流速'] ??= { value: 1, min: 0.05, max: 1, label: '시간 속도(슬로모션)' };
  ctx.tuning['镜头.灵敏度'] ??= { value: 1, min: 0.2, max: 3, label: '마우스 감도' };
  ctx.tuning['镜头.震动'] ??= { value: 1, min: 0, max: 1.5, label: '카메라 흔들림' };

  let playing = false, real = false, paused = false, hidden = false, cell: { e: HTMLElement; id: SpellId; cd: number }[] = [], cur: SpellId | '' = '', awake = 0, tipUntil = 0, dry: number | undefined;
  const panel = createPanel(ctx, root, () => tuneOff());

  // ---- 鼠标锁定、暂停
  // 游戏跑不跑（paused）和鼠标锁没锁是两回事：点了继续就先跑起来，鼠标在后台一直要，要不到就提示再点一下，绝不因为没锁上弹回暂停。
  // Chrome 159 实测：按 Esc 退出后约 1.25 秒内再要一律拒绝；Esc 还按着时要到了，不到 5 毫秒又被下一个连发的 Esc 踢掉（看上去就是“恢复不了”）；点一下管 5 秒，过了就得再点。
  /** 正在要鼠标：第几次开口、从什么时候开始要的、这一次有没有回音 */
  let want = false, ask = 0, since = 0, timer = 0, lockAt = -1e9, escDown = false, escAt = -1e9;
  const now = () => performance.now(), locked = () => document.pointerLockElement === app;
  /** Esc 还按着没有。松开那一下可能被浏览器吃掉，所以连发停了 0.8 秒也算松开 */
  const escHeld = () => escDown && now() - escAt < 800;
  const nag = (on: boolean) => again.classList.toggle('on', on);
  const later = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(go, ms); };
  const drop = () => { want = false; ask++; clearTimeout(timer); nag(false); };
  function lock() { if (!real) return; want = true; since = now(); ask++; go(); }
  function go() {
    clearTimeout(timer); if (!want) return; if (locked()) { drop(); return; } if (now() - since > 1600) nag(true);
    if (escHeld()) { later(60); return; } const mine = ++ask, no = () => { if (mine === ask) refused(); };
    // 有的浏览器不返回 Promise，只发 pointerlockerror；也有两样都不来的，等 0.9 秒当没要到
    timer = window.setTimeout(no, 900); try { (app.requestPointerLock() as unknown as Promise<void> | undefined)?.then?.(undefined, no); } catch { no(); }
  }
  function refused() { if (!want || locked()) return; ask++; if (now() - since < 4600) later(120); else { drop(); nag(true); } }
  /** 手上正蓄着的收掉，不出手。暂停、开面板都算打断 */
  const letGo = () => { ctx.input.cancel?.(); ctx.spells?.cancel?.(); };
  function pause() { if (!playing || paused) return; letGo(); paused = true; drop(); panel.hide(); root.classList.remove('tuning'); stop.classList.add('on'); root.classList.add('paused'); if (document.pointerLockElement) document.exitPointerLock(); hush(true); }
  function unpause() { if (!paused) return; paused = false; stop.classList.remove('on'); root.classList.remove('paused'); hush(false); (ctx.input as unknown as { endFrame?(): void }).endFrame?.(); }
  function resume() { if (!paused) return; unpause(); lock(); }
  const hush = (on: boolean) => ctx.audio.pause?.(on);
  function tuneOn() { unpause(); letGo(); drop(); panel.show(); root.classList.add('tuning'); if (document.pointerLockElement) document.exitPointerLock(); }
  function tuneOff() { panel.hide(); root.classList.remove('tuning'); lock(); }
  document.addEventListener('pointerlockchange', () => {
    if (!real || !playing) return;
    // 要的时候在玩，给的时候已经暂停或开了面板：还回去，不然光标藏着，“继续”点不到
    if (locked()) { drop(); lockAt = now(); if (paused || panel.open) document.exitPointerLock(); return; }
    if (paused || panel.open) return;
    // 刚锁上就被踢掉，是上一次的 Esc 还没松开，不是又想暂停：接着玩，等松开再锁
    if (now() - lockAt < 350) { letGo(); lock(); } else pause();
  });
  document.addEventListener('pointerlockerror', () => { if (want) refused(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && real) pause(); });
  // 没锁着的时候切走窗口，不会有 pointerlockchange，靠这个停下来
  addEventListener('blur', () => { escDown = false; if (real) setTimeout(() => { if (!document.hasFocus() && !panel.open) pause(); }, 120); });
  addEventListener('keyup', e => { if (e.code === 'Escape') escDown = false; }, true);
  addEventListener('keydown', e => {
    if (e.code === 'Escape') { escDown = true; escAt = now(); } if (!playing || e.repeat) return;
    if (e.code === 'Escape') { if (panel.open) tuneOff(); else if (real && !locked()) pause(); }
    // 提示“点一下画面继续”的时候，按 W 之类也算数：浏览器把按键和点击一样看待
    else if (real && !paused && !panel.open && !want && !locked() && e.code !== 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) lock();
    else if (paused && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) { e.preventDefault(); resume(); } else if (paused && e.code === 'Tab') { e.preventDefault(); tuneOn(); }
  });
  // 暂停画面上点哪儿都算继续，不用对准那两个字
  stop.addEventListener('pointerdown', e => { if (e.button < 3) resume(); }); stop.querySelector<HTMLElement>('.go')!.onclick = () => resume();
  app.addEventListener('pointerdown', () => { if (!playing || !real || paused) return; if (panel.open) tuneOff(); else if (!locked()) lock(); });

  // ---- 底部图标
  const wake = (s: number) => { awake = Math.max(awake, ctx.time.real + s); };
  function fill() { cells.textContent = ''; cell = (ctx.spells?.list ?? []).map((s, i) => { const e = document.createElement('i'); e.innerHTML = `${icon(s.id)}${icon(s.id)}<em>${i + 1}</em>`; cells.append(e); return { e, id: s.id, cd: 0 }; }); }
  const text = (e: HTMLElement, v: string) => { if (e.textContent !== v) e.textContent = v; };
  const put = (e: Element, c: string, on: boolean, was: boolean) => { if (on !== was) e.classList.toggle(c, on); return on; };
  let castUntil = 0; ctx.bus.on('spell', e => { if (e.phase !== 'end' && !ctx.time.rewinding) castUntil = ctx.time.real + 1.6; }); // 出手时把法术名字那行淡掉，不然横在蹲地拍地的人身上
  const S = { bar: false, dimName: false, rew: false, fly: false, tip: false, dim: false, hold: false, fps: false, arc: -1, flyQ: -1, rewQ: -1 };
  const say = (t: string, s: number) => { text(tip, t); tipUntil = ctx.time.real + s; };
  // 第一次把楼弄塌、又还没用过倒流：等尘埃落一落提醒一句，只说一次
  let taught = false, teachAt = Infinity; ctx.bus.on('collapse', e => { if (real && !taught && teachAt === Infinity && e.size[1] > 3.7) teachAt = ctx.time.real + 7; }); ctx.bus.on('rewind', e => { if (e.active) taught = true; });
  let fN = 0, fT = 0, fMax = 0;

  return {
    name: 'ui', get paused() { return paused; }, pause: () => pause(),
    init() { scan(ctx); fill(); },
    prep() { if (ctx.spells) { ret.innerHTML = reticle(ctx.spells.current); text(nowB, ctx.spells.list[0]?.name ?? ''); text(nowS, HINT.blast); } text(tip, HELLO); root.classList.replace('off', 'pre'); },
    begin(r) { real = r; playing = true; scan(ctx); root.classList.remove('off', 'pre'); if (r) { lock(); say(HELLO, 9); wake(9); } },
    update() {
      if (!playing) return; const t = ctx.time, i = ctx.input, sp = ctx.spells, tn = t.real;
      if (i.pressed('KeyH')) { hidden = !hidden; root.classList.toggle('bare', hidden); if (hidden && panel.open) tuneOff(); }
      if (i.pressed('Tab')) { if (panel.open) tuneOff(); else { if (hidden) { hidden = false; root.classList.remove('bare'); } tuneOn(); } }
      if (saved.fps) { fN++; fT += t.realDt; fMax = Math.max(fMax, t.realDt); if (fT > 0.5) { text(fps, `${Math.round(fN / fT)} 프레임　최저 ${(fMax * 1000).toFixed(1)}ms`); fN = fT = fMax = 0; } } S.fps = put(fps, 'on', saved.fps, S.fps);
      if (hidden || !sp) return;
      // 法术
      if (sp.current !== cur) { const first = !cur; cur = sp.current; ret.innerHTML = reticle(cur); const s = sp.list.find(x => x.id === cur) as { name: string; hint?: string } | undefined; text(nowB, s?.name ?? ''); text(nowS, s?.hint ?? HINT[cur]); for (const c of cell) c.e.classList.toggle('on', c.id === cur); if (!first || !real) wake(4); }
      let busy = 0; for (const c of cell) { const q = Math.ceil(sp.cooldown(c.id) * 30); if (c.id === cur) busy = q; if (q !== c.cd) { c.cd = q; c.e.style.setProperty('--cd', `${(q / 30 * 100).toFixed(0)}%`); } }
      if (sp.dry !== undefined && sp.dry !== dry) { if (tn - sp.dry < .1) { ret.animate(NO, 210); wake(1.6); ctx.audio.play('concrete_small', { gain: 2.2, rate: .42 }); } dry = sp.dry; }
      const hold = sp.holding, ch = hold ? Math.round(sp.charge * 60) : 0; S.hold = put(aim, 'hold', hold && ch > 0, S.hold); if (ch !== S.arc) { S.arc = ch; arc.style.strokeDashoffset = String((RING * (1 - ch / 60)).toFixed(1)); } S.dim = put(aim, 'dim', busy > 0 && !hold, S.dim);
      S.bar = put(bar, 'on', (tn < awake || panel.open) && !t.rewinding, S.bar); S.dimName = put(bar, 'cast', tn < castUntil && !panel.open, S.dimName); S.tip = put(tip, 'on', tn < tipUntil && !t.rewinding, S.tip);
      if (tn > teachAt) { teachAt = Infinity; if (!taught) { taught = true; say('R을 누르고 있으면 스스로 다시 섭니다', 6); } }
      // 腾空体力：没满或正在飞才出现
      const g = (ctx.player as unknown as { gait?: { energy: number; hover: boolean } }).gait, en = g?.energy ?? 1, fq = Math.round(en * 80); S.fly = put(fly, 'on', en < 0.985 || !!g?.hover, S.fly); if (fq !== S.flyQ) { S.flyQ = fq; flyB.style.transform = `scaleX(${fq / 80})`; }
      // 倒流
      S.rew = put(rew, 'on', t.rewinding, S.rew); if (t.rewinding) { const d = Math.round(ctx.destruction.rewindDepth * 10); if (d !== S.rewQ) { S.rewQ = d; text(rewN, d ? (d / 10).toFixed(1) : '到头了'); rewI.hidden = !d; } }
      else if (i.pressed('KeyR') && ctx.destruction.rewindDepth <= 0.02) say('더는 되돌릴 수 없습니다', 1.6);
    },
    stats: () => ({ 상태: !playing ? '시작 전' : paused ? '일시정지' : panel.open ? '조절' : '플레이', 마우스잠금: document.pointerLockElement === app ? 1 : 0 }),
  };
}
