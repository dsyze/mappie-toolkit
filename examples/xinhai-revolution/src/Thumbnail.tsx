import { AbsoluteFill, useCurrentFrame } from "remotion";
import { FONT } from "./fonts";
import { Camera, cameraAt, toScreen } from "./map/camera";
import { MAP, place } from "./map/data";
import { MapView } from "./XinhaiRevolution";
import { GOLD } from "./story";

// 封面：取正片某一帧的地图画面（含地图层的黑幕火焰等素材），叠大号标题。每种语言单独写标题，按目标平台的搜索习惯来，不逐字翻译。
// 合成与正片等长，用 --frame 选帧（不用 Freeze：Freeze 下地名和素材里的 Sequence 不出画）。流程见 docs/AUTHORITY.md「封面」。
// npx remotion still Thumbnail out/thumb-en.png --scale=0.6667 --frame=5000 \
//   --props='{"lang":"en","title":"…","subtitle":"…"}'
// side：标题放哪一侧，避开画面主体（默认左）；subtitle 里可用 \n 换行
// zoom：在这一帧镜头的基础上缩放（小于 1 拉远，看到更大范围）；pin：缩放时钉住不动的地名（默认画面中心）；pan：再平移画面 [x, y]（屏幕像素，正值地图右移/下移）；full：整张底图（最广的视角，忽略这一帧的镜头）；dy：标题块下移（像素）
// crop：竖版封面（抖音 3:4、9:16）。地图层固定按 1920×1080 画，所以竖版在画面正中划出一个竖窗口排版，
//   高倍率渲染后用 ffmpeg 裁出窗口，不放大、不损画质（命令见 AUTHORITY）。窗口外的内容会被裁掉。
export type ThumbProps = {
  title: string;
  subtitle?: string;
  side?: "left" | "right";
  zoom?: number;
  pin?: string;
  pan?: [number, number];
  full?: boolean;
  dy?: number;
  // "4:3"：B 站横封面（1440×1080），版式同横版，标题排进正中 1440 宽的窗口；倍率 1 渲完裁出
  crop?: "3:4" | "9:16" | "4:3";
  // 竖版标题放窗口上方还是下方（默认下方：地图北边通常是主体）
  vpos?: "top" | "bottom";
};

// 竖窗口宽度（高度都是 1080）
export const CROP_W = { "3:4": 810, "9:16": 607.5, "4:3": 1440 } as const;

const zoomed = (cam: Camera, zoom: number, pin?: string): Camera => {
  if (zoom === 1 && !pin) return cam;
  const z = cam.z * zoom;
  if (!pin) return { ...cam, z };
  // 地名在屏幕上的位置保持不变：(x - cx') * z' = (x - cx) * z
  const [x, y] = place(pin).xy;
  const [sx, sy] = toScreen([x, y], cam);
  return { cx: x - (sx - 960) / z, cy: y - (sy - 540) / z, z };
};

export const Thumbnail: React.FC<ThumbProps> = ({ title, subtitle, side = "left", zoom = 1, pin, pan = [0, 0], full = false, dy = 0, crop, vpos = "bottom" }) => {
  const frame = useCurrentFrame();
  const base = full ? { cx: MAP.width / 2, cy: MAP.height / 2, z: 1920 / MAP.width } : cameraAt(frame);
  const c = zoomed(base, zoom, pin);
  const cam = { ...c, cx: c.cx - pan[0] / c.z, cy: c.cy - pan[1] / c.z };
  const titleStyle = { fontWeight: 900, lineHeight: 1.0, whiteSpace: "pre-line", color: GOLD, textShadow: "0 6px 24px rgba(0,0,0,0.9)" } as const;
  const subStyle = { fontWeight: 700, lineHeight: 1.2, whiteSpace: "pre-line", color: "#f3ead2", textShadow: "0 4px 16px rgba(0,0,0,0.9)" } as const;

  if (crop && crop !== "4:3") {
    // 竖版：标题在窗口上方或下方居中，同侧压暗
    const w = CROP_W[crop];
    const k = w / 810;
    const top = vpos === "top";
    return (
      <AbsoluteFill style={{ backgroundColor: "#07090c" }}>
        <MapView cam={cam} />
        <AbsoluteFill style={{ background: `linear-gradient(to ${top ? "bottom" : "top"}, rgba(5,6,10,0.92) 0%, rgba(5,6,10,0.65) 24%, rgba(5,6,10,0) 50%)` }} />
        <div style={{ position: "absolute", left: 960 - w / 2 + 30, width: w - 60, ...(top ? { top: 70 + dy } : { bottom: 80 - dy }), display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 22 * k, fontFamily: FONT }}>
          <div style={{ ...titleStyle, fontSize: 132 * k }}>{title}</div>
          {subtitle ? <div style={{ ...subStyle, fontSize: 52 * k }}>{subtitle}</div> : null}
        </div>
      </AbsoluteFill>
    );
  }

  // 4:3 窗口左右各收进 240 px，渐变和标题都排在窗口里
  const inset = crop === "4:3" ? (1920 - CROP_W["4:3"]) / 2 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "#07090c" }}>
      <MapView cam={cam} />
      <AbsoluteFill style={{ left: inset, right: inset, background: `linear-gradient(to ${side === "left" ? "right" : "left"}, rgba(5,6,10,0.88) 0%, rgba(5,6,10,0.55) 45%, rgba(5,6,10,0) 75%)` }} />
      <div style={{ position: "absolute", [side]: 110 + inset, alignItems: side === "left" ? "flex-start" : "flex-end", textAlign: side, top: dy, bottom: -dy, width: inset ? 900 : 1050, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, fontFamily: FONT }}>
        <div style={{ ...titleStyle, fontSize: 150 }}>{title}</div>
        {subtitle ? <div style={{ ...subStyle, lineHeight: 1.15, fontSize: 64 }}>{subtitle}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
