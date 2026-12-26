in vec3 vAt; in vec3 vUv; in vec3 vLight; flat in vec3 vNormal; flat in vec2 vMore;
uniform sampler2DArray uBlocks;
uniform vec4 uEdge;                 // where blocks start to fade into the sky and where they are gone, then how wide the pictures are
layout(location = 0) out vec4 oColor;

/** Hard pixels with clean edges, no matter how near they are. */
vec4 picture(vec2 uv, vec2 dx, vec2 dy) {
  vec2 w = clamp((abs(dx) + abs(dy)) * uEdge.z, 1e-5, 1.0), t = uv * uEdge.z - 0.5 * w;
  return textureGrad(uBlocks, vec3((floor(t) + 0.5 + clamp((fract(t) - 1.0 + w) / w, 0.0, 1.0)) / uEdge.z, vUv.z), dx, dy);
}
#ifdef CLEAR
/** Small waves: which way the surface of the water faces. */
vec3 waves(vec2 p, float t) {
  vec2 g = vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 1.7 + t * 1.6) * 0.035 + vec2(-0.5, 0.87) * cos(dot(p, vec2(-0.5, 0.87)) * 2.9 + t * 2.1) * 0.03
    + vec2(0.2, -0.98) * cos(dot(p, vec2(0.2, -0.98)) * 5.3 + t * 3.0) * 0.025 + vec2(-0.95, -0.3) * cos(dot(p, vec2(-0.95, -0.3)) * 8.1 + t * 3.7) * 0.02;
  return normalize(vec3(g.x, 1.0, g.y));
}
#endif
void main() {
  vec2 uv = vUv.xy, dx = dFdx(uv), dy = dFdy(uv); vec3 n = vNormal, shine; vec4 c; float smoothness = 0.0;
  #ifdef CLEAR
  if (vMore.y > 0.5) { // water: two pictures that drift apart, and waves
    vec3 p = vAt + uEye.xyz; float t = uEye.w; if (n.y != 0.0) { uv = p.xz; n = waves(p.xz, t) * n.y; }
    c = (picture(fract(uv + vec2(0.05, 0.03) * t), dx, dy) + picture(fract(uv.yx + vec2(0.37, -0.04 * t)), dx, dy)) * 0.5; smoothness = 0.92;
  } else c = picture(uv, dx, dy);
  if (c.a < 0.004) discard;
  #else
  c = picture(uv, dx, dy);
  #endif
  #ifdef CUTOUT
  if (c.a < 0.5) discard;
  #endif
  if (!gl_FrontFacing) n = -n;
  vec3 base = c.rgb * vLight.x * (1.0 - 0.8 * vMore.x); float side = 1.0 - 0.15 * abs(n.x); // so that one can tell the sides apart in the shade
  vec3 color = lit(Surface(base, c.a, n, c.rgb * vMore.x * 1.3, 0.0, smoothness, vLight.y, vLight.z * side), vAt, shine), far = normalize(vAt);
  float edge = smoothstep(uEdge.x, uEdge.y, length(vAt.xz)); vec3 sky = edge > 0.0 ? skyBase(normalize(vec3(far.x, max(far.y, 0.0), far.z))) : vec3(0.0);
  #ifdef CLEAR
  float cover = mix(c.a, 1.0, smoothness * pow(1.0 - abs(dot(far, n)), 4.0));
  oColor = vec4(mix(fogged(color * c.a + shine, vAt, cover), sky * cover, edge), cover);
  #else
  oColor = vec4(mix(fogged(color + shine, vAt, 1.0), sky, edge), 1.0);
  #endif
}
