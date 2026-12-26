// What a person does in the editor, with the mouse and the keyboard only. For tests/browser/editor*.test.mjs.
import { open } from './harness.mjs';

/** Opens the editor. Give it the context of another page to come back to the same browser later. */
export async function editor({ width = 1280, height = 720, context, path = '/SlopworksEditor.html' } = {}) {
  const o = await open(path, { width, height, context }), { page } = o, inside = name => page.getByRole('region', { name, exact: true });
  const me = {
    ...o, inside, hierarchy: page.getByRole('tree', { name: 'Hierarchy' }), inspector: inside('Inspector'), files: inside('Project'), console: inside('Console'), toasts: page.getByRole('log', { name: 'Messages' }),
    /** Something in the scene, by its name. */
    object: name => me.hierarchy.getByRole('treeitem', { name, exact: true }),
    names: async () => (await me.hierarchy.getByRole('treeitem').allInnerTexts()).map(t => t.trim()),
    file: name => me.files.getByRole('option', { name, exact: true }),
    field: name => me.inspector.getByLabel(name, { exact: true }),
    value: name => me.field(name).inputValue(),
    tab: name => page.getByRole('tab', { name, exact: true }),
    button: name => page.getByRole('button', { name, exact: true }),
    /** Goes through the menus at the top. */
    async menu(...names) { await page.getByRole('menubar').getByRole('menuitem', { name: names[0], exact: true }).click(); await me.choose(...names.slice(1)); },
    /** Chooses from a menu that is open. */
    async choose(...names) { for (const n of names) await page.getByRole('menu').last().getByRole('menuitem', { name: n, exact: true }).click(); },
    async rightClick(what, ...names) { await what.click({ button: 'right' }); await me.choose(...names); },
    async type(name, text) { const f = me.field(name); await f.click(); await f.fill(text); await f.press('Enter'); },
    /** Takes hold of one place and lets go at another. Places are [x, y] or something on the page. */
    async drag(from, to, { steps = 8, drop = true } = {}) { const at = async p => { if (Array.isArray(p)) return p; const b = await p.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, a = await at(from); await page.mouse.move(...a); await page.mouse.down(); const b = await at(to); for (let i = 1; i <= steps; i++) await page.mouse.move(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps); if (drop) await page.mouse.up(); },
    async newProject(template, name) { await inside('New project').getByRole('button', { name: new RegExp('^' + template) }).click(); const d = page.getByRole('dialog'); if (name) await d.getByLabel('Name').fill(name); await d.getByRole('button', { name: 'Create' }).click(); await me.ready(); },
    /** The editor is there, with a scene. */
    async ready() { await page.getByRole('tree', { name: 'Hierarchy' }).getByRole('treeitem').first().waitFor(); },
    /** Until everything is saved. */
    saved: () => page.getByRole('status', { name: 'Saving' }).getByText('Saved', { exact: true }).waitFor(),
    /** Something in the page's own words, for what can only be seen in a picture. */
    ask: (f, a) => page.evaluate(f, a),
  };
  return me;
}
/** Tries again until it is right. */
export async function until(what, f, ms = 8000) { const end = Date.now() + ms; let last; for (; ;) { try { if (await f()) return; last = 'it isn’t'; } catch (e) { last = e.message; } if (Date.now() > end) throw new Error(`${what}: ${last}`); await new Promise(r => setTimeout(r, 40)); } }
