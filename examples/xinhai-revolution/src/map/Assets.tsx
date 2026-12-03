// 地图上的装备图标（AUTHORITY §15.4）：飞机编队、坦克纵队、舰船等，带可选的舰名标签。
// 自成一体，可以整个文件拷到别的项目（003、004 等）：
//   1. python tools/icons/sync.py projects/<分类>/<项目> 同步图标库到 src/icons/；
//   2. 项目需提供 ../story（OWNER_COLORS、Owner、SceneSpec（含 ships?/assets?）、SceneTiming）、
//      ./data（place、route、routeWindow、ROUTE_EASE）、./camera（Camera）、../fonts（FONT）、
//      ../lang（LANG）、../i18n/en（EN.shipNames，英文版舰名表）；
//   3. 在地图 svg（底图像素坐标）里对每场渲染 <AssetGroup a={...} t={timing} frame={frame} cam={cam} />，
//      sceneAssets(spec) 给出本场全部装备（旧的 ships 自动转成侧视舰船）。
// 图标按 1/cam.z 反向缩放，屏幕上大小固定；沿路线每帧用 getPointAtLength / getTangentAtLength 连续取位置、按切线转向。
import { interpolate } from "remotion";
import { getLength, getPointAtLength, getTangentAtLength } from "@remotion/paths";
import { FONT } from "../fonts";
import { EN } from "../i18n/en";
import { MIL_ICONS, type IconId } from "../icons/military";
import { LANG } from "../lang";
import { OWNER_COLORS, Owner, SceneSpec, SceneTiming } from "../story";
import { Camera } from "./camera";
import { ROUTE_EASE, place, route, routeWindow } from "./data";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const LENGTHS: Record<string, number> = {};
const lengthOf = (d: string) => (LENGTHS[d] ??= getLength(d));

// ── 装备图标（共用图标库 src/icons/，见 shared/icons/README.md、AUTHORITY §15.4）──
// 64×64 框、俯视图标朝 +x；屏幕上大小固定（常规 34 px，重点 48 px），按 1/cam.z 反向缩放
export const OUTLINE = "#120c08";
const SIZE = 34;
const FADE = 12;

// 单个图标，画在以 (0,0) 为中心、单位为屏幕像素的坐标里。heading：度数，0 = 朝右，顺时针为正；
// flip：侧视图标向左行进时水平翻转；dark：0..1 压暗（烧毁）；frame：旋翼转动用
export const Glyph: React.FC<{
  id: IconId;
  size: number;
  color: string;
  heading?: number;
  flip?: boolean;
  dark?: number;
  frame?: number;
}> = ({ id, size, color, heading = 0, flip = false, dark = 0, frame = 0 }) => {
  const ic = MIL_ICONS[id];
  const k = 64 / size;
  return (
    <g transform={`scale(${1 / k}) translate(-32 -32) rotate(${heading} 32 32)${flip ? " translate(64 0) scale(-1 1)" : ""}`}>
      {ic.rotor ? (
        // 旋翼：半透明圆盘，边上两段虚线慢慢转，看得出在转
        <g transform={`rotate(${(frame * 9) % 360} 32 32)`}>
          <circle
            cx={32}
            cy={32}
            r={ic.rotor}
            fill={color}
            fillOpacity={0.13}
            stroke={color}
            strokeOpacity={0.55}
            strokeWidth={1.2 * k}
            strokeDasharray={`${(ic.rotor * 1.2).toFixed(1)} ${(ic.rotor * 0.37).toFixed(1)}`}
          />
        </g>
      ) : null}
      <path d={ic.d} fill={color} stroke={OUTLINE} strokeWidth={2 * k} strokeLinejoin="round" paintOrder="stroke" />
      {ic.detail ? (
        <>
          <path d={ic.detail} fill={color} stroke={OUTLINE} strokeOpacity={0.8} strokeWidth={0.6 * k} strokeLinejoin="round" />
          <path d={ic.detail} fill="rgba(255,255,255,0.25)" />
        </>
      ) : null}
      {dark > 0 ? <path d={ic.d + (ic.detail ? " " + ic.detail : "")} fill="#1a120c" fillOpacity={0.6 * dark} /> : null}
    </g>
  );
};

