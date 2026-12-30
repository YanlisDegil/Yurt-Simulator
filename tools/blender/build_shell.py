"""MİMARİ KABUĞU BLENDER'DA KUR (Tur E).

`public/models/shell/shell-parts.json` belgesini okur ve bpy ile aynı kabuğu kurar:

  * kat döşemeleri (taşıyıcı + zemin kaplaması),
  * duvarlar (açıklıklar kapı/pencere boşluğu olarak kesilir),
  * merdivenler (taşıyıcı gövde + ahşap basamak kaplaması + rıht + metal burun),
  * sahanlıklar, orta duvar (parapet) ve ahşap küpeşte kapağı,
  * süpürgelikler (9 cm ahşap bordür).

Ölçüler Node tarafındaki prosedürel geometriyle **birebir** aynıdır
(`src/world/architecture.js`); belge `tools/assets/export-shell.mjs` ile üretilir.

Kullanım (Blender 4.x):
    node tools/assets/export-shell.mjs
    blender -b --factory-startup -P tools/blender/build_shell.py
    blender -b --factory-startup -P tools/blender/validate_shell.py

Çıktı: `public/models/shell/blender/yurt-shell.glb`

Not: Blender bu geliştirme ortamında kurulu değildir; betik CI'da veya Blender
kurulu bir makinede çalıştırılır. Tarayıcı kabuğu Blender'a ihtiyaç duymaz.
"""

import json
import os
import sys

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SHELL_DIR = os.path.join(ROOT, "public", "models", "shell")
PARTS_JSON = os.path.join(SHELL_DIR, "shell-parts.json")
OUT_DIR = os.path.join(SHELL_DIR, "blender")

WALL_TOP_TRIM = 0.021  # duvarlar üst kat zemin kaplamasının 2.1 cm altında biter
TREAD = 0.045
RISER = 0.014
SKIRT_GAP = 0.008


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(value):
    if value <= 0.04045:
        return value / 12.92
    return ((value + 0.055) / 1.055) ** 2.4


def material_for(key, hex_value):
    name = f"shell-{key}"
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
        principled.inputs["Roughness"].default_value = 0.82
    material.diffuse_color = rgba
    return material


def add_box(name, center, size, material):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    return obj


def rect_size(rect):
    return (rect["maxX"] - rect["minX"], rect["maxZ"] - rect["minZ"])


def rect_center(rect):
    return ((rect["minX"] + rect["maxX"]) / 2.0, (rect["minZ"] + rect["maxZ"]) / 2.0)


def build_floor_discs(document, materials):
    parts = []
    for floor in document["floors"]:
        for slab in floor["slabs"]:
            w, d = rect_size(slab["rect"])
            cx, cz = rect_center(slab["rect"])
            elevation = floor["elevation"]
            # Taşıyıcı döşeme (alt yüzü alt katın tavanı)
            parts.append(
                add_box(
                    f"slab:{floor['id']}:{slab['cellId']}",
                    (cx, elevation - 0.13, cz),
                    (w, 0.2, d),
                    materials["ceiling"],
                )
            )
            # Zemin kaplaması (2 cm; üst yüz tam olarak kat kotunda)
            parts.append(
                add_box(
                    f"floor:{floor['id']}:{slab['cellId']}",
                    (cx, elevation - 0.01, cz),
                    (w, 0.02, d),
                    materials.get(slab["material"], materials["concrete"]),
                )
            )
    return parts


def build_walls(document, materials):
    parts = []
    for wall in document["walls"]:
        elevation = wall["elevation"]
        top = elevation + wall["height"] - WALL_TOP_TRIM
        thickness = wall["thickness"]
        material = materials.get(wall["material"], materials["wall"])
        # Açıklıkları boşluk bırakacak şekilde duvar parçalarına böl.
        spans = [(wall["start"], wall["end"], elevation, top)]
        for opening in wall["openings"]:
            next_spans = []
            for (start, end, y0, y1) in spans:
                if opening["end"] <= start or opening["start"] >= end:
                    next_spans.append((start, end, y0, y1))
                    continue
                if opening["start"] > start:
                    next_spans.append((start, opening["start"], y0, y1))
                if opening["end"] < end:
                    next_spans.append((opening["end"], end, y0, y1))
                # Pencere: alt ve üst parçalar
                if opening["kind"] == "window":
                    base = elevation + opening["sill"]
                    head = base + (opening["header"] - opening["sill"])
                    if opening["sill"] > 0.001:
                        next_spans.append((opening["start"], opening["end"], y0, base))
                    if head < y1 - 0.001:
                        next_spans.append((opening["start"], opening["end"], head, y1))
            spans = next_spans
        for index, (start, end, y0, y1) in enumerate(spans):
            if end - start <= 1e-4 or y1 - y0 <= 1e-4:
                continue
            center_y = (y0 + y1) / 2.0
            if wall["dir"] == "x":
                center = ((start + end) / 2.0, center_y, wall["line"])
                size = (end - start, y1 - y0, thickness)
            else:
                center = (wall["line"], center_y, (start + end) / 2.0)
                size = (thickness, y1 - y0, end - start)
            parts.append(add_box(f"wall:{wall['id']}:{index}", center, size, material))
    return parts


