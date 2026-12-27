import { Audio } from "@remotion/media";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AbsoluteFill,
  getStaticFiles,
  Sequence,
  staticFile,
  useCurrentFrame,
  useDelayRender,
  useRemotionEnvironment,
  useVideoConfig,
} from "remotion";
import { Engine } from "./engine/engine";
import { FPS, ticksToSeconds } from "./song";
import { PICTURES, SHOTS } from "./timeline";

export type EditProps = { detail: number; samples: number };

/** Draws the current frame. All the pictures are made in src/shots. */
const Picture: React.FC<EditProps> = ({ detail, samples }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [handle] = useState(() =>
    delayRender("Loading fonts and pictures", { timeoutInMilliseconds: 180_000 }),
  );

  useEffect(() => {
    const e = new Engine(canvas.current!, Math.round(width * detail), Math.round(height * detail), SHOTS);
    let gone = false;
    e.load(staticFile, PICTURES).then(() => !gone && setEngine(e), cancelRender);
    return () => {
      gone = true;
      e.dispose();
    };
  }, [cancelRender, detail, height, width]);

  // Fewer sub-frames in the preview, so it can keep up with the music.
  const quality = samples || (isRendering ? undefined : 2);
  useLayoutEffect(() => {
    if (!engine) return;
    engine.render(frame, { samples: quality });
    continueRender(handle);
  }, [continueRender, engine, frame, handle, quality]);

  return <canvas ref={canvas} style={{ width: "100%", height: "100%" }} />;
};

const AUDIO = "edit-audio.wav";

export const ClaudeEdit: React.FC<EditProps> = (props) => {
  const hasSong = getStaticFiles().some((file) => file.name === AUDIO);
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <Picture {...props} />
      {/* Without the song the edit still plays, just silently. See README.md. */}
      {hasSong ? <Audio src={staticFile(AUDIO)} /> : null}
      {/* These draw nothing: they label the shots on the Studio timeline. */}
      {SHOTS.map((shot) => {
        const from = Math.round(ticksToSeconds(shot.from) * FPS);
        const to = Math.round(ticksToSeconds(shot.to) * FPS);
        return (
          <Sequence key={shot.name} name={shot.name} from={from} durationInFrames={to - from} layout="none">
            {null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