// 地图上的一组装备。
// at：地名 id 或 "r:路线 id"（取终点），原地停着；on：路线 id，沿路线移动（air_ 航线、path_ 不画线的航迹，或普通进军路线）。
// span：在本场中出现（at）或移动（on）的时间段，占本场比例；沿 air_ 航线缺省与线画出的时间窗一致（机头在线头上），其余缺省 [0.1, 0.9]。
// until：在本场什么时候消失（占比例）；沿 air_ 航线缺省为到达时（飞机飞到就淡出），其余为本场结束。
// along：只走路线的这一段（占路线长度比例，缺省 [0, 1]），例如让坦克停在箭头前面。
// n、formation：编队，按屏幕像素排开（line 横排、vee 人字、column 纵队；纵队沿路线首尾相随）。
// fate：在本场 at 时刻 sink 下沉、down 打旋坠落、burn 起火变暗。dx、dy：屏幕像素偏移。size：屏幕像素（重点 48）。
// names：舰名等标签，按编队顺序每个单位一个（"" 表示不标）；中文写在这里，英文版查 EN.shipNames（没有的回退为中文）。
export type Asset = {
  icon: IconId;
  owner: Owner;
  at?: string;
  on?: string;
  span?: [number, number];
  until?: number;
  along?: [number, number];
  n?: number;
  formation?: "line" | "vee" | "column";
  fate?: { at: number; kind: "sink" | "down" | "burn" };
  dx?: number;
  dy?: number;
  size?: number;
  names?: string[];
  // 标签放在哪边（缺省见 UnitLabel 上方说明），用来避开地名
  labelPos?: "right" | "left" | "below" | "above";
  // 沿画出来的路线走时让到哪一侧：1 前进方向左侧（缺省），-1 右侧
  side?: 1 | -1;
};

export type Ship = {
  // 地名 id，或 "r:路线 id"（取路线终点）
  at: string;
  type: "bb" | "cv" | "ca";
  n: number;
  owner: Owner;
  // 相对锚点的屏幕偏移（像素），避开地名
  dx?: number;
  dy?: number;
  // 在本场中击沉的时刻（占本场比例；转成 Asset 后整排在 sink[0] 一起沉）
  sink?: [number, number];
  // 舰名，按从左到右的顺序
  names?: string[];
};

// 旧的 ships（侧视舰船一排）转成 Asset
const SHIP_ICON: Record<Ship["type"], IconId> = { cv: "carrier_side", bb: "battleship_side", ca: "cruiser_side" };
export const shipAsset = (s: Ship): Asset => ({
  icon: SHIP_ICON[s.type],
  owner: s.owner,
  at: s.at,
  n: s.n,
  formation: "column",
  dx: s.dx,
  dy: s.dy ?? 50,
  size: 48,
  span: [0, 1],
  names: s.names,
  ...(s.sink ? { fate: { at: s.sink[0], kind: "sink" as const } } : {}),
});

const anchor = (at: string): [number, number] =>
  at.startsWith("r:") ? route(at.slice(2)).end : place(at).xy;

// 本场的全部装备（含旧 ships）
export const sceneAssets = (spec: SceneSpec): Asset[] => [...(spec.ships ?? []).map(shipAsset), ...(spec.assets ?? [])];

// 编队里第 i 个相对领队的偏移（屏幕像素，领队坐标系：+x 为前进方向）
const slot = (f: Asset["formation"], i: number, n: number, gap: number): [number, number] => {
  if (f === "vee") {
    const k = Math.ceil(i / 2);
    return [-k * gap * 0.8, (i % 2 ? -1 : 1) * k * gap * 0.8];
  }
  if (f === "column") return [-i * gap, 0];
  return [0, (i - (n - 1) / 2) * gap];
};

type Unit = { x: number; y: number; h: number };

// 标签：约 20px 浅色字、深色描边，始终正立（不随航向转），跟着图标走、和图标一起淡出，
// 下沉、坠落时随图标消失。原地排成一行的舰船（静止的纵队）上下交替放在图标下方、上方，免得相邻舰名挤在一起；
// 其余放在图标右侧
const LABEL = 20;
const labelText = (name: string) => (LANG === "en" ? (EN.shipNames[name] ?? name) : name);
const UnitLabel: React.FC<{ text: string; size: number; pos: NonNullable<Asset["labelPos"]>; opacity: number }> = ({ text, size, pos, opacity }) => {
  const side = pos === "right" || pos === "left";
  const x = pos === "right" ? size * 0.5 + 6 : pos === "left" ? -size * 0.5 - 6 : 0;
  const y = side ? LABEL * 0.36 : pos === "below" ? size * 0.3 + LABEL : -size * 0.3 - 6;
  return (
    <text
      x={x}
      y={y}
      textAnchor={pos === "right" ? "start" : pos === "left" ? "end" : "middle"}
      fontFamily={FONT}
      fontSize={LABEL}
      fontWeight={700}
      fill="#f3ead2"
      stroke="#120c08"
      strokeWidth={4}
      strokeLinejoin="round"
      paintOrder="stroke"
      opacity={opacity}
    >
      {text}
    </text>
  );
};

