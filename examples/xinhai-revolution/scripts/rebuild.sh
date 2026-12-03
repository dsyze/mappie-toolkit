#!/bin/sh
# 071：计划时长 → 数据 → 投影 → 叠加面 → 南海诸岛附图框（在项目目录跑；配音改了也重跑一遍，路线时刻按字幕重算）
# 投影参数照 067（同一张「中国全境」底图，--river-rank 7，--region-warp-km 35）
set -e
export PYTHONIOENCODING=utf-8
python scripts/planned_durations.py
python data/build_data.py
python ../../tools/map/project_layers.py --meta build/basemap.meta.json --out src/data/map.json --seeds data/regions-seeds.geojson --extent data/extent.geojson --zones data/zones.geojson --region-fade public/region-fade.png --points data/places.geojson --lines data/routes.geojson --river-rank 7 --region-warp-km 35
python data/build_overlays.py
python data/build_inset.py
