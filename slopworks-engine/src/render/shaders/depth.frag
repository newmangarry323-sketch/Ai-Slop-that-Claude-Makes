// For the shadow map: only depth counts. Cutout materials keep their holes.
in vec2 vUv; in vec4 vColor;
#ifdef CUTOUT
uniform sampler2D uPicture; uniform float uCutoff;
void main() { if (texture(uPicture, vUv).a * vColor.a < uCutoff) discard; }
#else
void main() { }
#endif
