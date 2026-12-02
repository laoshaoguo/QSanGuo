"""Make mobile GLBs from the original V2.5 GLBs. Preserve animation and mesh buffers."""
import io
import json
from pathlib import Path
import struct
import sys
from PIL import Image

for name in ("enemy-warrior.glb", "enemy-rogue.glb"):
    original = (Path(sys.argv[1]) / name).read_bytes()
    size = struct.unpack_from("<I", original, 12)[0]
    model = json.loads(original[20:20 + size])
    binary = original[28 + size:]
    images = {item["bufferView"] for item in model["images"]}
    packed = bytearray()
    for index, view in enumerate(model["bufferViews"]):
        start = view.get("byteOffset", 0)
        data = binary[start:start + view["byteLength"]]
        if index in images:
            texture = Image.open(io.BytesIO(data)).convert("RGBA")
            texture.thumbnail((texture.width // 2, texture.height // 2), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            texture.save(output, format="PNG", optimize=True)
            data = output.getvalue()
        packed.extend(bytes(-len(packed) % 4))
        view.update(byteOffset=len(packed), byteLength=len(data))
        packed.extend(data)
    model["buffers"][0]["byteLength"] = len(packed)
    packed.extend(bytes(-len(packed) % 4))
    header = json.dumps(model, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    glb = struct.pack("<4sIIII", b"glTF", 2, 28+len(header)+len(packed),len(header),0x4E4F534A)
    (Path(sys.argv[2])/name).write_bytes(glb+header+struct.pack("<II",len(packed),0x004E4942)+packed)
