"""A tooth shape from published dimensions, for positions with no scan.

The library's permanent teeth are BodyParts3D meshes and its primary teeth have no
openly licensed scan. This module does not pretend otherwise: it builds a plain,
recognisable tooth - a crown with the mesiodistal and buccolingual widths the
record gives, over a root or roots of the published length - and every record made
from it says `parametric: true` and names the type record it was generated from.

It is a shape, not anatomy. No cusp pattern, no groove, no root curvature: those
are not in the published figures, and inventing them would be the same mistake as
inventing a measurement.
"""
import math

# A superellipse cross-section reads as a tooth in section: rounded corners, flat
# labial and lingual faces. 2.0 is an ellipse, higher is boxier.
SECTION_EXPONENT = 2.6
SEGMENTS = 40


def _ring(z, rx, ry, segments=SEGMENTS, exponent=SECTION_EXPONENT):
    """One horizontal cross-section, counter-clockwise, as (x, y, z) points."""
    points = []
    for i in range(segments):
        theta = 2.0 * math.pi * i / segments
        c, s = math.cos(theta), math.sin(theta)
        # Superellipse: |x/a|^n + |y/b|^n = 1, parametrised so the ring stays even.
        x = math.copysign(abs(c) ** (2.0 / exponent), c) * rx
        y = math.copysign(abs(s) ** (2.0 / exponent), s) * ry
        points.append((x, y, z))
    return points


def _crown_rings(dims):
    """Crown: cervical ring, the widest ring at the contact point, then the occlusal ring."""
    crown = float(dims.get('crown_length') or 0)
    md_contact = float(dims.get('mesiodistal_at_contact') or 0)
    md_cervix = float(dims.get('mesiodistal_at_cervix') or md_contact * 0.82)
    bl_crest = float(dims.get('buccolingual_at_crest') or dims.get('labiolingual_at_crest') or 0)
    bl_cervix = float(dims.get('buccolingual_at_cervix') or dims.get('labiolingual_at_cervix') or bl_crest * 0.84)
    if min(crown, md_contact, md_cervix, bl_crest, bl_cervix) <= 0:
        raise ValueError('crown dimensions incomplete: %r' % (dims,))
    # height fractions of the crown: cervical, widest, occlusal shoulder
    return [
        (0.00, md_cervix / 2.0, bl_cervix / 2.0),
        (0.18, md_contact / 2.0 * 0.96, bl_crest / 2.0 * 0.96),
        (0.42, md_contact / 2.0, bl_crest / 2.0),
        (0.72, md_contact / 2.0 * 0.90, bl_crest / 2.0 * 0.90),
        (0.92, md_contact / 2.0 * 0.74, bl_crest / 2.0 * 0.74),
        (1.00, md_contact / 2.0 * 0.60, bl_crest / 2.0 * 0.60),
    ], crown


def _root_rings(dims, root_index, root_count, rings=7):
    """One root: from the cervical plane down to the apex, tapering to a point."""
    root = float(dims.get('root_length') or 0)
    md_cervix = float(dims.get('mesiodistal_at_cervix') or dims.get('mesiodistal_at_contact') or 0) / 2.0
    bl_cervix = float(dims.get('buccolingual_at_cervix') or dims.get('labiolingual_at_cervix')
                      or dims.get('buccolingual_at_crest') or dims.get('labiolingual_at_crest') or 0) / 2.0
    if root <= 0 or md_cervix <= 0 or bl_cervix <= 0:
        raise ValueError('root dimensions incomplete: %r' % (dims,))
    # Roots divide the cervical cross-section; a molar's roots sit closer to their
    # own side, so each starts narrower than the whole crown and leans outward.
    # A single root leaves the cervical plane at about two thirds of its width and
    # stays thick most of its length: a root drawn as a thin spike reads as a pin,
    # not as the root of a tooth.
    share = 0.68 if root_count == 1 else (0.46 if root_count == 2 else 0.36)
    lean = 0.0 if root_count == 1 else (0.30 if root_count == 2 else 0.34)
    if root_count == 1:
        cx, cy = 0.0, 0.0
    elif root_count == 2:
        cx, cy = ((-1 if root_index == 0 else 1) * md_cervix * lean, 0.0)
    else:
        # Three roots: two buccal, one palatal/lingual.
        if root_index < 2:
            cx, cy = ((-1 if root_index == 0 else 1) * md_cervix * lean, bl_cervix * 0.35)
        else:
            cx, cy = 0.0, -bl_cervix * 0.45
    out = []
    for i in range(rings):
        t = i / (rings - 1.0)  # 0 at the cervical plane, 1 at the apex
        taper = (1.0 - t) ** 0.45
        spread = 1.0 + 0.55 * t
        out.append((-root * t, cx * spread, cy * spread,
                    max(md_cervix * share * taper, 0.25),
                    max(bl_cervix * share * taper, 0.25)))
    return out, root


