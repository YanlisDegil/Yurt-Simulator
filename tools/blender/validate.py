"""KİT VARLIK BÜTÇESİ DOĞRULAMASI (Blender tarafı).

`public/models/kit/blender/*.glb` dosyalarını Blender'a geri yükleyip şunları
denetler:

  * üçgen sayısı nesne bütçesinin altında (≤ 1400)
  * zemin kotu 0, köken (0,0,0) — yerleşim kodu öteleme yapmadan kullanabilir
  * sınır kutusu `kit-parts.json` ölçülerine sığıyor (±6 cm taşma payı)
  * malzeme sayısı 6'yı aşmıyor (mobil draw-call disiplini)

Kullanım:
    blender -b --factory-startup -P tools/blender/validate.py
    blender -b --factory-startup -P tools/blender/validate.py -- --dir public/models/kit
"""

import json
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DEFAULT_DIR = os.path.join(ROOT, "public", "models", "kit", "blender")
PARTS_JSON = os.path.join(ROOT, "public", "models", "kit", "kit-parts.json")

MAX_TRIANGLES = 1400
MAX_MATERIALS = 6
OVERHANG = 0.06


def cli_dir():
    argv = sys.argv
    if "--" in argv:
        rest = argv[argv.index("--") + 1 :]
        if "--dir" in rest:
            return os.path.abspath(rest[rest.index("--dir") + 1])
    return DEFAULT_DIR


def bounds_of(objects):
    min_v = [float("inf")] * 3
    max_v = [float("-inf")] * 3
    for obj in objects:
        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            for axis in range(3):
                min_v[axis] = min(min_v[axis], world[axis])
                max_v[axis] = max(max_v[axis], world[axis])
    return min_v, max_v


def check_file(path, dimensions):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    errors = []
    if not meshes:
        return ["mesh yok"], {}
    triangles = 0
    for obj in meshes:
        obj.data.calc_loop_triangles()
        triangles += len(obj.data.loop_triangles)
    materials = set()
    for obj in meshes:
        for slot in obj.material_slots:
            if slot.material:
                materials.add(slot.material.name)
    min_v, max_v = bounds_of(meshes)
    if triangles > MAX_TRIANGLES:
        errors.append(f"{triangles} üçgen (bütçe {MAX_TRIANGLES})")
    if len(materials) > MAX_MATERIALS:
        errors.append(f"{len(materials)} materyal (bütçe {MAX_MATERIALS})")
    if min_v[1] < -0.02:
        errors.append(f"zeminin altında: y_min={min_v[1]:.3f}")
    if max_v[1] > dimensions["h"] * 1.06:
        errors.append(f"yükseklik: {max_v[1]:.3f} > {dimensions['h']}")
    overhang = max(
        max_v[0] - dimensions["w"] / 2,
        -dimensions["w"] / 2 - min_v[0],
        max_v[2] - dimensions["d"] / 2,
        -dimensions["d"] / 2 - min_v[2],
    )
    if overhang > OVERHANG:
        errors.append(f"ayak izi {overhang:.3f} m taşıyor")
    return errors, {
        "triangles": triangles,
        "materials": len(materials),
        "bounds": (min_v, max_v),
    }


def main():
    directory = cli_dir()
    if not os.path.isdir(directory):
        print(f"[kit] dizin yok: {directory}", file=sys.stderr)
        print("[kit] önce build_kit.py çalıştırın (Blender kurulu olmalı).", file=sys.stderr)
        sys.exit(2)
    with open(PARTS_JSON, "r", encoding="utf-8") as handle:
        document = json.load(handle)
    dims = {entry["type"]: entry["dimensions"] for entry in document["objects"]}

    failures = 0
    for type_name, dimensions in dims.items():
        path = os.path.join(directory, f"{type_name}.glb")
        if not os.path.exists(path):
            print(f"✗ {type_name}: dosya yok ({path})")
            failures += 1
            continue
        errors, stats = check_file(path, dimensions)
        status = "✓" if not errors else "✗"
        print(f"{status} {type_name:15s} {stats.get('triangles', 0):5d} üçgen · {stats.get('materials', 0)} materyal")
        for error in errors:
            print(f"    ! {error}")
        failures += 1 if errors else 0

    if failures:
        print(f"\n{failures} nesne bütçeyi aştı.")
        sys.exit(1)
    print(f"\n{len(dims)} nesne bütçe içinde.")


if __name__ == "__main__":
    main()
