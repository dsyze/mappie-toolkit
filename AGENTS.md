# AGENTS.md — MapPie Toolkit 工作流入口

本仓库是开源的历史地图视频制作工具包（`mappie-toolkit`）。如果你是协助用户制作历史地图视频的 AI Agent，请遵循以下核心流程与工程约定。

## 1. 标准制作闭环

```text
① 脚本定稿 → ② 多音字检查 & 配音 → ③ Whisper 逐字对齐 + 哨音检测
→ ④ 地理数据与底图投影 (rebuild.sh) → ⑤ Remotion 动态分镜与动画
→ ⑥ 自动版面检查 (check_layout.mjs) & 关键帧抽检 (stills.mjs) → ⑦ 渲染成片与封面
```

## 2. 铁律

1. **地理事实不编造**：所有地形底图必须来自真实 DEM（Copernicus / SRTM）与自然地理矢量（Natural Earth），历史疆域与路线写成 GeoJSON 后由 `tools/map/project_layers.py` 按 `basemap.meta.json` 统一投影。
2. **统一地理参照**：任何图层与底图绘制尺寸必须严格读取 `build/basemap.meta.json` 中的 `width` 和 `height`，禁止手写拉伸尺寸导致地名漂移。
3. **时间轴跟配音走**：路线绘制、疆域变色与镜头切换应通过 `data/timing.py` 绑定到字幕时间轴，重配旁白后重跑 `rebuild.sh` 即可自动对齐。
4. **交付前必跑质检**：
   - 配音：`python tools/tts/whistle.py <project_dir>` 检查哨音/短促纯音；`python tools/tts/polyphones.py script.md` 检查易错多音字。
   - 代码：`npm run lint`（ESLint + TypeScript 类型检查）。
   - 版面：`node tools/map/check_layout.mjs <project_dir>` 检查文字重叠与出画。
   - 画面：用 `tools/map/stills.mjs` 抽帧确认关键地名位置、图例和字幕清晰无遮挡。

## 3. 详细规范

- 地理底图、矢量投影、历史数据与风格素材规范见 [`workflows/MAP-ASSETS.md`](workflows/MAP-ASSETS.md)。
- 完整参考实现见 [`examples/xinhai-revolution/`](examples/xinhai-revolution/)。
