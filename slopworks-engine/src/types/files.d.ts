// Files that esbuild turns into strings when bundling.
declare module '*.cs' { const text: string; export default text; }
declare module '*.css' { const text: string; export default text; }
declare module '*.glsl' { const text: string; export default text; }
declare module '*.vert' { const text: string; export default text; }
declare module '*.frag' { const text: string; export default text; }
declare module '*.wasm' { const bytes: Uint8Array<ArrayBuffer>; export default bytes; }