// 图标是否沿一条会画出来的路线走（不是 path_ 隐形航迹、air_ 航线）：这种图标要让到线边，不压在箭头线上（AUTHORITY §15.2「箭头」）
const onDrawnRoute = (id: string) => !id.startsWith("path_") && !id.startsWith("air_");

// 本帧各图标的位置（底图像素）、显隐和大小。AssetGroup 画图标、tools/map/check_overlap.mjs 查箭头压图标都用它
export const assetUnits = (a: Asset, t: SceneTiming, frame: number, cam: Camera) => {
  const r = a.on ? route(a.on) : undefined;
  const airRoute = !!r && r.id.startsWith("air_");
  const at = (x: number) => t.start + Math.round(x * t.frames);
  const win = r && airRoute && !a.span ? routeWindow(r) : undefined;
  const [s0, s1] = a.span ? [at(a.span[0]), at(a.span[1])] : win ? [win.s, win.e] : [at(0.1), at(0.9)];
  const gone = a.until !== undefined ? at(a.until) : airRoute ? s1 + FADE : t.start + t.frames;
  const end = t.start + t.frames;
  const show =
    interpolate(frame, [s0, s0 + FADE], [0, 1], clamp) *
    interpolate(frame, [gone - FADE, gone], [1, 0], clamp) *
    interpolate(frame, [end, end + FADE], [1, 0], clamp);
  const n = a.n ?? 1;
  const size = a.size ?? SIZE;
  const gap = size * (a.formation === "column" ? 1.15 : 1.05);
  const fate = a.fate ? at(a.fate.at) : Infinity;
  const units: Unit[] = [];
  if (show <= 0) return { units, show, size, fate };
  // fate 之后不再前进
  const fp = Math.min(frame, fate);
  if (r) {
    // 行进要连续取位置（AUTHORITY §15.3）：每帧按进度用 getPointAtLength / getTangentAtLength 取点和切线
    const L = lengthOf(r.d);
    const [u0, u1] = a.along ?? [0, 1];
    const p = interpolate(fp, [s0, s1], [0, 1], { ...clamp, easing: ROUTE_EASE });
    const column = a.formation === "column" && n > 1;
    // 纵队沿路线首尾相随：尾车从起点出发，头车到终点；路线太短时压缩车距
    const used = (u1 - u0) * L;
    const gc = column ? Math.min(gap / cam.z, (used * 0.5) / (n - 1)) : 0;
    // 领头的船只按进度走，和镜头缩放无关；后面的船按屏幕间距跟着，到起点为止。
    // 原来领头位置里含 gc（= 屏幕间距 / cam.z），镜头一变焦，整队沿线前后跳（用户 2026-10-29 指出 4:34）
    const lead = u0 * L + p * used;
    // 船走在线上（缺省不让开）：原来整队让到线的左侧约 45 px，河道上必上岸、近海常上岸（4:34、8:00、8:17、9:58）。
    // 写了 side 的仍按原来的距离让到那一侧
    const side = onDrawnRoute(r.id) && a.side ? (a.side * (size * 0.9 + 20)) / cam.z : 0;
    // 航向按前后各约 18 px 的弦取，不用单点切线：路线绕岸有小折角，切线在折角处一下转过去，船头抽搐（2026-10-29）
    const chord = 18 / cam.z;
    const pose = (l: number): Unit => {
      const q = getPointAtLength(r.d, l) ?? { x: r.end[0], y: r.end[1] };
      const qa = getPointAtLength(r.d, Math.max(0, l - chord)) ?? q;
      const qb = getPointAtLength(r.d, Math.min(L, l + chord)) ?? q;
      const len = Math.hypot(qb.x - qa.x, qb.y - qa.y);
      const tn = len > 1e-6 ? { x: (qb.x - qa.x) / len, y: (qb.y - qa.y) / len } : getTangentAtLength(r.d, Math.max(l, 0.01)) ?? { x: 1, y: 0 };
      return { x: q.x + tn.y * side, y: q.y - tn.x * side, h: (Math.atan2(tn.y, tn.x) * 180) / Math.PI };
    };
    const head = pose(lead);
    const c = Math.cos((head.h * Math.PI) / 180);
    const sn = Math.sin((head.h * Math.PI) / 180);
    for (let i = 0; i < n; i++) {
      if (column) {
        units.push(pose(Math.max(u0 * L, lead - i * gc)));
      } else {
        const [ox, oy] = slot(a.formation ?? "vee", i, n, gap);
        units.push({ x: head.x + (ox * c - oy * sn) / cam.z, y: head.y + (ox * sn + oy * c) / cam.z, h: head.h });
      }
    }
  } else {
    const [x, y] = anchor(a.at!);
    for (let i = 0; i < n; i++) {
      // 原地停着的编队以锚点为中心排开（纵队横着排成一行）
      const [ox, oy] = a.formation === "column" ? [(i - (n - 1) / 2) * gap, 0] : slot(a.formation ?? "line", i, n, gap);
      units.push({ x: x + ox / cam.z, y: y + oy / cam.z, h: 0 });
    }
  }
  return { units, show, size, fate };
};

