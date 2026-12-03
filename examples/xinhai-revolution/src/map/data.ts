import { Easing } from "remotion";
import raw from "../data/map.json";
import { TIMING, type Owner } from "../story";

// map.json 由 tools/map/project_layers.py 生成，坐标均为底图像素
export type Box = [number, number, number, number];

export type Region = {
  id: string;
  name: string;
  // 初始势力（1954 年 5 月以前），缺省为 other
  initial?: Owner;
  history: { scene: string; owner: Owner }[];
  d: string;
  seed: [number, number];
  bbox: Box;
  // 最大一块的范围（一个分区可能含好几个小岛）；旧图层没有
  core?: Box;
};
export type Place = {
  id: string;
  name: string;
  kind: "city" | "battle" | "pass" | "island" | "sea" | "camp";
  xy: [number, number];
};
export type Route = {
  id: string;
  scene: string;
  owner: Owner;
  // 一直保留到这一场结束（build_data.py 里的附加属性）
  until?: string;
  // 指定画出的时间窗（占本场的比例），对到旁白说这件事的时刻；不写就和同场其他线平均分配
  win?: [number, number];
  // 在本场这一刻起淡出（占比例）：镜头随后推近，免得前段航线落到字幕区
  out?: number;
  d: string;
  start: [number, number];
  end: [number, number];
  bbox: Box;
};
export type MapData = {
  width: number;
  height: number;
  metersPerPixel: number;
  rivers: { name: string; rank: number; d: string }[];
  lakes: string[];
  coast: string;
  regions: Region[];
  regionEdges: { a: string; b: string; d: string }[];
  hydro?: { id: string; name: string; kind: "river" | "canal"; d: string }[];
  points: Place[];
  lines: Route[];
};

export const MAP = raw as unknown as MapData;

export const place = (id: string) => {
  const p = MAP.points.find((x) => x.id === id);
  if (!p) throw new Error(`unknown place ${id}`);
  return p;
};
export const route = (id: string) => {
  const r = MAP.lines.find((x) => x.id === id);
  if (!r) throw new Error(`unknown route ${id}`);
  return r;
};
export const region = (id: string) => {
  const r = MAP.regions.find((x) => x.id === id);
  if (!r) throw new Error(`unknown region ${id}`);
  return r;
};

// 路线画出的时间窗：同一场里的路线按表中顺序逐条画出（path_ 只给图标走、不画，不占顺序）。
// MapLayer 画线和 Effects 里沿 air_ 航线飞的图标共用这个时间窗和缓动，机头正好在线头上
export const ROUTE_EASE = Easing.bezier(0.33, 0, 0.2, 1);
export const routeWindow = (r: Route) => {
  const t = TIMING.find((s) => s.spec.id === r.scene)!;
  // 平均分配只用于没写 win 的线。「退回」「撤」这类后续动作必须写 win，否则会在旁白说到之前就画完（用户 2026-10-28 指出，AUTHORITY §4）
  const siblings = MAP.lines.filter((l) => l.scene === r.scene && !l.id.startsWith("path_") && !l.win);
  const k = Math.max(siblings.indexOf(r), 0);
  const a = 0.1;
  const b = 0.82;
  const span = (b - a) / Math.max(siblings.length, 1);
  const [fa, fb] = r.win ?? [a + span * k, a + span * (k + 0.85)];
  const s = t.start + Math.round(fa * t.frames);
  const e = t.start + Math.round(fb * t.frames);
  const u = r.until ? TIMING.find((x) => x.spec.id === r.until) : undefined;
  // out：提前淡出（until 取这一刻，MapLayer 和 tools/map/check_layout.mjs 都按 until 起 60 帧淡出）
  if (r.out !== undefined) {
    const o = t.start + Math.round(r.out * t.frames);
    return { s, e, end: o, until: o };
  }
  // 065：本场的线在本场结束前 1 秒起淡出（淡出 60 帧），换场后不再压着下一场的地名、兵种框（镜头已经移走）
  if (!u) {
    const o = t.start + t.frames - 30;
    return { s, e, end: o, until: o };
  }
  return { s, e, end: t.start + t.frames, until: u.start + u.frames };
};
