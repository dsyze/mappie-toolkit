import { CityDots, MapEffects } from "./Effects";
import {
  cutPath,
  getLength,
  getPointAtLength,
  getTangentAtLength,
  reversePath,
} from "@remotion/paths";
import { useMemo } from "react";
import { Easing, interpolate, staticFile, useCurrentFrame } from "remotion";
import { FONT } from "../fonts";
import { FILL_COLORS, FILL_OPACITY, GOLD, HATCHED, HERO, OWNER_COLORS, Owner, ROUTE_LABELS } from "../story";
import { Camera, VIEW_H, VIEW_W, viewBox } from "./camera";
import { MAP, ROUTE_EASE, Route, routeWindow } from "./data";
import { ownerAt } from "./owners";
import { Area, AreasLayer } from "../AreasLayer";
import AREAS from "../data/areas.json";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ease = Easing.bezier(0.33, 0, 0.2, 1);
// 长江、黄河、湘江加粗（Natural Earth 里长江下游叫 Yangtze，上游一段叫 Chang Jiang；黄河叫 Huang）
const MAJOR_RIVERS = new Set(["Yangtze", "Chang Jiang", "Huang", "Xiang"]);
// 各势力的铺色不透明度（story.ts 的 FILL_OPACITY，script.md 头部）；色块颜色可与箭头不同（FILL_COLORS）
const fillOf = (o: Owner) => FILL_OPACITY[o] ?? 0.3;
const fillColor = (o: Owner) => FILL_COLORS[o] ?? OWNER_COLORS[o];

// 占领区的细斜线：在画面范围内铺一组 45° 线，用势力的合并轮廓裁切（大面积用 SVG <pattern> 渲染很慢，见 AUTHORITY §4；同 004）
const hatchLines = (cam: Camera) => {
  const x0 = cam.cx - VIEW_W / 2 / cam.z;
  const y0 = cam.cy - VIEW_H / 2 / cam.z;
  const w = VIEW_W / cam.z;
  const h = VIEW_H / cam.z;
  const step = (7 * Math.SQRT2) / cam.z;
  let d = "";
  for (let k = -h; k < w; k += step) d += `M${(x0 + k).toFixed(1)} ${(y0 + h).toFixed(1)}l${h.toFixed(1)} ${(-h).toFixed(1)}`;
  return d;
};

const RegionFill: React.FC<{ id: string; d: string; seed: [number, number]; bbox: number[]; frame: number }> = ({
  id,
  d,
  seed,
  bbox,
  frame,
}) => {
  const { owner, from, p } = ownerAt(id, frame);
  const color = fillColor(owner);
  // 易手：新势力颜色从种子城市向外扩散
  const maxR = Math.max(
    ...[
      [bbox[0], bbox[1]],
      [bbox[2], bbox[1]],
      [bbox[0], bbox[3]],
      [bbox[2], bbox[3]],
    ].map(([x, y]) => Math.hypot(x - seed[0], y - seed[1])),
  );
  const r = ease(p) * maxR * 1.02;
  const fromColor = fillColor(from);
  return (
    <g>
      <clipPath id={`spread-${id}`}>
        <circle cx={seed[0]} cy={seed[1]} r={r} />
      </clipPath>
      <clipPath id={`shape-${id}`}>
        <path d={d} />
      </clipPath>
      <path d={d} fill={fromColor} fillOpacity={fillOf(from)} />
      <path d={d} fill={color} fillOpacity={fillOf(owner) + 0.25 * (1 - p)} clipPath={`url(#spread-${id})`} />
      <circle
        cx={seed[0]}
        cy={seed[1]}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeOpacity={0.9 * (1 - p)}
        vectorEffect="non-scaling-stroke"
        clipPath={`url(#shape-${id})`}
      />
    </g>
  );
};

