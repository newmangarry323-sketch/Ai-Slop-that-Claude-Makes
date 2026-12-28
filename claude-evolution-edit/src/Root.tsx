import { Composition } from "remotion";
import { EditVideo } from "./Edit";
import { DURATION_FRAMES, FPS } from "./timeline";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="ClaudeEvolution"
    component={EditVideo}
    durationInFrames={DURATION_FRAMES}
    fps={FPS}
    width={1080}
    height={1920}
  />
);
