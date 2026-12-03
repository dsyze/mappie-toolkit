import { Easing, interpolate } from "remotion";
import { Rect, SceneSpec, Shot, TIMING, TOTAL } from "../story";
import { Box, MAP, place, region, route } from "./data";

export const VIEW_W = 1920;
export const VIEW_H = 1080;

export type Camera = { cx: number; cy: number; z: number };

const union = (a: Box, b: Box): Box => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
];

// 镜头不允许露出底图边缘
const Z_MIN = Math.max(VIEW_W / MAP.width, VIEW_H / MAP.height);
const clampCam = ({ cx, cy, z }: Camera): Camera => {
  const zz = Math.max(z, Z_MIN);
  const hw = VIEW_W / 2 / zz;
  const hh = VIEW_H / 2 / zz;
  return {
    cx: Math.min(Math.max(cx, hw), MAP.width - hw),
    cy: Math.min(Math.max(cy, hh), MAP.height - hh),
    z: zz,
  };
};

// 最大推近程度用「画面最少覆盖多少公里宽」表达，与底图分辨率无关
const zForViewKm = (km: number) =>
  VIEW_W / ((km * 1000) / MAP.metersPerPixel);

// 屏幕上可用来放焦点的矩形（屏幕像素）。有画中画小框时让出右下角
// 让开底部字幕区和左栏（年份、图例、计数器约占 x < 460）、右上的屏幕文字：焦点不落在它们后面
// 054：右上屏幕文字两行（到 y≈250），补注长的折成两行（到 y≈300）：上缘收到 280
// 064、065：右上屏幕文字常有三行（到 y≈330），上缘收到 350
const FULL: Rect = [470, 350, 1680, 880];
export const PIP_SAFE: Rect = [470, 350, 1000, 880];
// 有条形图的场景：条形图在右侧（Effects.tsx 的 ProductionChart），焦点让到左边
export const CHART_SAFE: Rect = [470, 150, 1000, 880];

const fit = (b: Box, fill: number, minViewKm: number, safe: Rect = FULL): Camera => {
  const sw = safe[2] - safe[0];
  const sh = safe[3] - safe[1];
  const z = Math.min(
    (sw * fill) / Math.max(b[2] - b[0], 1),
    (sh * fill) / Math.max(b[3] - b[1], 1),
    zForViewKm(minViewKm),
  );
  // 让焦点中心落在 safe 矩形中心
  return clampCam({
    cx: (b[0] + b[2]) / 2 - ((safe[0] + safe[2]) / 2 - VIEW_W / 2) / z,
    cy: (b[1] + b[3]) / 2 - ((safe[1] + safe[3]) / 2 - VIEW_H / 2) / z,
    z,
  });
};

const focusBox = (key: string): Box => {
  if (key.startsWith("r:")) return route(key.slice(2)).bbox;
  if (key.startsWith("g:")) {
    const [x, y] = region(key.slice(2)).seed;
    return [x, y, x, y];
  }
  const [x, y] = place(key).xy;
  return [x, y, x, y];
};

// 全图（087，同 067）：中国全境（西到帕米尔、东到黑瞎子岛、北到漠河、南到海南岛），16:9 画面拉到底图全宽（约 7600 km × 4275 km）；
// 海南岛落在画面下缘的字幕区里，南海诸岛用左下角附图框（src/Inset.tsx）
export const WIDE: Camera = fit(
  ["c_w_west", "c_w_east", "c_w_north", "c_w_south"].map((id) => place(id).xy).reduce<Box>((b, [x, y]) => union(b, [x, y, x, y]), [Infinity, Infinity, -Infinity, -Infinity]),
  0.98,
  0,
  [60, 30, 1860, 1050],
);

// 镜头在每场开头 MOVE 帧内移到该场焦点，之后缓慢漂移（推近 3%）；本场有 shots 时依次移过去
const MOVE = 45;

const defaultSafe = (spec: SceneSpec): Rect =>
  spec.safe ?? (spec.ph?.length ? PIP_SAFE : spec.chart && spec.focus !== "wide" ? CHART_SAFE : FULL);

const target = (spec: SceneSpec, s: Pick<Shot, "focus" | "minKm" | "fill" | "safe">, first: boolean): Camera => {
  if (s.focus === "wide") return WIDE;
  const safe = s.safe ?? defaultSafe(spec);
  const fill = s.fill ?? (first && spec.ph?.length ? 0.75 : 0.6);
  return fit(s.focus.map(focusBox).reduce(union), fill, s.minKm ?? 600, safe);
};

type Key = { f: number; cam: Camera };
const KEYS: Key[] = (() => {
  const keys: Key[] = [{ f: 0, cam: { ...WIDE } }];
  for (const t of TIMING) {
    const spec = t.spec;
    const shots: Shot[] = [{ at: 0, focus: spec.focus, minKm: spec.minKm, fill: spec.fill, safe: spec.safe }, ...(spec.shots ?? [])];
    shots.forEach((s, i) => {
      const cam = target(spec, s, i === 0);
      const begin = t.start + Math.round(s.at * t.frames);
      const dur = i === 0 ? Math.min(MOVE, t.frames - 1) : Math.max(15, Math.round((s.dur ?? 1.5 * 30 / t.frames) * t.frames));
      const last = keys[keys.length - 1];
      if (begin > last.f) keys.push({ f: begin, cam: last.cam });
      keys.push({ f: Math.min(begin + dur, t.start + t.frames - 2), cam });
    });
    const lastCam = keys[keys.length - 1].cam;
    keys.push({
      f: t.start + t.frames - 1,
      cam: clampCam({ ...lastCam, z: lastCam.z * 1.03 }),
    });
  }
  keys.push({ f: TOTAL, cam: keys[keys.length - 1].cam });
  return keys;
})();

export const cameraAt = (frame: number): Camera => {
  // 找到当前所在的关键帧区间，单段插值（各段缓动独立）
  let i = KEYS.findIndex((k) => k.f > frame);
  if (i <= 0) i = i === 0 ? 1 : KEYS.length - 1;
  const a = KEYS[i - 1];
  const b = KEYS[i];
  const opts = {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.65, 0, 0.35, 1),
  } as const;
  const t = interpolate(frame, [a.f, Math.max(b.f, a.f + 1)], [0, 1], opts);
  return clampCam({
    cx: a.cam.cx + (b.cam.cx - a.cam.cx) * t,
    cy: a.cam.cy + (b.cam.cy - a.cam.cy) * t,
    // 缩放在对数空间插值，推拉速度在感知上均匀
    z: Math.exp(Math.log(a.cam.z) + (Math.log(b.cam.z) - Math.log(a.cam.z)) * t),
  });
};

export const toScreen = (
  [x, y]: [number, number],
  cam: Camera,
): [number, number] => [
  (x - cam.cx) * cam.z + VIEW_W / 2,
  (y - cam.cy) * cam.z + VIEW_H / 2,
];

export const viewBox = (cam: Camera) =>
  `${cam.cx - VIEW_W / 2 / cam.z} ${cam.cy - VIEW_H / 2 / cam.z} ${VIEW_W / cam.z} ${VIEW_H / cam.z}`;
