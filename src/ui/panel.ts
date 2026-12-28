// 调节面板（Tab）。每次打开时按 ctx.tuning 现有的旋钮重排，拖动立即生效。
import type { Ctx } from '../core/contracts';
import { ORDER, defaultOf, groupOf, resetAll, saved, save, scan, setKnob, setQuality, type QualityChoice } from './settings';

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const QS: [QualityChoice, string][] = [['auto', '자동'], ['ultra', '최고'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']];

export function createPanel(ctx: Ctx, root: HTMLElement, onClose: () => void) {
  const box = el('section', 'panel'), body = el('div', 'body'), note = el('p', 'note'), boot = ctx.quality.ultra ? 'ultra' : ctx.quality.level; let open = false; const rows: { k: string; paint(): void }[] = [];
  const head = el('header', '', '조절'), x = el('button', 'x', '닫기'); x.onclick = () => onClose(); head.append(x); box.append(head, body); root.append(box);
  const foot = el('footer'), back = el('button', '', '기본값으로'); back.onclick = () => { resetAll(ctx); for (const r of rows) r.paint(); }; foot.append(back, el('span', '', '한 줄을 두 번 누르면 그 항목이 복구됩니다')); box.append(foot);

  function quality() {
    const f = el('fieldset'); f.append(el('legend', '', '화질')); const seg = el('div', 'seg');
    const paint = () => { [...seg.children].forEach((c, i) => c.classList.toggle('on', QS[i][0] === saved.q)); const lv = saved.q === 'auto' ? 'high' : saved.q; note.textContent = lv === 'ultra' ? '최고는 좋은 그래픽카드가 필요합니다. 끊기면 자동으로 돌아갑니다.' + (boot === 'ultra' ? '' : '새로고침해야 모두 적용됩니다.') : lv === boot ? '' : '그림자 정밀도와 파편 수는 새로고침해야 바뀝니다. 낮음에서는 인형·역·새 효과·잔 파편이 꺼집니다.'; };
    for (const [q, t] of QS) { const b = el('button', '', t); b.onclick = () => { setQuality(ctx, q); paint(); }; seg.append(b); }
    const l = el('label', 'check'), c = el('input') as HTMLInputElement; c.type = 'checkbox'; c.checked = saved.fps; c.onchange = () => { saved.fps = c.checked; save(); c.blur(); }; l.append(el('span', '', '프레임 표시'), c); f.append(seg, note, l); paint(); return f;
  }
  function pick(k: string) {
    const o = ctx.tuning[k], f = el('div', 'knob'), seg = el('div', 'seg'), paint = () => [...seg.children].forEach((c, i) => c.classList.toggle('on', i === Math.round(o.value))); seg.style.gridColumn = '1 / -1';
    o.opts!.forEach((t, i) => { const b = el('button', '', t); b.onclick = () => { setKnob(ctx, k, i); paint(); }; seg.append(b); }); f.append(el('span', '', o.label), seg); paint(); rows.push({ k, paint }); return f;
  }
  function knob(k: string) {
    const o = ctx.tuning[k], r = el('label', 'knob'), v = el('output'), i = el('input') as HTMLInputElement, n = o.max - o.min; i.type = 'range'; i.min = '0'; i.max = '1000'; i.step = '1';
    // 带单位的直接显示数值，其余显示成相对默认的百分比
    const unit = /（(米|秒|度)）$/.exec(o.label)?.[1] ?? (/秒数?$/.test(o.label) ? '秒' : ''), d = defaultOf(k), show = (x: number) => unit ? `${+x.toFixed(n > 12 ? 0 : 1)} ${unit}` : Math.abs(d) > 1e-9 ? `${Math.round(x / d * 100)}%` : `${Math.round((x - o.min) / n * 100)}%`;
    const paint = () => { const p = (o.value - o.min) / n; i.value = String(Math.round(p * 1000)); i.style.setProperty('--p', `${p * 100}%`); v.textContent = show(o.value); r.classList.toggle('moved', Math.abs(o.value - d) > n * 0.002); };
    i.oninput = () => { let x = o.min + +i.value / 1000 * n; if (Math.abs(x - d) < n * 0.012) x = d; setKnob(ctx, k, x); const p = (x - o.min) / n; i.style.setProperty('--p', `${p * 100}%`); v.textContent = show(x); r.classList.toggle('moved', x !== d); };
    i.onchange = () => i.blur(); r.ondblclick = () => { setKnob(ctx, k, d); paint(); };
    r.append(el('span', '', o.label.replace(/（(米|秒|度)）$/, '')), v, i); paint(); rows.push({ k, paint }); return r;
  }
  function build() {
    scan(ctx); rows.length = 0; body.textContent = ''; const by = new Map<string, string[]>(); for (const k in ctx.tuning) { const g = groupOf(k); (by.get(g) ?? by.set(g, []).get(g)!).push(k); }
    for (const g of ORDER) { const ks = by.get(g); if (g === '镜头') body.append(quality()); if (!ks) continue; const f = el('fieldset'); f.append(el('legend', '', g)); for (const k of ks) f.append(ctx.tuning[k].opts ? pick(k) : knob(k)); body.append(f); }
  }
  return { get open() { return open; }, show() { if (open) return; build(); open = true; box.classList.add('on'); }, hide() { if (!open) return; open = false; box.classList.remove('on'); (document.activeElement as HTMLElement | null)?.blur?.(); } };
}
