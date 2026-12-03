# MapPie Toolkit (`mappie-toolkit`)

> 用真实地理高程数据、Blender 无头 3D 晕渲、Remotion 代码动画与中文 AI 配音质检，制作电影级历史地图视频的开源工具包（AI Agent 友好）。
>
> An open-source toolkit for producing documentary-grade historical map animations using real elevation data (Copernicus DEM), headless Blender 3D hillshade, Remotion programmatic video, and automated Chinese TTS alignment & QC.

🎬 **完整官方示例成片（1080p · 13:43，《辛亥革命（1911–1912）》）**：[B 站在线观看（BV1Hgk1zHEgn）](https://www.bilibili.com/video/BV1Hgk1zHEgn/)

---


https://github.com/user-attachments/assets/409b4b99-6aa0-44c5-baba-5eac470c86d5


## 核心理念

1. **绝不用 AI 编造地图**：真实 DEM 高程 + 开源自然地理矢量自建底图，历史疆域、行军路线与地名全部由代码按统一地理参照（`basemap.meta.json`）精准投影。
2. **光影与配色解耦**：Blender Cycles 无头渲染纯灰度 3D 晕渲图，Python 合成管线负责分层设色与调色，换风格无需重新渲染 3D 地形。
3. **代码驱动全流程质检**：自动版面防重叠检测（`check_layout.mjs`）、Whisper 拼音逐字对齐、中文多音字替换表（`polyphones.tsv`）、Fish Speech 哨音/纯音伪影频谱检测（`whistle.py`）。
4. **AI Agent 友好**：内置精简版 [`AGENTS.md`](AGENTS.md) 与 [`workflows/MAP-ASSETS.md`](workflows/MAP-ASSETS.md)，可直接让 Coding Agent 按固定管线协助编写分镜、检查版面与渲染成片。

---

## 仓库结构

```text
mappie-toolkit/
├── tools/
│   ├── map/                     # 真实底图与矢量投影管线
│   │   ├── fetch_dem.py         # 下载 Copernicus GLO-90 / GLO-30 DEM
│   │   ├── fetch_vectors.py     # 下载 Natural Earth 10m 自然地理矢量
│   │   ├── prep_dem.py          # 拼接、重投影、平滑高程与水域掩膜
│   │   ├── render_relief.py     # Blender Cycles 无头 3D 晕渲渲染
│   │   ├── compose_basemap.py   # 光影灰度图 + 分层设色合成底图
│   │   ├── project_layers.py    # 按 basemap.meta.json 将 GeoJSON 投影为 Remotion JSON
│   │   ├── tile_basemap.py      # 大底图切分
│   │   ├── route_timing.py      # 核对路线动画起止时刻与字幕时间轴
│   │   ├── check_layout.mjs     # 逐帧检查文字/标签/图框重叠与出画
│   │   └── stills.mjs           # 批量抽取指定关键帧静帧质检
│   └── tts/                     # 中文配音预处理、对齐与质检
│       ├── polyphones.py        # 扫描脚本多音字并输出易错词提示
│       ├── align_existing.py    # Whisper 拼音逐字对齐生成字幕时间轴
│       ├── whistle.py           # 频谱检测 Fish Speech 哨音与短促纯音伪影
│       └── dehum.py             # 音频降噪处理
├── shared/
│   ├── tts/polyphones.tsv       # 历史/军事常用中文多音字同音替换表
│   └── geodata/                 # 地理数据目录（原始大文件通过脚本自动下载）
├── workflows/
│   └── MAP-ASSETS.md            # 历史地图动画数据与制作规范
├── examples/
│   └── xinhai-revolution/       # 完整 12 分钟发布级示例工程：《辛亥革命（1911–1912）》
├── AGENTS.md                    # AI Agent 协作制作入口规范
├── requirements.txt
└── LICENSE                      # MIT License
```

---

## 快速开始（跑通《辛亥革命》示例工程）

### 1. 环境准备
- **Node.js** >= 20（用于 Remotion 渲染与 Studio 预览）
- **Python** >= 3.10（用于地理数据处理与 TTS 质检）
- **FFmpeg**（用于音视频合成与响度标准化）
- **Blender** >= 4.0（仅在需要从头生成新区域 3D 晕渲底图时使用）

安装 Python 依赖：
```bash
pip install -r requirements.txt
```

### 2. 下载公开自然地理数据（首次需要）
```bash
python tools/map/fetch_vectors.py
```

### 3. 启动示例工程预览
```bash
cd examples/xinhai-revolution
npm install

# 拉取并裁切公有领域历史照片（Wikimedia Commons）
python scripts/fetch_photos.py
python scripts/prepare_photos.py

# 重建地理投影与叠加层数据
sh scripts/rebuild.sh

# 启动 Remotion Studio 实时预览
npm run dev
```

### 4. 版面检查与渲染
```bash
# 代码类型与规范检查
npm run lint

# 自动版面重叠检查
node ../../tools/map/check_layout.mjs .

# 渲染 540p 快速预览
npx remotion render XinhaiRevolution out/preview-540p.mp4 --scale=0.5 --gl=angle --concurrency=2

# 渲染 1080p 成片（16K 大底图建议 --concurrency=2 --gl=angle 避免显存争抢）
npx remotion render XinhaiRevolution out/final-1080p.mp4 --crf=16 --gl=angle --concurrency=2 --timeout=180000
```

> **提示**：为了保持 Git 仓库轻量，16K 高清底图（`public/basemap.jpg`）、开源字体（`NotoSerifSC`）与 CC BY 4.0 配乐（`bgm.mp3`）未直接提交到 Git，示例默认附带轻量 `basemap_half.jpg` 供开箱预览；高清资产可通过脚本重建或从 GitHub Releases 下载。

---

## 许可与合规说明

完整第三方素材、数据源、字体、配乐与上游软件许可清单请见 **[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)**。核心要点：

- **源代码**：采用 [MIT License](LICENSE) 开源。
- **开源示例语音**：`public/voiceover/S01–S39.mp3` 为独立合成声线经 **Fish Speech S2 Pro** 生成（与主频道声线完全隔离），遵循 Fish Audio Research License **仅限非商业演示、学习与本地复现**，商业用途请替换为合规商业 TTS 或真人录音。
- **示例工程第三方素材**：
  - 7 张历史照片均取自 Wikimedia Commons **公有领域（Public Domain）**，逐张来源与校验哈希记录在 `examples/xinhai-revolution/photo-sources.json`。
  - 示例配乐采用 Kevin MacLeod《Crusade - Heavy Industry》（**CC BY 4.0**，使用请按要求署名）。
  - 字体采用 Google Noto 思源宋体 `NotoSerifSC`（**SIL OFL 1.1**）。
  - 地形与自然地理数据来源：Copernicus DEM（须保留 ESA/DLR/Airbus 署名）、Natural Earth（Public Domain）。
- **上游依赖提示**：渲染引擎 Remotion 遵循 [Remotion License](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md)（个人与 ≤3 人团队免费，≥4 人商业公司须另行购置 Remotion 许可）。
- **地图合规提示**：本工具包仅提供技术管线与示例。如使用本工具包制作并公开发布涉及中国版图的地图视频，请务必严格遵守国家标准地图规范与相关审图要求。
- **品牌声明**：「地图饼 / MapPie」频道名称、标识与主频道专属配音音色不属于 MIT 授权范围。

---

> 🧩 **给频道老粉的小彩蛋**：仓库代码注释里特意保留了一些真实的工程踩坑记录和三位数期号（例如 `048`、`067`、`094` 等），对照 B 站「地图饼」合集还能翻到当年对应的“名场面”出处。

