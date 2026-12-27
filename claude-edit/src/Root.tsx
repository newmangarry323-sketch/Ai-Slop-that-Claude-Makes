import { Composition } from "remotion";
import { ClaudeEdit } from "./ClaudeEdit";
import { FPS, TOTAL_FRAMES } from "./song";

export const RemotionRoot: React.FC = () => (
  <Composition
    id="ClaudeEdit"
    component={ClaudeEdit}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={TOTAL_FRAMES}
    // `detail` is the resolution (1 = full), `samples` is the number of
    // sub-frames per frame. 0 means each shot decides for itself.
    defaultProps={{ detail: 1, samples: 0 }}
  />
);
