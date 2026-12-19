"""Build an editable cat from the same model-space arrays as the web export.

blender -b -t 3 --python-exit-code 1 -P blender.py -- orange.json out
Use --mesh-only for sculpt review, --rig for the unanimated skin.
"""
import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector


def point(p):
    """glTF +Y up/+Z forward to Blender +Z up/-Y forward."""
    x, y, z = p
    return (x, -z, y)


def aim(obj, focus):
    obj.rotation_euler = (Vector(focus) - obj.location).to_track_quat('-Z', 'Y').to_euler()


def material(part):
    mat = bpy.data.materials.new(part['name'])
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    surface = nodes.get('Principled BSDF')
    eyes = 'eye' in part['name'].lower()
    surface.inputs['Roughness'].default_value = .36 if eyes else .81
    surface.inputs['Specular IOR Level'].default_value = .28 if eyes else .12
    base = surface.inputs['Base Color']
    base.default_value = (*part['color'][:3], 1)
    if part['image']:
        tex = nodes.new('ShaderNodeTexImage')
        tex.location = (-640, 300)
        tex.image = bpy.data.images.load(part['image'], check_existing=True)
        if not tex.image.packed_file:
            tex.image.pack()
        tint = nodes.new('ShaderNodeMixRGB')
        tint.blend_type = 'MULTIPLY'
        tint.location = (-320, 300)
        tint.inputs[0].default_value = 1.
        tint.inputs[2].default_value = (*part['color'][:3], 1)
        links.new(tex.outputs['Color'], tint.inputs[1])
        links.new(tint.outputs['Color'], base)
    if part['colors']:
        tint = nodes.new('ShaderNodeVertexColor')
        tint.layer_name = 'Coat'
        tint.location = (-640, 0)
        links.new(tint.outputs['Color'], base)
    return mat


def sculpt(part, group, kind, rig, variants):
    # Store UVs and colour per corner. Weld only render duplicates that
    # follow exactly the same morph trajectory and skin influences.
    lookup, remap, keep = {}, [], []
    for i, coords in enumerate(zip(part['base'], part['xyz'], part['seat'])):
        key = tuple(map(tuple, coords)) + (tuple(sorted(part['weights'][i].items())),)
        if key not in lookup:
            lookup[key] = len(keep)
            keep.append(i)
        remap.append(lookup[key])
    faces = [[remap[i] for i in face] for face in part['faces']]
    corners = [i for face in part['faces'] for i in face]
    mesh = bpy.data.meshes.new(part['name'])
    mesh.from_pydata([point(part['base'][i]) for i in keep], [], faces)
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
    # Preserve shading on the original head. Leave the deforming surfaces
    # on automatic normals so changing Seat cannot bake a standing normal.
    if part.get('normal'):
        mesh.normals_split_custom_set_from_vertices([
            point(part['normal'][src]) if part['weights'][src] == {'Head': 1.} else (0, 0, 0)
            for src in keep])
    if part['uv']:
        layer = mesh.uv_layers.new(name='Atlas')
        for corner, src in zip(layer.data, corners):
            u, v = part['uv'][src]
            corner.uv = u, 1-v
    if part['colors']:
        layer = mesh.color_attributes.new(name='Coat', type='FLOAT_COLOR', domain='CORNER')
        for corner, src in zip(layer.data, corners):
            corner.color = (*part['colors'][src][:3], 1)
    mesh.materials.append(material(part))
    obj = bpy.data.objects.new(part['name'], mesh)
    group.objects.link(obj)
    basis = obj.shape_key_add(name='Basis', from_mix=False)
    keys = {'calico':basis}
    for build, coords in variants.items():
        key = obj.shape_key_add(name=build.title()+' build', from_mix=False)
        for i, original in enumerate(keep):
            key.data[i].co = point(coords[original])
        key.value = float(kind==build)
        keys[build] = key
    seat = obj.shape_key_add(name='Seat', from_mix=False)
    seat.relative_key = keys[kind]
    for i, original in enumerate(keep):
        seat.data[i].co = point(part['seat'][original])
    for frame, value in [(-2, 0), (-1, 1), (0, 0)]:
        seat.value = value
        seat.keyframe_insert('value', frame=frame)
    if rig:
        obj.parent = rig
        groups = {}
        for i, original in enumerate(keep):
            for name, value in part['weights'][original].items():
                if name not in groups:
                    assert name in rig.data.bones, name
                    groups[name] = obj.vertex_groups.new(name=name)
                groups[name].add([i], value, 'REPLACE')
        obj.modifiers.new('Standing skin', 'ARMATURE').object = rig
    return obj


def skeleton(bind, group):
    arm = bpy.data.armatures.new('Standing skeleton')
    rig = bpy.data.objects.new('Cat', arm)
    group.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    arm.display_type = 'STICK'
    rig.show_in_front = True
    bpy.ops.object.mode_set(mode='EDIT')
    targets = dict(Pelvis='Body', Body='Spine', Spine='Chest', Chest='Neck',
                   Neck='Head', TailRoot='TailMid', TailMid='TailTip')
    for side in ('.L', '.R'):
        for chain in [('FrontUpper', 'FrontLower', 'FrontPaw'),
                      ('RearUpper', 'RearLower', 'RearAnkle', 'RearPaw')]:
            for a, b in zip(chain, chain[1:]):
                targets[a+side] = b+side
    for name, coords in bind.items():
        b = arm.edit_bones.new(name)
        b.head = point(coords)
        b.tail = point(bind[targets[name]]) if name in targets else b.head + Vector((0, -.06, 0))
        b.use_deform = name != 'Root'
    for b in arm.edit_bones:
        if b.name != 'Root':
            b.parent = arm.edit_bones['Root']
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def animate(rig, frames):
    # Root stays fixed. Convert absolute joint frames to pose basis in the
    # actual rest axes of each bone, retaining Blender's anatomical roll.
    for bone in rig.pose.bones:
        if bone.name == 'Root':
            continue
        bone.rotation_mode = 'QUATERNION'
        rest = bone.bone.matrix_local
        axes = rest.to_quaternion()
        inverse = axes.inverted()
        bone.keyframe_insert('location', frame=-1)
        bone.keyframe_insert('rotation_quaternion', frame=-1)
        for t, sample in enumerate(frames):
            xyz, (x, y, z, w) = sample[bone.name]
            bone.location = inverse @ (Vector(point(xyz)) - rest.translation)
            bone.rotation_quaternion = inverse @ Quaternion((w, x, -z, y)) @ axes
            bone.keyframe_insert('location', frame=t)
            bone.keyframe_insert('rotation_quaternion', frame=t)
    action = rig.animation_data.action
    action.name = 'Walk'
    for curve in action.fcurves:
        for k in curve.keyframe_points:
            k.interpolation = 'LINEAR'