export const AssetGroup: React.FC<{ a: Asset; t: SceneTiming; frame: number; cam: Camera }> = ({ a, t, frame, cam }) => {
  const { units, show, size, fate } = assetUnits(a, t, frame, cam);
  if (show <= 0) return null;
  const r = a.on ? route(a.on) : undefined;
  const n = a.n ?? 1;
  const color = OWNER_COLORS[a.owner];
  const ic = MIL_ICONS[a.icon];
  const q = Math.max(0, frame - fate);
  const kind = a.fate?.kind;
  return (
    <g opacity={show}>
      {units.map((u, i) => {
        const top = ic.view === "top";
        const flip = !top && Math.cos((u.h * Math.PI) / 180) < -0.05;
        let tr: string | undefined;
        let o = 1;
        let dark = 0;
        let fx: React.ReactNode = null;
        if (kind === "sink" && q > 0) {
          const k = Math.min(q / 36, 1);
          tr = `translate(0 ${6 * k}) rotate(${(flip ? -10 : 10) * k})`;
          o = 1 - k;
          fx = k < 1 ? <circle r={size * (0.3 + 0.6 * k)} fill="none" stroke="#bfe0f0" strokeWidth={2} strokeOpacity={0.8 * (1 - k)} /> : null;
        } else if (kind === "down" && q > 0) {
          const k = Math.min(q / 36, 1);
          tr = `translate(${8 * k} ${46 * k * k}) rotate(${600 * k}) scale(${1 - 0.5 * k})`;
          o = 1 - k;
          const b = Math.min(q / 14, 1);
          const fl = Math.sin(b * Math.PI);
          fx =
            fl > 0.01 ? (
              <>
                <circle r={size * (0.25 + 0.5 * b)} fill="#ffb35c" fillOpacity={0.55 * fl} />
                <circle r={size * 0.18} fill="#fff2c8" fillOpacity={fl} />
              </>
            ) : null;
        } else if (kind === "burn" && q > 0) {
          const k = Math.min(q / 60, 1);
          dark = k;
          const flick = 0.75 + 0.25 * Math.sin((frame + i * 7) * 0.9) * Math.sin((frame + i * 3) * 0.37);
          fx = <circle r={size * 0.45 * flick * (1 - 0.4 * k)} fill="#ff8a3c" fillOpacity={0.75 - 0.4 * k} />;
        }
        if (o <= 0.001 && !fx) return null;
        const name = a.names?.[i];
        const row = !r && a.formation === "column" && n > 1;
        const pos = a.labelPos ?? (row ? (i % 2 ? "above" : "below") : "right");
        return (
          <g key={i} transform={`translate(${u.x} ${u.y}) scale(${1 / cam.z}) translate(${a.dx ?? 0} ${a.dy ?? 0})`}>
            <g transform={tr} opacity={o}>
              {/* 编队里错开几帧，旋翼不同步 */}
              <Glyph id={a.icon} size={size} color={color} heading={top ? u.h : 0} flip={flip} dark={dark} frame={frame + i * 5} />
            </g>
            {fx}
            {name && o > 0.001 ? <UnitLabel text={labelText(name)} size={size} pos={pos} opacity={o} /> : null}
          </g>
        );
      })}
    </g>
  );
};

// 图例里的装备名（script.md「装备清单」的图例中文名；英文版用图标库的英文名）
const ASSET_NAMES: Partial<Record<IconId, string>> = {};
export const assetName = (id: IconId) => (LANG === "en" ? MIL_ICONS[id].nameEn : (ASSET_NAMES[id] ?? MIL_ICONS[id].name));

