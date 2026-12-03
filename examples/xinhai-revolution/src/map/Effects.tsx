import { interpolate, useCurrentFrame } from "remotion";
import { FONT } from "../fonts";
import { getLength, getPointAtLength } from "@remotion/paths";
import { type IconId } from "../icons/military";
import { CITY_EVENTS, FILL_COLORS, GOLD, OWNER_COLORS, OWNER_EDGE, Owner, SceneSpec, SceneTiming, TIMING, scene } from "../story";
import { AssetGroup, Glyph, assetName, sceneAssets } from "./Assets";
import { Camera, toScreen } from "./camera";
import { labelPosOf } from "./Labels";
import { MAP, place, route } from "./data";

// 装备图标的代码在 Assets.tsx；这里转出，其他文件照旧从 Effects 引用
export { Glyph, OUTLINE, assetName, sceneAssets, shipAsset } from "./Assets";
export type { Asset, Ship } from "./Assets";

// 地图上的小特效：装备图标（Asset，含旧的舰船 ships）、航程圈、涟漪、小标记（基地、高炮、交火点、包围圈……）、网格上的小点。
// 都画在 MapLayer 的 svg 里（底图像素坐标），图标按 1/z 反向缩放，屏幕上大小固定。
// 条形图（ProductionChart）和计数器（CounterBox）是屏幕层。
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const anchor = (at: string): [number, number] =>
  at.startsWith("r:") ? route(at.slice(2)).end : place(at).xy;

// 小标记里换成装备图标的种类（基地的飞机不算装备，不进图例）
const MARK_ICON: Partial<Record<Mark["kind"], IconId>> = { aa: "aa_gun", lz: "helo_utility" };
const markOwner = (m: Mark): Owner => m.owner ?? "neu";

// 每种装备（按图例名合并）首次出现的场景和颜色：图例只在这一场列出
export const FIRST_ASSETS: Record<string, { icon: IconId; owner: Owner }[]> = (() => {
  const seen = new Set<string>();
  const out: Record<string, { icon: IconId; owner: Owner }[]> = {};
  for (const t of TIMING) {
    const list = [
      ...sceneAssets(t.spec).map((a) => ({ icon: a.icon, owner: a.owner })),
      ...(t.spec.marks ?? []).flatMap((m) => {
        const icon = MARK_ICON[m.kind];
        return icon ? [{ icon, owner: markOwner(m) }] : [];
      }),
    ];
    for (const x of list) {
      const name = assetName(x.icon);
      if (seen.has(name)) continue;
      seen.add(name);
      (out[t.spec.id] ??= []).push(x);
    }
  }
  return out;
})();

export type Range = {
  at: string;
  km: number;
  label?: string;
  from: number;
  to: number;
  // 圈的颜色（缺省金色）；off：在本场这个时刻熄灭（占比）
  color?: string;
  off?: number;
};

// 航程圈：从锚点画出一圈虚线（逐段画出，不用 dasharray，理由同进军路线），圈上标注
const RangeCircle: React.FC<{
  r: Range;
  t: SceneTiming;
  frame: number;
  cam: Camera;
}> = ({ r, t, frame, cam }) => {
  const s = t.start + Math.round(r.from * t.frames);
  const e = t.start + Math.round(r.to * t.frames);
  const end = t.start + t.frames;
  const p = interpolate(frame, [s, e], [0, 1], clamp);
  const offF = r.off !== undefined ? t.start + Math.round(r.off * t.frames) : end;
  const fade = interpolate(frame, [Math.min(end, offF), Math.min(end, offF) + (r.off !== undefined ? 18 : 45)], [1, 0], clamp);
  if (p <= 0 || fade <= 0) return null;
  const col = r.color ?? "#f0cf7a";
  const [cx, cy] = anchor(r.at);
  const R = (r.km * 1000) / MAP.metersPerPixel;
  const segs = 72;
  const shown = Math.floor(segs * p);
  // 从正北（指向日本）开始逆时针画
  const pt = (a: number) => [cx + R * Math.sin(a), cy - R * Math.cos(a)];
  const dashes = Array.from({ length: shown }, (_, i) => {
    const a0 = (-i * 2 * Math.PI) / segs;
    const a1 = a0 - (0.55 * 2 * Math.PI) / segs;
    const [x0, y0] = pt(a0);
    const [x1, y1] = pt(a1);
    return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${R} ${R} 0 0 0 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }).join(" ");
  const fillIn = interpolate(frame, [e - 10, e + 20], [0, 1], clamp);
  // 标注沿一条指向正北（日本方向）的半径线
  const [nx, ny] = pt(0);
  const lx = cx;
  const ly = cy - R * 0.5;
  return (
    <g opacity={fade}>
      <circle
        cx={cx}
        cy={cy}
        r={R}
        fill={col}
        fillOpacity={(r.color ? 0.12 : 0.07) * fillIn}
      />
      <path
        d={dashes}
        fill="none"
        stroke="#120c08"
        strokeOpacity={0.6}
        strokeWidth={6}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={dashes}
        fill="none"
        stroke={col}
        strokeWidth={2.6}
        vectorEffect="non-scaling-stroke"
      />
      {r.label && <path
        d={`M${cx} ${cy} L${nx} ${ny}`}
        stroke="#f0cf7a"
        strokeOpacity={0.8 * fillIn}
        strokeWidth={1.8}
        vectorEffect="non-scaling-stroke"
      />}
      {r.label && <g
        transform={`translate(${lx} ${ly}) scale(${1 / cam.z})`}
        opacity={fillIn}
      >
        <text
          x={14}
          y={10}
          textAnchor="start"
          fontFamily={FONT}
          fontSize={30}
          fontWeight={700}
          fill={col}
          stroke="#120c08"
          strokeWidth={5}
          paintOrder="stroke"
        >
          {r.label}
        </text>
      </g>}
    </g>
  );
};


