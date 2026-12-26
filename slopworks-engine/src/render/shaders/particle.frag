in vec2 vUv; in vec4 vColor; in vec3 vAt;
uniform sampler2D uPicture; uniform float uCutoff; uniform vec4 uShine;
layout(location = 0) out vec4 oColor;
void main() {
  vec4 c = texture(uPicture, vUv); vec3 glow = c.rgb * uShine.rgb; c *= vColor;
  #ifdef CUTOUT
  if (c.a < uCutoff) discard;
  c.a = 1.0;
  #endif
  c.rgb += glow;
  #ifdef CLEAR
  float cover = CLEAR > 1 ? 0.0 : c.a; if (c.a < 0.002) discard;
  oColor = vec4(fogged(c.rgb * c.a, vAt, cover), cover);
  #else
  oColor = vec4(fogged(c.rgb, vAt, 1.0), 1.0);
  #endif
}
