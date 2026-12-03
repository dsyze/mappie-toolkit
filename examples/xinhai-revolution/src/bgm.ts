import { FPS, TIMING, TOTAL, VOICE } from "./story";

// 配乐音量：旁白时压低（ducking），停顿超过约半秒时缓缓抬起；片头 1 秒淡入，片尾字幕时抬起、最后 3 秒淡出。
// public/bgm.mp3 已预先做成 -16 LUFS，与旁白同响度，这里的数值是相对旁白的比例。
const DUCK = 0.16;
const OPEN = 0.42;
// 离最近一句旁白多少帧之后开始抬起、多少帧抬满
const HOLD = 8;
const RISE = 20;

const SPEECH: [number, number][] = TIMING.map((t) => [
  t.voiceFrom,
  t.voiceFrom + Math.round(VOICE[t.spec.id].duration * FPS),
]);

const gapTo = (f: number) => {
  let d = Infinity;
  for (const [a, b] of SPEECH) {
    if (f >= a && f < b) return 0;
    d = Math.min(d, f < a ? a - f : f - b);
  }
  return d;
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export const bgmVolume = (f: number) => {
  const open = clamp01((gapTo(f) - HOLD) / RISE);
  let v = DUCK + (OPEN - DUCK) * open;
  v *= clamp01(f / FPS);
  v *= clamp01((TOTAL - f) / (3 * FPS));
  return v;
};
