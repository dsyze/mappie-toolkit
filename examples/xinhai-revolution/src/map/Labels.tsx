import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { FONT } from "../fonts";
import { EN } from "../i18n/en";
import { LANG } from "../lang";
import { GOLD, SceneSpec, TIMING, placeRef, scene, sceneAt } from "../story";
import { Camera, toScreen } from "./camera";
import { place } from "./data";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SHADOW = "0 2px 4px rgba(0,0,0,0.9), 0 0 18px rgba(0,0,0,0.75)";

// 地名改名：本片没有（今名补注、「同州府（大荔）」等用 story.ts 的 relabel）
const RENAMES: Record<string, { scene: string; frac: number; name: string }> = {};
// 一直显示的核心城市（出现后）：本片没有
const PERSISTENT: Record<string, string> = {};
// 集中营（camp）：本片没有；保留 004 的样式代码
const CAMP_LIBERATED = "S01";
// 加大加金的地名：本片没有
const CAPITALS = new Set<string>([]);
// 挤在一起的地名改放位置（默认在点的右边）：above = 点的正上方；left = 点的左边；dy = 上下挪（像素）
const LABEL_POS: Record<string, { above?: true; left?: true; dy?: number }> = {
  // 087：几处只隔十几二十公里的地名错开
  lintong: { above: true },
  chaoyi: { above: true },
  wangge: { left: true },
  lingzhou: { above: true },
  jiayuguan: { left: true },
  xiaoxia: { above: true },
  huaping: { left: true },
  taizisi: { above: true },
};

// 本场里这个地名的标签放哪边；本场没有这个地名的标签时返回 null（Effects 的兵力框据此让开）
export const labelPosOf = (id: string, spec: SceneSpec): { above?: true; left?: true; dy?: number } | null => {
  if (!(spec.places ?? []).some((p) => placeRef(p).id === id)) return null;
  return spec.labelPos?.[id] ?? LABEL_POS[id] ?? {};
};

// 英文版查文字表，没有的回退为中文
const baseName = (id: string) => (LANG === "en" ? EN.places[id] : undefined) ?? place(id).name;
const renamed = (id: string) => (LANG === "en" ? EN.renames[id] : undefined) ?? RENAMES[id].name;

const nameAt = (id: string, frame: number) => {
  // 本场的改写（story.ts 的 relabel：广州「林则徐 → 琦善」、北京「严禁」），取已经到时的最后一条
  const cur = sceneAt(frame);
  const rl = (cur.spec.relabel ?? []).filter((x) => x.id === id && frame >= cur.start + (x.from ?? 0) * cur.frames);
  if (rl.length) return rl[rl.length - 1].text;
  const r = RENAMES[id];
  if (!r) return baseName(id);
  const t = scene(r.scene);
  return frame >= t.start + r.frac * t.frames ? renamed(id) : baseName(id);
};

const visibility = (id: string, frame: number) => {
  let v = 0;
  for (const t of TIMING) {
    for (const ref of (t.spec.places ?? []).map(placeRef)) {
      if (ref.id !== id) continue;
      // 带时间窗的地名：本场 from–to 之间显示（镜头在本场里换了位置）
      const a = t.start + Math.round(ref.from * t.frames);
      const b = t.start + Math.round(ref.to * t.frames);
      v = Math.max(v, interpolate(frame, [a + (ref.from > 0 ? 0 : 10), a + (ref.from > 0 ? 15 : 30), b, b + 12], [0, 1, 1, 0], clamp));
    }
  }
  const p = PERSISTENT[id];
  if (p) v = Math.max(v, 0.75 * interpolate(frame, [scene(p).start + 20, scene(p).start + 40], [0, 1], clamp));
  return v;
};

const IDS = Array.from(new Set(TIMING.flatMap((t) => (t.spec.places ?? []).map((p) => placeRef(p).id))));

// 本帧可见的地名（屏幕坐标）。Labels 画地名、tools/map/check_layout.mjs 查文字重叠都用它
export type VisibleLabel = { id: string; x: number; y: number; text: string; v: number; kind: string; capital: boolean; pos?: (typeof LABEL_POS)[string] };
export const visibleLabels = (frame: number, cam: Camera): VisibleLabel[] => {
  const out: VisibleLabel[] = [];
  for (const id of IDS) {
    const v0 = visibility(id, frame);
    if (v0 <= 0) continue;
    const p = place(id);
    const [x, y] = toScreen(p.xy, cam);
    // 落进底部字幕区的地名淡出（全景时沙姆沙伊赫贴着画面下缘，用户 2026-10-23 指出）
    const v = v0 * interpolate(y, [915, 945], [1, 0], clamp);
    if (v <= 0) continue;
    const cur = sceneAt(frame);
    out.push({ id, x, y, text: nameAt(id, frame), v, kind: p.kind, capital: CAPITALS.has(id), pos: cur.spec.labelPos?.[id] ?? LABEL_POS[id] });
  }
  return out;
};

export const Labels: React.FC<{ cam: Camera }> = ({ cam }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ fontFamily: FONT }}>
      {visibleLabels(frame, cam).map(({ id, x, y, v, capital, pos }) => {
        const p = place(id);
        const battle = p.kind === "battle";
        if (p.kind === "sea") {
          // 海域名：不打点，斜体浅蓝，居中；066 省名（id 以 prov_ 开头）：不打点，浅色正体、字距大
          const prov = id.startsWith("prov_");
          return (
            <div
              key={id}
              style={{
                position: "absolute",
                left: x,
                top: y + (pos?.dy ?? 0),
                translate: "-50% -50%",
                opacity: v * 0.85,
                whiteSpace: "nowrap",
                fontSize: prov ? 36 : 32,
                fontWeight: prov ? 900 : 700,
                fontStyle: prov ? "normal" : "italic",
                letterSpacing: prov ? 12 : 6,
                color: prov ? "#efe2bd" : "#a9cbe0",
                textShadow: SHADOW,
              }}
            >
              {nameAt(id, frame)}
            </div>
          );
        }
        const island = p.kind === "island";
        const camp = p.kind === "camp";
        const freed = camp && frame >= scene(CAMP_LIBERATED).start;
        return (
          <div key={id} style={{ position: "absolute", left: x, top: y, opacity: v }}>
            <div
              style={{
                position: "absolute",
                width: capital ? 20 : 14,
                height: capital ? 20 : 14,
                translate: "-50% -50%",
                rotate: battle || capital ? "45deg" : "0deg",
                borderRadius: battle || capital ? 2 : "50%",
                // 岛屿：空心圈
                backgroundColor: island ? "transparent" : camp ? "#7a1f18" : battle ? "#e05a3c" : capital ? GOLD : "#f3ead2",
                border: island ? "3px solid #f3ead2" : freed ? `3px solid ${GOLD}` : "2px solid #120c08",
                boxShadow: "0 0 10px rgba(0,0,0,0.8)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: pos?.above ? 0 : pos?.left ? -18 : 18,
                top: pos?.above ? -14 : (pos?.dy ?? 0),
                translate: pos?.above ? "-50% -100%" : pos?.left ? "-100% -50%" : "0 -50%",
                whiteSpace: "nowrap",
                fontSize: capital ? 40 : 34,
                fontWeight: capital ? 900 : 700,
                color: capital ? "#f0d58c" : camp ? "#d8b8ae" : "#efe6cf",
                textShadow: SHADOW,
              }}
            >
              {nameAt(id, frame)}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
