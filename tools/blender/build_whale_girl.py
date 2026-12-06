"""Generate a first-pass, fully geometric 3D DeepSeek whale-girl desktop-pet model.

Run with Blender 4.x:
  blender --background --python tools/blender/build_whale_girl.py

This creates a Blender scene and exports:
  dsh-pet/assets/3d/whale-girl-blockout.glb

This is an editable geometric blockout, not a finished production character.
Refine against the credited multi-view reference before calling it a faithful final.
"""
import bpy
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "dsh-pet", "assets", "3d")
os.makedirs(OUT_DIR, exist_ok=True)

# Reset scene.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.materials, bpy.data.curves, bpy.data.meshes, bpy.data.cameras, bpy.data.lights):
    # Leave datablock cleanup to Blender's orphan purge; names are deterministic below.
    pass

def mat(name, color, metallic=0.0, roughness=0.55):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1.0)
    bs.inputs["Metallic"].default_value = metallic
    bs.inputs["Roughness"].default_value = roughness
    return m

NAVY = mat("Dress • midnight navy", (0.025, 0.055, 0.19))
BLUE = mat("Hair • deep ocean blue", (0.025, 0.12, 0.42))
CYAN = mat("Hair highlights • sea blue", (0.12, 0.42, 0.78))
PALE = mat("Skin • warm porcelain", (0.96, 0.72, 0.68))
WHITE = mat("Apron and lace • ivory", (0.96, 0.94, 0.91))
DARK = mat("Shoes and trim • ink blue", (0.018, 0.035, 0.10))
EYE = mat("Eyes • sapphire", (0.015, 0.12, 0.42), metallic=0.12, roughness=0.2)
GOLD = mat("Buttons • warm gold", (0.72, 0.43, 0.12), metallic=0.55, roughness=0.28)
PINK = mat("Blush", (0.95, 0.32, 0.42), roughness=0.8)

def uv(name, loc, scale, material, seg=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.shade_smooth()
    if material: o.data.materials.append(material)
    return o

def cone(name, loc, r1, r2, depth, material, vertices=48):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=loc)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(material)
    bevel = o.modifiers.new("Soft tailored edges", "BEVEL")
    bevel.width = 0.045
    bevel.segments = 3
    o.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return o

def rod(name, a, b, radius, material, radius2=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=radius, radius2=radius if radius2 is None else radius2,
                                    depth=d.length, location=(a+b)/2)
    o = bpy.context.object
    o.name = name
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = d.to_track_quat("Z", "Y")
    o.data.materials.append(material)
    bevel = o.modifiers.new("Rounded ends", "BEVEL")
    bevel.width = min(radius * 0.35, 0.06)
    bevel.segments = 3
    o.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return o

def curve_tube(name, points, radius, material, resolution=16):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 16
    c.bevel_depth = radius
    c.bevel_resolution = 4
    s = c.splines.new("BEZIER")
    s.bezier_points.add(len(points)-1)
    for p, co in zip(s.bezier_points, points):
        p.co = co
        p.handle_left_type = "AUTO"
        p.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(material)
    return o

# Character proportions: adult/mature silhouette, facing -Y.
# Head and face.
uv("Head", (0, -0.02, 3.03), (0.57, 0.48, 0.68), PALE)
uv("Hair cap", (0, 0.08, 3.42), (0.61, 0.52, 0.43), BLUE)
uv("Front fringe", (0, -0.39, 3.36), (0.52, 0.17, 0.31), BLUE)
# Side-swept fringe locks.
for side in (-1, 1):
    curve_tube("Fringe lock", [(side*0.43,-0.43,3.55),(side*0.34,-0.53,3.25),(side*0.18,-0.49,3.10)], 0.105, BLUE)
# Eyes, highlights, brows, blush and small mouth.
for side in (-1, 1):
    uv("Eye", (side*0.22, -0.463, 3.12), (0.105, 0.045, 0.145), EYE)
    uv("Eye glint", (side*0.245, -0.505, 3.18), (0.028, 0.016, 0.04), WHITE, 16, 12)
    curve_tube("Eyebrow", [(side*0.12,-0.46,3.34),(side*0.23,-0.48,3.37),(side*0.33,-0.45,3.34)], 0.018, BLUE)
    uv("Blush", (side*0.37, -0.43, 2.98), (0.075,0.018,0.035), PINK, 20, 12)
uv("Mouth", (0, -0.49, 2.94), (0.055,0.018,0.035), PINK, 20, 12)

# Long layered hair behind shoulders.
uv("Back hair mass", (0, 0.38, 2.48), (0.62, 0.32, 1.02), BLUE)
for side in (-1, 1):
    curve_tube("Long hair outer lock", [(side*0.48,0.05,3.38),(side*0.70,0.22,2.85),(side*0.63,0.30,2.10),(side*0.46,0.12,1.52)], 0.13, BLUE)
    curve_tube("Long hair highlight", [(side*0.50,-0.02,3.25),(side*0.62,0.03,2.75),(side*0.56,0.10,2.05)], 0.035, CYAN)
# Two whale-fin hair ornaments at the sides of the head.
for side in (-1, 1):
    fin = uv("Whale ear fin", (side*0.62, 0.02, 3.13), (0.28,0.12,0.19), CYAN)
    fin.rotation_euler[1] = side * math.radians(-18)
    uv("Fin inner", (side*0.63,-0.105,3.13), (0.17,0.025,0.09), WHITE)
