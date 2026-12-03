import { interpolate, useCurrentFrame } from "remotion";
import INSET from "./data/inset.json";
import { FONT } from "./fonts";
import { Camera, VIEW_W } from "./map/camera";
import { MAP } from "./map/data";
import { ownerAt } from "./map/owners";
import { FILL_COLORS, FILL_OPACITY, GOLD, Pointer, sceneAt } from "./story";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SHADOW = "0 2px 4px rgba(0,0,0,0.9), 0 0 14px rgba(0,0,0,0.7)";

// 「南海诸岛」附图框（AUTHORITY §14 第 3 条：画面出现中国全境时，南海诸岛不能缺）。
// 数据见 data/build_inset.py：陆地 Natural Earth 中国视角版，断续线取自然资源部标准地图 GS(2023)2762号矢量化结果的海上部分。
// 镜头拉到全图（画面宽 ≥ 约 5500 km）时淡入，推近时淡出；放在左下角（全图里左下是印度、巴基斯坦一带，不压中国境内；
// 右下角留给画中画：S01、S05 全图时右下有照片）。
const SHOW_KM: [number, number] = [4600, 5600];
const BOX = { left: 100, bottom: 200 };

type InsetData = { w: number; h: number; china: string; tw: string; other: string; dash: string; islands: { name: string; label: [number, number]; dots: [number, number][] }[] };
const D = INSET as unknown as InsetData;

export const viewKm = (cam: Camera) => (VIEW_W / cam.z) * MAP.metersPerPixel / 1000;

export const SouthChinaSeaInset: React.FC<{ cam: Camera }> = ({ cam }) => {
  const frame = useCurrentFrame();
  const o = interpolate(viewKm(cam), SHOW_KM, [0, 1], clamp);
  if (o <= 0) return null;
  const qg = FILL_COLORS.qg ?? "#b9ae99";
  // 070：台湾、澎湖跟主图台湾色块同色（1895 年以后日本色）
  const twId = MAP.regions.find((r) => r.id.startsWith("tw"))?.id;
  const twOwner = twId ? ownerAt(twId, frame).owner : "qg";
  const twFill = FILL_COLORS[twOwner] ?? qg;
  const twOp = FILL_OPACITY[twOwner] ?? 0.16;
  // 071：大陆部分跟主图直隶色块同色（清帝退位以后浅中性色）
  const cnId = MAP.regions.find((r) => r.id.startsWith("zl"))?.id;
  const cnOwner = cnId ? ownerAt(cnId, frame).owner : "qg";
  const cnFill = FILL_COLORS[cnOwner] ?? qg;
  const cnOp = FILL_OPACITY[cnOwner] ?? 0.16;
  return (
    <div
      style={{
        position: "absolute",
        left: BOX.left,
        bottom: BOX.bottom,
        width: D.w,
        height: D.h,
        opacity: o,
        background: "#13202c",
        border: "2px solid #d8cfb6",
        boxShadow: "0 6px 24px rgba(0,0,0,0.6)",
        overflow: "hidden",
      }}
    >
      <svg width={D.w} height={D.h} viewBox={`0 0 ${D.w} ${D.h}`} style={{ position: "absolute", inset: 0 }}>
        <path d={D.other} fill="#2c3238" stroke="#7d8790" strokeOpacity={0.5} strokeWidth={0.6} />
        <path d={D.china} fill="#3b3a33" />
        <path d={D.china} fill={cnFill} fillOpacity={cnOp * 2.2} stroke="#e8dcb8" strokeOpacity={0.6} strokeWidth={0.6} />
        <path d={D.tw} fill="#3b3a33" />
        <path d={D.tw} fill={twFill} fillOpacity={twOp * 2.2} stroke="#e8dcb8" strokeOpacity={0.6} strokeWidth={0.6} />
        <path d={D.dash} fill="none" stroke="#e6d9b8" strokeWidth={1.6} strokeLinecap="round" />
        {D.islands.map((i) => (
          <g key={i.name}>
            {i.dots.map(([x, y], k) => (
              <circle key={k} cx={x} cy={y} r={1.6} fill="#e6d9b8" />
            ))}
          </g>
        ))}
      </svg>
      {D.islands.map((i) => (
        <div
          key={i.name}
          style={{
            position: "absolute",
            left: i.label[0] + 5,
            top: i.label[1] - 9,
            fontFamily: FONT,
            fontSize: 13,
            fontWeight: 700,
            color: "#efe6cf",
            textShadow: SHADOW,
            whiteSpace: "nowrap",
          }}
        >
          {i.name}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          right: 6,
          bottom: 4,
          padding: "1px 6px",
          fontFamily: FONT,
          fontSize: 17,
          fontWeight: 900,
          color: "#f3ead2",
          background: "rgba(10,12,16,0.75)",
          border: "1px solid #d8cfb6",
        }}
      >
        南海诸岛
      </div>
    </div>
  );
};

// 画外指向标签：屏幕坐标固定，箭头指向画外（圣彼得堡在底图以外）
export const Pointers: React.FC = () => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  return (
    <>
      {(t.spec.pointers ?? []).map((p: Pointer, i) => {
        const s = t.start + Math.round(p.from * t.frames);
        const e = t.start + Math.round((p.to ?? 1) * t.frames);
        const o = interpolate(frame, [s, s + 15, e - 12, e], [0, 1, 1, 0], clamp);
        if (o <= 0) return null;
        const arrow = p.dir === "right" ? "→" : p.dir === "up" ? "↑" : p.dir === "down" ? "↓" : "←";
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: p.x,
              top: p.y,
              opacity: o,
              fontFamily: FONT,
              fontSize: 34,
              fontWeight: 900,
              color: GOLD,
              textShadow: SHADOW,
              letterSpacing: "0.04em",
              translate: `${interpolate(frame, [s, s + 20], [16, 0], clamp)}px 0`,
            }}
          >
            {p.dir === "right" ? `${p.text} ${arrow}` : `${arrow} ${p.text}`}
            <span style={{ fontSize: 22, fontWeight: 700, color: "#cfc3a4", marginLeft: 10 }}>（画外）</span>
          </div>
        );
      })}
    </>
  );
};
