in vec3 vAt; in vec3 vNormal; in vec2 vUv; in vec4 vColor; in vec4 vEmission; in vec4 vMore;
uniform sampler2D uPicture; uniform sampler2D uGlowPicture;
uniform float uCutoff;
#ifdef BUMPS
uniform sampler2D uBumps; uniform float uBumpStrength;
/** Bends the normal by a picture of small bumps. Which way the picture lies on the surface follows from how it changes from pixel to pixel. */
vec3 bumpy(vec3 n) {
  vec3 dp1 = dFdx(vAt), dp2 = dFdy(vAt), p2 = cross(dp2, n), p1 = cross(n, dp1); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
  vec3 t = p2 * du1.x + p1 * du2.x, b = p2 * du1.y + p1 * du2.y; float k = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12)); vec3 m = texture(uBumps, vUv).xyz * 2.0 - 1.0; m.xy *= uBumpStrength;
  return normalize(t * k * m.x + b * k * m.y + n * m.z);
}
#endif
layout(location = 0) out vec4 oColor;
void main() {
  vec4 c = texture(uPicture, vUv) * vColor;
  #ifdef CUTOUT
  if (c.a < uCutoff) discard;
  c.a = 1.0;
  #endif
  vec3 glow = vEmission.rgb * texture(uGlowPicture, vUv).rgb, shine = vec3(0.0), n = normalize(vNormal); if (!gl_FrontFacing) n = -n;
  #ifdef BUMPS
  n = bumpy(n);
  #endif
  #ifdef UNLIT
  vec3 color = c.rgb + glow;
  #else
  vec3 color = lit(Surface(c.rgb, c.a, n, glow, vEmission.w, vMore.x, vMore.y, vMore.z), vAt, shine);
  #endif
  #ifdef CLEAR
  float cover = CLEAR > 1 ? 0.0 : c.a; // additive things cover nothing
  oColor = vec4(fogged(color * c.a + shine, vAt, cover), cover);
  #else
  oColor = vec4(fogged(color + shine, vAt, 1.0), 1.0);
  #endif
}
