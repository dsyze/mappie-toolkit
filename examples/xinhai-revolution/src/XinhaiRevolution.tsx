import { Audio } from "@remotion/media";
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import "./fonts";
import { bgmVolume } from "./bgm";
import { Camera, cameraAt } from "./map/camera";
import { MAP } from "./map/data";
import { VIEW_H, VIEW_W } from "./map/camera";
import { Labels } from "./map/Labels";
import { Media } from "./Media";
import { MapLayer } from "./map/MapLayer";
import { CounterBox, ProductionChart } from "./map/Effects";
import {
  AnimaticTag,
  Captions,
  CenterTitle,
  FilmLook,
  Legend,
  Notes,
  Placeholders,
  YearCounter,
} from "./Overlays";
import { Pointers, SouthChinaSeaInset } from "./Inset";
import { LANG } from "./lang";
import { SceneSpec, TIMING, VOICE } from "./story";

// 071 辛亥革命全景篇：骨架拷自 087（src/、scripts/），底图「中国全境」（067）、「南海诸岛」附图框（src/Inset.tsx）、半分辨率预览底图照 067。
const VO_DIR = LANG === "en" ? "voiceover-en" : "voiceover";
// 配乐（见 docs/AUTHORITY.md §4「配乐」）：Kevin MacLeod「Crusade - Heavy Industry」（CC BY 4.0，同 064–067、081；script.md「已定」第 6 项）
const BGM = LANG === "en" ? "bgm-en.mp3" : "bgm.mp3";
// public/bgm.mp3：067 public/bgm.mp3 的硬链接（与 054 同一文件：去尾静音剪到 555 秒、两遍首尾相接、接缝 6 秒交叉淡化、-16 LUFS）
const HAS_BGM = true;

// animatic：是否显示左下角「动态分镜 · 场景号 · 时间码」标识，并用半分辨率底图（审阅预览用，成品不显示）
export const XinhaiRevolution: React.FC<{ animatic?: boolean }> = ({ animatic = false }) => {
  const frame = useCurrentFrame();
  const cam = cameraAt(frame);

  return (
    <AbsoluteFill style={{ backgroundColor: "#07090c" }}>
      <MapView cam={cam} half={animatic} />
      <YearCounter />
      <Legend cam={cam} />
      <SouthChinaSeaInset cam={cam} />
      <Pointers />
      <Notes />
      <CenterTitle />
      <ProductionChart />
      <CounterBox />
      <Captions />
      <Media cam={cam} layer="ui" />
      <Placeholders />
      <FilmLook />
      {animatic ? <AnimaticTag /> : null}
      {HAS_BGM ? <Audio src={staticFile(BGM)} volume={bgmVolume} /> : null}
      {/* 还没配音的场景（按计划时长占位）不挂音频 */}
      {TIMING.filter((t) => VOICE[t.spec.id].narration).map((t) => (
        <Sequence key={t.spec.id} from={t.voiceFrom} durationInFrames={Math.round(VOICE[t.spec.id].duration * 30) + 10} layout="none">
          <Audio src={staticFile(`${VO_DIR}/${t.spec.id}.mp3`)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

// 夜景、沙尘：每场的取值，换场时 1 秒平滑过渡（从上一场的值过来）
const toneAt = (frame: number, key: "night" | "haze") => {
  const i = TIMING.findIndex((t) => frame >= t.start && frame < t.start + t.frames);
  const k = i < 0 ? TIMING.length - 1 : i;
  const cur = (TIMING[k].spec[key as keyof SceneSpec] as number | undefined) ?? 0;
  const prev = k > 0 ? ((TIMING[k - 1].spec[key as keyof SceneSpec] as number | undefined) ?? 0) : cur;
  return interpolate(frame, [TIMING[k].start, TIMING[k].start + 30], [prev, cur], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
};

// 夜景：底图压暗、偏蓝（只压底图，色块、箭头、图标、地名照常亮）
const Tone: React.FC = () => {
  const frame = useCurrentFrame();
  const night = toneAt(frame, "night");
  const haze = toneAt(frame, "haze");
  return (
    <>
      {night > 0 && <AbsoluteFill style={{ backgroundColor: "#06101f", opacity: 0.55 * night, mixBlendMode: "multiply" }} />}
      {night > 0 && <AbsoluteFill style={{ backgroundColor: "#0a1a33", opacity: 0.22 * night }} />}
      {haze > 0 && <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 55%, rgba(196,150,96,0.35), rgba(160,112,62,0.6))", opacity: haze }} />}
    </>
  );
};

// 地图画面：底图 + 夜色 / 沙尘 + 矢量层 + 钉在地图上的素材 + 地名（正片和封面共用）
// 底图整张贴（同 049、065、067）。主底图 20480 px（067「中国全境」）：动态分镜预览用半分辨率 basemap_half.jpg，成片用全分辨率
export const MapView: React.FC<{ cam: Camera; half?: boolean }> = ({ cam, half = false }) => (
  <>
    <Img
      src={staticFile(half ? "basemap_half.jpg" : "basemap.jpg")}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: MAP.width,
        height: MAP.height,
        maxWidth: "none",
        transformOrigin: "0 0",
        transform: `translate(${VIEW_W / 2 - cam.cx * cam.z}px, ${VIEW_H / 2 - cam.cy * cam.z}px) scale(${cam.z})`,
      }}
    />
    <Tone />
    <MapLayer cam={cam} />
    <Media cam={cam} layer="map" />
    <Labels cam={cam} />
  </>
);