// 相邻分区势力不同时才画边界线，于是同一势力内部的分区看起来是一整块
const Borders: React.FC<{ frame: number }> = ({ frame }) => (
  <>
    {MAP.regionEdges.map((e, i) => {
      const a = ownerAt(e.a, frame);
      const b = ownerAt(e.b, frame);
      if (a.owner === b.owner && a.from === b.from) return null;
      const settled = Math.min(a.p, b.p);
      const differ = a.owner !== b.owner ? settled : 1 - settled;
      const isHero = a.owner === HERO || b.owner === HERO;
      return (
        <path
          key={i}
          d={e.d}
          fill="none"
          stroke={isHero ? GOLD : "#efe4c8"}
          strokeOpacity={(isHero ? 0.95 : 0.55) * differ}
          strokeWidth={isHero ? 2 : 1.2}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    })}
  </>
);

// 小岛标记：分区在屏幕上小于 MIN_PX 时（太平洋诸岛在全景里只有几个像素），在种子点画一个固定屏幕大小的势力色圆点，
// 易手时圆点换色。南海诸岛等 other 分区不画
const MIN_PX = 14;
// 只给真正的海岛画圆点：和任何分区都没有公共边的分区。陆地上的小分区（007 朝鲜半岛 0.25° 网格）
// 在全景里也只有几个像素，按大小判断会把整个半岛画成一片圆点
const LINKED = new Set(MAP.regionEdges.flatMap((e) => [e.a, e.b]));
const IslandMarkers: React.FC<{ frame: number; cam: Camera }> = ({ frame, cam }) => (
  <>
    {MAP.regions.map((r) => {
      if (LINKED.has(r.id)) return null;
      const b = r.core ?? r.bbox;
      const size = Math.max(b[2] - b[0], b[3] - b[1]) * cam.z;
      if (size >= MIN_PX) return null;
      const { owner, from, p } = ownerAt(r.id, frame);
      // 只给英国的小岛画圆点（香港岛在全景里只有几个像素）；清朝、邻国的小岛不画，免得像城市点
      const dotted = (o: Owner): boolean => (o as string) === "br";
      if (!dotted(owner) && !dotted(from)) return null;
      const k = 1 / cam.z;
      return (
        <g key={r.id} transform={`translate(${r.seed[0]} ${r.seed[1]}) scale(${k})`}>
          <circle r={7} fill={OWNER_COLORS[from]} stroke="#120c08" strokeWidth={2} />
          <circle r={7 * ease(p)} fill={OWNER_COLORS[owner]} />
          {p < 1 && <circle r={7 + 16 * p} fill="none" stroke={OWNER_COLORS[owner]} strokeWidth={2.5} strokeOpacity={1 - p} />}
        </g>
      );
    })}
  </>
);

// 路线样式按 id 前缀（data/build_data.py 的 ROUTES）：
// line_ 金色细线（无箭头）；gold_ 金色箭头（指向画外）；rail_ 铁路（势力色细线）；aid_ 舰队转移、增援细箭头（势力色）；
// fort_ 战线（势力色细线）；path_ 行进路线不在这里画；其余为势力色箭头
type Style = { color: string; width: number; arrow: number; halo: number; opacity?: number; dash?: [number, number] };
const styleOf = (r: Route): Style => {
  const id = r.id;
  const own = OWNER_COLORS[r.owner as Owner];
  // 066：尾迹（捻军 tr_、西捻 xn_ 加白色细虚线、僧格林沁部 trs_ 细线），见 isTrail
  if (id.startsWith("trs_")) return { color: own, width: 2.6, arrow: 0.7, halo: 6 };
  if (id.startsWith("tr_") || id.startsWith("xn_")) return { color: own, width: 4.2, arrow: 1, halo: 10 };
  // 066：两个兵种框之间的细连线（S10 实线、S11 虚线）
  if (id.startsWith("link_")) return { color: "#e8dcb8", width: 2.2, arrow: 0, halo: 5 };
  if (id.startsWith("linkd_")) return { color: "#e8dcb8", width: 2.2, arrow: 0, halo: 5, dash: [9, 8] };
  if (id.startsWith("air_") || id.startsWith("tom_")) return { color: id.startsWith("tom_") ? "#e8dcb8" : own, width: 1.6, arrow: 0, halo: 0, opacity: 0.5 };
  if (id.startsWith("rail_")) return { color: own, width: 3.2, arrow: 0, halo: 7 };
  if (id.startsWith("line_green")) return { color: "#7fc46a", width: 2.2, arrow: 0, halo: 6, opacity: 0.9 };
  if (id.startsWith("line_purple")) return { color: "#b48ad8", width: 2.2, arrow: 0, halo: 6, opacity: 0.9 };
  // 陆路示意（林则徐、琦善南下）：金色虚线箭头
  if (id.startsWith("dash_")) return { color: own, width: 3, arrow: 0.8, halo: 7, dash: [14, 10] };
  // 封锁线：势力色虚线，无箭头
  if (id.startsWith("block_")) return { color: own, width: 3.4, arrow: 0, halo: 7, dash: [16, 10] };
  // 茶叶（绿）、白银（银白）流向
  if (id.startsWith("tea_")) return { color: "#8fd16f", width: 3.4, arrow: 0.85, halo: 8 };
  if (id.startsWith("silver_")) return { color: "#e2e2da", width: 3.4, arrow: 0.85, halo: 8 };
  if (id.startsWith("flow_")) return { color: "#d8d2c4", width: 1.6, arrow: 0.5, halo: 4, opacity: 0.7 };
  // 064：大运河（浅蓝虚线）、描亮的河段（黄河，浅蓝粗线）
  if (id.startsWith("line_canal")) return { color: "#9cc8e4", width: 2.8, arrow: 0, halo: 7, dash: [12, 8] };
  if (id.startsWith("line_river")) return { color: "#9cc8e4", width: 5, arrow: 0, halo: 0, opacity: 0.85 };
  if (id.startsWith("line_")) return { color: "#f0cf7a", width: 2.6, arrow: 0, halo: 7 };
  // 065：地道（示意）：势力色细虚线，无箭头
  if (id.startsWith("tun_")) return { color: own, width: 2.6, arrow: 0, halo: 6, dash: [7, 6] };
  // 064：S21 回顾里有船以后的一段（岳州起），加粗
  if (id.startsWith("big_")) return { color: own, width: 7.5, arrow: 1.2, halo: 13 };
  if (id.startsWith("gold_")) return { color: "#f0cf7a", width: 3, arrow: 0.8, halo: 8 };
  if (id.startsWith("ruler_")) return { color: "#f3ead2", width: 2, arrow: 0, halo: 6 };
  if (id.startsWith("aid_")) return { color: own, width: 2.4, arrow: 0.7, halo: 6 };
  // 064：堵江、铁锁、封锁湖口的示意线和大营的围困弧线，加粗一点
  if (id.startsWith("fort_")) return { color: own, width: 3.6, arrow: 0, halo: 8 };
  if (id.startsWith("nfz_")) return { color: "#f0cf7a", width: 2, arrow: 0, halo: 5, opacity: 0.8 };
  if (id.startsWith("scud_")) return { color: "#e8893a", width: 3, arrow: 0, halo: 7 };
  if (id.startsWith("pat_")) return { color: "#bfe6f2", width: 2.4, arrow: 0, halo: 5 };
  const color = r.owner === HERO ? "#f0cf7a" : own;
  return { color, width: 4.5, arrow: 1, halo: 10 };
};

// 按弧长截取路径的前 at 长度。@remotion/paths 的 cutPath 在贝塞尔段内按参数 t 线性切，和 getPointAtLength（按弧长）对不上，
// 线头和箭头最多差一百多像素（用户 2026-10-28 指出 036 S19 箭头脱线）。cutPath 截出的长度随参数单调增加，二分到误差 0.5 像素以内
const cutAtLength = (d: string, at: number, total: number) => {
  if (at >= total) return d;
  let lo = 0;
  let hi = total;
  let best = cutPath(d, at);
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const c = cutPath(d, mid);
    const len = getLength(c);
    best = c;
    if (Math.abs(len - at) < 0.5) break;
    if (len < at) lo = mid;
    else hi = mid;
  }
  return best;
};

