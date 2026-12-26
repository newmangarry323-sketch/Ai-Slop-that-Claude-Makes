// Blocks in the shadow map: only depth counts, and where the holes are.
in vec3 vUv;
#ifdef CUTOUT
uniform sampler2DArray uBlocks;
void main() { if (texture(uBlocks, vUv).a < 0.5) discard; }
#else
void main() { }
#endif
