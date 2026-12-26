// The world model: objects, components, scenes, projects, and the engine that runs them.
import './copy';
import { Behaviour, Component, MissingScript, MonoBehaviour } from './component';
import { Coroutine, CustomYieldInstruction, WaitForEndOfFrame, WaitForFixedUpdate, WaitForSeconds, WaitForSecondsRealtime, WaitUntil, WaitWhile, YieldInstruction } from './coroutine';
import { Resources, ScriptableObject, TextAsset } from './assets';
import { GameObject } from './gameobject';
import { Gizmos } from './gizmos';
import { LayerMask } from './layers';
import { Debug } from './log';
import { EngineObject, MissingReferenceException } from './object';
import { PlayerPrefs } from './prefs';
import { component, publish } from './registry';
import { Scene } from './scene';
import { RenderSettings } from './settings';
import { Application, AsyncOperation, SceneManager } from './scenes';
import { Time } from './time';
import { Transform } from './transform';

component(Transform, { name: 'Transform', fields: [], single: true });
for (const [name, cls] of Object.entries({
  Object: EngineObject, GameObject, Component, Behaviour, MonoBehaviour, MissingScript, ScriptableObject, TextAsset, Scene, RenderSettings, LayerMask, Gizmos, MissingReferenceException, Time, Debug, PlayerPrefs, Resources, SceneManager, Application, AsyncOperation,
  YieldInstruction, CustomYieldInstruction, Coroutine, WaitForSeconds, WaitForSecondsRealtime, WaitForFixedUpdate, WaitForEndOfFrame, WaitUntil, WaitWhile,
})) publish(name, cls);

export * from './object';
export * from './component';
export * from './transform';
export * from './gameobject';
export * from './registry';
export * from './values';
export * from './scene';
export * from './settings';
export * from './time';
export * from './coroutine';
export * from './life';
export * from './project';
export * from './files';
export * from './prefabs';
export * from './copy';
export * from './assets';
export * from './log';
export * from './layers';
export * from './gizmos';
export * from './prefs';
export * from './scenes';
export * from './engine';
