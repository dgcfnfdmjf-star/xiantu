"""用 Blender 4.3.2 的后台模式生成青禾。仅在独立、未打开工程的进程中运行。"""
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("请使用 blender -b --factory-startup --python-exit-code 1 --python generate.py")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 24
output = Path(__file__).resolve().with_name("qinghe.glb")

# Blender 单位为米，Z 向上，正脸朝 -Y。骨骼、网格都在同一坐标系中创建。
arm = bpy.data.armatures.new("FoxRig")
rig = bpy.data.objects.new("QingheRig", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')


def bone(name, parent, start, end):
    joint = arm.edit_bones.new(name)
    joint.head, joint.tail = start, end
    if parent:
        joint.parent = arm.edit_bones[parent]


bone("Root", None, (0, 0, 0), (0, 0, .18))
bone("Body", "Root", (0, 0, .32), (0, 0, .79))
bone("Head", "Body", (0, 0, .79), (0, 0, 1.26))
bone("Face", "Head", (0, 0, 1.08), (0, -.32, 1.08))
bone("Tail", "Root", (0, .14, .32), (-.64, .29, .615))
bone("TailTip", "Tail", (-.64, .29, .615), (-.78, .24, 1.02))
for sign, side in [(1, "L"), (-1, "R")]:
    elbow = (.47 * sign, -.07, .55)
    bone("Leg_" + side, "Root", (.13 * sign, 0, .33), (.13 * sign, 0, .08))
    bone("Foot_" + side, "Leg_" + side, (.13 * sign, 0, .08), (.13 * sign, -.18, .08))
    bone("Arm_" + side, "Body", (.19 * sign, 0, .65), elbow)
    wrist = (.677 * sign, -.122, .525)
    bone("Forearm_" + side, "Arm_" + side, elbow, wrist)
    bone("Hand_" + side, "Forearm_" + side, wrist, (.81 * sign, -.16, .52))
bpy.ops.object.mode_set(mode='OBJECT')
print(f"RIG bones={len(arm.bones)} root={arm.bones[0].name}")

# 每个色带存储从暗到亮的 sRGB 渐变，所有零件共用一张内嵌的底色图。
palette = {
    "fur": ("ebc8aa", "fff9ec"), "peach": ("ed835e", "ffc392"),
    "blush": ("ff9676", "ffb296"), "ink": ("291d27", "482931"),
    "cream": ("ffeed3", "ffffff"), "amber": ("b74b13", "ffae36"),
    "jade": ("075059", "21afa0"), "mint": ("1ba78a", "b0f8cf"),
    "night": ("103242", "19545c"), "red": ("bb3024", "ff6741"),
    "gold": ("d67e1d", "ffdc75"), "orange": ("da5721", "ffb044"),
}
image = bpy.data.images.new("QinghePalette", width=512, height=64, alpha=False)
pixels = []
strips = list(palette.values()) + [("ffffff", "ffffff")] * (16 - len(palette))
for row in range(64):
    for low, high in strips:
        rgb = [((63 - row) * a + row * b) / (63 * 255)
               for a, b in zip(bytes.fromhex(low), bytes.fromhex(high))]
        pixels.extend([*rgb, 1.0] * 32)
image.pixels[:] = pixels
image.pack()
material = bpy.data.materials.new("Paint")
material.use_nodes = True
material.use_backface_culling = True
shader = material.node_tree.nodes["Principled BSDF"]
shader.inputs["Roughness"].default_value = .78
texture = material.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = image
material.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])

vertices, faces, uvs, weights = [], [], [], []


def loft(part, color, rings, sides=16, curved=False):
    """截面为 (x,y,z,半径[,厚度])。首尾收尖，part 也可以是返回混合权重的函数。"""
    centers = [Vector(r[:3]) for r in rings]
    column = list(palette).index(color)
    for j, (pos, ring) in enumerate(zip(centers, rings)):
        n = Vector((0, 0, 1))
        if curved:
            n = (centers[min(j + 1, len(rings) - 1)] - centers[max(0, j - 1)]).normalized()
        u = Vector((0, 1, 0)).cross(n).normalized()
        v = n.cross(u)
        section = []
        for i in range(sides if ring[3] else 1):
            a = 2 * pi * i / sides
            section.append(len(vertices))
            vertices.append(pos + u * cos(a) * ring[3] + v * sin(a) * ring[-1])
            weights.append(part(pos) if callable(part) else {part: 1.0})
            # 色带两侧、两端留白，避免缩小和线性过滤时串色。
            uvs.append(((column + .5 + .22 * cos(a)) / 16,
                        .06 + .88 * j / (len(rings) - 1)))
        if len(section) == 1:
            section *= sides
        if j:
            for i in range(sides):
                quad = [previous[i], previous[(i + 1) % sides],
                        section[(i + 1) % sides], section[i]]
                faces.append(tuple(dict.fromkeys(quad)))  # 极点处变为三角形
        previous = section


