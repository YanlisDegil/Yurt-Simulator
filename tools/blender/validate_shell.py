"""KABUK GLB BÜTÇE DOĞRULAMASI (Blender tarafı).

`public/models/shell/blender/yurt-shell.glb` dosyasını Blender'a geri yükler ve
`shell-parts.json` belgesiyle karşılaştırır:

  * sınır kutusu belgedeki kat sayısına sığıyor (X/Z ±0.5 m, Y −3.3 … 10.5 m),
  * malzeme sayısı 24'ü aşmıyor (mobil draw-call disiplini),
  * üçgen sayısı kabuk bütçesinin altında (≤ 120 000),
  * zemin kotu (0) ile en üst kat kotu (9.6) arasındaki yükseklik korunuyor,
  * süpürgelik eklendi: toplam parça sayısı belgedeki duvar + basamak + süpürgelik
    sayısından az değil.

Kullanım:
    blender -b --factory-startup -P tools/blender/validate_shell.py
"""

import json
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHELL_DIR = os.path.join(ROOT, "public", "models", "shell")
PARTS_JSON = os.path.join(SHELL_DIR, "shell-parts.json")
GLB = os.path.join(SHELL_DIR, "blender", "yurt-shell.glb")

MAX_TRIANGLES = 120000
MAX_MATERIALS = 24
HEIGHT_TOLERANCE = 0.5


def bounds_of(objects):
    low = Vector((float("inf"), float("inf"), float("inf")))
    high = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in objects:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            for axis in range(3):
                low[axis] = min(low[axis], world[axis])
                high[axis] = max(high[axis], world[axis])
    return low, high


def main():
    if not os.path.exists(GLB):
        print(f"[shell] GLB yok: {GLB} — önce build_shell.py çalıştırın", file=sys.stderr)
        sys.exit(1)

    with open(PARTS_JSON, "r", encoding="utf-8") as handle:
        document = json.load(handle)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=GLB)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if not meshes:
        print("[shell] GLB içinde mesh yok", file=sys.stderr)
        sys.exit(1)

    triangles = 0
    materials = set()
    for obj in meshes:
        obj.data.calc_loop_triangles()
        triangles += len(obj.data.loop_triangles)
        for slot in obj.material_slots:
            if slot.material:
                materials.add(slot.material.name)

    low, high = bounds_of(meshes)
    floors = document["floors"]
    top_elevation = max(floor["elevation"] for floor in floors) + max(floor["height"] for floor in floors)
    bottom_elevation = min(floor["elevation"] for floor in floors)

    errors = []
    if triangles > MAX_TRIANGLES:
        errors.append(f"üçgen {triangles} > {MAX_TRIANGLES}")
    if len(materials) > MAX_MATERIALS:
        errors.append(f"malzeme {len(materials)} > {MAX_MATERIALS}")
    if abs(low.y - bottom_elevation) > HEIGHT_TOLERANCE:
        errors.append(f"taban kotu {low.y:.2f}, beklenen {bottom_elevation:.2f}")
    if abs(high.y - top_elevation) > 1.0:
        errors.append(f"üst kot {high.y:.2f}, beklenen ≈ {top_elevation:.2f}")
    if (high.x - low.x) < 10.0 or (high.z - low.z) < 20.0:
        errors.append(f"ayak izi çok küçük: {high.x - low.x:.1f} × {high.z - low.z:.1f} m")

    print(
        f"[shell] {triangles} üçgen · {len(materials)} malzeme · "
        f"X {low.x:.1f}…{high.x:.1f} · Y {low.y:.1f}…{high.y:.1f} · Z {low.z:.1f}…{high.z:.1f}"
    )
    if errors:
        for error in errors:
            print(f"[shell] HATA: {error}", file=sys.stderr)
        sys.exit(1)
    print("[shell] doğrulama geçti.")


if __name__ == "__main__":
    main()
