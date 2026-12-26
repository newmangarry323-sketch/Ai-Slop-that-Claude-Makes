in vec3 vAt; uniform float uSize; uniform vec2 uShift; uniform vec2 uMiddle; layout(location = 0) out vec4 oColor;
float lines(vec2 p, float width) { vec2 w = fwidth(p), g = abs(fract(p - 0.5) - 0.5) / max(w, 1e-5); return (1.0 - min(min(g.x, g.y) / width, 1.0)) * (1.0 - smoothstep(0.2, 0.6, max(w.x, w.y))); }
void main() {
  vec2 p = vAt.xz + uShift; float far = 1.0 - smoothstep(0.3, 1.0, length(vAt.xz) / uSize), a = max(lines(p, 1.0) * 0.18, lines(p / 10.0, 1.2) * 0.4) * far; vec3 c = vec3(0.55);
  vec2 w = fwidth(vAt.xz), q = abs(vAt.xz - uMiddle) / max(w, 1e-5); if (q.y < 1.3) { c = vec3(0.9, 0.2, 0.2); a = 0.8 * far; } if (q.x < 1.3) { c = vec3(0.2, 0.4, 1.0); a = 0.8 * far; }
  oColor = vec4(c * a, a);
}
