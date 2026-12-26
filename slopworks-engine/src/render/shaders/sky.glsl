// The sky's colour in a direction, without sun, stars and clouds. Fog and mirror images use it too.
vec3 skyBase(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uSkyHorizon.rgb, uSkyTop.rgb, 1.0 - pow(1.0 - up, uSkyTop.w));
  c = mix(c, uSkyGround.rgb, smoothstep(0.03, 0.6, -d.y));
  float s = max(dot(d, uSkySun.xyz), 0.0);
  return c + uSkyGlow.rgb * (pow(s, 8.0) * 0.6 + pow(s, 64.0) * 0.4) * (1.0 - smoothstep(0.0, 0.5, abs(d.y)) * 0.7);
}
