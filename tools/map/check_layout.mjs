// 版面自动检查（AUTHORITY §15.2「箭头与版面」）：逐帧把画面上的元素换成屏幕框（1920×1080），查九类问题：
//   文字×文字   地名、路线标签、舰名、兵种框番号、叠加面标签互相压住
//   文字×图标   文字压住别的地名点、装备图标、兵种框
//   箭头×图标   路线已画出部分（含箭头头部）穿过装备图标、兵种框
//   箭头×文字   路线穿过地名、路线标签、舰名、番号（自己的标签除外）
//   面板遮挡    地图上的文字、图标被年份栏、图例、补注栏、画中画、条形图盖住
//   字幕遮挡    已画出的路线、装备图标、兵种框走进字幕文字所在的高度（y > 920）
//   箭头出画    本场箭头的头部在画面外、字幕区或面板底下（2026-10-29 加）
//   舰船上岸    舰船图标中心落在陆地上（要先跑 water_mask.py 生成 build/water-mask.*；河里的船按画面再定）
//   舰船跳动    沿路线走的舰船一个检查间隔里跳太远或航向突转
// 出动态分镜和成片前在项目目录跑，清零再渲：
//   node ../../../tools/map/check_layout.mjs . [--scene S02 S15] [--step 3]
// 需要项目 src/map/ 导出 assetUnits（Assets.tsx）和 visibleLabels（Labels.tsx）：037 起有，新项目从 037 拷 src/map/。
// 文字宽按字数估（中文每字 = 字号，其余 0.55 × 字号），面板尺寸按 Overlays.tsx 的样式估，只报持续 15 帧（半秒）以上的，镜头移动中一闪而过的不报。
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const argv = process.argv.slice(2);
const root = resolve(argv[0] && !argv[0].startsWith("--") ? argv[0] : ".");
const optList = (k) => {
  const i = argv.indexOf(k);
  if (i < 0) return null;
  const out = [];
  for (let j = i + 1; j < argv.length && !argv[j].startsWith("--"); j++) out.push(argv[j]);
  return out;
};
const step = Number(optList("--step")?.[0] ?? 3);
const only = optList("--scene");

