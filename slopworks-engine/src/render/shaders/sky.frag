// The sky behind everything: colours, sun, moon, stars and clouds.
in vec2 vUv; layout(location = 0) out vec4 oColor;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloudiness(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.3) * 0.26 + noise(p * 4.3 + 1.7) * 0.15 + noise(p * 8.9 + 3.1) * 0.09; }
/** A round or square disc around a direction: 1 inside. */
float disc(vec3 d, vec3 middle, float size) {
  if (uSkyMoon.w < 0.5) return smoothstep(cos(size * 1.08), cos(size), dot(d, middle));
  vec3 side = uSkySide.xyz, top = cross(middle, side); float z = dot(d, middle); if (z <= 0.0) return 0.0;
  vec2 p = abs(vec2(dot(d, side), dot(d, top))) / z; return step(max(p.x, p.y), tan(size));
}
void main() {
  vec2 p = vUv * 2.0 - 1.0; vec3 d = normalize(uForward.xyz + (uForward.w > 0.5 ? vec3(0.0) : uRight.xyz * p.x * uRight.w + uUp.xyz * p.y * uUp.w)), c = skyBase(d);
  float night = 1.0 - uSkyHorizon.w, above = smoothstep(-0.02, 0.06, d.y);
  if (uSkyGlow.w * night > 0.0 && d.y > 0.0) { // stars turn with the sun
    vec3 a = uSkySun.xyz, side = uSkySide.xyz, q = vec3(dot(d, side), dot(d, cross(a, side)), dot(d, a)) * 90.0, cell = floor(q); float h = hash3(cell + 200.0);
    if (h > 0.985) { vec3 at = cell + 0.5 + (vec3(hash3(cell + 11.0), hash3(cell + 23.0), hash3(cell + 37.0)) - 0.5) * 0.6; float s = uSkyMoon.w > 0.5 ? step(length(q - at), 0.33) : smoothstep(0.45, 0.1, length(q - at)); c += vec3(0.9, 0.95, 1.0) * s * (0.25 + fract(h * 991.0) * 0.75) * uSkyGlow.w * night * above; }
  }
  if (uSkySun.w > 0.0) {
    float sun = disc(d, uSkySun.xyz, 0.035 * uSkySun.w), moon = disc(d, -uSkySun.xyz, 0.03 * uSkySun.w);
    c = mix(c, vec3(12.0, 10.5, 8.0), sun * above * smoothstep(-0.08, 0.02, uSkySun.y)); if (moon > 0.0) c = mix(c, vec3(0.75, 0.8, 0.9) * (0.75 + 0.25 * noise(d.xy * 60.0)), moon * above * smoothstep(-0.05, 0.15, night));
  }
  if (uSkyGround.w > 0.0 && d.y > 0.01) { // clouds: a layer some way up
    vec2 at = d.xz / d.y * 180.0 + uEye.xz + vec2(uEye.w * 2.5, uEye.w * 0.6); float much = 1.0 - uSkyGround.w, dense;
    if (uSkyMoon.w > 0.5) dense = step(much * 0.72 + 0.14, cloudiness(floor(at / 14.0) * 0.21)); else dense = smoothstep(much * 0.72 + 0.1, much * 0.72 + 0.38, cloudiness(at / 75.0));
    c = mix(c, uSkyMoon.rgb * (uSkyMoon.w > 0.5 ? 1.0 : 1.1 - dense * 0.25), dense * smoothstep(0.02, 0.22, d.y) * (uSkyMoon.w > 0.5 ? 0.8 : 0.9));
  }
  oColor = vec4(c, 1.0);
}
