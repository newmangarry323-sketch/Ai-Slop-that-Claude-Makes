// The code editor: a tab for one script. The text is an ordinary text field, with a coloured copy of it behind.
import type { Diagnostic } from '../csharp/ast';
import { compiler } from '../csharp/host';
import { fileName, type AssetRecord } from '../engine';
import { edit, find, paint, wordAt } from './code-text';
import type { Desk } from './desk';
import { clear, ctrl, h, iconButton, say, set } from './dom';

const LINE = 19, WAIT = 600, PAD = 8;
interface Offer { name: string; kind: string; detail: string; doc?: string }

export class CodeView {
  readonly el: HTMLElement; readonly text: HTMLTextAreaElement; private readonly back = h('pre', { class: 'back', 'aria-hidden': 'true' }); private readonly marks = h('div', { class: 'marks', 'aria-hidden': 'true' }); private readonly gutter = h('div', { class: 'gutter', 'aria-hidden': 'true' }); private readonly pane = h('div', { class: 'pane' });
  private readonly offers = h('div', { class: 'menu offers', role: 'listbox', 'aria-label': 'Suggestions', hidden: true }); private readonly finder: HTMLElement; private readonly what = h('input', { type: 'text', placeholder: 'Find', 'aria-label': 'Find', spellcheck: 'false' }); private readonly instead = h('input', { type: 'text', placeholder: 'Replace with', 'aria-label': 'Replace with', spellcheck: 'false' }); private readonly hits = h('span', { class: 'more' }); private readonly tip = h('div', { class: 'tip', role: 'status', hidden: true });
  private timer = 0; private list: Offer[] = []; private at = 0; private wide = 7.2; private readonly isCode: boolean;

