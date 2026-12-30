"""KİT NESNELERİNİ BLENDER'DA KUR (Tur C).

Bu betik, `public/models/kit/kit-parts.json` içindeki parça listesini okuyup
aynı 10 nesneyi bpy ile kurar ve `public/models/kit/blender/<tür>.glb` olarak
dışa aktarır. Tarayıcıda çizilen geometri ile Blender çıktısı böylece **aynı
kaynaktan** beslenir; `tools/blender/validate.py` ikisini karşılaştırır.

Kullanım (Blender 4.x):
    blender -b --factory-startup -P tools/blender/build_kit.py
    blender -b --factory-startup -P tools/blender/validate.py

Not: Blender bu geliştirme ortamında kurulu değildir; betik CI'da veya
Blender kurulu bir makinede çalıştırılır. Node hattı (`tools/assets/build-kit.mjs`)
Blender olmadan da deterministik GLB üretir ve `npm run assets:validate` ile
doğrulanır.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KIT_DIR = os.path.join(ROOT, "public", "models", "kit")
PARTS_JSON = os.path.join(KIT_DIR, "kit-parts.json")
OUT_DIR = os.path.join(KIT_DIR, "blender")

CYL_SEGMENTS = 14


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(value):
    if value <= 0.04045:
        return value / 12.92
    return ((value + 0.055) / 1.055) ** 2.4


def material_for(key, hex_value):
    """Palet anahtarı için basit PBR materyali (vertex rengi yok, malzeme adı korunur)."""
    name = f"kit-{key}"
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    rgba = (
        srgb_to_linear(((hex_value >> 16) & 255) / 255),
        srgb_to_linear(((hex_value >> 8) & 255) / 255),
        srgb_to_linear((hex_value & 255) / 255),
        1.0,
    )
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = rgba
        if key in ("metal", "mirror"):
            principled.inputs["Metallic"].default_value = 0.85
            principled.inputs["Roughness"].default_value = 0.3
        elif key == "glass":
            principled.inputs["Roughness"].default_value = 0.08
            principled.inputs["Alpha"].default_value = 0.45
            material.blend_method = "BLEND"
        elif key == "lightPanel":
            principled.inputs["Emission Color"].default_value = rgba
            principled.inputs["Emission Strength"].default_value = 1.2
        else:
            principled.inputs["Roughness"].default_value = 0.75
    return material


def add_box(part, material):
    size = part["s"]
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=part["c"])
    obj = bpy.context.active_object
    obj.scale = (size[0], size[1], size[2])
    obj.rotation_euler = Euler(part.get("rot") or (0, 0, 0), "XYZ")
    obj.data.materials.append(material)
    return obj


def add_cylinder(part, material, r_top=None):
    radius = part["r"]
    height = part["h"]
    top = part.get("rTop", radius) if r_top is None else r_top
    bpy.ops.mesh.primitive_cone_add(
        vertices=CYL_SEGMENTS,
        radius1=radius,
        radius2=max(top, 0.0),
        depth=height,
        location=part["c"],
    )
    obj = bpy.context.active_object
    obj.rotation_euler = Euler(part.get("rot") or (0, 0, 0), "XYZ")
    obj.data.materials.append(material)
    return obj


def add_sphere(part, material):
    radius = part["r"]
    squash = part.get("squash", 1.0)
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16,
        ring_count=10,
        radius=radius,
        location=part["c"],
    )
    obj = bpy.context.active_object
    obj.scale = (1.0, 1.0, squash)
    obj.rotation_euler = Euler(part.get("rot") or (0, 0, 0), "XYZ")
    obj.data.materials.append(material)
    return obj


def apply_transforms():
    for obj in bpy.context.selected_objects:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def join_objects(name):
    bpy.ops.object.select_all(action="SELECT")
    if not bpy.context.selected_objects:
        return None
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    merged = bpy.context.active_object
    merged.name = name
    merged.data.name = f"{name}-mesh"
    # Köken: zemin merkezi (0,0,0) — yerleşimde item.x/z ile ötelenir.
    bpy.context.scene.cursor.location = (0.0, 0.0, 0.0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return merged


def build_object(entry, palette):
    reset_scene()
    for part in entry["parts"]:
        key = part["mat"]
        material = material_for(key, palette.get(key, 0x9A978D))
        shape = part.get("shape", "box")
        if shape == "cyl":
            if part.get("rTop") is not None and part["rTop"] != part["r"]:
                add_cylinder(part, material)
            else:
                add_cylinder(part, material, r_top=part["r"])
        elif shape == "sphere":
            add_sphere(part, material)
        else:
            add_box(part, material)
    apply_transforms()
    merged = join_objects(entry["type"])
    return merged


def export_glb(type_name):
    os.makedirs(OUT_DIR, exist_ok=True)
    target = os.path.join(OUT_DIR, f"{type_name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=target,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        use_selection=False,
    )
    return target


def main():
    with open(PARTS_JSON, "r", encoding="utf-8") as handle:
        document = json.load(handle)
    palette = document["palette"]
    written = []
    for entry in document["objects"]:
        merged = build_object(entry, palette)
        if merged is None:
            print(f"[kit] {entry['type']}: parça yok, atlandı", file=sys.stderr)
            continue
        triangles = sum(len(poly.vertices) - 2 for poly in merged.data.polygons)
        target = export_glb(entry["type"])
        written.append((entry["type"], triangles, target))
        print(f"[kit] {entry['type']}: {triangles} üçgen → {target}")
    print(f"[kit] {len(written)} nesne yazıldı.")


if __name__ == "__main__":
    main()
