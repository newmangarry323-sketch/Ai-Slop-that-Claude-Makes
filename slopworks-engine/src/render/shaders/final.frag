// From light to what a screen can show.
in vec2 vUv; uniform sampler2D uPicture; uniform sampler2D uGlow; uniform vec4 uHow; // exposure, glow, darker corners, moment
layout(location = 0) out vec4 oColor;
/** Leaves colours as they are up to 0.8. Brighter ones are pressed together, and what is brighter than a screen can show turns towards white. */
vec3 tame(vec3 c) { float peak = max(max(c.r, c.g), c.b); if (peak <= 0.8) return c; float now = 0.8 + 0.2 * (1.0 - exp((0.8 - peak) / 0.2)); return mix(vec3(now), c * now / peak, 1.0 / (0.15 * max(peak - 1.0, 0.0) + 1.0)); }
void main() {
  vec3 c = texture(uPicture, vUv).rgb * uHow.x; if (uHow.y > 0.0) c += texture(uGlow, vUv).rgb * uHow.y * uHow.x;
  vec2 e = vUv - 0.5; c *= 1.0 - dot(e, e) * uHow.z; c = tame(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uHow.w)) - 0.5; // hides steps in smooth colours
  oColor = vec4(c + n / 255.0, 1.0);
}