def studio(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12
    scene.cycles.max_bounces = 2
    scene.cycles.use_denoising = False  # stock Linux builds may omit OpenImageDenoise
    scene.render.resolution_x = scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    world = scene.world = bpy.data.worlds.new('Warm ivory')
    world.use_nodes = True
    env = world.node_tree.nodes.get('Background')
    env.inputs['Color'].default_value = (1., .952, .88, 1.)
    # Separate the clean studio backdrop from the much dimmer sky fill.
    path = world.node_tree.nodes.new('ShaderNodeLightPath')
    strength = world.node_tree.nodes.new('ShaderNodeMath')
    strength.operation = 'MULTIPLY_ADD'
    strength.inputs[1].default_value = .53
    strength.inputs[2].default_value = .37
    world.node_tree.links.new(path.outputs['Is Camera Ray'], strength.inputs[0])
    world.node_tree.links.new(strength.outputs[0], env.inputs['Strength'])
    scene.use_nodes = True
    tree = scene.node_tree
    blur = tree.nodes.new('CompositorNodeBilateralblur')
    blur.iterations = 1
    blur.sigma_color = .24
    blur.sigma_space = 2.
    source = tree.nodes.get('Render Layers').outputs['Image']
    tree.links.new(source, blur.inputs[0])
    tree.links.new(source, blur.inputs[1])
    tree.links.new(blur.outputs[0], tree.nodes.get('Composite').inputs['Image'])
    studio_group = bpy.data.collections.new('Studio')
    scene.collection.children.link(studio_group)

    def link(name, data, location):
        obj = bpy.data.objects.new(name, data)
        obj.location = location
        studio_group.objects.link(obj)
        aim(obj, (0, 0, .42))
        return obj

    for name, location, watts, size, color in [
        ('Key', (-1.7, -2.5, 3.), 98, 2.2, (1., .94, .84)),
        ('Fill', (2.4, -1., 1.5), 40, 2., (.71, .84, 1.)),
        ('Rim', (.4, 2., 2.6), 112, 1.5, (1., .92, .81)),
    ]:
        data = bpy.data.lights.new(name, 'AREA')
        data.energy, data.size, data.color = watts, size, color
        link(name, data, location)
    cam = bpy.data.cameras.new('Orthographic')
    cam.type = 'ORTHO'
    scene.camera = link('Portrait', cam, (0, -4., .65))
    return scene.camera


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument('--mesh-only', action='store_true')
    modes.add_argument('--rig', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    data = json.loads(args.source.read_text())
    dest, kind = args.output.resolve(), data['kind']
    dest.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.frame_start = -2
    frames = [] if args.mesh_only or args.rig else data['frames']
    scene.frame_end = len(frames)-2 if frames else 0
    scene.render.fps = round((len(frames)-1) / data['duration']) if frames else 30
    group = bpy.data.collections.new(kind.title()+' kitten')
    scene.collection.children.link(group)
    rig = None if args.mesh_only else skeleton(data['bind'], group)
    variants = {k:json.loads((args.source.parent/(k+'.json')).read_text())['parts']
                for k in ('orange','black','tabby')}
    for i,part in enumerate(data['parts']):
        obj = sculpt(part, group, kind, rig, {k:v[i]['xyz'] for k,v in variants.items()})
        if not rig and 'fur' in obj.name.lower():
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
    # Change the path only after both materials have reused the same
    # packed image. A relative path during construction defeats check_existing.
    atlas, = [i for i in bpy.data.images if i.packed_file]
    atlas.filepath = '//' + Path(atlas.filepath).name
    if frames:
        animate(rig, frames)
    scene.timeline_markers.new('Stand', frame=-2)
    scene.timeline_markers.new('Seat', frame=-1)
    if frames:
        scene.timeline_markers.new('Walk', frame=0)
    camera = studio(scene)
    for suffix, frame, location, focus, width in [
        ('-side', -2, (4., 0, .423), (0, 0, .423), 1.45),
        ('-seat', -1, (0, -4., .69), (0, 0, .432), 1.06),
        ('-cat-preview', -2, (1.45, -4., .90), (0, 0, .416), 1.07)
    ]:
        if frames and suffix != "-cat-preview":
            continue
        scene.frame_set(frame)
        camera.location = location
        camera.data.ortho_scale = width
        aim(camera, focus)
        scene.render.filepath = str(dest / (kind + suffix + '.png'))
        bpy.ops.render.render(write_still=True)
    scene.render.filepath = '//' + kind + '-cat-preview.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(dest / (kind + '-cat.blend')), compress=True)
    print('STANDING_CAT', kind, 'bones', len(rig.data.bones) if rig else 0, 'frames', len(frames))


if __name__ == '__main__':
    main()
