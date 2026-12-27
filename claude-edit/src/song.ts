import song from "./song.json";

/**
 * The song has one drum hit every 0.374152 s. Everything in this edit is
 * counted in hits ("ticks") instead of seconds, so cuts always land on a drum.
 */
export const FPS = 60;
export const TICK = song.secondsPerHit;
export const TOTAL_TICKS = song.slices.reduce((n, s) => n + s.to - s.from, 0);
export const TOTAL_SECONDS = TOTAL_TICKS * TICK;
export const TOTAL_FRAMES = Math.round(TOTAL_SECONDS * FPS);

export const secondsToTicks = (seconds: number) => (seconds - song.firstHit) / TICK;
export const ticksToSeconds = (ticks: number) => song.firstHit + ticks * TICK;