// 066：尾迹（script.md 头部「骑兵路线的画法」）：画完后 4 秒内从尾部收短，只留箭头前 1/4；沿途每隔约 22 km 留一个淡点，
// 淡点保留到 until 那一场结束（没写 until 就到本场结束），一节末一并淡去
const isTrail = (id: string) => id.startsWith("tr_") || id.startsWith("xn_") || id.startsWith("trs_");
const TRAIL_SHRINK = 120;
const DOT_KM = 22;
const DOTS: Record<string, { x: number; y: number; l: number }[]> = {};
const trailDots = (r: Route, length: number) =>
  (DOTS[r.id] ??= (() => {
    const step = (DOT_KM * 1000) / MAP.metersPerPixel;
    const out: { x: number; y: number; l: number }[] = [];
    for (let l = step * 0.5; l < length; l += step) {
      const q = getPointAtLength(r.d, l);
      if (q) out.push({ x: q.x, y: q.y, l });
    }
    return out;
  })());

// 进军路线：在所属场景内按顺序逐条画出（时间窗见 data.ts 的 routeWindow），场景结束后 2 秒内淡出；带 until 的保留到 until 那一场结束
const RouteArrow: React.FC<{ r: Route; frame: number; cam: Camera }> = ({ r, frame, cam }) => {
  const length = useMemo(() => getLength(r.d), [r.d]);
  const { s, e, end, until } = routeWindow(r);
  const p = interpolate(frame, [s, e], [0, 1], { ...clamp, easing: ROUTE_EASE });
  const fade =
    interpolate(frame, [until, until + 60], [1, 0], clamp) *
    (until > end ? interpolate(frame, [end, end + 60], [1, 0.75], clamp) : 1);
  if (p <= 0 || fade <= 0) return null;
  const at = Math.max(p * length, 0.01);
  const tip = getPointAtLength(r.d, at);
  const tan = getTangentAtLength(r.d, at);
  if (!tip || !tan) return null;
  const angle = (Math.atan2(tan.y, tan.x) * 180) / Math.PI;
  const st = styleOf(r);
  // 虚线：长度按屏幕像素给，换算成底图坐标（同 AreasLayer 的 dash）
  const dash = st.dash ? st.dash.map((v) => v / cam.z).join(" ") : undefined;
  // 已画出的部分：按弧长精确截取原路径（cutAtLength）（曲线原样保留，线头之前的形状每帧不变）。
  // 不用 stroke-dasharray：配合 non-scaling-stroke 推近时虚线长度会算错，线头和箭头脱开。
  // 以前沿路径取 64 个点连折线，长而曲折的线（州界、海岸）采样点每帧滑动，看起来在扭（用户 2026-10-22 指出）
  const full = cutAtLength(r.d, at, length);
  const trail = isTrail(r.id);
  // 尾迹：本场结束前淡去整条线（只留淡点）；线尾从 0 收到 3/4
  const shrink = trail ? interpolate(frame, [e + 10, e + 10 + TRAIL_SHRINK], [0, 0.75], { ...clamp, easing: ROUTE_EASE }) : 0;
  const drawn = shrink > 0 ? cutAtLength(reversePath(full), at - shrink * length, at) : full;
  const tFade = trail ? interpolate(frame, [end, end + 30], [1, 0], clamp) : 1;
  const dotO = trail ? interpolate(frame, [until, until + 60], [1, 0], clamp) : 0;
  const label = ROUTE_LABELS[r.id];
  const anchor = label && (label.at === "start" ? r.start : r.end);
  // 保留到后面几场的线（铁路、战线）只在本场显示标签，免得一直挂在画面上
  const labelOpacity = label
    ? interpolate(frame, label.at === "start" ? [s, s + 15] : [e - 10, e + 10], [0, 1], clamp) * interpolate(frame, [end, end + 30], [1, 0], clamp)
    : 0;
  if (trail) {
    const k = 1 / cam.z;
    const dots = trailDots(r, length);
    return (
      <>
        {dotO > 0 && (
          <g opacity={dotO * 0.4}>
            {dots
              .filter((q) => q.l <= at)
              .map((q, i) => (
                <circle key={i} cx={q.x} cy={q.y} r={4.5 * k} fill={st.color} stroke="#120c08" strokeWidth={1.2 * k} />
              ))}
          </g>
        )}
        {tFade > 0 && (
          <g opacity={tFade * (st.opacity ?? 1)}>
            <path d={drawn} fill="none" stroke="#120c08" strokeOpacity={0.7} strokeWidth={st.halo} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d={drawn} fill="none" stroke={st.color} strokeWidth={st.width} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {r.id.startsWith("xn_") && (
              <path d={drawn} fill="none" stroke="#f7f3ea" strokeWidth={1.4} strokeDasharray={`${6 / cam.z} ${6 / cam.z}`} vectorEffect="non-scaling-stroke" />
            )}
            <g transform={`translate(${tip.x} ${tip.y}) rotate(${angle}) scale(${st.arrow / cam.z})`}>
              <polygon points="14,0 -16,-15 -9,0 -16,15" fill={st.color} stroke={r.id.startsWith("xn_") ? "#f7f3ea" : "#120c08"} strokeWidth={2.5} strokeLinejoin="round" />
            </g>
          </g>
        )}
      </>
    );
  }
  return (
    <g opacity={fade * (st.opacity ?? 1)}>
      {st.halo > 0 && (
        <path d={drawn} fill="none" stroke="#120c08" strokeOpacity={0.7} strokeWidth={st.halo} strokeLinecap={st.dash ? "butt" : "round"} strokeLinejoin="round" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      )}
      <path d={drawn} fill="none" stroke={st.color} strokeWidth={st.width} strokeLinecap={st.dash ? "butt" : "round"} strokeLinejoin="round" strokeDasharray={dash} vectorEffect="non-scaling-stroke" />
      {st.arrow > 0 && (
        <g transform={`translate(${tip.x} ${tip.y}) rotate(${angle}) scale(${st.arrow / cam.z})`}>
          <polygon points="14,0 -16,-15 -9,0 -16,15" fill={st.color} stroke="#120c08" strokeWidth={2.5} strokeLinejoin="round" />
        </g>
      )}
      {label && anchor && labelOpacity > 0 && (
        <g transform={`translate(${anchor[0]} ${anchor[1]}) scale(${1 / cam.z})`} opacity={labelOpacity}>
          <text
            x={(label.at === "start" ? 0 : 18) + (label.dx ?? 0)}
            y={(label.at === "start" ? -16 : 0) + (label.dy ?? 0)}
            textAnchor={label.at === "start" ? "middle" : "start"}
            dominantBaseline={label.at === "start" ? "auto" : "middle"}
            fontFamily={FONT}
            fontSize={30}
            fontWeight={700}
            fill={st.color}
            stroke="#120c08"
            strokeWidth={5}
            paintOrder="stroke"
          >
            {label.text}
          </text>
        </g>
      )}
    </g>
  );
};

