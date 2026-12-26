// The Console: what scripts say, and what is wrong with them.
import type { LogEntry } from '../engine';
import type { Desk } from './desk';
import { clear, h, iconButton, menu, say, set } from './dom';
import { icon } from './icons';

/** One line of it. Mistakes in the code stay until they are corrected, messages until they are cleared. */
interface Entry { level: LogEntry['level']; text: string; file: string; line: number; column: number; stack: string; count: number; object: LogEntry['object'] }
const ROW = 22, KINDS = [['log', 'info', 'Messages'], ['warning', 'warning', 'Warnings'], ['error', 'error', 'Mistakes']] as const;
export interface ConsoleSettings { hide: string[]; collapse: boolean; clearOnPlay: boolean }

export class Console {
  readonly el: HTMLElement; private readonly rows = h('div', { class: 'rows' }); private readonly list = h('div', { class: 'scroll list', role: 'listbox', tabindex: 0, 'aria-label': 'Messages of the scripts' }, this.rows); private readonly detail = h('div', { class: 'detail scroll', hidden: true }); private readonly search = h('input', { type: 'search', placeholder: 'Search', 'aria-label': 'Search messages', spellcheck: 'false', oninput: () => this.update() });
  readonly settings: ConsoleSettings = { hide: [], collapse: true, clearOnPlay: true };
  restore(s: unknown) { const o = (s ?? {}) as Partial<ConsoleSettings>; if (Array.isArray(o.hide)) this.settings.hide = o.hide.filter(k => KINDS.some(x => x[0] === k)); for (const k of ['collapse', 'clearOnPlay'] as const) if (typeof o[k] === 'boolean') this.settings[k] = o[k]; this.d.ed.clearOnPlay = this.settings.clearOnPlay; this.update(); }
  private all: Entry[] = []; private picked: Entry | null = null; private readonly kinds: HTMLButtonElement[]; private waiting = false; private drawn = '';

  constructor(private readonly d: Desk, private readonly changed: () => void) {
    const { ed } = d; this.kinds = KINDS.map(([k, look, name]) => h('button', { type: 'button', class: `count ${k}`, 'aria-label': name, title: name, onclick: () => { const { hide } = this.settings; if (hide.includes(k)) hide.splice(hide.indexOf(k), 1); else hide.push(k); this.changed(); this.update(); } }, icon(look), h('span', {})));
    const more = iconButton('more', 'More about the Console', () => { const s = this.settings, flip = (k: 'collapse' | 'clearOnPlay') => () => { s[k] = !s[k]; this.d.ed.clearOnPlay = s.clearOnPlay; this.changed(); this.update(); }; menu(more, [{ text: 'Clear', off: !ed.log.length, do: () => ed.clearLog() }, '-', { text: 'Put equal messages together', on: s.collapse, do: flip('collapse') }, { text: 'Clear when the game starts', on: s.clearOnPlay, do: flip('clearOnPlay') }, '-', { text: 'Copy everything', off: !this.all.length, do: () => void navigator.clipboard?.writeText(this.all.map(e => this.whole(e)).join('\n')) }]); });
    this.el = h('section', { class: 'window console', 'aria-label': 'Console' }, h('header', {}, h('h2', {}, 'Console'), h('label', { class: 'search' }, icon('search'), this.search), this.kinds, h('button', { type: 'button', class: 'small clear', onclick: () => ed.clearLog() }, 'Clear'), more), this.list, this.detail);
    this.list.addEventListener('scroll', () => this.paint(), { passive: true }); new ResizeObserver(() => this.paint()).observe(this.list); this.list.addEventListener('click', e => { const i = this.at(e); if (i === null) return; if ((e.target as Element).closest('.place')) this.go(this.all[i]); else this.pick(i); }); this.list.addEventListener('dblclick', e => { const i = this.at(e); if (i !== null) this.go(this.all[i]); });
    this.list.addEventListener('keydown', e => { const i = this.picked ? this.all.indexOf(this.picked) : -1; if (e.key === 'ArrowDown') this.pick(Math.min(this.all.length - 1, i + 1)); else if (e.key === 'ArrowUp') this.pick(Math.max(0, i - 1)); else if (e.key === 'Enter' && i >= 0) this.go(this.all[i]); else if (e.key === 'Escape' && this.picked) this.pick(-1); else return; e.preventDefault(); e.stopPropagation(); });
    ed.on('log', () => this.later()); ed.on('scripts', () => this.later());
  }
  private at(e: MouseEvent) { const i = Math.floor((e.clientY - this.rows.getBoundingClientRect().top) / ROW); return this.all[i] ? i : null; }
  /** Many messages at once are shown together. */
  private later() { if (this.waiting) return; this.waiting = true; requestAnimationFrame(() => { this.waiting = false; this.update(); }); }

