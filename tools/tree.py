"""Build the central fir from curved sprays and export Blender's glTF asset.
Run with npm run model. No add-ons or external textures needed.
"""
import bpy
import math
import random
from pathlib import Path

sin, cos, tau, pi = math.sin, math.cos, math.tau, math.pi
rng = random.Random(1224)
pick, unit = rng.choice, rng.uniform
out = Path(__file__).resolve().parents[1] / 'public' / 'models'
out.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)


class Part:
    def __init__(self, name, color, gloss=0.74, metal=0):
        self.v, self.f = [], []
        self.name = name
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        rgb = [pow(int(color[i:i+2], 16) / 255, 2.2) for i in range(0, 6, 2)]
        bsdf.inputs['Base Color'].default_value = (*rgb, 1)
        bsdf.inputs['Roughness'].default_value = gloss
        bsdf.inputs['Metallic'].default_value = metal
        self.mat = mat

    def rings(self, rings, sides, reverse=False):
        base = len(self.v)
        for i, ring in enumerate(rings):
            self.v.extend(ring)
            if i == 0:
                continue
            start = base + (i - 1) * sides
            for j in range(sides):
                a = start + j
                b = start + (j + 1) % sides
                face = (a, b, b+sides, a+sides)
                self.f.append(face[::-1] if reverse else face)
        self.f.extend([tuple(range(base + sides - 1, base - 1, -1)),
                       tuple(range(len(self.v)-sides, len(self.v)))])

    def object(self, smooth=True):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v, [], self.f)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(self.mat)
        for face in mesh.polygons:
            face.use_smooth = smooth
        return obj


# Layered, bent branch cards. Each card carries a complete high-resolution
# spray in the browser. Their width axes follow the local twig direction.
bark = Part('Bark', '512f1d')
gold = Part('Starlight', 'ffb527', 0.26, 0.36)
foliage = [Part('Fir', '185835'), Part('Spruce', '196345'), Part('Frost', '86aba1')]


def spray(az, radius, height, length, lean, drop, lift, width, twist, material):
    base = len(material.v)
    sa, ca = sin(az), cos(az)
    angle = math.atan2(lean, length)
    for t in (0, .36, .72, 1):
        r = radius + length*t
        h = height - drop*(t*1.5 - t*t*.5) + lift*t*t*t
        for s in (-1, 1):
            side = width*s*.5
            tangent = lean*t + side*cos(angle)*cos(twist)
            rr = r - side*sin(angle)*cos(twist)
            z = h + side*sin(twist)
            material.v.append((rr*sa + tangent*ca, -rr*ca + tangent*sa, z))
    material.f.extend((i,i+2,i+3,i+1) for i in range(base,base+6,2))


def textured_object(part):
    obj = part.object()
    uv = obj.data.uv_layers.new(name='Spray')
    for loop in obj.data.loops:
        i = loop.vertex_index % 8
        uv.data[loop.index].uv = ((0, .36, .72, 1)[i//2], i % 2)


def cone(part, profile, n=40):
    part.rings([[(rad*sin(tau*i/n), -rad*cos(tau*i/n), z)
                 for i in range(n)] for z, rad in profile], n)


cone(bark, [(-.12,.198), (1.7,.14), (4,.065), (5.67,.017)])
for level in range(22):
    y = .66 + .218*level
    radius = 2.354 - .392*y
    count = round(6 + radius * 5.5)
    offset = unit(0, tau)
    flares = random.Random(314+level)
    for j in range(count):
        a = offset + (j + unit(-.19,.19))*tau/count
        reach = radius * unit(.933,1.101) + .035*cos(j*1.6+level*.4)
        tip = y + unit(-.12,.12)
        fall = min(unit(.39,.92), reach*.67, 5.56-tip)
        curl = unit(.032,.16)
        snow = rng.random() < .21
        # Each whorl has a different azimuth. Forked sprays branch from the
        # leader at a progressively shallower angle near the terminal bud.
        width = min(.6,.285+reach*.196)
        spray(a,0,tip+fall,reach,0,fall,curl,width,unit(-.45,.45),foliage[0])
        for k in range(4):
            t = .21+.17*k
            h = tip + fall*(1-t)*(1-.5*t)
            for s in (-1,1):
                drift = width * (1.03-.182*k) * s * unit(.6,.98)
                length = reach*min(.4,1-t)*unit(.75,1.02)
                depth = unit(.02,.19)+fall*.22
                twist = -s*unit(.09,1.08)
                use_frost = (snow and k>1 and rng.random()<.58)
                mat = foliage[2 if use_frost else pick([0,0,1,1])]
                spray(a,reach*t,h,length,drift,depth,curl,
                      width*unit(.64,.97),twist,mat)
        if flares.random() < .44:
            # Asymmetric, higher leaders break up the trimmed silhouette.
            drift = flares.uniform(-.265,.265)
            spray(a,reach*.73,tip+.095,reach*.255+flares.uniform(.04,.23),
                  drift, flares.uniform(-.126,.26),.084,
                  width*.52,flares.uniform(-1.2,1.2),foliage[1])
        for side in (-1,1):
            t = unit(.46,.63)
            h = tip + fall*(1-t)*(1-.5*t)
            mat = foliage[2 if snow and side==1 else pick([0,1])]
            spray(a,reach*t,h,reach*(1-t),side*width*.146,h-tip,curl,
                  width*.79,side*unit(.38,1.31),mat)
for i in range(13):
    spray(i*2.4,.01,5.12,.153,0,-unit(.23,.49),.06,.19,unit(-.8,.8),foliage[1])
for part in foliage:
    textured_object(part)
bark.object()
# A small leader holds the star.
cone(gold, [(5.41, .055), (5.9, .046)], 14)
# Faceted, dimensional topper. Front and back are ridged independently.
def star(x, y, z, r, depth):
    for face in [-1, 1]:
        start = len(gold.v)
        gold.v.append((x, y+face*depth, z))
        for j in range(10):
            a = j*pi/5
            ray = r if j % 2 == 0 else r*.49
            gold.v.append((x+sin(a)*ray, y+face*.016, z+cos(a)*ray))
        for j in range(10):
            triangle = (start, start+j+1, start+(j+1)%10+1)
            gold.f.append(triangle if face > 0 else triangle[::-1])
    for j in range(10):
        a = start+j+1
        b = start+(j+1)%10+1
        gold.f.append((b, a, a-11, b-11))


star(0, 0, 5.965, .457, .165)
gold.object(False)
bpy.ops.export_scene.gltf(filepath=str(out / 'fir.glb'), export_format='GLB',
                          export_yup=True, export_animations=False,
                          export_cameras=False, export_lights=False)
