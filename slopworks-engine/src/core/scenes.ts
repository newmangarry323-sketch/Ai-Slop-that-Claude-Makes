// What scripts use to change scenes, and to ask about the program itself.
import { fail, NotSupportedException } from '../csharp/lib/exceptions';
import { state } from './object';
import { plainName } from './project';
import type { Scene } from './scene';
import { YieldInstruction } from './coroutine';

/** Something that is ready a little later. A coroutine can wait for it. */
export class AsyncOperation extends YieldInstruction { isDone = false; get progress() { return this.isDone ? 1 : 0; } allowSceneActivation = true; get keepWaiting() { return !this.isDone; } }

export class SceneManager {
  /** `SceneManager.sceneLoaded += (scene, mode) => …` */
  static sceneLoaded: ((scene: Scene, mode: number) => void) | null = null;
  static GetActiveScene() { return state.engine.scene; }
  static get sceneCount() { return 1; }
  static get sceneCountInBuildSettings() { return state.engine.project.scenes().length; }
  /** By name, path, or number in the build settings. The change happens at the start of the next frame. */
  static LoadScene(which: string | number, mode = 0) { SceneManager.LoadSceneAsync(which, mode); }
  static LoadSceneAsync(which: string | number, mode = 0): AsyncOperation | null {
    if (mode) fail(NotSupportedException, 'There is one scene at a time: LoadSceneMode.Additive isn\'t supported. Put what you want to add into a prefab and use Instantiate.');
    const e = state.engine, all = e.project.scenes(), r = typeof which === 'number' ? all[which] : all.find(s => plainName(s.path) === which || s.path === which || s.path === which + '.scene');
    if (!r) { e.log('error', typeof which === 'number' ? `There is no scene number ${which}. The project has ${all.length}, counted from 0.` : `There is no scene called '${which}' in this project.`); return null; }
    return e.change(r.id);
  }
}

export class Application {
  static get isPlaying() { return state.engine.playing; }
  static get isEditor() { return state.engine.editing; }
  static get isFocused() { return typeof document === 'undefined' || document.hasFocus(); }
  static get productName() { return state.engine.project.settings.title; }
  static get companyName() { return state.engine.project.settings.author; }
  static get version() { return state.engine.project.settings.version; }
  static get isMobilePlatform() { return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches; }
  /** 0 or less: as fast as the screen. */
  static targetFrameRate = -1;
  static runInBackground = false;
  static Quit() { state.engine.emit('quit'); }
  static OpenURL(url: string) { if (/^https?:/i.test(url) && typeof window !== 'undefined') window.open(url, '_blank', 'noopener'); }
}