export const MapLayer: React.FC<{ cam: Camera }> = ({ cam }) => {
  const frame = useCurrentFrame();
  return (
    <svg width={VIEW_W} height={VIEW_H} viewBox={viewBox(cam)} style={{ position: "absolute", inset: 0 }}>
      <defs>
        {/* 分区外缘羽化：外缘只在陆地内部，淡出后不出现清晰边线 */}
        <mask id="fade" maskUnits="userSpaceOnUse" x={0} y={0} width={MAP.width} height={MAP.height}>
          <image href={staticFile("region-fade.png")} x={0} y={0} width={MAP.width} height={MAP.height} preserveAspectRatio="none" />
        </mask>
      </defs>
      <path d={MAP.coast} fill="none" stroke="#e8dcb8" strokeOpacity={0.55} strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
      <g mask="url(#fade)">
        {/* 已定局的分区按势力合并成一条 path：同一势力内部没有接缝 */}
        {Object.entries(
          MAP.regions.reduce<Record<string, string>>((acc, r) => {
            const o = ownerAt(r.id, frame);
            if (o.p >= 1) acc[o.owner] = (acc[o.owner] ?? "") + r.d;
            return acc;
          }, {}),
        ).map(([owner, d]) => (
          <g key={owner}>
            <path d={d} fill={fillColor(owner as Owner)} fillOpacity={fillOf(owner as Owner)} />
            {HATCHED.includes(owner as Owner) && (
              <>
                <clipPath id={`hatch-${owner}`}>
                  <path d={d} />
                </clipPath>
                <path d={hatchLines(cam)} stroke="#3a0e06" strokeOpacity={0.5} strokeWidth={2 / cam.z} clipPath={`url(#hatch-${owner})`} />
              </>
            )}
          </g>
        ))}
        {MAP.regions
          .filter((r) => ownerAt(r.id, frame).p < 1)
          .map((r) => (
            <RegionFill key={r.id} id={r.id} d={r.d} seed={r.seed} bbox={r.bbox} frame={frame} />
          ))}
        <Borders frame={frame} />
      </g>
      <IslandMarkers frame={frame} cam={cam} />
      {MAP.lakes.map((d, i) => (
        <path key={i} d={d} fill="#1d3447" stroke="#7fb2d6" strokeOpacity={0.35} strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      ))}
      {MAP.rivers.map((r, i) => (
        <path
          key={i}
          d={r.d}
          fill="none"
          stroke="#86bde0"
          strokeOpacity={MAJOR_RIVERS.has(r.name) ? 0.8 : r.rank <= 7 ? 0.5 : 0.35}
          strokeWidth={MAJOR_RIVERS.has(r.name) ? 2.2 : r.rank <= 7 ? 1.2 : 0.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {(MAP.hydro ?? []).map((h) =>
        h.kind === "canal" ? (
          <path key={h.id} d={h.d} fill="none" stroke="#e3d3a4" strokeOpacity={0.55} strokeWidth={1.4} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
        ) : (
          <path key={h.id} d={h.d} fill="none" stroke="#86bde0" strokeOpacity={0.85} strokeWidth={2.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ),
      )}
      <AreasLayer areas={AREAS as Area[]} frame={frame} z={cam.z} hatch={hatchLines(cam)} />
      <CityDots cam={cam} frame={frame} />
      {MAP.lines.filter((r) => !r.id.startsWith("path_")).map((r) => (
        <RouteArrow key={r.id} r={r} frame={frame} cam={cam} />
      ))}
      <MapEffects cam={cam} />
    </svg>
  );
};