def oval(part, color, center, radii, sides=12, steps=8, tilt=0):
    x, y, z = center
    rx, ry, rz = radii
    rings = [(x - tilt, y, z - rz, 0)]
    for j in range(1, steps):
        a = pi * j / steps
        rings.append((x - tilt * cos(a), y, z - rz * cos(a), rx * sin(a), ry * sin(a)))
    rings.append((x + tilt, y, z + rz, 0))
    loft(part, color, rings, sides)


def band(color, z, rx, ry, h, part="Body", x=0, y=0):
    loft(part, color, [(x, y, z - h, 0), (x, y, z - h, rx * .96, ry * .96),
                       (x, y, z, rx, ry), (x, y, z + h, rx * .96, ry * .96),
                       (x, y, z + h, 0)], 24)


# 尾巴、袍子、腰带、围巾与玉扣。
loft("Tail", "orange", [(0, .11, .29, 0), (-.18, .19, .31, .092),
     (-.4, .25, .36, .16), (-.56, .28, .45, .19), (-.64, .29, .59, .18),
     (-.65, .28, .71, .14), (-.63, .27, .77, 0)], curved=True)
loft("TailTip", "fur", [(-.62, .29, .57, 0), (-.64, .29, .615, .18),
     (-.66, .28, .72, .155), (-.65, .27, .83, .106), (-.70, .25, .95, .055),
     (-.78, .24, 1.02, 0)], curved=True)
loft("Body", "jade", [(0, 0, .225, 0), (0, 0, .24, .287, .205),
     (0, 0, .30, .308, .215), (0, 0, .48, .231, .186), (0, 0, .62, .245, .194),
     (0, 0, .697, .224, .18), (0, 0, .75, 0)], 28)
band("night", .263, .307, .218, .032)
band("gold", .302, .317, .225, .011)
band("night", .46, .271, .211, .046)
band("gold", .47, .274, .214, .009)
for s in [-1, 1]:
    loft("Body", "mint", [(s * .17, -.117, .7, 0), (s * .138, -.166, .66, .04),
         (s * .073, -.18, .578, .029), (0, -.185, .50, .028), (-s * .03, -.18, .46, 0)],
         10, True)
band("red", .71, .287, .222, .076)
oval("Body", "red", (-.19, -.147, .676), (.103, .087, .085))
oval("Body", "gold", (0, -.208, .46), (.067, .023, .069))
oval("Body", "mint", (0, -.231, .46), (.043, .016, .046))
oval("Body", "gold", (0, -.218, .362), (.018, .017, .045))

# 头、五官与耳朵。
oval("Head", "fur", (0, 0, 1.082), (.454, .354, .365), 36, 22)
for s in [-1, 1]:
    loft("Head", "fur", [(s * .262, 0, 1.2, 0), (s * .26, .012, 1.24, .182, .123),
         (s * .294, .02, 1.36, .149, .116), (s * .34, .02, 1.51, .096, .071),
         (s * .385, .008, 1.617, .04, .03), (s * .397, .008, 1.647, 0)])
    loft("Head", "peach", [(s * .276, -.08, 1.256, 0), (s * .303, -.09, 1.329, .099, .026),
         (s * .335, -.075, 1.412, .067, .03), (s * .365, -.046, 1.512, .026, .02),
         (s * .381, -.03, 1.559, 0)])
    oval("Face", "ink", (s * .182, -.319, 1.078), (.062, .037, .087), 18, 12)
    oval("Face", "amber", (s * .182, -.345, 1.047), (.04, .011, .03))
    oval("Face", "cream", (s * .182 - .018, -.353, 1.107), (.02, .01, .024))
    oval("Face", "cream", (s * .182 + .015, -.354, 1.047), (.009, .006, .009))
    oval("Face", "blush", (s * .268, -.272, .994), (.059, .028, .028))
    oval("Face", "orange", (s * .182, -.291, 1.212), (.044, .018, .017), tilt=-s * .008)
    oval("Face", "cream", (s * .061, -.328, .969), (.106, .054, .066))
    loft("Face", "ink", [(0, -.381, .989, 0), (0, -.383, .967, .008),
         (s * .026, -.384, .948, .007), (s * .054, -.383, .953, .007),
         (s * .069, -.381, .972, 0)], 8, True)
    oval("Face", "red", (s * .05, -.323, 1.24), (.012, .009, .03), tilt=s * .014)
oval("Face", "ink", (0, -.383, .997), (.034, .021, .021))
loft("Face", "red", [(0, -.344, 1.215, 0), (0, -.311, 1.276, .033, .023),
                      (0, -.261, 1.334, 0)], 10)
oval("Face", "gold", (0, -.341, 1.197), (.014, .009, .015))
# 发间两片茶叶与一颗小果。
oval("Head", "jade", (-.18, -.091, 1.456), (.071, .047, .101), tilt=-.068)
oval("Head", "mint", (-.05, -.1, 1.437), (.057, .042, .061), tilt=.073)
oval("Head", "red", (-.111, -.148, 1.412), (.048, .046, .05))

