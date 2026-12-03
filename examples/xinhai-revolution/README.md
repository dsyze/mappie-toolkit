# 示例工程：辛亥革命（1911–1912）

本目录是 `mappie-toolkit` 的完整官方示例工程，展示如何从真实地理高程数据、自然地理矢量、公有领域历史照片与代码分镜出发，生成一部 13 分钟、39 场的发布级历史地图纪录片动画。

- 🎬 **完整示范成片（1080p · 13:43）**：[B 站在线观看（BV1Hgk1zHEgn）](https://www.bilibili.com/video/BV1Hgk1zHEgn/)

## 技术特性演示

- **真实底图与统一地理参照**：`build/basemap.meta.json` + `public/basemap_half.jpg`（高清 16K `basemap.jpg` 可通过 `tools/map/` 重建或从 Release 下载）
- **逐省动态变色与省界描金**：`data/build_data.py` + `data/build_overlays.py`
- **南海诸岛附图框**：`data/build_inset.py` + `src/Inset.tsx`
- **公有领域历史照片自动抓取与裁切**：`photo-sources.json` + `scripts/fetch_photos.py` + `scripts/prepare_photos.py`
- **字幕绑定路线与镜头时机**：`data/timing.py`
- **自动版面防重叠检查与多比例封面**：`tools/map/check_layout.mjs` + `scripts/cover-props/`

## 快速重建与运行

```bash
# 1. 安装前端依赖
npm install

# 2. 下载并裁切 Wikimedia Commons 公有领域历史照片
python scripts/fetch_photos.py
python scripts/prepare_photos.py

# 3. 重建 GeoJSON 投影、省界描金与附图框数据
sh scripts/rebuild.sh

# 4. 代码与版面检查
npm run lint
node ../../tools/map/check_layout.mjs .

# 5. 启动 Remotion Studio 预览
npm run dev
```

## 开源参考音重配步骤

将新的开源参考音放在 `shared/tts/mappie_oss_ref.wav`（或通过环境变量 `FISH_REF` 指定），然后运行：

```bash
python ../../tools/tts/polyphones.py script.md
python scripts/generate_voiceover.py --engine fish
python ../../tools/tts/whistle.py .
sh scripts/rebuild.sh
```
