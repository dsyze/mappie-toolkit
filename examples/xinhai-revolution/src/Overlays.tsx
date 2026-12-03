import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { FONT } from "./fonts";
import { LANG, UI } from "./lang";
import { Camera, VIEW_H, VIEW_W } from "./map/camera";
import { MAP, routeWindow } from "./map/data";
import { FIRST_ASSETS, Glyph, assetName } from "./map/Effects";
import { ownerAt } from "./map/owners";
import { MEDIA } from "./Media";
import {
  FPS,
  GOLD,
  HERO,
  HATCHED,
  HERO_RENAME,
  OWNER_COLORS,
  OWNER_EDGE,
  LEGEND_HIDE,
  OWNER_NAMES,
  Owner,
  Placeholder,
  SceneTiming,
  TIMING,
  MAIN_END,
  VOICE,
  scene,
  sceneAt,
} from "./story";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SHADOW = "0 2px 6px rgba(0,0,0,0.9), 0 0 30px rgba(0,0,0,0.6)";
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);

export const YearCounter: React.FC = () => {
  const frame = useCurrentFrame();
  const frames: number[] = [];
  const years: number[] = [];
  TIMING.forEach((t, i) => {
    frames.push(t.start + (i === 0 ? 0 : 6), t.start + 36);
    years.push(i === 0 ? t.spec.year : TIMING[i - 1].spec.year, t.spec.year);
  });
  const year = Math.round(interpolate(frame, frames, years, { ...clamp, easing: outExpo }));
  return (
    <div
      style={{
        position: "absolute",
        left: 100,
        top: 100,
        fontFamily: FONT,
        color: "#f3ead2",
        textShadow: SHADOW,
        opacity: interpolate(frame, [60, 90], [0, 1], clamp),
      }}
    >
      {/* 账号署名 */}
      <div style={{ fontSize: 34, fontWeight: 700, color: "#efe6cf", letterSpacing: "0.08em" }}>{UI.brand}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: -8 }}>
        <span style={{ fontSize: 110, fontWeight: 900, color: GOLD, fontVariantNumeric: "tabular-nums" }}>{year}</span>
        {UI.yearSuffix ? <span style={{ fontSize: 44, fontWeight: 700 }}>{UI.yearSuffix}</span> : null}
      </div>
    </div>
  );
};

// 「补注」：旁白没讲、由地图补充的内容，用冷灰蓝色和虚线与正文区分
const ASIDE = "#a9bccd";
const ASIDE_TEXT = "#dde6ee";

// 屏幕文字：本场的若干条依次出现，停在右上
export const Notes: React.FC = () => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  const notes = t.spec.notes;
  const lead = 8;
  return (
    <div style={{ position: "absolute", right: 100, top: 100, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 14, fontFamily: FONT }}>
      {notes.map((n, i) => {
        const aside = typeof n !== "string";
        const s = t.start + lead + Math.round(((t.frames - lead) * i) / Math.max(notes.length, 1) * 0.8);
        const o = interpolate(frame, [s, s + 15, t.start + t.frames - 12, t.start + t.frames], [0, 1, 1, 0], clamp);
        if (o <= 0) return null;
        return (
          <div
            key={i}
            style={{
              opacity: o,
              translate: `${interpolate(frame, [s, s + 20], [30, 0], { ...clamp, easing: outExpo })}px 0`,
              display: "flex",
              alignItems: "center",
              gap: 14,
              fontSize: aside ? 40 : 46,
              fontWeight: 900,
              // 长补注折行，不往左压到年份栏（用户 2026-10-23 指出 S36）
              maxWidth: 1150,
              lineHeight: 1.3,
              textWrap: "balance",
              color: aside ? ASIDE_TEXT : "#f6e7bd",
              padding: "10px 26px",
              background: "linear-gradient(to left, rgba(10,8,6,0.82), rgba(10,8,6,0.5))",
              borderRight: aside ? `5px dashed ${ASIDE}` : `5px solid ${GOLD}`,
              textShadow: SHADOW,
              letterSpacing: "0.04em",
            }}
          >
            {aside ? (
              <span style={{ fontSize: 22, fontWeight: 700, color: ASIDE, border: `1.5px solid ${ASIDE}`, padding: "1px 8px", letterSpacing: "0.1em", textShadow: "none", flexShrink: 0, whiteSpace: "nowrap" }}>
                {UI.aside}
              </span>
            ) : null}
            {aside ? n.text : n}
          </div>
        );
      })}
    </div>
  );
};

const CaptionLine: React.FC<{ text: string; opacity: number }> = ({ text, opacity }) => (
  <div
    style={{
      position: "absolute",
      left: 160,
      right: 160,
      bottom: 92,
      textAlign: "center",
      fontFamily: FONT,
      fontSize: 50,
      fontWeight: 700,
      color: "#f7f0de",
      textShadow: "0 2px 4px rgba(0,0,0,1), 0 0 16px rgba(0,0,0,0.9)",
      // 英文字幕最多两行（断句在 generate_voiceover.py 里做）
      ...(LANG === "en" ? { lineHeight: 1.15 } : {}),
      opacity,
    }}
  >
    {text}
  </div>
);