  constructor(private readonly d: Desk, readonly file: AssetRecord) {
    const { ed } = d; this.isCode = file.path.endsWith('.cs'); this.text = h('textarea', { class: 'front', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', autocorrect: 'off', wrap: 'off', 'aria-label': `Code of ${fileName(file.path)}`, value: file.text ?? '' });
    this.finder = h('div', { class: 'finder', hidden: true, role: 'search' }, h('div', { class: 'line' }, this.what, this.hits, iconButton('back', 'The one before', () => this.next(-1), { class: 'tool up' }), iconButton('back', 'The next one', () => this.next(1), { class: 'tool down' }), iconButton('close', 'Close', () => this.closeFind())), h('div', { class: 'line' }, this.instead, h('button', { type: 'button', class: 'small', onclick: () => this.replace(false) }, 'Replace'), h('button', { type: 'button', class: 'small', onclick: () => this.replace(true) }, 'Replace all')));
    this.pane.append(this.marks, this.back, this.text); this.el = h('div', { class: 'codeview' }, this.gutter, this.pane, this.finder, this.tip); const { text } = this;
    text.addEventListener('input', e => this.typed(e as InputEvent)); text.addEventListener('scroll', () => this.scrolled(), { passive: true }); text.addEventListener('keydown', e => this.key(e)); text.addEventListener('blur', () => { this.hide(); this.compile(); }); text.addEventListener('click', () => { this.hide(); this.caret(); }); text.addEventListener('keyup', e => { if (/^(Arrow|Home|End|Page)/.test(e.key)) this.caret(); });
    this.finder.addEventListener('keydown', e => { if (e.key === 'Escape') this.closeFind(); else if (e.key === 'Enter') { if (e.target === this.instead) this.replace(false); else this.next(e.shiftKey ? -1 : 1); } else return; e.preventDefault(); e.stopPropagation(); }); this.what.addEventListener('input', () => { this.next(0); this.draw(); });
    text.addEventListener('mousemove', e => this.hover(e)); text.addEventListener('mouseleave', () => { if (!this.fixed) this.tip.hidden = true; }); this.off = [ed.on('scripts', () => this.draw()), ed.on('files', () => this.refresh())]; this.draw();
  }
  private readonly off: (() => void)[];
  /** The tab is gone. */
  close() { clearTimeout(this.timer); for (const f of this.off) f(); }
  /** The file is called something else now. */
  rename(name: string) { set(this.text, 'aria-label', `Code of ${name}`); }
  /** Something else changed the file: undo, or another tab. */
  private refresh() { const t = this.d.ed.project.record(this.file.id)?.text; if (t !== undefined && t !== this.text.value) { const { selectionStart: a } = this.text; this.text.value = t; this.text.setSelectionRange(Math.min(a, t.length), Math.min(a, t.length)); this.draw(); } }
  /** The tab is in front now. */
  shown() { const m = h('span', { style: 'position:absolute;visibility:hidden;white-space:pre' }, 'x'.repeat(100)); this.back.append(m); this.wide = m.getBoundingClientRect().width / 100 || this.wide; m.remove(); this.scrolled(); }
  focus() { this.text.focus({ preventScroll: true }); }

  // --- showing it ---------------------------------------------------------------------------------------------

  private problems(): Diagnostic[] { const path = this.d.ed.project.record(this.file.id)?.path; return this.d.ed.problems.filter(p => p.file === path); }
  private draw() {
    const s = this.text.value, n = s.split('\n').length, bad = new Map<number, Diagnostic>(); if (this.isCode) this.back.innerHTML = paint(s) + '\n'; else this.back.textContent = s + '\n'; clear(this.marks); const lines = s.split('\n');
    const box = (line: number, col: number, len: number, cls: string) => { const before = this.columns(lines[line - 1] ?? '', col - 1), all = this.columns(lines[line - 1] ?? '', col - 1 + len); this.marks.append(h('i', { class: cls, style: `top:${PAD + (line - 1) * LINE}px;left:calc(${before}ch + ${PAD}px);width:${Math.max(1, all - before)}ch` })); };
    for (const p of this.problems()) { if (!bad.has(p.line) || p.severity === 'error') bad.set(p.line, p); box(p.line, p.col, Math.max(1, p.length ?? 1), p.severity === 'error' ? 'wrong' : 'odd'); } if (!this.finder.hidden && this.what.value) { let from = 0, line = 1; for (const i of find(s, this.what.value, false).slice(0, 2000)) { for (; ;) { const e = s.indexOf('\n', from); if (e < 0 || e >= i) break; from = e + 1; line++; } box(line, i - from + 1, this.what.value.length, 'found'); } }
    let g = ''; for (let i = 1; i <= n; i++) { const p = bad.get(i); g += p ? `<b class="${p.severity}">${i}</b>\n` : `${i}\n`; } this.gutter.innerHTML = `<pre>${g}</pre>`; this.scrolled();
  }
  /** A tab counts as up to four columns. */
  private columns(line: string, to: number) { let n = 0; for (let i = 0; i < to; i++) n += line[i] === '\t' ? 4 - n % 4 : 1; return n; }
  private scrolled() { const { scrollLeft: x, scrollTop: y } = this.text; this.back.style.transform = this.marks.style.transform = `translate(${-x}px,${-y}px)`; (this.gutter.firstChild as HTMLElement | null)?.style.setProperty('transform', `translateY(${-y}px)`); if (!this.offers.hidden) this.hide(); }
  private where(at = this.text.selectionStart) { const s = this.text.value, start = s.lastIndexOf('\n', at - 1) + 1, line = s.slice(0, start).split('\n').length; return { line, column: at - start + 1, x: this.columns(s.slice(start), at - start) * this.wide + PAD - this.text.scrollLeft, y: PAD + (line - 1) * LINE - this.text.scrollTop }; }
  go(line: number, column = 1) { const all = this.text.value.split('\n'), l = Math.max(1, Math.min(all.length, line)), at = all.slice(0, l - 1).reduce((n, x) => n + x.length + 1, 0) + Math.min(column - 1, all[l - 1].length); this.focus(); this.text.setSelectionRange(at, at); this.text.scrollTop = Math.max(0, (l - 1) * LINE - this.text.clientHeight / 2.5); this.text.scrollLeft = 0; this.scrolled(); this.caret(); }

  // --- what is wrong here -----------------------------------------------------------------------------------------

  private fixed = false;
  private note(p: Diagnostic | undefined, fixed: boolean) { this.fixed = fixed && !!p; this.tip.hidden = !p; if (!p) return; this.tip.className = `tip ${p.severity}`; say(this.tip, p.message); const all = this.text.value.split('\n')[p.line - 1] ?? ''; const x = this.columns(all, p.col - 1) * this.wide + PAD - this.text.scrollLeft + this.gutter.offsetWidth, y = PAD + p.line * LINE - this.text.scrollTop + 2; this.tip.style.left = `${Math.max(4, Math.min(x, this.el.clientWidth - this.tip.offsetWidth - 12))}px`; this.tip.style.top = `${y + this.tip.offsetHeight > this.el.clientHeight ? y - LINE - this.tip.offsetHeight - 4 : y}px`; }
  /** Shows what is wrong in the line that the cursor is in. */
  private caret() { const { line } = this.where(), p = this.problems().find(p => p.line === line); this.note(p, true); }
  private hover(e: MouseEvent) { if (this.fixed) return; const r = this.text.getBoundingClientRect(), line = Math.floor((e.clientY - r.top + this.text.scrollTop - PAD) / LINE) + 1, col = (e.clientX - r.left + this.text.scrollLeft - PAD) / this.wide + 1, p = this.problems().find(p => p.line === line && col >= p.col - 1 && col <= p.col + Math.max(2, p.length ?? 1) + 1); this.note(p, false); }

  // --- typing ---------------------------------------------------------------------------------------------------------

  private typed(e: InputEvent) { this.fixed = false; this.tip.hidden = true; this.d.ed.type(this.file.id, this.text.value); this.draw(); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.compile(), WAIT); if (!this.isCode) return; const t = e.data ?? ''; if (t === '.' || /^[\p{L}_]$/u.test(t)) this.offer(t === '.'); else if (!this.offers.hidden) { if (e.inputType === 'deleteContentBackward' && wordAt(this.text.value, this.text.selectionStart).from < this.text.selectionStart) this.offer(false); else this.hide(); } }
  /** Reads the scripts again, if something was typed since the last time. */
  compile() { clearTimeout(this.timer); if (this.isCode && this.d.ed.unread) this.d.ed.compile(); }
  /** Puts text in as if it was typed, so that the text field's own undo knows about it. */
  private put(from: number, to: number, text: string, select: [number, number]) { const { text: t } = this; t.focus(); t.setSelectionRange(from, to); if (!document.execCommand(text ? 'insertText' : 'delete', false, text)) { t.setRangeText(text, from, to, 'end'); t.dispatchEvent(new InputEvent('input')); } t.setSelectionRange(...select); }
  private key(e: KeyboardEvent) {
    const { text: t } = this, a = t.selectionStart, b = t.selectionEnd; if (!this.offers.hidden) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { this.mark(this.at + (e.key === 'ArrowDown' ? 1 : -1)); e.preventDefault(); return; } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.take(); return; } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.hide(); return; } if (/^(Arrow|Home|End|Page)/.test(e.key)) this.hide(); }
    if (e.key === 'F1') { e.preventDefault(); this.d.explain(wordAt(t.value, a).word); return; } if (e.key === 'Escape' && !this.finder.hidden) { this.closeFind(); return; }
    if (ctrl(e) && !e.altKey) {
      const k = e.key.toLowerCase(); if (k === ' ' && this.isCode) { e.preventDefault(); this.offer(true, true); return; } if (k === 'f' || k === 'h') { e.preventDefault(); e.stopPropagation(); this.openFind(k === 'h'); return; } if (k === 's') { this.compile(); return; }
      if (k === 'd') { e.preventDefault(); e.stopPropagation(); const s = t.value, from = s.lastIndexOf('\n', a - 1) + 1, end = s.indexOf('\n', b), to = end < 0 ? s.length : end, line = s.slice(from, to); this.put(to, to, `\n${line}`, [a + line.length + 1, b + line.length + 1]); return; }
      if (k === '/' || k === '7' && e.shiftKey) { e.preventDefault(); this.apply('/', a, b, false); } return;
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); this.shift(e.key === 'ArrowUp' ? -1 : 1); return; } if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; if (this.apply(e.key, a, b, e.shiftKey)) e.preventDefault();
  }
  private apply(key: string, a: number, b: number, shift: boolean) { const x = this.isCode || key === 'Tab' ? edit(key, this.text.value, a, b, shift) : null; if (x) { this.put(x.from, x.to, x.text, x.select); if (key === 'Enter') this.reach(); } return !!x; }
  /** Moves the lines that are selected up or down. */
  private shift(by: number) { const { text: t } = this, s = t.value, a = t.selectionStart, b = t.selectionEnd, from = s.lastIndexOf('\n', a - 1) + 1, e = s.indexOf('\n', b), to = e < 0 ? s.length : e; if (by < 0 ? !from : to === s.length) return; const line = s.slice(from, to); if (by < 0) { const up = s.lastIndexOf('\n', from - 2) + 1, other = s.slice(up, from - 1); this.put(up, to, `${line}\n${other}`, [a - other.length - 1, b - other.length - 1]); } else { const end = s.indexOf('\n', to + 1), low = end < 0 ? s.length : end, other = s.slice(to + 1, low); this.put(from, low, `${other}\n${line}`, [a + other.length + 1, b + other.length + 1]); } }
  /** Scrolls so that the cursor can be seen. */
  private reach() { const { y } = this.where(), t = this.text; if (y < 0) t.scrollTop += y - LINE; else if (y + LINE * 2 > t.clientHeight) t.scrollTop += y + LINE * 2 - t.clientHeight; }

  // --- suggestions --------------------------------------------------------------------------------------------------------

  /** Offers names that fit. After a letter only in the middle of nothing else. */
  private offer(all: boolean, asked = false) {
    const s = this.text.value, at = this.text.selectionStart, w = wordAt(s, at), part = s.slice(w.from, at).toLowerCase(), member = s[w.from - 1] === '.'; if (!asked && !member && (part.length < 2 || this.inText(at)) || !asked && member && this.inText(at)) { this.hide(); return; } const path = this.d.ed.project.record(this.file.id)?.path ?? '';
    let list: Offer[]; try { list = compiler().complete(this.d.ed.project.scripts().map(r => ({ path: r.path, text: r.path === path ? s : r.text ?? '' })), path, at) as Offer[]; } catch { list = []; } void all;
    const rank = (o: Offer) => { const n = o.name.toLowerCase(); return n === part ? 4 : n.startsWith(part) ? 3 : o.name.replace(/[^A-Z]/g, '').toLowerCase().startsWith(part) ? 2 : n.includes(part) ? 1 : 0; }; this.list = list.map(o => [o, rank(o)] as const).filter(([, r]) => r).sort((x, y) => y[1] - x[1] || x[0].name.length - y[0].name.length || x[0].name.localeCompare(y[0].name)).map(([o]) => o).slice(0, 100); if (!this.list.length || this.list.length === 1 && this.list[0].name.toLowerCase() === part && !asked) { this.hide(); return; }
    clear(this.offers); const rows = h('div', { class: 'choices' }, this.list.map((o, i) => h('div', { role: 'option', 'aria-label': o.name, onmousedown: (e: Event) => { e.preventDefault(); this.at = i; this.take(); } }, h('b', { class: o.kind }, o.kind[0]), h('span', { class: 'what' }, o.name), h('span', { class: 'more' }, o.detail)))), doc = h('p', { class: 'doc' }); this.offers.append(rows, doc); if (!this.offers.isConnected) this.el.append(this.offers); this.offers.hidden = false;
    const p = this.where(w.from), x = p.x + this.gutter.offsetWidth, tall = this.offers.offsetHeight, y = p.y + LINE + 2; this.offers.style.left = `${Math.max(2, Math.min(x, this.el.clientWidth - this.offers.offsetWidth - 6))}px`; this.offers.style.top = `${y + tall > this.el.clientHeight && p.y > tall ? p.y - tall - 2 : y}px`; this.mark(0);
  }
  private mark(i: number) { const n = this.list.length; this.at = (i + n) % n; const all = this.offers.querySelectorAll('[role=option]'); all.forEach((r, k) => set(r, 'aria-selected', String(k === this.at))); all[this.at]?.scrollIntoView({ block: 'nearest' }); const o = this.list[this.at], doc = this.offers.querySelector<HTMLElement>('.doc')!; say(doc, o.doc ?? ''); doc.hidden = !o.doc; }
  private take() { const o = this.list[this.at], at = this.text.selectionStart, w = wordAt(this.text.value, at); this.hide(); if (o) this.put(w.from, w.to, o.name, [w.from + o.name.length, w.from + o.name.length]); this.hide(); }
  private hide() { this.offers.hidden = true; }
  /** Whether a place is inside a text or a note. */
  private inText(at: number) { const s = this.text.value, from = s.lastIndexOf('\n', at - 1) + 1, line = s.slice(from, at).replace(/\\./g, '').replace(/'.'/g, ''); return /\/\//.test(line.replace(/"[^"]*"/g, '')) || (line.match(/"/g)?.length ?? 0) % 2 === 1 && !/\$"[^"]*\{[^}"]*$/.test(line); }

  // --- finding ----------------------------------------------------------------------------------------------------------------

  openFind(replace = false) { const { text: t } = this, s = t.value.slice(t.selectionStart, t.selectionEnd); this.finder.hidden = false; if (s && !s.includes('\n')) this.what.value = s; (replace && this.what.value ? this.instead : this.what).focus(); this.what.select(); this.count(); this.draw(); }
  private closeFind() { this.finder.hidden = true; this.draw(); this.focus(); }
  private count() { const all = find(this.text.value, this.what.value, false), i = all.indexOf(this.text.selectionStart); say(this.hits, !this.what.value ? '' : all.length ? `${i >= 0 ? i + 1 : '–'} of ${all.length}` : 'Not found'); return all; }
  private next(by: number) { const all = find(this.text.value, this.what.value, false), a = this.text.selectionStart; if (!all.length) { this.count(); return; } const i = by < 0 ? all.filter(x => x < a).pop() ?? all[all.length - 1] : all.find(x => by ? x > a : x >= a) ?? all[0], had = document.activeElement as HTMLElement; this.text.setSelectionRange(i, i + this.what.value.length); const { y } = this.where(i); if (y < 0 || y > this.text.clientHeight - LINE * 2) this.text.scrollTop += y - this.text.clientHeight / 2.5; had?.focus({ preventScroll: true }); this.count(); }
  private replace(every: boolean) { const w = this.what.value, t = this.text; if (!w) return; const all = find(t.value, w, false); if (every) { if (!all.length) return; let out = '', at = 0; for (const i of all) { out += t.value.slice(at, i) + this.instead.value; at = i + w.length; } this.put(0, t.value.length, out + t.value.slice(at), [0, 0]); say(this.hits, `${all.length} replaced`); return; } if (all.includes(t.selectionStart) && t.selectionEnd - t.selectionStart === w.length) { const i = t.selectionStart; this.put(i, i + w.length, this.instead.value, [i + this.instead.value.length, i + this.instead.value.length]); } this.next(1); this.instead.focus(); }
}