// 金色涟漪：三圈依次从地名点扩散（屏幕上大小固定，008）；delay 为本场内的起点（占本场比例），多个地名依次出现
const Ripple: React.FC<{ at: string; delay: number; t: SceneTiming; frame: number; cam: Camera }> = ({ at, delay, t, frame, cam }) => {
  const [x, y] = place(at).xy;
  const f = frame - t.start - 20 - Math.round(delay * t.frames);
  if (f < 0 || frame > t.start + t.frames) return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${1 / cam.z})`}>
      {[0, 1, 2].map((i) => {
        const p = ((f - i * 25) % 90) / 90;
        if (f - i * 25 < 0) return null;
        return <circle key={i} r={14 + 90 * p} fill="none" stroke={GOLD} strokeWidth={4 * (1 - p)} opacity={1 - p} />;
      })}
    </g>
  );
};

// 小标记。at：地名点；on + t：路线上的位置（占路线长度的比例）。ring：在点周围排成一圈（屏幕像素半径）。
// from：本场内出现的时刻（占本场比例，缺省 0.1）；off：在这段时间里逐个熄灭（美军基地撤出）
export type Mark = {
  at?: string[];
  on?: string;
  t?: number[];
  kind: "base" | "aa" | "flash" | "ghost" | "lz" | "siege" | "dot" | "mine" | "break" | "unit" | "fort" | "village" | "port" | "hong" | "ring" | "cross" | "whiteflag" | "occ" | "pt" | "five" | "coin" | "hill" | "tag";
  // 066 unit：骑兵（北约式骑兵框：一条左下到右上的斜线），缺省为步兵（交叉线）
  cav?: boolean;
  // unit：兵种框旁的番号文字
  text?: string;
  // unit：兵种框放哪边（-1 左、1 右、0 居中），缺省按本场地名标签自动让开
  side?: number;
  ring?: number;
  from?: number;
  off?: [number, number];
  // aa、lz 图标的阵营色（缺省：aa 北越，lz 美军）
  owner?: Owner;
};

const LENGTHS: Record<string, number> = {};
const lengthOf = (d: string) => (LENGTHS[d] ??= getLength(d));
const markPoints = (m: Mark): [number, number][] => {
  if (m.on) {
    const r = route(m.on);
    return (m.t ?? [0.5]).map((k): [number, number] => {
      const q = getPointAtLength(r.d, k * lengthOf(r.d));
      return q ? [q.x, q.y] : r.end;
    });
  }
  return (m.at ?? []).map((id) => place(id).xy);
};

// ring 排成一圈时，图标朝外（heading，度）
// side：兵力框让开地名标签（-1 挪到点左边、番号写在框左边；1 挪到右边；0 居中，番号在右）
const MarkIcon: React.FC<{ kind: Mark["kind"]; f: number; owner?: Owner; heading?: number; frame: number; text?: string; side?: number; cav?: boolean }> = ({ kind, f, owner, heading = -90, frame, text, side = 0, cav = false }) => {
  const dark = "#120c08";
  switch (kind) {
    case "unit": {
      // 兵种框（北约式步兵框：框内交叉线）+ 番号，阵营色；弹出时略放大
      const pop = interpolate(f, [0, 10], [0.6, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      const c = OWNER_COLORS[owner ?? "neu"];
      // 065：常胜军、常捷军是清朝色框加外国色描边（story.ts 的 OWNER_EDGE）
      const edge = OWNER_EDGE[owner ?? "neu"];
      return (
        <g transform={`translate(${side * 40} 0) scale(${pop})`}>
          {edge ? <rect x={-27} y={-19} width={54} height={38} fill="none" stroke={dark} strokeWidth={9} /> : null}
          <rect x={-23} y={-15} width={46} height={30} fill={c} stroke={edge ?? dark} strokeWidth={edge ? 5 : 3} />
          <path d={cav ? "M-23 15 L23 -15" : "M-23 -15 L23 15 M23 -15 L-23 15"} stroke={dark} strokeWidth={cav ? 3 : 2.5} />
          {text && (
            <text x={side < 0 ? -32 : 32} y={1} textAnchor={side < 0 ? "end" : "start"} dominantBaseline="middle" fontFamily={FONT} fontSize={30} fontWeight={900} fill="#f7f0de" stroke={dark} strokeWidth={5} paintOrder="stroke">
              {text}
            </text>
          )}
        </g>
      );
    }
    case "base":
      // 美军基地：小一号的飞机图标停在一条浅色跑道短杠上
      return (
        <>
          <rect x={-17} y={-3} width={34} height={6} rx={1.5} transform="rotate(-30)" fill="#e8dcb8" fillOpacity={0.85} stroke={dark} strokeWidth={1.5} />
          <Glyph id="fighter_jet" size={26} color={OWNER_COLORS[owner ?? "neu"]} heading={-30} />
        </>
      );
    case "aa":
      // 高射炮：装备图标（炮管朝外或朝上）
      return <Glyph id="aa_gun" size={28} color={OWNER_COLORS[owner ?? "gold"]} heading={heading} />;
    case "flash": {
      // 交火点：橙色实心闪点
      const pulse = 0.7 + 0.3 * Math.sin(f * 0.3);
      return (
        <>
          <circle r={22 * pulse} fill="#ff8a3c" opacity={0.3} />
          <circle r={8} fill="#ffb35c" stroke={dark} strokeWidth={2} />
        </>
      );
    }
    case "ghost":
      // 存疑的「交火点」：虚线圈，慢慢淡去（图标在屏幕像素坐标里，虚线长度不受镜头缩放影响）
      return <circle r={20} fill="none" stroke="#ffb35c" strokeWidth={3} strokeDasharray="6 6" opacity={interpolate(f, [30, 150], [1, 0.25], clamp)} />;
    case "lz":
      // 机降点：停着的直升机，旋翼慢慢转
      return <Glyph id="helo_utility" size={34} color={OWNER_COLORS[owner ?? "neu"]} heading={-90} frame={frame} />;
    case "siege": {
      // 包围圈：红色粗圈，慢慢收紧（半径由 ring 给出时只画一圈，不排成一圈图标）
      const k = interpolate(f, [0, 120], [1.6, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return <circle r={60 * k} fill="none" stroke={OWNER_COLORS[owner ?? "neu"]} strokeWidth={7} strokeOpacity={0.9} />;
    }
    case "fort":
      // 炮台：势力色小方块（旅顺的永久炮台）
      return <rect x={-9} y={-9} width={18} height={18} fill={OWNER_COLORS[owner ?? "gold"]} stroke={dark} strokeWidth={2.5} transform="rotate(45)" />;
    case "village":
      // 战区被毁的村庄：暗红小点，不画人（script.md S28）
      return <circle r={7} fill="#6e2a20" stroke="#d8b8ae" strokeOpacity={0.6} strokeWidth={1.5} />;
    case "port": {
      // 商埠：金色小点，弹出时略放大
      const pop = interpolate(f, [0, 10], [0.4, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return <circle r={8 * pop} fill={GOLD} stroke={dark} strokeWidth={2} />;
    }
    case "hong": {
      // 十三行商馆：势力色小方块，金边；英军占领时加斜线
      const c = OWNER_COLORS[owner ?? "gold"];
      const hatched = false;
      return (
        <>
          <rect x={-11} y={-11} width={22} height={22} fill={c} stroke={GOLD} strokeWidth={2.5} />
          {hatched && <path d="M-11 5 L5 -11 M-11 -5 L-5 -11 M-5 11 L11 -5 M5 11 L11 5 M-11 11 L11 -11" stroke="#3a0e06" strokeWidth={2} />}
          <rect x={-11} y={-11} width={22} height={22} fill="none" stroke={dark} strokeWidth={1} />
        </>
      );
    }
    case "ring": {
      // 通商口岸：金圈，弹出时由大收小
      const k = interpolate(f, [0, 14], [1.8, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return (
        <>
          <circle r={17 * k} fill="none" stroke={dark} strokeWidth={7} strokeOpacity={0.6} />
          <circle r={17 * k} fill="none" stroke={GOLD} strokeWidth={4} />
        </>
      );
    }
    case "cross": {
      // 停止贸易：红色「×」
      const k = interpolate(f, [0, 10], [0.5, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return (
        <g transform={`scale(${k})`}>
          <path d="M-16 -16 L16 16 M16 -16 L-16 16" stroke={dark} strokeWidth={11} strokeLinecap="round" />
          <path d="M-16 -16 L16 16 M16 -16 L-16 16" stroke="#e0503a" strokeWidth={6} strokeLinecap="round" />
        </g>
      );
    }
    case "whiteflag": {
      // 城头白旗：旗杆 + 小白旗，轻轻飘
      const w = Math.sin(frame * 0.25) * 2;
      return (
        <>
          <path d="M0 14 L0 -22" stroke={dark} strokeWidth={4} />
          <path d="M0 14 L0 -22" stroke="#d8ccaa" strokeWidth={2} />
          <path d={`M1 -22 Q 10 ${-24 + w} 20 -20 L 20 -6 Q 10 ${-10 + w} 1 -8 Z`} fill="#f4f1e8" stroke={dark} strokeWidth={1.5} />
        </>
      );
    }
    case "occ": {
      // 英军占领的城市（054）：势力色淡圈，不按整片土地铺色（script.md「控制区」）
      const k = interpolate(f, [0, 14], [1.6, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      const c = OWNER_COLORS[owner ?? "neu"];
      return (
        <>
          <circle r={22 * k} fill={c} fillOpacity={0.28} stroke={dark} strokeWidth={6} strokeOpacity={0.5} />
          <circle r={22 * k} fill="none" stroke={c} strokeWidth={3.5} />
        </>
      );
    }
    case "five": {
      // 066 S08：捻军五旗只用五个色点（黄 白 红 黑 蓝）围成一圈，不画旗
      const cols = ["#e8c547", "#f2efe6", "#d0453a", "#1d1b1a", "#3f73d6"];
      return (
        <>
          {cols.map((c, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
            const pop = interpolate(f, [i * 8, i * 8 + 10], [0, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
            return <circle key={i} cx={Math.cos(a) * 34} cy={Math.sin(a) * 34} r={11 * pop} fill={c} stroke={i === 3 ? "#d8ccaa" : dark} strokeWidth={2.5} />;
          })}
        </>
      );
    }
    case "coin": {
      // 081：铜钱（扁平示意，不仿实物）：圆形方孔，旁边写钱名
      const pop = interpolate(f, [0, 10], [0.5, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return (
        <g transform={`scale(${pop})`}>
          <circle r={19} fill="#c9a25a" stroke={dark} strokeWidth={3} />
          <circle r={15} fill="none" stroke="#7a5a2a" strokeWidth={1.5} />
          <rect x={-6} y={-6} width={12} height={12} fill={dark} stroke="#7a5a2a" strokeWidth={1.5} />
          {text && (
            <text x={side < 0 ? -28 : 28} y={1} textAnchor={side < 0 ? "end" : "start"} dominantBaseline="middle" fontFamily={FONT} fontSize={30} fontWeight={900} fill="#f3dfae" stroke={dark} strokeWidth={5} paintOrder="stroke">
              {text}
            </text>
          )}
        </g>
      );
    }
    case "hill": {
      // 081：山寨、团练局所在的山（示意小图标），旁边写名字
      const pop = interpolate(f, [0, 10], [0.5, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      return (
        <g transform={`scale(${pop})`}>
          <path d="M-22 12 L-6 -14 L2 -2 L9 -10 L22 12 Z" fill="#8a7a5c" stroke={dark} strokeWidth={3} strokeLinejoin="round" />
          <path d="M-6 -14 L-1 -6 M9 -10 L13 -3" stroke="#e8dcb8" strokeWidth={2} />
          {text && (
            <text x={side < 0 ? -30 : 30} y={0} textAnchor={side < 0 ? "end" : "start"} dominantBaseline="middle" fontFamily={FONT} fontSize={26} fontWeight={900} fill="#efe6cf" stroke={dark} strokeWidth={5} paintOrder="stroke">
              {text}
            </text>
          )}
        </g>
      );
    }
    case "tag": {
      // 087：指向标签（S37、S39 阿古柏、伊犁）：势力色小菱形 + 势力色文字，只是标签，不铺色、不进图例
      const pop = interpolate(f, [0, 10], [0.5, 1], { ...clamp, easing: (x) => 1 - Math.pow(1 - x, 3) });
      const c = OWNER_COLORS[owner ?? "neu"];
      return (
        <g transform={`scale(${pop})`}>
          <rect x={-8} y={-8} width={16} height={16} fill={c} stroke={dark} strokeWidth={2.5} transform="rotate(45)" />
          {text && (
            <text x={side < 0 ? -22 : 22} y={1} textAnchor={side < 0 ? "end" : "start"} dominantBaseline="middle" fontFamily={FONT} fontSize={32} fontWeight={900} fill={c} stroke={dark} strokeWidth={6} paintOrder="stroke">
              {text}
            </text>
          )}
        </g>
      );
    }
    case "pt":
      // 势力色小点（054：民兵、效忠派较集中的地区、部族站队小签）
      return <circle r={7} fill={OWNER_COLORS[owner ?? "neu"]} stroke={dark} strokeWidth={2} />;
    case "dot":
      // 遇难地点：灰白小点，不画人
      return <circle r={7} fill="#d8d2c4" stroke={dark} strokeWidth={2} />;
    case "mine":
      // 港口布雷：三颗带刺的小黑点
      return (
        <>
          {[-14, 0, 14].map((dx, i) => (
            <g key={i} transform={`translate(${dx} ${i === 1 ? -8 : 4})`}>
              <circle r={5} fill="#2a2a2a" stroke="#d8ccaa" strokeWidth={1.5} />
              <path d="M0 -8 L0 8 M-8 0 L8 0" stroke="#d8ccaa" strokeWidth={1.5} />
            </g>
          ))}
        </>
      );
    case "break": {
      // 铁路被炸断：闪一下，再接上
      const p = interpolate(f, [0, 40], [0, 1], clamp);
      return (
        <>
          <circle r={10 + 26 * p} fill="none" stroke="#ffb35c" strokeWidth={3} opacity={1 - p} />
          <circle r={6} fill={p < 0.6 ? "#ffb35c" : "#f0cf7a"} stroke={dark} strokeWidth={2} />
        </>
      );
    }
  }
};

const Marks: React.FC<{ m: Mark; t: SceneTiming; frame: number; cam: Camera }> = ({ m, t, frame, cam }) => {
  const s = t.start + Math.round((m.from ?? 0.1) * t.frames);
  const end = t.start + t.frames;
  const fade = interpolate(frame, [end, end + 30], [1, 0], clamp);
  if (frame < s || fade <= 0) return null;
  const pts = markPoints(m);
  const k = 1 / cam.z;
  // 兵力框挂在本场有标签的地名上：挪到标签的另一边，地名点和地名都露出来
  const unitSide = (i: number) => {
    // 071：指向标签也按 story 里写的 side 放（-1 放左边；原来只有兵力框认 side，S03 东京的标签出画）
    if (m.kind === "tag") return m.side ?? 0;
    if (m.kind !== "unit" || !m.at?.[i]) return 0;
    if (m.side !== undefined) return m.side;
    const pos = labelPosOf(m.at[i], t.spec);
    return pos === null ? 0 : pos.left ? 1 : -1;
  };
  // ring：在点周围排成一圈（包围圈只画一个圈）
  const icons: [number, number][] =
    m.ring && m.kind !== "siege"
      ? Array.from({ length: 8 }, (_, j) => [Math.cos((j * Math.PI) / 4) * m.ring!, Math.sin((j * Math.PI) / 4) * m.ring!])
      : [[0, 0]];
  return (
    <>
      {pts.map(([x, y], i) => {
        const a = s + i * 6;
        let o = interpolate(frame, [a, a + 12], [0, 1], clamp) * fade;
        if (m.off) {
          const n = Math.max(pts.length - 1, 1);
          const g = t.start + Math.round((m.off[0] + ((m.off[1] - m.off[0]) * i) / n) * t.frames);
          o *= interpolate(frame, [g, g + 15], [1, 0], clamp);
        }
        if (o <= 0) return null;
        return (
          <g key={i} transform={`translate(${x} ${y}) scale(${k})`} opacity={o}>
            {icons.map(([dx, dy], j) => (
              <g key={j} transform={`translate(${dx} ${dy})`}>
                <MarkIcon
                  kind={m.kind}
                  f={frame - a}
                  owner={m.owner}
                  text={m.text}
                  side={unitSide(i)}
                  cav={m.cav}
                  heading={m.ring ? (Math.atan2(dy, dx) * 180) / Math.PI : undefined}
                  frame={frame}
                />
              </g>
            ))}
          </g>
        );
      })}
    </>
  );
};

// 网格分区上陆续亮起的小点（008 的义勇军小火点，改成按场景配置）：
// prefix：取哪些种子（分区 id 前缀，见 build_data.py：vnn 北越、vns 南越、la 老挝、kh 柬埔寨）；frac：取多少比例；
// window：在本场的哪段时间里陆续亮起；size：光晕半径（屏幕像素）；hold：亮到本场结束（否则亮起后慢慢暗下去一半）
export type Sparks = {
  prefix: string[];
  frac: number;
  window: [number, number];
  color: string;
  size?: number;
  hold?: boolean;
};

type Spark = { xy: [number, number]; k: number; dx: number; dy: number };
const sparkPoints = (sp: Sparks, key: string): Spark[] => {
  const seeds = MAP.regions.filter((r) => sp.prefix.some((p) => r.id.startsWith(p))).map((r) => r.seed);
  let s = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out: Spark[] = [];
  seeds.forEach((xy) => {
    if (rnd() < sp.frac) out.push({ xy, k: rnd(), dx: (rnd() - 0.5) * 60, dy: (rnd() - 0.5) * 60 });
  });
  return out;
};
const SPARKS: Record<string, Spark[]> = {};

const SparkField: React.FC<{ t: SceneTiming; frame: number; cam: Camera }> = ({ t, frame, cam }) => {
  const sp = t.spec.sparks as Sparks;
  const end = t.start + t.frames;
  const out = interpolate(frame, [end - 10, end + 30], [1, 0], clamp);
  if (out <= 0 || frame < t.start) return null;
  const pts = (SPARKS[t.spec.id] ??= sparkPoints(sp, t.spec.id));
  const size = sp.size ?? 16;
  return (
    <>
      {pts.map((p, i) => {
        const s = t.start + Math.round((sp.window[0] + (sp.window[1] - sp.window[0]) * p.k) * t.frames);
        let o = interpolate(frame, [s, s + 12], [0, 1], clamp) * out;
        if (!sp.hold) o *= interpolate(frame, [s + 12, s + 60], [1, 0.5], clamp);
        if (o <= 0) return null;
        const flicker = 0.75 + 0.25 * Math.sin((frame + i * 13) * 0.35);
        return (
          <g key={i} transform={`translate(${p.xy[0] + p.dx} ${p.xy[1] + p.dy}) scale(${1 / cam.z})`} opacity={o}>
            <circle r={size * flicker} fill={sp.color} opacity={0.28} />
            <circle r={Math.max(4, size * 0.35)} fill={sp.color} stroke="#120c08" strokeWidth={1.5} />
          </g>
        );
      })}
    </>
  );
};

// 本场和刚结束的上一场（淡出中）
const active = (frame: number) =>
  TIMING.filter((t) => frame >= t.start && frame < t.start + t.frames + 45);

// —— 油井大火的黑烟（S24 起）——
// 地图上的软边烟团（径向渐变的圆，不用实心圆）：每个地名周围几处火点，烟团从火点升起、变大、随风向东南飘、淡去。
// 烟团的相位按全片帧号算，跨场连续，不会在换场时重新冒；尺寸按底图像素（随镜头缩放），烟柱几十公里长。
export type Smoke = { at: string[]; k: number; from: number; to?: number };
const SMOKE_LIFE = 150;
const WIND: [number, number] = [0.85, 0.55]; // 东南（底图像素方向，已归一化附近）
const SmokeField: React.FC<{ sm: Smoke; t: SceneTiming; frame: number }> = ({ sm, t, frame }) => {
  const s = t.start + Math.round(sm.from * t.frames);
  // from = 0：承接上一场，一开场就是满的；没有 to：到本场结束为止（下一场接着冒，烟团位置连续）
  const e = sm.to !== undefined ? t.start + Math.round(sm.to * t.frames) : t.start + t.frames;
  const rise = sm.from > 0 ? 45 : 1;
  const fall = sm.to !== undefined ? 45 : 1;
  const env = interpolate(frame, [s - (sm.from > 0 ? 0 : 1), s + rise, e - fall, e], [0, 1, 1, 0], clamp) * sm.k;
  if (env <= 0) return null;
  const kmPx = 1000 / MAP.metersPerPixel;
  const puffs: React.ReactNode[] = [];
  sm.at.forEach((id, j) => {
    const [cx, cy] = place(id).xy;
    let seed = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 11);
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // 每处 4 个火点，散在地名周围约 12 km 内
    for (let f = 0; f < 4; f++) {
      const fx = cx + (rnd() - 0.5) * 24 * kmPx;
      const fy = cy + (rnd() - 0.5) * 24 * kmPx;
      // 每个火点 5 个烟团轮流上升
      for (let k = 0; k < 5; k++) {
        const phase = ((frame + (k * SMOKE_LIFE) / 5 + rnd() * 40 + j * 13) % SMOKE_LIFE) / SMOKE_LIFE;
        const drift = phase * 55 * kmPx;
        const r = (4 + phase * 16) * kmPx;
        const o = Math.sin(Math.PI * Math.min(1, phase * 1.15)) * 0.55 * env;
        puffs.push(
          <circle key={`${id}-${f}-${k}`} cx={fx + WIND[0] * drift} cy={fy + WIND[1] * drift} r={r} fill="url(#smokeGrad)" opacity={o} />,
        );
      }
      // 火点：小小的橙色光
      puffs.push(<circle key={`${id}-${f}-fire`} cx={fx} cy={fy} r={1.6 * kmPx} fill="#ff8a3c" opacity={0.8 * env} />);
    }
  });
  return <g>{puffs}</g>;
};

// —— 海面原油（S19）——
// 沿 path_ 路线晕染：几层宽窄不同的深褐色半透明粗线，从起点向下游逐渐铺开
export type Slick = { on: string; from: number; to: number };
const SlickField: React.FC<{ sl: Slick; t: SceneTiming; frame: number }> = ({ sl, t, frame }) => {
  const r = route(sl.on);
  const L = lengthOf(r.d);
  const p = interpolate(frame, [t.start + sl.from * t.frames, t.start + sl.to * t.frames], [0, 1], clamp);
  const fade = interpolate(frame, [t.start + t.frames, t.start + t.frames + 45], [1, 0], clamp);
  if (p <= 0 || fade <= 0) return null;
  const kmPx = 1000 / MAP.metersPerPixel;
  const N = 48;
  const pts = Array.from({ length: N + 1 }, (_, i) => getPointAtLength(r.d, (p * L * i) / N))
    .filter((q): q is { x: number; y: number } => !!q)
    .map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`)
    .join(" L");
  const d = "M" + pts;
  // 软边：整组模糊约 6 km，看起来是海面上晕开的一片，不是一根线
  return (
    <g opacity={fade}>
      <filter id="slickBlur" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation={6 * kmPx} />
      </filter>
      <g filter="url(#slickBlur)">
        {[
          [44, 0.28],
          [28, 0.35],
          [14, 0.4],
        ].map(([w, o], i) => (
          <path key={i} d={d} fill="none" stroke="#2e2116" strokeOpacity={o} strokeWidth={w * kmPx} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </g>
    </g>
  );
};

// —— 被占的城市（064、065）：势力色圆点，压在地名点下面（地名点是 Labels.tsx 的浅色小点）——
// story.ts 的 CITY_EVENTS：[地名, 场景, 本场比例, 势力 | null]；null = 撤出、失守（圆点淡出）。跨场一直保留，不随场景淡出。
// 屏幕上大小固定（半径 17 px）；易手时弹出一圈涟漪
type CityState = { f: number; owner: Owner | null };
const CITY_TL: Record<string, CityState[]> = (() => {
  const out: Record<string, CityState[]> = {};
  for (const [id, sc, frac, owner] of CITY_EVENTS) {
    const t = scene(sc);
    (out[id] ??= []).push({ f: t.start + Math.round(frac * t.frames), owner });
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.f - b.f);
  return out;
})();
const CITY_FADE = 15;

export const CityDots: React.FC<{ cam: Camera; frame: number }> = ({ cam, frame }) => (
  <>
    {Object.entries(CITY_TL).map(([id, tl]) => {
      let cur: Owner | null = null;
      let prev: Owner | null = null;
      let since = -Infinity;
      for (const s of tl) {
        if (frame < s.f) break;
        prev = cur;
        cur = s.owner;
        since = s.f;
      }
      const p = Math.min(1, (frame - since) / CITY_FADE);
      const shown = cur ?? (p < 1 ? prev : null);
      if (!shown) return null;
      const [x, y] = place(id).xy;
      // 087：圆点落在左上角署名、年份、图例一栏下面时压淡（推近关中时肃州等远处的点会钻到「制作：地图饼」底下）
      const [sx, sy] = toScreen([x, y], cam);
      const ui = sx < 480 && sy < 440 ? 0.15 : 1;
      const o = (cur ? p : 1 - p) * ui;
      const fill = FILL_COLORS[shown] ?? OWNER_COLORS[shown];
      return (
        <g key={id} transform={`translate(${x} ${y}) scale(${1 / cam.z})`} opacity={o}>
          <circle r={17} fill={fill} stroke="#120c08" strokeWidth={5} strokeOpacity={0.7} />
          <circle r={17} fill="none" stroke={OWNER_COLORS[shown]} strokeWidth={3} />
          {cur && p < 1 ? <circle r={17 + 26 * p} fill="none" stroke={OWNER_COLORS[shown]} strokeWidth={3} strokeOpacity={1 - p} /> : null}
        </g>
      );
    })}
  </>
);

export const MapEffects: React.FC<{ cam: Camera }> = ({ cam }) => {
  const frame = useCurrentFrame();
  return (
    <>
      <defs>
        <radialGradient id="smokeGrad">
          <stop offset="0%" stopColor="#141210" stopOpacity={0.95} />
          <stop offset="55%" stopColor="#1e1b18" stopOpacity={0.55} />
          <stop offset="100%" stopColor="#2a2622" stopOpacity={0} />
        </radialGradient>
      </defs>
      {active(frame).map((t) => (
        <g key={t.spec.id}>
          {(Array.isArray(t.spec.range) ? t.spec.range : t.spec.range ? [t.spec.range] : []).map((r, i) => (
            <RangeCircle key={`rg${i}`} r={r} t={t} frame={frame} cam={cam} />
          ))}
          {t.spec.sparks && <SparkField t={t} frame={frame} cam={cam} />}
          {t.spec.slick && <SlickField sl={t.spec.slick} t={t} frame={frame} />}
          {(t.spec.smoke ?? []).map((sm, i) => (
            <SmokeField key={`sm${i}`} sm={sm} t={t} frame={frame} />
          ))}
          {(t.spec.marks ?? []).map((m, i) => (
            <Marks key={i} m={m} t={t} frame={frame} cam={cam} />
          ))}
          {(typeof t.spec.ripple === "string" ? [t.spec.ripple] : t.spec.ripple ?? []).map((at, i) => (
            <Ripple key={at} at={at} delay={t.spec.rippleT?.[i] ?? i * 0.35} t={t} frame={frame} cam={cam} />
          ))}
          {sceneAssets(t.spec).map((a, i) => (
            <AssetGroup key={i} a={a} t={t} frame={frame} cam={cam} />
          ))}
        </g>
      ))}
    </>
  );
};

// 条形图（屏幕层，放在右侧，镜头焦点让到左边，见 camera.ts 的 CHART_SAFE）：鸦片箱数、兵力、赔款、伤亡
// from：出现（条形在 1.5 秒内长满）；to：淡出（tools/map/check_layout.mjs 按 from–to 把它当成面板）
export type Chart = {
  title: string;
  // 087 S38：lo 给出时画成区间条（0–lo 淡、lo–value 实），表示各家估计的上下限
  bars: { label: string; value: number; lo?: number; text: string; color: string }[];
  from: number;
  to: number;
  // 上缘位置（屏幕像素）；右上屏幕文字多、会压住图时往下挪
  top?: number;
};

export const ProductionChart: React.FC = () => {
  const frame = useCurrentFrame();
  const t = TIMING.find(
    (x) => x.spec.chart && frame >= x.start && frame < x.start + x.frames,
  );
  if (!t) return null;
  const c = t.spec.chart as NonNullable<SceneSpec["chart"]>;
  const s = t.start + Math.round(c.from * t.frames);
  const e = t.start + Math.round(c.to * t.frames);
  const end = t.start + t.frames;
  const show = interpolate(
    frame,
    [s - 12, s, Math.min(e, end) - 12, Math.min(e, end)],
    [0, 1, 1, 0],
    clamp,
  );
  const max = Math.max(...c.bars.map((b) => b.value));
  const W = 420;
  // 标签列宽：按最长的标签（每字约 31 像素）
  const labelW = Math.max(110, Math.max(...c.bars.map((b) => b.label.length)) * 31);
  const textW = 190;
  const boxW = labelW + W + textW + 36 * 2 + 18 * 2;
  // 条数多时（S25 八年）压低行高、往上挪，免得压到字幕
  const rowH = c.bars.length > 4 ? 46 : 64;
  const top = c.top ?? (c.bars.length > 4 ? 250 : 360);
  return (
    <div
      style={{
        position: "absolute",
        left: 1840 - boxW,
        top,
        width: boxW,
        padding: "26px 34px 30px",
        background: "rgba(10,12,16,0.78)",
        border: `1.5px solid ${GOLD}`,
        boxShadow: "0 12px 40px rgba(0,0,0,0.6)",
        opacity: show,
        fontFamily: FONT,
        color: "#efe4c8",
      }}
    >
      <div
        style={{ fontSize: 30, fontWeight: 700, color: GOLD, marginBottom: 18 }}
      >
        {c.title}
      </div>
      {c.bars.map((b, i) => {
        const grow = interpolate(frame, [s + i * 8, s + 45 + i * 8], [0, 1], {
          ...clamp,
          easing: (x) => 1 - Math.pow(1 - x, 3),
        });
        return (
          <div
            key={b.label}
            style={{
              display: "flex",
              alignItems: "center",
              height: rowH,
              gap: 18,
            }}
          >
            <div style={{ width: labelW, flex: "none", fontSize: 30, fontWeight: 700, whiteSpace: "nowrap" }}>
              {b.label}
            </div>
            <div
              style={{
                width: (W * b.value * grow) / max,
                height: rowH * 0.6,
                background:
                  b.lo !== undefined
                    ? `linear-gradient(to right, rgba(255,255,255,0.12) 0, rgba(255,255,255,0.12) ${(100 * b.lo) / b.value}%, ${b.color} ${(100 * b.lo) / b.value}%)`
                    : b.color,
                boxShadow: "inset 0 -6px 0 rgba(0,0,0,0.25)",
              }}
            />
            <div
              style={{
                fontSize: 30,
                fontWeight: 700,
                whiteSpace: "nowrap",
                opacity: grow > 0.85 ? 1 : 0,
              }}
            >
              {b.text}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// 计数器（屏幕层，左侧图例下方）：驻越美军、美国军事顾问人数。values 依次滚动到下一个数，到头后换成 text（如「16,000+」）
export type Counter = {
  label: string;
  values: number[];
  text?: string;
  // 065 S38：几种估计并列（同字号、同色，各带来源小字），代替大号数字
  rows?: { text: string; src: string; at?: number; dim?: boolean }[];
  // 上缘位置（屏幕像素，缺省 600）：多行时往上挪，免得压到字幕
  top?: number;
  // 左缘位置（缺省 100）：071 S26 全图镜头放到右侧（script.md「屏幕右侧小卡」）
  left?: number;
  from: number;
  to: number;
};

export const CounterBox: React.FC = () => {
  const frame = useCurrentFrame();
  const t = TIMING.find((x) => x.spec.counter && frame >= x.start && frame < x.start + x.frames);
  if (!t) return null;
  const c = t.spec.counter as Counter;
  const s = t.start + Math.round(c.from * t.frames);
  const e = t.start + Math.round(c.to * t.frames);
  const end = t.start + t.frames;
  // 054：到 from 才出现（之前一直显示 0 看着像没数）；到 to 后再留 1.5 秒
  const hide = Math.min(end, e + 45);
  const show = interpolate(frame, [s - 12, s, hide - 12, hide], [0, 1, 1, 0], clamp);
  const n = c.values.length;
  let v = c.values[0];
  if (n > 1) {
    const p = interpolate(frame, [s, e], [0, n - 1], clamp);
    const i = Math.min(Math.floor(p), n - 2);
    const q = 1 - Math.pow(1 - (p - i), 3);
    v = c.values[i] + (c.values[i + 1] - c.values[i]) * q;
  }
  // 只有一个数（伤亡卡片）：直接显示文字
  const done = (frame >= e || n === 1) && c.text;
  return (
    <div
      style={{
        position: "absolute",
        left: c.left ?? 100,
        // 图例最多 6 行（到 y≈560），留出间距（S26 原来贴着图例）
        top: c.top ?? 600,
        padding: "14px 26px 16px",
        background: "rgba(10,12,16,0.72)",
        borderLeft: `5px solid ${GOLD}`,
        opacity: show,
        fontFamily: FONT,
        color: "#efe4c8",
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 700 }}>{c.label}</div>
      {c.rows ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          {c.rows.map((r, i) =>
            // 066：带 at 的行到时才占位置（框随之长高），之前不留空白
            r.at !== undefined && frame < t.start + r.at * t.frames ? null : (
            <div key={i} style={{ opacity: interpolate(frame, r.at !== undefined ? [t.start + r.at * t.frames, t.start + r.at * t.frames + 12] : [s + i * 20, s + i * 20 + 12], [0, 1], clamp) }}>
              <div style={{ fontSize: r.dim ? 32 : 40, fontWeight: 900, color: r.dim ? "#b9b1a0" : "#f6e7bd" }}>{r.text}</div>
              {r.src ? <div style={{ fontSize: 22, fontWeight: 700, color: "#cfc3a4" }}>{r.src}</div> : null}
            </div>
          ))}
        </div>
      ) : <div style={{ fontSize: 60, fontWeight: 900, color: "#f6e7bd", fontVariantNumeric: "tabular-nums" }}>
        {done ? c.text : Math.round(v).toLocaleString("en-US")}
      </div>}
    </div>
  );
};