export const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  const vo = VOICE[t.spec.id];
  const sec = (frame - t.voiceFrom) / FPS;
  const cap = vo.captions.find((c) => sec >= c.start && sec < c.end + 0.15);
  const line = cap ? <CaptionLine text={cap.text} opacity={1} /> : null;
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260, background: "linear-gradient(to top, rgba(5,6,10,0.75), rgba(5,6,10,0))" }} />
      {line}
    </>
  );
};

// 图例：画面中当前存在的势力；下方列出本场首次出现的装备（图标 + 名称），只在这一场显示
export const Legend: React.FC<{ cam: Camera }> = ({ cam }) => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  const gear = FIRST_ASSETS[t.spec.id] ?? [];
  const gearShow = interpolate(frame, [t.start + 10, t.start + 25, t.start + t.frames - 12, t.start + t.frames], [0, 1, 1, 0], clamp);
  // 只列画面内看得到的势力
  const hw = VIEW_W / 2 / cam.z;
  const hh = VIEW_H / 2 / cam.z;
  const present = new Set<Owner>();
  for (const r of MAP.regions) {
    const [x0, y0, x1, y1] = r.bbox;
    if (x1 < cam.cx - hw || x0 > cam.cx + hw || y1 < cam.cy - hh || y0 > cam.cy + hh) continue;
    present.add(ownerAt(r.id, frame).owner);
  }
  // 054：法国、西班牙没有色块，本场的箭头、舰船、兵种框出现了就列进图例（S22 起「法国」）
  for (const l of MAP.lines) if (l.scene === t.spec.id && !l.id.startsWith("path_") && frame >= routeWindow(l).s) present.add(l.owner);
  for (const a of t.spec.assets ?? []) present.add(a.owner);
  for (const m of t.spec.marks ?? []) if (m.kind === "unit" && m.owner) present.add(m.owner);
  // 图例顺序即 OWNER_COLORS 的顺序
  const order = (Object.keys(OWNER_COLORS) as Owner[]).filter((o) => o !== "other" && !LEGEND_HIDE.includes(o));
  const rename = HERO_RENAME && scene(HERO_RENAME.scene);
  // 改名（054：S11《独立宣言》以前「十三个殖民地」，以后「美利坚合众国」）：HERO_RENAME.owner 缺省为 HERO
  const renamed = HERO_RENAME?.owner ?? HERO;
  const nameOf = (o: Owner) =>
    HERO_RENAME && rename && o === renamed && frame < rename.start + HERO_RENAME.frac * rename.frames
      ? HERO_RENAME.before
      : OWNER_NAMES[o];
  return (
    <div
      style={{
        position: "absolute",
        left: 100,
        top: 290,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        fontFamily: FONT,
        fontSize: 28,
        fontWeight: 700,
        color: "#efe6cf",
        textShadow: SHADOW,
        opacity: interpolate(frame, [60, 90], [0, 1], clamp),
      }}
    >
      {order
        .filter((o) => present.has(o))
        .map((o) => (
          <div key={o} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 26,
                height: 18,
                backgroundColor: OWNER_COLORS[o],
                // 占领区：和地图上一样加细斜线
                backgroundImage: HATCHED.includes(o)
                  ? "repeating-linear-gradient(135deg, rgba(40,10,5,0.55) 0 2px, transparent 2px 6px)"
                  : undefined,
                border: OWNER_EDGE[o] ? `3px solid ${OWNER_EDGE[o]}` : "1.5px solid rgba(0,0,0,0.7)",
              }}
            />
            {nameOf(o)}
          </div>
        ))}
      {gear.length > 0 && gearShow > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 8, opacity: gearShow, fontSize: 26 }}>
          {gear.map((g) => (
            <div key={g.icon} style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: -6 }}>
              <svg width={38} height={38} viewBox="-19 -19 38 38" style={{ overflow: "visible", flex: "none" }}>
                <Glyph id={g.icon} size={34} color={OWNER_COLORS[g.owner]} heading={g.icon.startsWith("helo") ? -90 : 0} frame={frame} />
              </svg>
              {assetName(g.icon)}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
};

// AI 素材占位框：画中画小框（叙事镜头）或叠加元素框，标出素材 ID、画面描述和所需秒数
const PIP = { right: 80, bottom: 200, width: 800, height: 450 };

