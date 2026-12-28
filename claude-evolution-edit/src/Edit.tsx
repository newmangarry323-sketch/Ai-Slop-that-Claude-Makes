import { Audio } from "@remotion/media";
import { useLayoutEffect, useRef } from "react";
import {
  AbsoluteFill,
  Sequence,
  getStaticFiles,
  staticFile,
  useCurrentFrame,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { Edit } from "./engine/renderer";
import { SCENES } from "./scenes";
import { FPS, secondsPerBeat } from "./timeline";

/** One canvas, redrawn from scratch for every frame. */
const Picture: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();
  const canvas = useRef<HTMLCanvasElement>(null);
  const edit = useRef<Edit | null>(null);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    edit.current ??= new Edit(canvas.current);
    edit.current.renderFrame(frame, !isRendering);
  }, [frame, isRendering]);
  return <canvas ref={canvas} width={width} height={height} style={{ width: "100%", height: "100%" }} />;
};

export const EditVideo: React.FC = () => {
  // The song is not in the repo (it is S3RL's, not ours). See the README for how to add it.
  const hasSong = getStaticFiles().some((f) => f.name === "clip.wav");
  return (
    <AbsoluteFill style={{ backgroundColor: "#FAF9F5" }}>
      <Picture />
      {hasSong ? <Audio src={staticFile("clip.wav")} /> : null}
      {/* Empty, named markers: they label the timeline in Remotion Studio so you can find each launch. */}
      {SCENES.map((s) => (
        <Sequence
          key={s.id}
          name={s.id}
          layout="none"
          from={Math.round(s.at * secondsPerBeat * FPS)}
          durationInFrames={Math.round(s.len * secondsPerBeat * FPS)}
        >
          {null}
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
