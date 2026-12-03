import { Video } from "@remotion/media";
import { Easing, Img, interpolate, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Camera, toScreen } from "./map/camera";
import { place } from "./map/data";
import { FONT } from "./fonts";
import { GOLD, Placeholder, SceneTiming, sceneAt } from "./story";

// 已交付的 AI 素材（scripts/prepare_assets.py 生成到 public/media/）。不在表里的 ID 仍显示占位框。
// 全部静音：全片只有旁白。
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
// 视频素材都裁成 9.5 秒（AUTHORITY §7.1）。窗口比它长时（例如英文配音更长）按比例放慢，不让画面停在最后一帧
const CLIP_SEC = 9.5;
const FPS = 30;

type Overlay =
  // 透明图：固定在屏幕上的位置
  | { type: "image"; file: string; box: { right: number; top?: number; bottom?: number; width: number }; tilt?: number; drift?: number }
  // 绿幕（已抠成透明 WebM）
  | { type: "alpha"; file: string; box: { left: number; bottom: number; width: number } }
  // 黑幕：screen 混合，底边中点钉在地图上的某个地名
  | { type: "screen"; file: string; at: string; width: number; dy?: number }
  // Remotion 绘制的画中画小地图（本片没有）
  | { type: "inset" };

export const PIP = { right: 80, bottom: 200, width: 800, height: 450 };
export const SMALL_PIP = { right: 24, bottom: 170, width: 560, height: 315 };

// 画中画：视频，或整幅 16:9 图（缓慢推近）。ink：图上用墨写的竖排字，位置按画面比例。
// box：覆盖默认画中画位置。全国大图镜头已推到最远、无法再让位，东部城市会落在默认框下，改用小框缩到角上。
type Pip = { pip: string; ink?: { text: string; x: number; top: number; size: number }; box?: typeof PIP };

// 已整理的素材（scripts/prepare_assets.py 生成到 public/media/）
const PHOTOS: Record<string, Pip | Overlay> = {
  // 071：Commons 公有领域图 7 张（scripts/fetch_photos.py 查授权、下载；scripts/prepare_photos.py 裁成 1600×900；作者、授权见 photo-sources.json）
  "S03-P01": { pip: "S03-P01.jpg" }, // 孙中山 1905
  "S12-P01": { pip: "S12-P01.jpg" }, // 黎元洪（约 1915）
  "S14-P01": { pip: "S14-P01.jpg" }, // 袁世凯（Hubert Vos 1898 油画）
  "S16-P01": { pip: "S16-P01.jpg" }, // 黄兴
  "S21-P01": { pip: "S21-P01.jpg", box: SMALL_PIP }, // 守卫江南制造局的上海起义军（原图 600 px，小框）
  "S29-P01": { pip: "S29-P01.jpg", box: SMALL_PIP }, // 孙中山 1911（小框：上海在右下）
  "S36-P01": { pip: "S36-P01.jpg", box: SMALL_PIP }, // 退位诏书（全图镜头，小框让开北京）
};
export const MEDIA: Record<string, Pip | Overlay> = PHOTOS;

const span = (ph: Placeholder, t: SceneTiming) => {
  const s = t.start + Math.round(ph.at[0] * t.frames);
  const e = t.start + Math.round(ph.at[1] * t.frames);
  return [s, e] as const;
};

