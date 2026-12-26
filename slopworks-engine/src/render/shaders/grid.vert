// The floor grid of the Scene view: a large square under the camera.
out vec3 vAt; uniform float uSize;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0; vAt = vec3(p.x * uSize, -uEye.y, p.y * uSize); gl_Position = uViewProj * vec4(vAt, 1.0); }
