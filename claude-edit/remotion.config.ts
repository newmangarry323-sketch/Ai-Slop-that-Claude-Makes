/** All options: https://remotion.dev/docs/config */
import { Config } from "@remotion/cli/config";

Config.setEntryPoint("src/index.ts");
Config.setRspack(true);
Config.setOverwriteOutput(true);
// The pictures are drawn with WebGL, so the browser needs a graphics driver.
Config.setChromiumOpenGlRenderer("angle");
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(95);
// Without this, many players show the orange too yellow.
Config.setColorSpace("bt709");