# Maid headband and ruffle scallops.
curve_tube("Maid headband", [(-0.48,-0.18,3.55),(-0.30,-0.28,3.77),(0,-0.30,3.83),(0.30,-0.28,3.77),(0.48,-0.18,3.55)], 0.045, WHITE)
for i in range(13):
    x = -0.43 + i*0.071
    z = 3.68 + 0.13*(1-(x/0.5)**2)
    uv("Headband lace scallop", (x,-0.30,z), (0.07,0.055,0.07), WHITE, 16, 10)
# Blue side bow.
uv("Bow knot", (0.49,-0.30,3.48), (0.07,0.055,0.07), CYAN)
for s in (-1,1):
    bow = uv("Hair bow loop", (0.49+s*0.13,-0.28,3.48), (0.14,0.055,0.09), CYAN)
    bow.rotation_euler[1] = s*0.3

# Torso, blouse, collar, neck ribbon.
uv("Neck", (0,-0.02,2.53), (0.16,0.16,0.20), PALE)
cone("Navy bodice", (0,0,2.18), 0.42, 0.31, 0.72, NAVY)
uv("White blouse front", (0,-0.305,2.25), (0.29,0.055,0.39), WHITE)
uv("Collar bib", (0,-0.37,2.48), (0.22,0.035,0.12), WHITE)
uv("Blue neck bow knot", (0,-0.405,2.48), (0.055,0.035,0.06), CYAN)
for s in (-1,1):
    bow = uv("Neck bow wing", (s*0.12,-0.40,2.47), (0.13,0.035,0.07), CYAN)
    bow.rotation_euler[1] = s*0.25
# Buttons.
for z in (2.31,2.17,2.03):
    uv("Gold bodice button", (0,-0.37,z), (0.027,0.018,0.027), GOLD, 16, 10)

# Arms and puff sleeves, hands held in front.
for side in (-1,1):
    uv("Puff sleeve", (side*0.43,-0.01,2.34), (0.20,0.22,0.23), NAVY)
    rod("Forearm", (side*0.47,-0.10,2.25), (side*0.22,-0.42,1.95), 0.105, PALE, 0.085)
    uv("Cuff", (side*0.22,-0.42,1.95), (0.12,0.07,0.09), WHITE)
    uv("Hand", (side*0.13,-0.47,1.87), (0.105,0.08,0.13), PALE)

# Full maid skirt and front apron.
cone("Wide navy skirt", (0,0.02,1.52), 0.82, 0.34, 0.92, NAVY, 64)
cone("White apron panel", (0,-0.49,1.53), 0.42, 0.22, 0.79, WHITE, 48)
curve_tube("Apron neck strap", [(-0.23,-0.35,2.46),(0,-0.43,2.56),(0.23,-0.35,2.46)], 0.035, WHITE)
# Apron frill along hem.
for i in range(17):
    x = -0.43 + i*0.054
    z = 1.13 + 0.08*(1-(x/0.48)**2)
    uv("Apron hem lace", (x,-0.50,z), (0.07,0.045,0.065), WHITE, 16, 10)
# Whale emblem on apron.
uv("Apron whale emblem", (0,-0.555,1.56), (0.105,0.018,0.055), CYAN, 24, 12)

# Legs, stockings and Mary Jane shoes.
for side in (-1,1):
    rod("Leg", (side*0.22,0,1.10), (side*0.22,-0.01,0.38), 0.105, PALE, 0.085)
    uv("Mary Jane shoe", (side*0.22,-0.13,0.22), (0.17,0.29,0.12), DARK)
    rod("Shoe strap", (side*0.22,-0.34,0.27), (side*0.22,-0.02,0.30), 0.025, GOLD)

# Large whale tail behind the skirt: thick peduncle and two broad flukes.
curve_tube("Whale tail stem", [(0,0.40,1.20),(0,0.78,1.02),(0,1.10,0.92),(0,1.35,0.88)], 0.20, BLUE)
for side in (-1,1):
    fluke = uv("Whale tail fluke", (side*0.30,1.40,0.88), (0.38,0.18,0.16), BLUE)
    fluke.rotation_euler[1] = side*math.radians(-25)
    curve_tube("Tail fluke highlight", [(side*0.12,1.53,0.90),(side*0.34,1.56,0.94),(side*0.55,1.48,0.96)], 0.025, CYAN)

# Camera and studio lighting.
bpy.ops.object.camera_add(location=(4.8,-8.5,3.4))
camera = bpy.context.object
camera.name = "Preview Camera"
target = Vector((0,0.15,2.0))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.2
bpy.context.scene.camera = camera

def area(name, loc, power, size, color):
    bpy.ops.object.light_add(type="AREA", location=loc)
    o = bpy.context.object
    o.name = name
    o.data.energy = power
    o.data.shape = "DISK"
    o.data.size = size
    o.data.color = color
    o.rotation_euler = (Vector((0,0,2.0))-o.location).to_track_quat("-Z","Y").to_euler()

area("Key softbox", (4,-5,7), 750, 5, (0.78,0.87,1.0))
area("Fill softbox", (-4,-3,3.5), 500, 4, (1.0,0.78,0.82))
area("Rim light", (0,4,5), 900, 3, (0.35,0.58,1.0))

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 900
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.join(OUT_DIR, "whale-girl-preview.png")
scene.world.color = (0.08,0.08,0.08)
scene.camera.data.lens = 50

# Save editable source and export a real glTF binary.
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "whale-girl-blockout.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT_DIR, "whale-girl-blockout.glb"),
                          export_format="GLB", export_apply=True)
bpy.ops.render.render(write_still=True)
print("Created first-pass whale-girl 3D blockout in", OUT_DIR)
