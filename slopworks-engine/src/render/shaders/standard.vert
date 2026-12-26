// Objects made of triangles. Equal objects are drawn in one go: the inputs that start with i are different for each.
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aColor;
layout(location = 4) in vec4 iX;         // three rows of a matrix: where the object is, relative to the camera
layout(location = 5) in vec4 iY;
layout(location = 6) in vec4 iZ;
layout(location = 7) in vec4 iColor;
layout(location = 8) in vec4 iEmission;  // w: metallic
layout(location = 9) in vec4 iUv;        // repeat, shift
layout(location = 10) in vec4 iMore;     // smoothness, sky light, lamp light, shadows or not
out vec3 vAt; out vec3 vNormal; out vec2 vUv; out vec4 vColor; out vec4 vEmission; out vec4 vMore;
#ifdef DEPTH
uniform mat4 uMap;
#endif
void main() {
  vec4 p = vec4(aAt, 1.0);
  vAt = vec3(dot(iX, p), dot(iY, p), dot(iZ, p));
  vec3 a = vec3(iX.x, iY.x, iZ.x), b = vec3(iX.y, iY.y, iZ.y), c = vec3(iX.z, iY.z, iZ.z); // the object's own directions
  vec3 n = cross(b, c) * aNormal.x + cross(c, a) * aNormal.y + cross(a, b) * aNormal.z;     // right for stretched objects as well
  vNormal = dot(a, cross(b, c)) < 0.0 ? -n : n;
  vUv = aUv * iUv.xy + iUv.zw; vColor = aColor * iColor; vEmission = iEmission; vMore = iMore;
  #ifdef DEPTH
  gl_Position = uMap * vec4(vAt, 1.0);
  #else
  gl_Position = uViewProj * vec4(vAt, 1.0);
  #endif
}
