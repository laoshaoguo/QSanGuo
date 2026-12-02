"""Run in Blender with the source .blend and its original PNGs side by side."""

import sys

import bpy


for material in bpy.data.materials:
    if not material.use_nodes:
        continue
    tree = material.node_tree
    texture = next((node for node in tree.nodes if node.type == "TEX_IMAGE"), None)
    output = next((node for node in tree.nodes if node.type == "OUTPUT_MATERIAL"), None)
    if texture is None or output is None or texture.image is None:
        continue
    texture.image.reload()
    texture.image.pack()
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    shader.inputs["Roughness"].default_value = 0.9
    tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])

bpy.ops.export_scene.gltf(
    filepath=sys.argv[sys.argv.index("--") + 1],
    export_format="GLB",
    export_animation_mode="ACTIONS",
    export_anim_single_armature=True,
)
