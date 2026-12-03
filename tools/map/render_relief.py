"""Blender 无头渲染地形光影图（纯白材质 + 低角度西北光 + 天空补光），输出 16-bit 灰度 PNG。

只渲染光影，不含颜色；颜色在 compose_basemap.py 里合成，调色无需重渲。

用法：
  blender -b --factory-startup -P render_relief.py -- --dir <prep_dem 输出目录>
      [--exaggeration 4] [--mesh-scale 0.5] [--samples 64] [--sun-azimuth 315] [--sun-elevation 30]
"""

import argparse
import json
import math
import sys
from pathlib import Path

import bpy

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--dir", type=Path, required=True)
ap.add_argument("--exaggeration", type=float, default=4.0)
ap.add_argument("--mesh-scale", type=float, default=0.5, help="网格顶点数相对像素数的比例（每轴）")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--sun-azimuth", type=float, default=315.0, help="光源方位角，0=北，顺时针")
ap.add_argument("--sun-elevation", type=float, default=30.0)
ap.add_argument("--out", default="relief_shade.png")
args = ap.parse_args(argv)

meta = json.loads((args.dir / "basemap.meta.json").read_text(encoding="utf-8"))
W, H = meta["width"], meta["height"]
km_per_px = meta["metersPerPixel"] / 1000
plane_w, plane_h = W * km_per_px, H * km_per_px  # 场景单位 = km
enc = meta["heightmapEncoding"]

scene = bpy.context.scene
for obj in list(bpy.data.objects):
    bpy.data.objects.remove(obj, do_unlink=True)

# --- 地形网格 ---
bpy.ops.mesh.primitive_grid_add(
    x_subdivisions=int(W * args.mesh_scale),
    y_subdivisions=int(H * args.mesh_scale),
    size=1,
)
terrain = bpy.context.active_object
terrain.scale = (plane_w, plane_h, 1)
bpy.ops.object.transform_apply(scale=True)

height_img = bpy.data.images.load(str(args.dir / "heightmap.png"))
height_img.colorspace_settings.name = "Non-Color"

tex = bpy.data.textures.new("Height", type="IMAGE")
tex.image = height_img
tex.extension = "EXTEND"
disp = terrain.modifiers.new("Displace", type="DISPLACE")
disp.texture = tex
disp.texture_coords = "UV"
disp.direction = "Z"
disp.strength = (enc["max"] - enc["min"]) / 1000 * args.exaggeration
disp.mid_level = -enc["min"] / (enc["max"] - enc["min"])  # 海平面 = 0

# --- 纯白漫反射材质 + 全分辨率凹凸补细节 ---
mat = bpy.data.materials.new("Shade")
mat.use_nodes = True
nodes, links = mat.node_tree.nodes, mat.node_tree.links
bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
bsdf.inputs["Roughness"].default_value = 1.0
img_node = nodes.new("ShaderNodeTexImage")
img_node.image = height_img
img_node.interpolation = "Cubic"
bump = nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.6
links.new(img_node.outputs["Color"], bump.inputs["Height"])
links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
terrain.data.materials.append(mat)
bpy.ops.object.shade_smooth()

# --- 光照 ---
az, el = math.radians(args.sun_azimuth), math.radians(args.sun_elevation)
sun_data = bpy.data.lights.new("Sun", type="SUN")
sun_data.energy = 4.0
sun_data.angle = math.radians(2.0)
sun = bpy.data.objects.new("Sun", sun_data)
scene.collection.objects.link(sun)
# 光线方向：从 azimuth 方向（北=+Y）照来，仰角 el
sun.rotation_euler = (math.pi / 2 - el, 0, -az + math.pi)

world = scene.world or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs["Color"].default_value = (1, 1, 1, 1)
bg.inputs["Strength"].default_value = 0.18

# --- 正交顶视相机 ---
cam_data = bpy.data.cameras.new("Cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = max(plane_w, plane_h)
cam_data.clip_end = 1000
cam = bpy.data.objects.new("Cam", cam_data)
cam.location = (0, 0, 200)
scene.collection.objects.link(cam)
scene.camera = cam

# --- 渲染设置 ---
try:
    scene.render.engine = "CYCLES"
except TypeError as e:
    print(e)
    raise
scene.cycles.samples = args.samples
scene.cycles.use_denoising = True
prefs = bpy.context.preferences.addons["cycles"].preferences
for backend in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = backend
        prefs.get_devices()
        if any(d.type == backend for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == backend
            scene.cycles.device = "GPU"
            print(f"using GPU via {backend}")
            break
    except TypeError:
        continue

scene.render.resolution_x = W
scene.render.resolution_y = H
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "BW"
scene.render.image_settings.color_depth = "16"
scene.render.filepath = str(args.dir / args.out)

bpy.ops.render.render(write_still=True)
print(f"wrote {scene.render.filepath}")