// ── 打包项目源码（字体在 node 里加载不了，换成空桩）──
const src = (p) => JSON.stringify(join(root, "src", p).replace(/\\/g, "/"));
const entry = `
export { TIMING, ROUTE_LABELS, OWNER_COLORS, OWNER_NAMES, LEGEND_HIDE } from ${src("story")};
export { ownerAt } from ${src("map/owners")};
export { FIRST_ASSETS, assetName } from ${src("map/Effects")};
export { cameraAt, VIEW_W, VIEW_H } from ${src("map/camera")};
export { MAP, routeWindow, ROUTE_EASE, place } from ${src("map/data")};
export { assetUnits, sceneAssets } from ${src("map/Assets")};
export { visibleLabels } from ${src("map/Labels")};
export * as LABELS_NS from ${src("map/Labels")};
export { default as AREAS } from ${src("data/areas.json")};
export { interpolate } from "remotion";
export { getLength, getPointAtLength } from "@remotion/paths";
`;
const outDir = join(root, "build", "check-layout");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.mjs"), entry);
const require = createRequire(join(root, "package.json"));
await require("esbuild").build({
  entryPoints: [join(outDir, "entry.mjs")],
  outfile: join(outDir, "bundle.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  logLevel: "error",
  nodePaths: [join(root, "node_modules")],
  jsx: "automatic",
  plugins: [
    {
      name: "stub-fonts",
      setup(b) {
        b.onResolve({ filter: /\/fonts$/ }, () => ({ path: "fonts", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const FONT = 'serif';", loader: "js" }));
      },
    },
  ],
});
// remotion 在 node 里调 getInputProps 会打警告，静音
const warn = console.warn;
console.warn = () => {};
const M = await import(pathToFileURL(join(outDir, "bundle.mjs")).href);
console.warn = warn;
const { TIMING, ROUTE_LABELS, OWNER_COLORS, OWNER_NAMES, LEGEND_HIDE, ownerAt, FIRST_ASSETS, assetName, cameraAt, VIEW_W, VIEW_H, MAP, routeWindow, ROUTE_EASE, place, assetUnits, sceneAssets, visibleLabels, AREAS, interpolate, getLength, getPointAtLength } = M;
// 兵种框让开地名（Effects.tsx 的 unitSide，037 以后的项目有）：框挪 side × 40 px，番号写在挪去的那一侧。
// 只在项目 Labels.tsx 导出 labelPosOf 时照办；旧项目的 Effects 没有这套，仍按居中、番号在右
const labelPosOf = M.LABELS_NS?.labelPosOf;
const unitSide = (m, pid, spec) => {
  if (!labelPosOf) return 0;
  if (m.side !== undefined) return m.side;
  const pos = labelPosOf(pid, spec);
  return pos === null ? 0 : pos.left ? 1 : -1;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const textW = (s, fs) => [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? fs : 0.55 * fs), 0);
const mmss = (f) => `${Math.floor(f / 30 / 60)}:${((f / 30) % 60).toFixed(1).padStart(4, "0")}`;
const inter = (a, b, m = 3) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > m && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > m;

const lines = MAP.lines.filter((r) => !r.id.startsWith("path_") && !r.id.startsWith("air_") && !r.id.startsWith("tom_"));
const LEN = new Map(lines.map((r) => [r.id, getLength(r.d)]));
// 预先按底图 2 px 间距采样每条 SVG 路径，避免逐帧成千上万次重解析 d 字符串（69 场长片从 15 分钟缩至数秒，坐标完全一致）
const SAMPLES = new Map(
  lines.map((r) => {
    const len = LEN.get(r.id);
    const arr = [];
    for (let l = 0; l <= len; l += 2) {
      const q = getPointAtLength(r.d, l);
      arr.push([l, q.x, q.y]);
    }
    const endPt = getPointAtLength(r.d, Math.max(len, 0.01));
    arr.push([len, endPt.x, endPt.y]);
    return [r.id, arr];
  }),
);
const sampleAt = (arr, at) => {
  const idx = Math.min(arr.length - 1, Math.max(0, Math.round(at / 2)));
  return arr[idx];
};
const WIN = new Map(lines.map((r) => [r.id, routeWindow(r)]));
const last = TIMING[TIMING.length - 1];
const total = last.start + last.frames;
const hits = new Map();
// 舰船上岸、舰船跳动（用户 2026-10-29 看 048 指出 4:34、8:00、8:17）：水面掩码由 water_mask.py 从底图生成，没有就不查上岸
const WM = existsSync(join(root, "build/water-mask.json"))
  ? { ...JSON.parse(readFileSync(join(root, "build/water-mask.json"), "utf8")), d: readFileSync(join(root, "build/water-mask.bin")) }
  : null;
const isWater = (x, y) => {
  const i = Math.floor(x / WM.scale);
  const j = Math.floor(y / WM.scale);
  if (i < 0 || j < 0 || i >= WM.width || j >= WM.height) return true;
  return WM.d[j * WM.width + i] === 1;
};
const SHIP = /ship|frigate|junk|boat|carrier|battleship|cruiser/;
const PREV = new Map(); // 上一个检查帧的舰船位置（地图坐标）和航向
// 字幕文字上缘约 923（Overlays.tsx：bottom 92、字号 50）；再往上是渐暗，不算挡
const SUB_Y = 920;
// 没有箭头头部的线（各项目 MapLayer.tsx 的 styleOf 里 arrow 为 0 的前缀）
const NO_HEAD = /^(block_|fort_|line_|rail_|ruler_|air_|tom_|nfz_|scud_|pat_)/;
const HEAD_SEEN = new Set(); // 头部已经在画面里露过面的路线
const hit = (cat, scene, a, b, frame) => {
  const k = `${scene}|${cat}|${a} × ${b}`;
  const h = hits.get(k) ?? { cat, scene, first: frame, last: frame, n: 0, a, b };
  h.last = frame;
  h.n += step;
  hits.set(k, h);
};

for (let frame = 0; frame < total; frame += step) {
  const cam = cameraAt(frame);
  const sx = (x) => (x - cam.cx) * cam.z + VIEW_W / 2;
  const sy = (y) => (y - cam.cy) * cam.z + VIEW_H / 2;
  const cur = TIMING.find((t) => frame >= t.start && frame < t.start + t.frames) ?? last;
  if (only && !only.includes(cur.spec.id)) continue;
  const texts = []; // { ent, name, b }
  const marks = []; // { ent, name, b }

  // 地名
  for (const L of visibleLabels(frame, cam)) {
    if (L.v < 0.3) continue;
    const ent = `地名 ${L.text}`;
    if (L.kind === "sea") {
      const w = [...L.text].length * 38;
      const y = L.y + (L.pos?.dy ?? 0);
      texts.push({ ent, name: ent, b: [L.x - w / 2, y - 18, L.x + w / 2, y + 18] });
      continue;
    }
    const fs = L.capital ? 40 : 34;
    const w = textW(L.text, fs);
    const h = fs * 0.6;
    const p = L.pos;
    const dy = p?.dy ?? 0;
    const b = p?.above
      ? [L.x - w / 2, L.y - 14 - fs * 1.1, L.x + w / 2, L.y - 14]
      : p?.left
        ? [L.x - 18 - w, L.y + dy - h, L.x - 18, L.y + dy + h]
        : [L.x + 18, L.y + dy - h, L.x + 18 + w, L.y + dy + h];
    texts.push({ ent, name: ent, b });
    const r = L.capital ? 10 : 7;
    marks.push({ ent, name: `${ent}（点）`, b: [L.x - r, L.y - r, L.x + r, L.y + r] });
  }

  // 路线：箭头线（给箭头×图标用）和路线标签
  const vis = [];
  for (const r of lines) {
    const { s, e, end, until } = WIN.get(r.id);
    const p = interpolate(frame, [s, e], [0, 1], { ...clamp, easing: ROUTE_EASE });
    const fade = interpolate(frame, [until, until + 60], [1, 0], clamp) * (until > end ? interpolate(frame, [end, end + 60], [1, 0.75], clamp) : 1);
    if (p <= 0 || fade < 0.3) continue;
    const at = p * LEN.get(r.id);
    const samp = SAMPLES.get(r.id);
    const stride = Math.max(1, Math.floor(4 / cam.z / 2));
    const pts = [];
    for (let si = 0; si < samp.length && samp[si][0] <= at; si += stride) {
      pts.push([sx(samp[si][1]), sy(samp[si][2]), 0]);
    }
    const tip = sampleAt(samp, Math.max(at, 0.01));
    pts.push([sx(tip[1]), sy(tip[2]), 14]); // 箭头头部按半径 14 px 算
    vis.push({ r, pts });
    const lab = ROUTE_LABELS[r.id];
    if (!lab) continue;
    const lo = interpolate(frame, lab.at === "start" ? [s, s + 15] : [e - 10, e + 10], [0, 1], clamp) * interpolate(frame, [end, end + 30], [1, 0], clamp);
    if (lo < 0.3) continue;
    const [ax, ay] = lab.at === "start" ? r.start : r.end;
    const w = textW(lab.text, 30);
    const x = sx(ax) + (lab.at === "start" ? 0 : 18) + (lab.dx ?? 0);
    const y = sy(ay) + (lab.at === "start" ? -16 : 0) + (lab.dy ?? 0);
    const b = lab.at === "start" ? [x - w / 2, y - 26, x + w / 2, y + 5] : [x, y - 16, x + w, y + 16];
    texts.push({ ent: `路线 ${r.id}`, name: `路线标签「${lab.text}」`, b });
  }

  // 叠加面标签
  for (const a of AREAS) {
    if (!a.label || !a.labelXY) continue;
    const t = TIMING.find((x) => x.spec.id === a.scene);
    const u = TIMING.find((x) => x.spec.id === (a.until ?? a.scene));
    const end = u.start + u.frames;
    const k = interpolate(frame, [t.start + a.at[0] * t.frames, t.start + a.at[1] * t.frames], [0, 1], clamp) * interpolate(frame, [end, end + 45], [1, 0], clamp);
    if (k < 0.3) continue;
    const x = sx(a.labelXY[0]);
    const y = sy(a.labelXY[1]);
    const w = textW(a.label, 26);
    texts.push({ ent: `叠加面 ${a.id}`, name: `叠加面标签「${a.label}」`, b: [x - 10 - w, y - 14, x - 10, y + 14] });
  }

  // 本场和上一场（淡出中）的装备图标、舰名、兵种框
  for (const t of TIMING) {
    if (frame < t.start || frame > t.start + t.frames + 30) continue;
    sceneAssets(t.spec).forEach((a, ai) => {
      const { units, show, size, fate } = assetUnits(a, t, frame, cam);
      if (show < 0.3) return;
      if (a.fate && a.fate.kind !== "burn" && frame > fate + 30) return;
      const n = a.n ?? 1;
      units.forEach((u, i) => {
        const x = sx(u.x) + (a.dx ?? 0);
        const y = sy(u.y) + (a.dy ?? 0);
        const ent = `${t.spec.id} ${a.icon}#${ai}`;
        const h = size * 0.45;
        marks.push({ ent, name: `图标 ${a.icon}#${ai}.${i}（${a.on ? `on ${a.on}` : `at ${a.at}`}）`, b: [x - h, y - h, x + h, y + h] });
        if (SHIP.test(a.icon) && x > 0 && x < VIEW_W && y > 0 && y < VIEW_H) {
          const nm = `图标 ${a.icon}#${ai}.${i}（${a.on ? `on ${a.on}` : `at ${a.at}`}）`;
          if (WM && !isWater(u.x, u.y)) hit("舰船上岸", t.spec.id, nm, "陆地", frame);
          if (a.on) {
            // 跳动：一个检查间隔里屏幕位移超过每帧 20 px，或航向一下转过 100° 以上（路线有折角、让线方向翻到另一侧时会这样）
            const key = `${t.spec.id}#${ai}.${i}`;
            const p = PREV.get(key);
            if (p && p.frame === frame - step) {
              const d = Math.hypot(u.x - p.x, u.y - p.y) * cam.z;
              const dh = Math.abs(((u.h - p.h + 540) % 360) - 180);
              if (d > 20 * step || dh > 100) hit("舰船跳动", t.spec.id, nm, "跳动或急转", frame);
            }
            PREV.set(key, { x: u.x, y: u.y, h: u.h, frame });
          }
        }
        const nm = a.names?.[i];
        if (!nm) return;
        const row = !a.on && a.formation === "column" && n > 1;
        const pos = a.labelPos ?? (row ? (i % 2 ? "above" : "below") : "right");
        const w = textW(nm, 20);
        const b =
          pos === "right" ? [x + size / 2 + 6, y - 11, x + size / 2 + 6 + w, y + 11]
          : pos === "left" ? [x - size / 2 - 6 - w, y - 11, x - size / 2 - 6, y + 11]
          : pos === "below" ? [x - w / 2, y + size * 0.3 + 3, x + w / 2, y + size * 0.3 + 25]
          : [x - w / 2, y - size * 0.3 - 26, x + w / 2, y - size * 0.3 - 4];
        texts.push({ ent, name: `舰名「${nm}」`, b });
      });
    });
    (t.spec.marks ?? []).forEach((m) => {
      if (m.kind !== "unit") return;
      const s = t.start + Math.round((m.from ?? 0.1) * t.frames);
      if (frame < s + 6 || frame > t.start + t.frames + 15) return;
      // off：本场这个时刻起淡出（Effects.tsx 同样的写法；只有一个点时取 off[0]）
      if (m.off && frame > t.start + Math.round(m.off[0] * t.frames) + 15) return;
      (m.at ?? []).forEach((pid) => {
        const [px, py] = place(pid).xy;
        const sd = unitSide(m, pid, t.spec);
        const x = sx(px) + sd * 40;
        const y = sy(py);
        const ent = `兵种框 ${pid}`;
        marks.push({ ent, name: `兵种框 ${pid}${m.text ? `「${m.text}」` : ""}`, b: [x - 23, y - 15, x + 23, y + 15] });
        const tw = m.text ? textW(m.text, 30) : 0;
        if (m.text) texts.push({ ent, name: `兵种框番号「${m.text}」`, b: sd < 0 ? [x - 32 - tw, y - 16, x - 32, y + 16] : [x + 32, y - 16, x + 32 + tw, y + 16] });
      });
    });
  }

  // 屏幕面板
  const panels = [];
  panels.push({ name: "年份栏", b: [100, 100, 450, 275] });
  const t = cur;
  // 图例（Overlays.tsx 的 Legend）：只列画面内看得到的势力，每行约 40 px；下面是本场首次出现的装备，每行约 40 px
  if (frame >= 75) {
    const hw = VIEW_W / 2 / cam.z;
    const hh = VIEW_H / 2 / cam.z;
    const present = new Set();
    for (const r of MAP.regions) {
      const [x0, y0, x1, y1] = r.bbox;
      if (x1 < cam.cx - hw || x0 > cam.cx + hw || y1 < cam.cy - hh || y0 > cam.cy + hh) continue;
      present.add(ownerAt(r.id, frame).owner);
    }
    const names = Object.keys(OWNER_COLORS).filter((o) => o !== "other" && !LEGEND_HIDE.includes(o) && present.has(o)).map((o) => OWNER_NAMES[o]);
    const gear = (FIRST_ASSETS[t.spec.id] ?? []).map((g) => assetName(g.icon));
    const w = Math.max(0, ...names.map((n) => textW(n, 28)), ...gear.map((n) => textW(n, 26) + 6));
    const h = names.length * 40 + (gear.length ? 8 + gear.length * 40 : 0);
    if (h) panels.push({ name: "图例", b: [100, 290, 100 + 38 + w, 290 + h] });
  }
  const notes = t.spec.notes ?? [];
  let ny = 100;
  notes.forEach((n, i) => {
    const s = t.start + 8 + Math.round((((t.frames - 8) * i) / Math.max(notes.length, 1)) * 0.8);
    const aside = typeof n !== "string";
    const text = aside ? n.text : n;
    const fs = aside ? 40 : 46;
    const w = Math.min(1150, textW(text, fs) * 1.04 + 52 + (aside ? 90 : 0));
    const lines = Math.ceil((textW(text, fs) * 1.04 + 52 + (aside ? 90 : 0)) / 1150);
    const h = lines * fs * 1.3 + 20;
    if (frame >= s + 8) panels.push({ name: `补注「${text.slice(0, 10)}」`, b: [1820 - w, ny, 1820, ny + h] });
    ny += h + 14;
  });
  for (const ph of t.spec.ph ?? []) {
    const s = t.start + Math.round(ph.at[0] * t.frames);
    const e = t.start + Math.round(ph.at[1] * t.frames);
    if (frame < s + 8 || frame > e) continue;
    panels.push({
      name: `${ph.kind === "stage" ? "舞台视窗" : "画中画"} ${ph.id}`,
      b: ph.kind === "stage" ? [720, 265, 1840, 895] : ph.kind === "pip" ? [1040, 430, 1840, 880] : [1160, 497, 1720, 812],
    });
  }
  for (const c of [t.spec.chart].flat().filter(Boolean)) {
    const s = t.start + Math.round(c.from * t.frames);
    const e = t.start + Math.round(c.to * t.frames);
    if (frame < s + 8 || frame > e) continue;
    const labelW = Math.max(110, Math.max(...c.bars.map((b) => b.label.length)) * 31);
    const boxW = labelW + 420 + 190 + 36 * 2 + 18 * 2;
    const rowH = c.bars.length > 4 ? 46 : 64;
    const top = c.top ?? (c.bars.length > 4 ? 250 : 360);
    panels.push({ name: `条形图「${c.title}」`, b: [1840 - boxW, top, 1840, top + 110 + c.bars.length * rowH] });
  }

  const sid = cur.spec.id;
  const onScreen = (b) => b[2] > 0 && b[0] < VIEW_W && b[3] > 0 && b[1] < 900;
  const T = texts.filter((x) => onScreen(x.b));
  const K = marks.filter((x) => onScreen(x.b));
  for (let i = 0; i < T.length; i++)
    for (let j = i + 1; j < T.length; j++) if (T[i].ent !== T[j].ent && inter(T[i].b, T[j].b)) hit("文字×文字", sid, T[i].name, T[j].name, frame);
  for (const a of T) for (const m of K) if (a.ent !== m.ent && inter(a.b, m.b, 2)) hit("文字×图标", sid, a.name, m.name, frame);
  for (const { r, pts } of vis)
    for (const m of K) {
      if (m.name.endsWith("（点）")) continue;
      if (m.name.includes(`（on ${r.id}）`)) continue; // 沿自己这条线走的船，压在线上是本意（2026-10-29 起船走在线上）
      const [x0, y0, x1, y1] = m.b;
      if (pts.some(([x, y, rad]) => x > x0 - 4 - rad && x < x1 + 4 + rad && y > y0 - 4 - rad && y < y1 + 4 + rad)) hit("箭头×图标", sid, `箭头 ${r.id}`, m.name, frame);
    }
  for (const { r, pts } of vis)
    for (const a of T) {
      if (a.ent === `路线 ${r.id}`) continue;
      const [x0, y0, x1, y1] = a.b;
      // 线从字的边上擦过不算，要穿进字框 4 px 以上；箭头头部按半径 10 px
      if (pts.some(([x, y, rad]) => x > x0 + 4 - rad * 0.7 && x < x1 - 4 + rad * 0.7 && y > y0 + 4 - rad * 0.7 && y < y1 - 4 + rad * 0.7)) hit("箭头×文字", sid, `箭头 ${r.id}`, a.name, frame);
    }
  // 字幕区（画面下缘 180 px，Overlays.tsx 的字幕和底部渐暗）：路线、图标不能走到这里，否则被字幕挡住或出画
  // 上一场留下、正在淡出的线不算（只查本场的线和 until 保留到本场的线）
  for (const { r, pts } of vis) {
    const own = r.scene === sid || (r.until && WIN.get(r.id).until > cur.start);
    if (!own) continue;
    const n = pts.filter(([x, y]) => y > SUB_Y && x > 0 && x < VIEW_W).length;
    if (n >= 3) hit("字幕遮挡", sid, `箭头 ${r.id}`, "字幕区", frame);
  }
  for (const m of marks) if (m.b[3] > SUB_Y && m.b[1] < VIEW_H && m.b[2] > 0 && m.b[0] < VIEW_W && !m.name.endsWith("（点）")) hit("字幕遮挡", sid, m.name, "字幕区", frame);
  for (const p of panels) for (const a of [...T, ...K]) if (inter(a.b, p.b, 4)) hit("面板遮挡", sid, a.name, p.name, frame);
  // 箭头出画（用户 2026-10-29 看 048 S11 指出）：本场的箭头头部在画外，或落进面板底下，看不到箭头指向哪里。
  // 没有箭头的线（封锁线、战线、铁路等）不查；淡出到 0.3 以下的不算（上面 vis 已经滤掉）
  for (const { r, pts } of vis) {
    const own = r.scene === sid || (r.until && WIN.get(r.id).until > cur.start);
    if (!own || NO_HEAD.test(r.id)) continue;
    // 从画外伸进来的线（「来自印度」等）头部先在画外，正常；画完以后镜头移走，也正常。
    // 只报两种：正在画的时候，头部露过面又出去（或钻进面板底下）；画完了头部从来没进过画面
    const [x, y] = pts[pts.length - 1];
    const out = x < 0 || x > VIEW_W || y < 0 || y > SUB_Y;
    const under = out ? null : panels.find((p) => x > p.b[0] && x < p.b[2] && y > p.b[1] && y < p.b[3]);
    const drawing = frame < WIN.get(r.id).e;
    if (!out && !under) HEAD_SEEN.add(r.id);
    else if (drawing ? HEAD_SEEN.has(r.id) : !HEAD_SEEN.has(r.id)) hit("箭头出画", sid, `箭头 ${r.id}`, under ? under.name : "画面外", frame);
  }
}

const MIN_N = { 舰船跳动: 1, 舰船上岸: 9 };
const rows = [...hits.values()].filter((h) => h.n >= (MIN_N[h.cat] ?? 15)).sort((a, b) => a.first - b.first);
for (const h of rows) console.log(`${h.scene}  ${mmss(h.first)}–${mmss(h.last)}  ${String(h.n).padStart(3)} 帧  [${h.cat}] ${h.a} × ${h.b}`);
const by = {};
for (const h of rows) by[h.cat] = (by[h.cat] ?? 0) + 1;
console.log(rows.length ? `共 ${rows.length} 处：${Object.entries(by).map(([k, v]) => `${k} ${v}`).join("，")}` : "版面检查通过：没有重叠");
process.exit(rows.length ? 1 : 0);