# 袖子在肘部混合两个关节，爪子跟随前臂，靴子直接跟随腿。
for s, side in [(1, "L"), (-1, "R")]:
    leg, upper, lower = "Leg_" + side, "Arm_" + side, "Forearm_" + side
    oval(leg, "night", (s * .133, 0, .188), (.106, .109, .16))
    foot, hand = "Foot_" + side, "Hand_" + side
    oval(foot, "night", (s * .133, -.045, .088), (.122, .163, .088), 18)
    band("gold", .143, .114, .14, .012, foot, s * .133, -.028)
    oval(foot, "jade", (s * .133, -.137, .095), (.109, .083, .064))

    def sleeve_weight(point):
        t = min(1, max(0, (abs(point.x) - .39) / .16))
        return {upper: 1 - t, lower: t}

    def sleeve(color, profile, group=lower):
        loft(group, color, [(s * x, -.07 - .25 * (x - .47),
             .55 + (.47 - x) * (.36 if x < .47 else .12), r) for x, r in profile], 16, True)

    sleeve("jade", [(.135, 0), (.193, .101), (.31, .123), (.398, .108),
                    (.47, .113), (.55, .128), (.608, .13), (.61, 0)], sleeve_weight)
    sleeve("night", [(.554, 0), (.565, .135), (.61, .137), (.63, .125), (.631, 0)])
    sleeve("gold", [(.559, 0), (.564, .139), (.578, .139), (.583, 0)])
    oval(hand, "fur", (s * .699, -.129, .524), (.117, .09, .098))
    oval(hand, "fur", (s * .681, -.174, .598), (.055, .051, .046))
    oval(hand, "peach", (s * .69, -.216, .52), (.045, .009, .046))
    for z in [-.043, 0, .043]:
        oval(hand, "peach", (s * (.757 - abs(z) * .4), -.207, .524 + z), (.017, .011, .016))

mesh = bpy.data.meshes.new("Qinghe")
mesh.from_pydata(vertices, [], faces)
assert not mesh.validate(), "存在不合法的面"
mesh.materials.append(material)
layer = mesh.uv_layers.new(name="PaletteUV")
for loop in mesh.loops:
    layer.data[loop.index].uv = uvs[loop.vertex_index]
for polygon in mesh.polygons:
    polygon.use_smooth = True
fox = bpy.data.objects.new("Qinghe", mesh)
scene.collection.objects.link(fox)
for joint in arm.bones:
    fox.vertex_groups.new(name=joint.name)
for index, influence in enumerate(weights):
    assert abs(sum(influence.values()) - 1) < 1e-6
    for name, weight in influence.items():
        if weight > 0:
            fox.vertex_groups[name].add([index], weight, 'REPLACE')
fox.parent = rig
fox.modifiers.new("Skin", 'ARMATURE').object = rig
print(f"MESH vertices={len(vertices)} triangles={sum(len(f) - 2 for f in faces)} "
      f"blended={sum(min(w.values()) > 0 and len(w) > 1 for w in weights)}")

# 旋转轴从骨架空间换到各骨骼的静止局部坐标。子骨自动继承父骨的运动。
def turn(name, degrees, frame):
    joint = rig.pose.bones[name]
    basis = joint.bone.matrix_local.to_quaternion()
    spin = Quaternion((0, -1, 0), radians(degrees))
    joint.rotation_quaternion = basis.inverted() @ spin @ basis
    joint.keyframe_insert("rotation_quaternion", frame=frame, group=name)


rig.animation_data_create()
for name, length in [("Idle", 60), ("Wave", 48)]:
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for offset in range(0, length + 1, 6):
        frame = offset + 1
        phase = 2 * pi * offset / length
        breath = .5 - .5 * cos(phase)
        body = rig.pose.bones["Body"]
        body.location.y = breath * .021  # 竖直骨的局部 Y 对应 Blender 世界 Z
        body.keyframe_insert("location", frame=frame, group="Body")
        turn("Head", 4 * sin(phase) + (5 * breath if name == "Wave" else 0), frame)
        turn("Tail", 8 * sin(phase), frame)
        turn("Arm_R", 33 - 4 * breath, frame)
        turn("Forearm_R", 23, frame)
        lift = min(1, offset / 12, (length - offset) / 12) if name == "Wave" else 0
        turn("Hand_L", 12 * sin(4 * phase) * lift, frame)
        turn("Arm_L", (-33 + 4 * breath) * (1 - lift) + 24 * lift, frame)
        turn("Forearm_L", -23 * (1 - lift) + (62 + 18 * cos(4 * phase)) * lift, frame)
    print(f"ACTION {name} frames=1..{length + 1} duration={length / scene.render.fps:.2f}s")

scene.frame_set(1)
result = bpy.ops.export_scene.gltf(
    filepath=str(output), export_format='GLB', export_yup=True, export_skins=True,
    export_texcoords=True, export_normals=True, export_image_format='AUTO',
    export_draco_mesh_compression_enable=False,
    export_influence_nb=4, export_all_influences=False, export_animations=True,
    export_animation_mode='ACTIONS', export_anim_single_armature=True,
    export_rest_position_armature=True, export_armature_object_remove=True,
    export_force_sampling=True, export_frame_step=1, export_frame_range=False, export_anim_slide_to_zero=True,
    export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False,
)
assert result == {'FINISHED'} and output.is_file()
print(f"GLB {output.name} bytes={output.stat().st_size}")
