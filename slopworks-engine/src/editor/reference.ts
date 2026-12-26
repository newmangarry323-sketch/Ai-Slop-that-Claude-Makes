// The tab with the scripting reference: all classes on the left, one of them on the right.
import { compiler } from '../csharp/host';
import { paint } from './code-text';
import { clear, h, set } from './dom';
import { icon } from './icons';
import { find, type Found, type Page, pages } from './reference-pages';

let all: Page[] | null = null;
const code = (s: string) => { const e = h('code', {}); e.innerHTML = paint(s); return e; };
export class Reference {
  readonly el: HTMLElement; private readonly search = h('input', { type: 'search', placeholder: 'Search classes and functions', 'aria-label': 'Search the reference', spellcheck: 'false', oninput: () => this.list() }); private readonly names = h('div', { class: 'names scroll', role: 'listbox', tabindex: 0, 'aria-label': 'Classes' }); private readonly text = h('article', { class: 'scroll', tabindex: 0 });
  private readonly all: Page[] = all ??= pages(compiler().api); private found: Found[] = []; private now: Page | null = null;
  constructor() {
    this.el = h('div', { class: 'reference' }, h('nav', {}, h('label', { class: 'search' }, icon('search'), this.search), this.names), this.text); this.search.addEventListener('keydown', e => { if (e.key === 'Enter' && this.found[0]) this.show(this.found[0]); if (e.key === 'ArrowDown') { this.names.focus(); this.step(1); } else if (e.key !== 'Enter') return; e.preventDefault(); });
    this.names.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); this.step(d); } }); this.list(); this.show({ page: this.all[0], item: null });
  }
  /** Looks something up. Says whether there is anything. */
  look(word: string): boolean { this.search.value = word; this.list(); if (!this.found.length) return false; this.show(this.found[0]); return true; }
  focus() { this.search.focus(); this.search.select(); }
  private step(by: number) { const i = this.found.findIndex(f => f.page === this.now && (!this.search.value || f.item === this.at)), f = this.found[Math.max(0, Math.min(this.found.length - 1, i + by))]; if (f) this.show(f); }
  private at: Found['item'] = null;
  private list() {
    const w = this.search.value.trim(); this.found = w ? find(this.all, w).slice(0, 200) : this.all.map(page => ({ page, item: null })); clear(this.names); let part = '';
    for (const f of this.found) { const own = f.page.using.startsWith('System') || !f.page.using ? 'C#' : 'Engine'; if (!w && own !== part) { part = own; this.names.append(h('div', { class: 'group' }, own === 'C#' ? 'Belongs to C#' : 'Belongs to the engine')); } this.names.append(h('div', { role: 'option', onclick: () => this.show(f) }, f.item ? h('span', {}, h('span', { class: 'more' }, f.page.name === this.all[0].name ? '' : `${f.page.name.replace(/<.*/, '')}.`), f.item.name) : f.page.name)); } if (!this.found.length) this.names.append(h('p', { class: 'empty' }, `Nothing is called “${w}”.`)); this.mark();
  }
  private mark() { let i = 0; for (const e of this.names.querySelectorAll('[role=option]')) { const f = this.found[i++], on = f.page === this.now && (!f.item || f.item === this.at); set(e, 'aria-selected', String(on)); if (on) e.scrollIntoView({ block: 'nearest' }); } }
  private show({ page: p, item }: Found) {
    if (p !== this.now) { this.now = p; clear(this.text); this.text.append(h('header', {}, h('h2', {}, p.name), p.kind !== 'functions' && h('p', { class: 'more' }, `${p.kind[0].toUpperCase()}${p.kind.slice(1)}${p.using ? `, needs “using ${p.using};”` : ''}${p.is ? `. It is also a ${p.is}` : ''}`), p.doc && h('p', {}, p.doc))); for (const g of p.groups) this.text.append(h('h3', {}, g.title), h('dl', {}, g.items.map(i => [h('dt', { 'data-name': i.name }, code(i.code)), i.doc && h('dd', {}, i.doc)]))); this.text.scrollTop = 0; }
    this.at = item; for (const e of this.text.querySelectorAll('dt')) e.classList.toggle('target', !!item && e.dataset.name === item.name); if (item) this.text.querySelector('dt.target')?.scrollIntoView({ block: 'center' }); this.mark();
  }
}