const PlaceholderBox: React.FC<{ ph: Placeholder; t: SceneTiming; frame: number }> = ({ ph, t, frame }) => {
  const s = t.start + Math.round(ph.at[0] * t.frames);
  const e = t.start + Math.round(ph.at[1] * t.frames);
  const o = interpolate(frame, [s, s + 10, e - 10, e], [0, 1, 1, 0], clamp);
  if (o <= 0) return null;
  const pip = ph.kind === "pip";
  const enter = interpolate(frame, [s, s + 16], [0, 1], { ...clamp, easing: outExpo });
  return (
    <div
      style={{
        position: "absolute",
        ...PIP,
        ...(pip ? {} : { width: 560, height: 315, right: 80 + 120, bottom: 200 + 68 }),
        backgroundColor: pip ? "#3a3a3a" : "rgba(70,70,70,0.85)",
        border: pip ? `3px solid ${GOLD}` : "3px dashed #bdbdbd",
        boxShadow: pip ? "0 12px 40px rgba(0,0,0,0.7)" : undefined,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        gap: 12,
        fontFamily: FONT,
        color: "#e8e8e8",
        textAlign: "center",
        padding: 30,
        opacity: o,
        scale: 0.92 + 0.08 * enter,
        transformOrigin: "100% 100%",
      }}
    >
      <div style={{ fontSize: pip ? 60 : 46, fontWeight: 900, letterSpacing: "0.06em" }}>{ph.id}</div>
      <div style={{ fontSize: pip ? 30 : 26, fontWeight: 700, maxWidth: pip ? 720 : 500 }}>{ph.desc}</div>
      <div style={{ fontSize: 22, color: "#a8a8a8" }}>
        {pip ? "画中画" : "叠加元素"} · 占位 · 需 {((e - s) / FPS).toFixed(1)} 秒
      </div>
    </div>
  );
};

export const Placeholders: React.FC = () => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  return <>{t.spec.ph?.filter((ph) => !MEDIA[ph.id]).map((ph) => <PlaceholderBox key={ph.id} ph={ph} t={t} frame={frame} />)}</>;
};

// 正式配音引擎：中文 fish-speech（本机 fish、Fish 官网 fishweb / fishcloud），英文 Azure
const FINAL_ENGINES = new Set(["fish", "fishweb", "fishcloud", "azure"]);

// 动态分镜标识：场景号 + 时间码，方便审阅时指认
export const AnimaticTag: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame >= MAIN_END) return null;
  const t = sceneAt(frame);
  const sec = frame / FPS;
  const tc = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  return (
    <div
      style={{
        position: "absolute",
        left: 24,
        bottom: 20,
        fontFamily: "monospace",
        fontSize: 22,
        color: "rgba(255,255,255,0.75)",
        backgroundColor: "rgba(0,0,0,0.55)",
        padding: "4px 10px",
      }}
    >
      动态分镜 · {t.spec.id} · {tc}{FINAL_ENGINES.has(VOICE[t.spec.id].engine ?? "") ? "" : " · 临时配音"}{LANG === "en" ? " · EN" : ""}
    </div>
  );
};

export const FilmLook: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.6) 100%)" }} />
      <AbsoluteFill
        style={{
          backgroundColor: "black",
          opacity: interpolate(frame, [0, 25, MAIN_END - 40, MAIN_END], [1, 0, 0, 1], clamp),
        }}
      />
    </>
  );
};

// 屏幕中央的大字（064、065：S01「天京」、S02 本期问题）：story.ts 的 title，at 为本场里出现的起止（占比例）。
// 只在镜头拉开、地名稀少时用，几秒后淡去
export const CenterTitle: React.FC = () => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  const c = t.spec.title;
  if (!c) return null;
  const s = t.start + Math.round(c.at[0] * t.frames);
  const e = t.start + Math.round(c.at[1] * t.frames);
  const o = interpolate(frame, [s, s + 15, e - 15, e], [0, 1, 1, 0], clamp);
  if (o <= 0) return null;
  const k = interpolate(frame, [s, s + 30], [0.94, 1], { ...clamp, easing: outExpo });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", pointerEvents: "none" }}>
      <div
        style={{
          opacity: o,
          scale: k,
          fontFamily: FONT,
          textAlign: "center",
          padding: "24px 60px",
          background: "radial-gradient(ellipse at center, rgba(8,8,10,0.62), rgba(8,8,10,0) 72%)",
          textShadow: SHADOW,
          maxWidth: 1400,
        }}
      >
        {c.sub ? <div style={{ fontSize: 40, fontWeight: 700, color: "#efe6cf", letterSpacing: "0.08em", marginBottom: 10 }}>{c.sub}</div> : null}
        {/* 087：片名长（8 字）时大字缩到 120，免得折行 */}
        <div style={{ fontSize: c.big ? (c.text.length > 4 ? 120 : 150) : 60, fontWeight: 900, color: c.big ? GOLD : "#f6e7bd", letterSpacing: c.big ? "0.2em" : "0.04em", lineHeight: 1.25 }}>
          {c.text}
        </div>
      </div>
    </AbsoluteFill>
  );
};
