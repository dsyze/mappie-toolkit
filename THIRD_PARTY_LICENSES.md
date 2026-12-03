# Third-Party Licenses, Data Sources & Attribution

本文件详细列出 `mappie-toolkit` 仓库及官方示例工程（`examples/xinhai-revolution`）所涉及的全部代码、数据、图片、音频、字体与外部软件依赖的授权情况与合规要求。

---

## 1. 本仓库原创代码与开源示例语音

- **原创代码**：`tools/`、`workflows/`、`examples/xinhai-revolution/src/`、`data/`、`scripts/`、文档与配置，全部采用 [MIT License](LICENSE)。
- **开源示例语音（重要区分）**：
  - `shared/tts/mappie_oss_ref.wav`：专为本开源项目独立生成的合成参考音（由 Google Flow 生成，与「地图饼」主频道声线完全隔离），仅作开源示例测试与复现使用。
  - `examples/xinhai-revolution/public/voiceover/S01–S39.mp3`：使用 **Fish Speech S2 Pro** 在 **Fish Audio Research License**（非商业 / 科研许可）下生成的示例旁白音频。**仅限非商业演示、学习与本地复现测试使用**，禁止用于训练或改进任何基础生成式 AI 模型；如需商业用途，请替换为具备商业授权的 TTS（如 Azure TTS、Fish Audio 商业授权或真人配音）。
- **品牌保留**：「地图饼 / MapPie」频道名称、视觉标识及主频道专属声线不属于 MIT 授权范围，不得冒用官方名义发布内容。

---

## 2. 地理高程与矢量数据源

| 数据源 | 用途 | 许可 / 署名要求 |
|---|---|---|
| **Copernicus DEM (GLO-90 / GLO-30)** | 真实地形高程（`tools/map/fetch_dem.py`） | Copernicus 开放数据许可（免费商用/非商用）。公开发布成片时须保留官方署名：<br>`© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.` |
| **Natural Earth 10m** | 海岸线、陆地、河流、湖泊、基础政区（`tools/map/fetch_vectors.py`） | **Public Domain（公有领域）**，可自由使用，建议注明来源 `naturalearthdata.com`。 |
| **自然资源部标准地图** | `shared/geodata/standard-map/china-boundary.geojson`（示例南海诸岛附图断续线参照） | 来源审图号 **`GS(2023)2762号`**（《中国地图 1∶1000万（界线版）》）。**合规要求**：涉及中国版图的公开发布与再编辑须严格遵守国家《地图管理条例》与地图审核规定。 |

---

## 3. 示例历史照片（Wikimedia Commons）

- **清单**：[`examples/xinhai-revolution/photo-sources.json`](examples/xinhai-revolution/photo-sources.json)
- **许可**：7 张历史人物与事件照片均经 Wikimedia Commons API 核验为 **Public Domain（公有领域）**。
- **分发方式**：仓库不直接包含图片二进制文件，仅提供来源清单与 SHA-256 校验，由用户在本地运行 `scripts/fetch_photos.py` 自行拉取。

---

## 4. 可选高清素材包（GitHub Release 附件，未直接提交至 Git）

为控制 Git 仓库体积，以下大体积素材打包在 Release 附件（`xinhai-assets-v0.1.zip`）中按需下载：

| 素材 | 来源 | 许可 | 使用要求 |
|---|---|---|---|
| `public/basemap.jpg`（16K 底图） | 由本仓库 `tools/map/` 基于 Copernicus DEM + Natural Earth 渲染合成 | 数据遵循 Copernicus + Public Domain；脚本遵循 MIT | 发布成片时保留 Copernicus DEM 署名 |
| `public/Kevin MacLeod - Crusade - Heavy Industry.mp3` | **Kevin MacLeod** — *Crusade - Heavy Industry*（incompetech.com） | **CC BY 4.0**（Creative Commons Attribution 4.0 International） | 使用或二次发布时须在简介中署名：`Crusade - Heavy Industry by Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License (http://creativecommons.org/licenses/by/4.0/)` |
| `public/fonts/NotoSerifSC-Bold.otf` / `Black.otf` | Google Noto Fonts（思源宋体） | **SIL Open Font License 1.1 (OFL-1.1)** | 免费商用与再分发，不得单独出售字体文件本身 |

---

## 5. 上游外部软件与模型依赖（用户自行安装）

本仓库不包含以下软件或模型权重，仅通过命令行或标准依赖清单调用：

- **Remotion**（`@remotion/*`、`remotion`）：遵循 [Remotion License](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md)。**特别提示**：个人、非营利组织及 **3 人及以下公司**可免费使用；**4 人及以上商业公司**在生产环境使用 Remotion 渲染视频须另行向 Remotion 购买商业许可。
- **Blender**（外部独立进程调用渲染 3D 晕渲）：**GNU GPL-3.0**。
- **FFmpeg**（外部独立进程调用音视频处理）：**LGPL-2.1+ / GPL-2.0+**。
- **Fish Speech S2 Pro**（可选，重新配音时使用）：遵循 **Fish Audio Research License Agreement**（`Copyright © 39 AI, INC.`，**仅限科研与非商业用途免费**；任何商业用途须另行联系 `business@fish.audio` 获取商业许可，且禁止使用模型或其输出训练/改进其他基础生成式 AI 模型）。本仓库不包含 Fish Speech 源码或权重，用户亦可切换至 `--engine azure` 或其他商业合规 TTS 引擎。
- **faster-whisper / OpenAI Whisper**（可选，字幕对齐时使用）：**MIT License**。
