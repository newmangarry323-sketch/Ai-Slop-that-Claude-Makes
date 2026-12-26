// What is on screen in front of the 3D picture.
import { component, Engine, F, publish } from '../core/index';
import { Button, Graphic, Image, Text, UnityEvent } from './elements';
import { Event, GUI, GUIUtility } from './gui';
import { Font, GUIContent, GUISkin, GUIStyle, GUIStyleState, RectOffset } from './style';
import { EventSystem, UiSystem } from './ui';

Engine.parts.push(UiSystem);
export const ANCHORS = ['UpperLeft', 'UpperCenter', 'UpperRight', 'MiddleLeft', 'MiddleCenter', 'MiddleRight', 'LowerLeft', 'LowerCenter', 'LowerRight'], STYLES = ['Normal', 'Bold', 'Italic', 'BoldAndItalic'];
const PLACE = [
  F.enum('anchor', 'TextAnchor', ANCHORS, { header: 'Place', tooltip: 'The corner, edge or middle of the screen that it keeps its distance from.' }), F.vector2('position', { tooltip: 'From the anchor. x goes right, y goes up.' }),
  F.vector2('size', { tooltip: 'As if the screen had 1280 × 720 pixels; it grows with the real one. 0 fills everything.' }), F.int('order', { tooltip: 'Higher ones are in front.' }),
];
const LETTERS = [F.ref('font', 'Font'), F.int('fontSize', { min: 1 }), F.enum('fontStyle', 'FontStyle', STYLES)];
component(Text, { name: 'Text', menu: 'UI/Text', doc: 'Words on the screen.', fields: [F.string('text', { widget: 'lines' }), F.color('color'), ...LETTERS, F.enum('alignment', 'TextAnchor', ANCHORS), F.bool('wrap', { tooltip: 'Goes on in the next line when it gets too long.' }), F.bool('shadow', { tooltip: 'A dark copy behind it, so that it can be read on anything.' }), ...PLACE] });
component(Image, { name: 'Image', menu: 'UI/Image', doc: 'A picture or a coloured rectangle on the screen.', fields: [
  F.ref('texture', 'Texture2D'), F.color('color'), F.bool('preserveAspect', { tooltip: 'Keeps the shape of the picture.' }), F.float('fillAmount', { range: [0, 1], tooltip: 'How much of it is shown. For health bars.' }), F.enum('fillMethod', 'FillMethod', ['Horizontal', 'Vertical']), F.bool('raycastTarget', { tooltip: 'Clicks don’t go through it.' }), ...PLACE,
] });
const CALL = { k: 'object' as const, name: 'EventCall', id: 'EventCall', fields: [F.ref('target', 'GameObject'), F.string('method', { widget: 'method' })] };
/** What is saved of a UnityEvent. */
export const EVENT_FIELDS = [F.array('calls', CALL, () => ({ target: null, method: '' }))];
export const eventField = (name: string, more = {}) => F.object(name, 'UnityEvent', EVENT_FIELDS, () => new UnityEvent(), { widget: 'event', ...more });
component(Button, { name: 'Button', menu: 'UI/Button', doc: 'Can be clicked, and then calls methods of your scripts.', fields: [F.string('text'), F.color('textColor'), ...LETTERS, F.color('color', { header: 'Background' }), F.ref('texture', 'Texture2D'), F.bool('interactable', { tooltip: 'Whether it can be clicked.' }), ...PLACE, eventField('onClick', { header: 'When clicked' })] });
for (const [name, cls] of Object.entries({ Graphic, UnityEvent, Event, GUI, GUIUtility, GUIContent, GUIStyle, GUIStyleState, GUISkin, RectOffset, Font, EventSystem })) publish(name, cls as never);

export * from './elements'; export * from './gui'; export * from './style'; export * from './surface'; export * from './text'; export * from './ui';
