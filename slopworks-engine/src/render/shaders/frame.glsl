// What every shader knows: the camera, the lights, the sky. Filled in once per view by painter.ts.
layout(std140) uniform Frame {
  mat4 uViewProj;       // from positions relative to the camera to the screen
  vec4 uEye;            // the camera in the world; w: seconds
  vec4 uRight;          // the camera's directions; w: half the width it sees, 1 m away
  vec4 uUp;             // w: half the height
  vec4 uForward;        // w: 1 without perspective
  vec4 uSunDir;         // towards the light that throws shadows; w: how dark they are
  vec4 uSunColor;       // w: 1 / size of the shadow map
  vec4 uSkyTop;         // w: how fast the sky changes from the horizon's colour to this one
  vec4 uSkyHorizon;     // w: 0 night, 1 day
  vec4 uSkyGround;      // w: clouds
  vec4 uSkySun;         // towards the sun in the sky; w: its size
  vec4 uSkyGlow;        // around the sun; w: stars
  vec4 uSkyMoon;        // colour of clouds; w: 1 for a blocky sky
  vec4 uAmbientUp;      // light from all around, for things that face up; w: number of lamps
  vec4 uAmbientDown;    // the same for down; w: how bright mirror images of the sky are
  vec4 uLampLight;      // colour of the block world's lamps; w: light that is there even in a cave
  vec4 uFog;            // kind, density, start, end
  vec4 uFogColor;       // w: 1 if it takes the colour of the sky
  vec4 uTexel;          // size of a shadow pixel in metres, for each of the three maps
  vec4 uSkySide;        // the axis that sun, moon and stars turn around
  mat4 uShadow[3];
  vec4 uLampAt[16];     // w: 1 / range
  vec4 uLampColor[16];  // w: for spots, how soft the edge is
  vec4 uLampWay[16];    // w: for spots, where the edge is; -2 for point lights; 2 for lights that are infinitely far away
};
