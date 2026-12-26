// Only runs if SLOPWORKS_TEST is set: tries the editor inside the Windows program, like the build machine does.
// The first start makes a project, plays it, and goes on changing it until the window is closed. The second start looks
// whether everything is still there.
if (location.pathname === '/' && window === top) addEventListener('load', async () => {
  const report = { problems: [], webgl: '', projects: [] }, tell = () => ipc.postMessage(JSON.stringify(report)), wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (what, f, seconds = 60) => { const end = Date.now() + seconds * 1000; for (;;) { const r = await f(); if (r) return r; if (Date.now() > end) throw new Error(`waited too long: ${what}`); await wait(50); } };
  addEventListener('error', e => report.problems.push(`${e.message} ${e.filename}:${e.lineno}`)); addEventListener('unhandledrejection', e => report.problems.push(String(e.reason?.stack ?? e.reason)));
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'); report.webgl = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'no WebGL 2';
    report.address = location.href; report.safe = isSecureContext;
    const app = await until('the editor starts', () => window.editor); report.projects = (await app.shelf.projects()).map(p => p.name);
    if (!report.projects.length) {
      await app.create('first-person', 'Kept'); await until('the project is open', () => app.workspace); const { ed } = app; ed.create('Cube');
      ed.play(); const clock = ed.engine.clock, from = clock.frame ?? clock.frameCount, now = () => clock.frame ?? clock.frameCount; await until('the game runs', () => now() - from > 20); report.frames = now() - from; ed.stop(); report.said = ed.log.filter(l => l.level !== 'log').map(l => l.text);
      // A finished game opens in its own window. This one only says hello.
      const hello = new Promise(ok => addEventListener('message', e => ok(e.data))), other = open('', '_blank'); if (other) other.location.href = URL.createObjectURL(new Blob(['<script>opener.postMessage("hello", "*")</script>'], { type: 'text/html' })); report.window = await Promise.race([hello, wait(15000).then(() => (other ? 'it stays silent' : 'it was blocked'))]); other?.close();
      // Saved files go to the folder for downloads. The build machine looks for this one: Kept.slopworks.json.
      await app.export(app.workspace.saver.info.id);
      // Goes on working until the last moment. The name noted here must be there at the next start.
      const cube = ed.engine.scene.objects().find?.(g => g._name === 'Cube') ?? [...ed.engine.scene.objects()].find(g => g._name === 'Cube'); let n = 0; const timer = setInterval(() => { cube._name = `Cube ${++n}`; ed.commit('Rename'); localStorage.setItem('test:last', cube._name); }, 40), quit = app.quit.bind(app); app.quit = () => { clearInterval(timer); return quit(); };
      await wait(1000);
    } else {
      app.open((await app.shelf.projects())[0].id); await until('the project is open', () => app.workspace); report.last = localStorage.getItem('test:last'); report.names = [...app.ed.engine.scene.objects()].map(g => g._name);
    }
    report.done = true;
  } catch (e) { report.problems.push(String(e?.stack ?? e)); }
  tell();
});
