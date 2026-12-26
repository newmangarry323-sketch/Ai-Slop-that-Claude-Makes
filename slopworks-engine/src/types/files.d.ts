// Files that esbuild turns into strings when bundling.
declare module '*.cs' { const text: string; export default text; }
declare module '*.css' { const text: string; export default text; }
declare module '*.glsl' { const text: string; export default text; }
declare module '*.vert' { const text: string; export default text; }
declare module '*.frag' { const text: string; export default text; }
declare module '*.wasm' { const bytes: Uint8Array<ArrayBuffer>; export default bytes; }
// What the editor carries with it, packed by tools/build.mjs.
declare module 'packed:player' { const packed: string; export default packed; }
declare module 'packed:projects' { const all: { id: string; kind: 'template' | 'sample'; name: string; about: string; picture: string; data: string }[]; export default all; }