def tooth_obj(dims, roots=1, label='parametric tooth'):
    """OBJ text for one tooth: crown on top, roots below, all in millimetres."""
    crown_rings, crown_length = _crown_rings(dims)
    verts = []
    faces = []

    def add_ring(points):
        base = len(verts)
        verts.extend(points)
        return base

    def bridge(a, b, segments=SEGMENTS):
        for i in range(segments):
            j = (i + 1) % segments
            faces.append((a + i, a + j, b + j))
            faces.append((a + i, b + j, b + i))

    # crown: cervical ring at z = 0 upward
    ring_bases = []
    for frac, rx, ry in crown_rings:
        ring_bases.append(add_ring(_ring(crown_length * frac, rx, ry)))
    for a, b in zip(ring_bases, ring_bases[1:]):
        bridge(a, b)
    # occlusal cap: a fan to a centre point, very slightly domed
    top = ring_bases[-1]
    cx = sum(p[0] for p in verts[top:top + SEGMENTS]) / SEGMENTS
    cy = sum(p[1] for p in verts[top:top + SEGMENTS]) / SEGMENTS
    centre = len(verts)
    verts.append((cx, cy, crown_length))
    for i in range(SEGMENTS):
        j = (i + 1) % SEGMENTS
        faces.append((top + i, top + j, centre))
    # cervical cap, so the crown is closed where the roots join it
    bottom = ring_bases[0]
    centre_b = len(verts)
    verts.append((0.0, 0.0, 0.0))
    for i in range(SEGMENTS):
        j = (i + 1) % SEGMENTS
        faces.append((bottom + j, bottom + i, centre_b))

    for index in range(roots):
        stack, root_length = _root_rings(dims, index, roots)
        previous = None
        for (z, cx, cy, rx, ry) in stack:
            points = [(x + cx, y + cy, z) for (x, y, _z) in _ring(0.0, rx, ry)]
            points = [(p[0], p[1], z) for p in points]
            base = add_ring(points)
            if previous is not None:
                bridge(previous, base)
            previous = base
        apex = len(verts)
        z, cx, cy, _rx, _ry = stack[-1]
        verts.append((cx, cy, z))
        for i in range(SEGMENTS):
            j = (i + 1) % SEGMENTS
            faces.append((previous + j, previous + i, apex))

    lines = ['# %s: generated by the anatomy library from published dimensions' % label,
             '# crown %.1f mm, root %.1f mm, mesiodistal %.1f mm, buccolingual %.1f mm, %d root(s)'
             % (crown_length, float(dims.get('root_length') or 0),
                float(dims.get('mesiodistal_at_contact') or 0),
                float(dims.get('buccolingual_at_crest') or dims.get('labiolingual_at_crest') or 0),
                roots)]
    lines += ['v %.4f %.4f %.4f' % v for v in verts]
    lines += ['f %d %d %d' % (a + 1, b + 1, c + 1) for a, b, c in faces]
    return '\n'.join(lines) + '\n'


if __name__ == '__main__':
    import json
    import sys
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    types = json.loads((root / 'data' / 'anatomy' / 'params' / 'tooth-types.json').read_text())
    key = sys.argv[1] if len(sys.argv) > 1 else 'maxillary-primary-first-molar'
    rec = types[key]
    dims = rec['crown']['dimensions_mm']
    count = (rec.get('counts') or {}).get('roots', {}).get('typical') or 1
    text = tooth_obj(dims, roots=count, label=key)
    vs = [tuple(map(float, l.split()[1:])) for l in text.splitlines() if l.startswith('v ')]
    lo = [min(v[i] for v in vs) for i in range(3)]
    hi = [max(v[i] for v in vs) for i in range(3)]
    print(key, 'verts', len(vs), 'faces', sum(1 for l in text.splitlines() if l.startswith('f ')),
          'extent', [round(hi[i] - lo[i], 1) for i in range(3)])
