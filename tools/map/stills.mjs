// 一次打包，连续渲染多张静帧（抽帧自查用，比逐张 npx remotion still 快得多）。
// 在项目目录运行：node ../../../tools/map/stills.mjs <合成 id> <输出目录> <帧号,帧号,...> [缩放=0.5]
// 帧号也可以写 mid：每场中间一帧（读 src/data/voiceover.json 和 planned.json，按 story.ts 的留白规则算）。
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";

const [comp, outDir, framesArg, scaleArg] = process.argv.slice(2);
if (!comp || !outDir || !framesArg) {
  console.error("用法：node stills.mjs <合成 id> <输出目录> <帧号,...|mid> [缩放]");
  process.exit(1);
}
const scale = Number(scaleArg ?? 0.5);
const root = process.cwd();

const midFrames = () => {
  const vo = JSON.parse(fs.readFileSync(path.join(root, "src/data/voiceover.json"), "utf8"));
  const plan = fs.existsSync(path.join(root, "src/data/planned.json")) ? JSON.parse(fs.readFileSync(path.join(root, "src/data/planned.json"), "utf8")) : {};
  const ids = Array.from(new Set([...Object.keys(plan), ...Object.keys(vo)])).sort();
  let t = 0;
  const out = [];
  ids.forEach((id, i) => {
    const lead = i === 0 ? 1.0 : 0.3;
    const dur = vo[id]?.duration ?? Math.max(3, (plan[id] ?? 8) - lead - 0.7);
    const frames = Math.round((lead + dur + 0.7) * 30);
    out.push({ id, frame: t + Math.round(frames * 0.6) });
    t += frames;
  });
  return out;
};

const list = framesArg === "mid" ? midFrames() : framesArg.split(",").map((f) => ({ id: `f${f}`, frame: Number(f) }));
fs.mkdirSync(outDir, { recursive: true });
const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts") });
const composition = await selectComposition({ serveUrl, id: comp, chromiumOptions: { gl: "angle" } });
for (const { id, frame } of list) {
  const output = path.join(outDir, `${id}.jpg`);
  await renderStill({ composition, serveUrl, output, frame, scale, imageFormat: "jpeg", jpegQuality: 85, chromiumOptions: { gl: "angle" } });
  console.log(`${id} ${frame}`);
}
