"""Binary GLB JSON material sanitizer for Three.js / WebGL fp16 HalfFloat safety.

Fixes:
- Clamps KHR_materials_clearcoat.clearcoatRoughnessFactor >= 0.08 (when clearcoatFactor > 0)
  and removes empty clearcoat extensions (clearcoatFactor == 0).
- Clamps pbrMetallicRoughness.roughnessFactor >= 0.08 when present.
- Replaces any invalid texCoord: -1 with texCoord: 0 across all texture references.
- Clamps KHR_materials_emissive_strength.emissiveStrength <= 2.5.
- Converts KHR_materials_transmission materials into clean alphaMode: 'BLEND' so
  Three.js does not allocate a separate transmission pass inside EffectComposer.
"""

from __future__ import annotations

import glob
import json
import os
import struct
from typing import Any


def _fix_texcoords(obj: Any) -> int:
    fixed = 0
    if isinstance(obj, dict):
        if obj.get("texCoord") == -1:
            obj["texCoord"] = 0
            fixed += 1
        for v in obj.values():
            fixed += _fix_texcoords(v)
    elif isinstance(obj, list):
        for item in obj:
            fixed += _fix_texcoords(item)
    return fixed


def sanitize_gltf_json(gltf: dict[str, Any]) -> int:
    changes = 0
    changes += _fix_texcoords(gltf)

    uses_transmission = False
    for mat in gltf.get("materials", []):
        pbr = mat.get("pbrMetallicRoughness")
        if isinstance(pbr, dict):
            if "roughnessFactor" in pbr and pbr["roughnessFactor"] < 0.08:
                pbr["roughnessFactor"] = 0.08
                changes += 1

        exts = mat.get("extensions")
        if isinstance(exts, dict):
            if "KHR_materials_clearcoat" in exts:
                cc = exts["KHR_materials_clearcoat"]
                factor = cc.get("clearcoatFactor", 0.0)
                if factor <= 0.0:
                    del exts["KHR_materials_clearcoat"]
                    changes += 1
                elif cc.get("clearcoatRoughnessFactor", 0.0) < 0.08:
                    cc["clearcoatRoughnessFactor"] = 0.08
                    changes += 1

            if "KHR_materials_emissive_strength" in exts:
                es = exts["KHR_materials_emissive_strength"]
                if es.get("emissiveStrength", 1.0) > 2.5:
                    es["emissiveStrength"] = 2.5
                    changes += 1

            if "KHR_materials_transmission" in exts:
                del exts["KHR_materials_transmission"]
                mat["alphaMode"] = "BLEND"
                pbr = mat.setdefault("pbrMetallicRoughness", {})
                bcf = list(pbr.get("baseColorFactor", [0.9, 0.92, 0.95, 1.0]))
                if len(bcf) < 4:
                    bcf = [0.9, 0.92, 0.95, 0.32]
                else:
                    bcf[3] = min(float(bcf[3]), 0.32)
                pbr["baseColorFactor"] = bcf
                changes += 1

            if "KHR_materials_transmission" in exts:
                uses_transmission = True

            if not exts:
                del mat["extensions"]

    if not uses_transmission:
        for key in ("extensionsUsed", "extensionsRequired"):
            if key in gltf and isinstance(gltf[key], list):
                if "KHR_materials_transmission" in gltf[key]:
                    gltf[key] = [e for e in gltf[key] if e != "KHR_materials_transmission"]
                    changes += 1
                if not gltf[key]:
                    del gltf[key]

    return changes


def patch_glb_file(path: str) -> int:
    with open(path, "rb") as f:
        data = f.read()

    magic, version, total_len = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF" or version != 2:
        raise ValueError(f"Unsupported GLB header in {path}")

    jlen, jtype = struct.unpack_from("<II", data, 12)
    if jtype != 0x4E4F534A:
        raise ValueError(f"Missing JSON chunk in {path}")

    json_start = 20
    json_end = json_start + jlen
    gltf = json.loads(data[json_start:json_end].decode("utf-8"))

    changes = sanitize_gltf_json(gltf)
    if changes == 0:
        return 0

    raw_json = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    pad = (4 - (len(raw_json) % 4)) % 4
    padded_json = raw_json + (b" " * pad)

    rest = data[json_end:]
    new_total = 12 + 8 + len(padded_json) + len(rest)

    out = bytearray()
    out += struct.pack("<4sII", b"glTF", 2, new_total)
    out += struct.pack("<II", len(padded_json), 0x4E4F534A)
    out += padded_json
    out += rest

    with open(path, "wb") as f:
        f.write(out)

    return changes


def main() -> None:
    models_dir = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "public", "models")
    )
    for path in sorted(glob.glob(os.path.join(models_dir, "*.glb"))):
        n = patch_glb_file(path)
        print(f"{os.path.basename(path)}: {n} fixes")


if __name__ == "__main__":
    main()