def build_stairs(document, materials):
    parts = []
    for stair in document["stairs"]:
        lower = stair["lowerElevation"]
        last_top = {"east": lower, "west": lower + stair["totalRise"] / 2.0}
        for step in stair["steps"]:
            rect = step["rect"]
            w, d = rect_size(rect)
            cx, cz = rect_center(rect)
            top_y = step["topY"]
            height = top_y - lower
            if height <= 1e-4:
                continue
            # Alçalan taraf: rıht kaplamasının oturduğu yüz (doğu +Z, batı −Z).
            descend = 1.0 if step["flight"] == "east" else -1.0
            face_z = rect["maxZ"] if step["flight"] == "east" else rect["minZ"]
            # Taşıyıcı gövde (rıht kaplamasına yer açmak için 1.4 cm içeride)
            parts.append(
                add_box(
                    f"step:{stair['id']}:{step['flight']}:{step['index']}:body",
                    (cx, lower + (height - TREAD) / 2.0, cz - descend * RISER / 2.0),
                    (w, max(0.02, height - TREAD), max(0.02, d - RISER)),
                    materials["stone"],
                )
            )
            # Ahşap kaplama (1 cm burun payı)
            parts.append(
                add_box(
                    f"step:{stair['id']}:{step['flight']}:{step['index']}:tread",
                    (cx, top_y - TREAD / 2.0, cz),
                    (w - 0.012, TREAD, d + 0.01),
                    materials["stairTread"],
                )
            )
            # Rıht kaplaması (yükseliş yönüne bakan yüz)
            riser_z = face_z - descend * RISER / 2.0
            rise = max(0.06, top_y - last_top.get(step["flight"], lower))
            last_top[step["flight"]] = top_y
            parts.append(
                add_box(
                    f"step:{stair['id']}:{step['flight']}:{step['index']}:riser",
                    (cx, top_y - TREAD - rise / 2.0, riser_z),
                    (w - 0.02, rise + 0.004, RISER),
                    materials["stairRiser"],
                )
            )
            # Kaymaz metal burun: basılan ön kenarda, kaplamanın içine gömülü
            nose_z = face_z - descend * 0.025
            parts.append(
                add_box(
                    f"step:{stair['id']}:{step['flight']}:{step['index']}:nose",
                    (cx, top_y + 0.002, nose_z),
                    (w - 0.01, 0.01, 0.05),
                    materials["metal"],
                )
            )

        landing = stair["landing"]
        w, d = rect_size(landing["rect"])
        cx, cz = rect_center(landing["rect"])
        parts.append(
            add_box(
                f"landing:{stair['id']}:stone",
                (cx, landing["topY"] - 0.06, cz),
                (w, 0.08, d),
                materials["stone"],
            )
        )
        parts.append(
            add_box(
                f"landing:{stair['id']}:tread",
                (cx, landing["topY"] - 0.01, cz),
                (w - 0.02, 0.02, d - 0.02),
                materials["stairTread"],
            )
        )

        parapet = stair["parapet"]
        pw, pd = rect_size(parapet["rect"])
        pcx, pcz = rect_center(parapet["rect"])
        parapet_top = parapet["topY"] - WALL_TOP_TRIM
        parts.append(
            add_box(
                f"parapet:{stair['id']}",
                (pcx, (lower + parapet_top) / 2.0, pcz),
                (pw, parapet_top - lower, pd),
                materials["wall"],
            )
        )
        parts.append(
            add_box(
                f"parapet:{stair['id']}:cap",
                (pcx, parapet_top + 0.03, pcz),
                (pw + 0.06, 0.06, pd + 0.02),
                materials["woodDark"],
            )
        )
    return parts


def build_skirting(document, materials):
    parts = []
    height = document["skirting"]["height"]
    thickness = document["skirting"]["thickness"]
    for index, segment in enumerate(document["skirting"]["segments"]):
        y = segment["elevation"] + 0.001 + height / 2.0
        if segment["dir"] == "x":
            center = (segment["center"], y, segment["line"])
            size = (segment["length"], height, thickness)
        else:
            center = (segment["line"], y, segment["center"])
            size = (thickness, height, segment["length"])
        parts.append(add_box(f"skirting:{index}", center, size, materials["trim"]))
    return parts


def main():
    with open(PARTS_JSON, "r", encoding="utf-8") as handle:
        document = json.load(handle)
    reset_scene()
    materials = {key: material_for(key, value) for key, value in document["palette"].items()}

    parts = []
    parts.extend(build_floor_discs(document, materials))
    parts.extend(build_walls(document, materials))
    parts.extend(build_stairs(document, materials))
    parts.extend(build_skirting(document, materials))

    # Hepsini tek nesnede birleştir: dağıtımda tek çizim çağrısı.
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0] if parts else None
    if parts:
        bpy.ops.object.join()
        merged = bpy.context.active_object
        merged.name = "yurt-shell"
        triangles = sum(len(poly.vertices) - 2 for poly in merged.data.polygons)
    else:
        merged = None
        triangles = 0

    os.makedirs(OUT_DIR, exist_ok=True)
    target = os.path.join(OUT_DIR, "yurt-shell.glb")
    if merged:
        bpy.ops.export_scene.gltf(
            filepath=target,
            export_format="GLB",
            export_apply=True,
            export_yup=True,
            use_selection=False,
        )
    print(f"[shell] {len(parts)} parça · {triangles} üçgen → {target}")
    print(f"[shell] kat {document['stats']['floors']} · duvar {document['stats']['walls']} · "
          f"basamak {document['stats']['steps']} · süpürgelik {document['stats']['skirtingSegments']}")


if __name__ == "__main__":
    main()
