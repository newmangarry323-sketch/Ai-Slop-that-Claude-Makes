// Glow around bright things: the picture gets smaller and smaller, then all sizes are added up again.
in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uPixel; uniform float uFloor; layout(location = 0) out vec4 oColor;
vec3 pick(vec2 o) { return texture(uFrom, vUv + o * uPixel).rgb; }
void main() {
  #ifdef GROW
  vec3 c = pick(vec2(0)) * 4.0 + (pick(vec2(1, 0)) + pick(vec2(-1, 0)) + pick(vec2(0, 1)) + pick(vec2(0, -1))) * 2.0 + pick(vec2(1, 1)) + pick(vec2(-1, 1)) + pick(vec2(1, -1)) + pick(vec2(-1, -1)); c /= 16.0;
  #else
  vec3 c = vec3(0); float all = 0.0;
  for (int i = 0; i < 5; i++) {
    vec2 o = i == 0 ? vec2(0) : vec2(i < 3 ? -1.0 : 1.0, i == 1 || i == 3 ? -1.0 : 1.0); vec3 p = pick(o); float w = i == 0 ? 2.0 : 1.0;
    #ifdef FIRST
    p = min(p, vec3(60.0)); w /= 1.0 + max(max(p.r, p.g), p.b); // keeps single bright pixels from flickering
    #endif
    c += p * w; all += w;
  }
  c /= all;
  #ifdef FIRST
  float peak = max(max(c.r, c.g), c.b), soft = clamp(peak - uFloor + 0.3, 0.0, 0.6); c *= max(peak - uFloor, soft * soft / 1.2) / max(peak, 1e-4);
  #endif
  #endif
  oColor = vec4(c, 1.0);
}
