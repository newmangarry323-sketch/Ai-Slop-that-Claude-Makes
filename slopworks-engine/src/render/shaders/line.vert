layout(location = 0) in vec3 aAt; layout(location = 1) in vec4 aColor; out vec4 vColor;
void main() { vColor = aColor; gl_Position = uViewProj * vec4(aAt, 1.0); }