const MediaItem: React.FC<{ ph: Placeholder; t: SceneTiming; cam: Camera; frame: number }> = ({ ph, t, cam, frame }) => {
  const m = MEDIA[ph.id];
  const [s, e] = span(ph, t);
  const fade = (n: number) => interpolate(frame, [s, s + n, e - n, e], [0, 1, 1, 0], clamp);
  const enter = interpolate(frame, [s, s + 18], [0, 1], { ...clamp, easing: outExpo });
  const p = (frame - s) / Math.max(e - s, 1);
  const rate = Math.min(1, (CLIP_SEC * FPS) / Math.max(e - s, 1));
  const seq = (child: React.ReactNode) => (
    <Sequence from={s} durationInFrames={e - s} layout="none">
      {child}
    </Sequence>
  );

  if ("pip" in m) {
    return seq(
      <div
        style={{
          position: "absolute",
          ...(m.box ?? PIP),
          overflow: "hidden",
          border: `3px solid ${GOLD}`,
          boxShadow: "0 12px 40px rgba(0,0,0,0.7)",
          backgroundColor: "black",
          opacity: fade(10),
          scale: 0.92 + 0.08 * enter,
          transformOrigin: "100% 100%",
        }}
      >
        {m.pip.endsWith(".mp4") ? (
          <Video src={staticFile(`media/${m.pip}`)} muted playbackRate={rate} objectFit="cover" style={{ width: "100%", height: "100%" }} />
        ) : (
          <div style={{ position: "absolute", inset: 0, scale: 1 + 0.08 * p }}>
            <Img src={staticFile(`media/${m.pip}`)} style={{ width: "100%", height: "100%" }} />
            {m.ink && (
              <div
                style={{
                  position: "absolute",
                  left: `${m.ink.x * 100}%`,
                  top: `${m.ink.top * 100}%`,
                  translate: "-50% 0",
                  writingMode: "vertical-rl",
                  fontFamily: FONT,
                  fontWeight: 900,
                  fontSize: m.ink.size,
                  letterSpacing: m.ink.size * 0.18,
                  color: "rgb(28,16,8)",
                  mixBlendMode: "multiply",
                  opacity: 0.88 * interpolate(p, [0.08, 0.3], [0, 1], clamp),
                  filter: "blur(0.4px)",
                }}
              >
                {m.ink.text}
              </div>
            )}
          </div>
        )}
      </div>,
    );
  }

  if (m.type === "image") {
    return seq(
      <Img
        src={staticFile(`media/${m.file}`)}
        style={{
          position: "absolute",
          ...m.box,
          height: "auto",
          opacity: fade(14),
          translate: `${(m.drift ?? 0) * (p - 1) + (1 - enter) * 40}px ${(1 - enter) * 30}px`,
          rotate: `${m.tilt ?? 0}deg`,
          scale: 1 + 0.04 * p,
          filter: "drop-shadow(0 18px 30px rgba(0,0,0,0.75))",
        }}
      />,
    );
  }

  if (m.type === "inset") return null;

  if (m.type === "alpha") {
    return seq(
      <div
        style={{
          position: "absolute",
          ...m.box,
          aspectRatio: "16 / 9",
          opacity: fade(12),
          // 左右边缘羽化，人物从框边进出时不会被硬切
          maskImage: "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
          filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.6))",
        }}
      >
        <Video src={staticFile(`media/${m.file}`)} muted playbackRate={rate} style={{ width: "100%", height: "100%" }} />
      </div>,
    );
  }

  const [x, y] = toScreen(place(m.at).xy, cam);
  const h = (m.width * 9) / 16;
  return seq(
    <div
      style={{
        position: "absolute",
        left: x - m.width / 2,
        top: y - h + (m.dy ?? 0),
        width: m.width,
        height: h,
        mixBlendMode: "screen",
        opacity: 0.9 * fade(15),
        // 四周羽化，避免烟雾的灰色露出矩形边框
        maskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, black 50%, transparent 100%)",
      }}
    >
      <Video src={staticFile(`media/${m.file}`)} muted playbackRate={rate} style={{ width: "100%", height: "100%" }} />
    </div>,
  );
};

// layer="map"：黑幕火焰，压在地名、图例之下；layer="ui"：其余素材，浮在最上
export const Media: React.FC<{ cam: Camera; layer: "map" | "ui" }> = ({ cam, layer }) => {
  const frame = useCurrentFrame();
  const t = sceneAt(frame);
  const onMap = (id: string) => {
    const m = MEDIA[id];
    return !("pip" in m) && m.type === "screen";
  };
  return <>{t.spec.ph?.filter((ph) => MEDIA[ph.id] && onMap(ph.id) === (layer === "map")).map((ph) => <MediaItem key={ph.id} ph={ph} t={t} cam={cam} frame={frame} />)}</>;
};
