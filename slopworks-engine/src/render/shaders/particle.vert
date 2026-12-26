// Small flat pictures that always face the camera, or lie along the way they fly.
layout(location = 0) in vec4 iAt;     // from the camera; w: size
layout(location = 1) in vec4 iColor;
layout(location = 2) in vec4 iWay;    // where it flies, and how much longer that makes it. Without: x is how far it is turned
layout(location = 3) in vec4 iPart;   // which part of the picture
uniform vec4 uLight;                  // light of the block world here: from the sky, from lamps
out vec2 vUv; out vec4 vColor; out vec3 vAt;

/** Light on something that has no sides. */
vec3 around(vec3 at, float sky, float lamp) {
  vec3 c = mix(uAmbientDown.rgb, uAmbientUp.rgb, 0.6) * skyCurve(sky) + uLampLight.rgb * blockCurve(lamp) + vec3(uLampLight.w);
  if (sky > 0.0) c += uSunColor.rgb * 0.45 * sunlight(at, vec3(0.0)) * smoothstep(0.0, 0.6, sky);
  int count = int(uAmbientUp.w);
  for (int i = 0; i < count; i++) {
    vec4 way = uLampWay[i]; if (way.w > 1.5) { c += uLampColor[i].rgb * 0.45; continue; }
    vec3 to = uLampAt[i].xyz - at; float d = length(to), x = d * uLampAt[i].w, edge = 1.0 - x * x * x * x; if (edge <= 0.0) continue;
    float s = edge * edge / (1.0 + 16.0 * x * x); if (way.w > -1.5) s *= smoothstep(way.w, way.w + uLampColor[i].w, dot(-to / max(d, 1e-4), way.xyz)); c += uLampColor[i].rgb * s * 0.5;
  }
  return c;
}
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1), c = q - 0.5; vec3 at;
  if (iWay.w > 0.0) { vec3 side = cross(iWay.xyz, normalize(iAt.xyz)); side /= max(length(side), 1e-4); at = iAt.xyz + side * c.x * iAt.w + iWay.xyz * c.y * (iAt.w + iWay.w); }
  else { float s = sin(iWay.x), k = cos(iWay.x); at = iAt.xyz + (uRight.xyz * (c.x * k - c.y * s) + uUp.xyz * (c.x * s + c.y * k)) * iAt.w; }
  vAt = at; vUv = iPart.xy + q * iPart.zw; vColor = iColor;
  #ifndef UNLIT
  vColor.rgb *= around(iAt.xyz, uLight.x, uLight.y);
  #endif
  gl_Position = uViewProj * vec4(at, 1.0);
}
