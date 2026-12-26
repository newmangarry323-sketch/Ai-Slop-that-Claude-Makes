// Keyboard and mouse.
import { Engine, publish } from '../core/index';
import { Cursor, Input, InputSystem } from './input';

Engine.parts.push(InputSystem);
publish('Input', Input as never); publish('Cursor', Cursor as never);

export * from './input'; export * from './keys'; export * from './listen';
