// Faces of blocks. All that belongs to a corner is packed into two numbers: see core/src/voxel/faces.rs.
layout(location = 0) in uvec2 aPacked;
uniform vec3 uAt;                   // the first corner of the column, seen from the camera
out vec3 vAt; out vec3 vUv; out vec3 vLight; flat out vec3 vNormal; flat out vec2 vMore;
#ifdef DEPTH
uniform mat4 uMap;
#endif
const vec3 WAYS[8] = vec3[8](vec3(1, 0, 0), vec3(-1, 0, 0), vec3(0, 1, 0), vec3(0, -1, 0), vec3(0, 0, 1), vec3(0, 0, -1), vec3(0, 1, 0), vec3(0, 1, 0));
void main() {
  uint a = aPacked.x, b = aPacked.y; int corner = (gl_VertexID + int(b >> 26 & 3u)) & 3; // which corner of the picture is here
  vAt = uAt + vec3(a & 511u, a >> 18 & 4095u, a >> 9 & 511u) / 16.0;
  vec2 uv = vec2(corner > 1, corner == 1 || corner == 2); if ((b >> 25 & 1u) == 1u) uv = (vec2(7, 8) + uv * 2.0) / 16.0; // the top of a torch
  vUv = vec3(uv, b >> 17 & 255u);
  vLight = vec3(float(b >> 3 & 3u) * 0.2 + 0.4, vec2(b >> 5 & 63u, b >> 11 & 63u) / 60.0);
  vNormal = WAYS[b & 7u]; vMore = vec2(float(b >> 28) / 15.0, a >> 30 & 1u);
  #ifdef DEPTH
  gl_Position = uMap * vec4(vAt, 1.0);
  #else
  gl_Position = uViewProj * vec4(vAt, 1.0);
  #endif
}
