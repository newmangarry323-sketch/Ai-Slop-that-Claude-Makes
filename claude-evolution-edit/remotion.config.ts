import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setOverwriteOutput(true);
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(96);
// HD players expect BT.709; without this the colours come out slightly wrong.
Config.setColorSpace("bt709");
// The picture is drawn with WebGL2. "angle" uses your graphics card; on a machine without one,
// add --gl=swangle to the command (slower, same result).
Config.setChromiumOpenGlRenderer("angle");
