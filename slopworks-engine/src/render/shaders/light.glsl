// How light falls on a surface: the sun with shadows, lamps, and light from all around.
uniform highp sampler2DArrayShadow uShadowMap;

struct Surface { vec3 color; float alpha; vec3 normal; vec3 emission; float metallic; float smoothness; float sky; float lamp; };

/** 0 in shadow, 1 in the light. */
float sunlight(vec3 at, vec3 n) {
  if (uSunDir.w <= 0.0) return 1.0;
  int map = -1; vec3 p = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec3 q = (uShadow[i] * vec4(at + n * uTexel[i] * 1.6, 1.0)).xyz, e = abs(q - 0.5); // a little away from the surface, or it would shade itself
    if (map < 0 && max(max(e.x, e.y), e.z) < 0.495) { map = i; p = q; }
  }
  if (map < 0) return 1.0;
  float s = uSunColor.w, layer = float(map), lit = 0.0;
  #ifdef SOFT
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) lit += texture(uShadowMap, vec4(p.xy + vec2(x, y) * s, layer, p.z));
  lit /= 9.0;
  #else
  lit = texture(uShadowMap, vec4(p.xy, layer, p.z));
  #endif
  if (map == 2) { vec2 e = abs(p.xy - 0.5) * 2.0; lit = mix(lit, 1.0, smoothstep(0.85, 0.99, max(e.x, e.y))); } // no hard end far away
  return mix(1.0, lit, uSunDir.w);
}

vec3 around(vec3 n) { return mix(uAmbientDown.rgb, uAmbientUp.rgb, n.y * 0.5 + 0.5); }
/** The block world counts light from 0 to 1, in 15 steps. This turns it into brightness. */
float blockCurve(float level) { return level * level * (0.35 + 0.65 * level * level); }
float skyCurve(float level) { return level * level * (0.25 + 0.75 * level); }

/** One light. Gives back what the surface scatters and adds what it mirrors to `shine`. */
vec3 oneLight(vec3 scatter, vec3 f0, float r2, float soft, vec3 n, vec3 view, vec3 l, vec3 light, inout vec3 shine) {
  float nl = dot(n, l); if (nl <= 0.0) return vec3(0.0);
  #ifdef MATTE
  return light * nl * scatter;
  #endif
  vec3 h = normalize(l + view), c = light * nl; float nh = max(dot(n, h), 0.0), lh = max(dot(l, h), 0.0), d = nh * nh * (r2 - 1.0) + 1.00001;
  shine += c * f0 * min(r2 / (d * d * max(0.1, lh * lh) * soft), 40.0);
  return c * scatter;
}

vec3 lit(Surface s, vec3 at, out vec3 shine) {
  vec3 n = s.normal, view = uForward.w > 0.5 ? -uForward.xyz : -normalize(at);
  float rough1 = 1.0 - s.smoothness, rough = max(rough1 * rough1, 0.02), r2 = rough * rough, soft = rough * 4.0 + 2.0;
  vec3 f0 = mix(vec3(0.04), s.color, s.metallic), scatter = s.color * (1.0 - s.metallic) * 0.96;
  vec3 all = around(n) * skyCurve(s.sky) + uLampLight.rgb * blockCurve(s.lamp) + vec3(uLampLight.w), c = scatter * all;
  #ifdef MATTE
  shine = vec3(0.0);
  #else
  vec3 mirror = mix(skyBase(reflect(-view, n)) * uAmbientDown.w, all, rough1 * rough1), edge = max(vec3(s.smoothness * 0.9), f0);
  shine = mirror * mix(uLampLight.w + 0.02, 1.0, s.sky) * mix(f0, edge, pow(1.0 - max(dot(n, view), 0.0), 5.0)) / (r2 + 1.0);
  #endif
  if (dot(n, uSunDir.xyz) > 0.0 && s.sky > 0.0) c += oneLight(scatter, f0, r2, soft, n, view, uSunDir.xyz, uSunColor.rgb * sunlight(at, n) * smoothstep(0.0, 0.6, s.sky), shine);
  int count = int(uAmbientUp.w);
  for (int i = 0; i < count; i++) {
    vec4 way = uLampWay[i]; vec3 to = uLampAt[i].xyz - at, l; float strength = 1.0;
    if (way.w > 1.5) l = -way.xyz;
    else {
      float d = length(to), x = d * uLampAt[i].w, edgeOf = 1.0 - x * x * x * x; if (edgeOf <= 0.0) continue;
      l = to / max(d, 1e-4); strength = edgeOf * edgeOf / (1.0 + 16.0 * x * x);
      if (way.w > -1.5) strength *= smoothstep(way.w, way.w + uLampColor[i].w, dot(-l, way.xyz));
    }
    if (strength > 0.0) c += oneLight(scatter, f0, r2, soft, n, view, l, uLampColor[i].rgb * strength, shine);
  }
  return c + s.emission;
}

/** How much fog is in between, and its colour. */
float fogAmount(float d) {
  float k = uFog.x, f = k < 0.5 ? 0.0 : k < 1.5 ? clamp((d - uFog.z) / max(uFog.w - uFog.z, 1e-3), 0.0, 1.0) : k < 2.5 ? 1.0 - exp(-d * uFog.y) : 1.0 - exp(-d * d * uFog.y * uFog.y);
  return f;
}
vec3 fogColor(vec3 at) { if (uFogColor.w < 0.5) return uFogColor.rgb; vec3 d = normalize(at); return skyBase(normalize(vec3(d.x, max(d.y, 0.0), d.z))); }
/** `alpha`: how much of the background is covered. */
vec3 fogged(vec3 c, vec3 at, float alpha) { float f = fogAmount(length(at)); return f <= 0.0 ? c : mix(c, fogColor(at) * alpha, f); }