  update() {
    const { ed } = this.d, { hide, collapse } = this.settings, word = this.search.value.trim().toLowerCase(), found: Entry[] = ed.problems.map(p => ({ level: p.severity === 'error' ? 'error' : 'warning', text: p.message, file: p.file, line: p.line, column: p.col, stack: '', count: 1, object: null })), counts = { log: 0, warning: 0, error: 0 };
    const seen = new Map<string, Entry>(); for (const l of ed.log) { const key = `${l.level}${l.text}\n${l.file}:${l.line}`, was = collapse ? seen.get(key) : undefined; if (was) { was.count++; was.object = l.object; continue; } const e: Entry = { level: l.level, text: l.text, file: l.file, line: l.line, column: 1, stack: l.stack, count: 1, object: l.object }; seen.set(key, e); found.push(e); }
    for (const e of found) counts[e.level] += e.count; this.kinds.forEach((b, i) => { const k = KINDS[i][0]; say(b.querySelector('span')!, counts[k] > 999 ? '999+' : String(counts[k])); set(b, 'aria-pressed', String(!hide.includes(k))); b.classList.toggle('some', counts[k] > 0); });
    const end = this.list.scrollTop + this.list.clientHeight >= this.rows.offsetHeight - ROW, was = this.picked; this.all = found.filter(e => !hide.includes(e.level) && (!word || `${e.text} ${e.file}`.toLowerCase().includes(word))); this.picked = was && this.all.find(e => e.text === was.text && e.file === was.file && e.line === was.line) || null; if (was && !this.picked) this.detail.hidden = true;
    this.rows.style.height = `${this.all.length * ROW}px`; if (end) this.list.scrollTop = this.list.scrollHeight; this.drawn = ''; this.paint();
  }
  /** The rows that can be seen are used again and again. New ones all the time couldn't be clicked while messages come in. */
  private readonly pool: HTMLElement[] = []; private readonly empty = h('p', { class: 'empty' });
  private paint() {
    const first = Math.max(0, Math.floor(this.list.scrollTop / ROW) - 2), n = Math.max(0, Math.min(this.all.length - first, Math.ceil(this.list.clientHeight / ROW) + 5)), key = `${first} ${n} ${this.all.length}`; if (key === this.drawn) return; this.drawn = key; const { pool } = this;
    while (pool.length > n) pool.pop()!.remove(); while (pool.length < n) { const r = h('div', { role: 'option' }, h('i', {}), h('span', { class: 'what' }), h('b', { title: 'How often' }), h('button', { type: 'button', class: 'place', tabindex: -1 })); pool.push(r); this.rows.append(r); }
    pool.forEach((r, k) => { const i = first + k, e = this.all[i], [look, what, count, place] = r.children as unknown as HTMLElement[]; if (r.dataset.level !== e.level) { r.dataset.level = e.level; r.className = `row ${e.level}`; look.replaceWith(icon(KINDS.find(k => k[0] === e.level)![1])); } set(r, 'id', `message${i}`); set(r, 'aria-selected', String(e === this.picked)); r.style.transform = `translateY(${i * ROW}px)`; say(what, e.text.split('\n')[0]); say(count, String(e.count)); count.hidden = e.count < 2; say(place, e.file ? `${e.file.slice(e.file.lastIndexOf('/') + 1)}:${e.line}` : ''); place.hidden = !e.file; });
    if (this.all.length) this.empty.remove(); else { say(this.empty, this.search.value || this.settings.hide.length && (this.d.ed.log.length || this.d.ed.problems.length) ? 'Nothing here with these settings.' : 'Nothing to report. Debug.Log("Hello") in a script writes here.'); this.rows.append(this.empty); }
  }
  private whole(e: Entry) { return `${e.text}${e.file ? `\n${e.file}:${e.line}` : ''}${e.stack ? `\n${e.stack}` : ''}`; }
  private pick(i: number) {
    const e = this.picked = this.all[i] ?? null; this.drawn = ''; if (e) { const y = i * ROW, { scrollTop: s } = this.list; this.detail.hidden = false; const t = this.list.clientHeight; if (y < s) this.list.scrollTop = y; else if (y + ROW > s + t) this.list.scrollTop = y + ROW - t; } else this.detail.hidden = true; this.paint(); if (!e) return; set(this.list, 'aria-activedescendant', `message${i}`);
    // Every "file:line" in it can be clicked.
    clear(this.detail); const text = this.whole(e), scripts = this.d.ed.project.scripts().sort((a, b) => b.path.length - a.path.length); let at = 0; for (const m of text.matchAll(/([^\n]*?\.cs):(\d+)/g)) { const r = scripts.find(r => m[1].endsWith(r.path)); if (!r) continue; const from = m.index + m[1].length - r.path.length, end = m.index + m[0].length; this.detail.append(text.slice(at, from), h('button', { type: 'button', class: 'link', onclick: () => this.d.openFile(r.id, Number(m[2])) }, text.slice(from, end))); at = end; } this.detail.append(text.slice(at)); if (e.object && !e.object._dead) { const o = e.object; this.detail.append('\n', h('button', { type: 'button', class: 'link', onclick: () => this.d.show(o) }, `Show “${o.name}”`)); }
  }
  /** Goes to the place in the code. */
  private go(e: Entry) { const r = this.d.ed.project.at(e.file); if (r) this.d.openFile(r.id, e.line, e.column); else if (e.object && !e.object._dead) this.d.show(e.object); }
}
