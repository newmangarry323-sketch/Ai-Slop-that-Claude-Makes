// A line around what is selected. `uMask` is white where it is.
in vec2 vUv; uniform sampler2D uMask; uniform vec2 uPixel; uniform vec4 uColor; layout(location = 0) out vec4 oColor;
void main() {
  float here = texture(uMask, vUv).r, near = 0.0; if (here > 0.5) discard;
  for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; near = max(near, texture(uMask, vUv + vec2(cos(a), sin(a)) * uPixel).r); }
  if (near < 0.05) discard; oColor = uColor * near;
}
