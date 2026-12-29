import { Edit } from "../../src/engine/renderer";
import { FPS, secondsPerBeat } from "../../src/timeline";

declare global {
  interface Window {
    shot: (beat: number, samples: number, q: number) => string;
    small: (frame: number, samples: number, scale: number) => string;
  }
}
const c = document.createElement("canvas");
c.width = 1080;
c.height = 1920;
document.body.append(c);
const edit = new Edit(c);
window.shot = (beat, samples, q) => {
  edit.renderBeat(beat, samples);
  return c.toDataURL("image/jpeg", q);
};
const mini = document.createElement("canvas");
window.small = (frame, samples, scale) => {
  edit.renderBeat((frame + 0.9) / FPS / secondsPerBeat, samples);
  mini.width = Math.round(1080 * scale);
  mini.height = Math.round(1920 * scale);
  const g = mini.getContext("2d") as CanvasRenderingContext2D;
  g.drawImage(c, 0, 0, mini.width, mini.height);
  return mini.toDataURL("image/jpeg", 0.86);
};
