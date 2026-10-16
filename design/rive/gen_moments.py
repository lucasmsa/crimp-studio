"""Writes the RML for crimp-studio's Rive moments (ADR-016): three candidate
directions per moment, plus three generated hero options to set beside the
hand-drawn hero.

  python3 gen_moments.py            # writes candidates/<project>/<project>.rml
  ./build.sh <out-dir>              # verifies, compiles and copies every .riv

Every artboard has a view model with `reduceMotion`; see README.md for the
inputs of each moment. Children listed first draw on top.
"""
import re
import shutil
import subprocess
from pathlib import Path

from rml import (CREAM, EXIT, HOLD, INK, OPACITY, OUT, PAPER, ROT, SAND, SKY, STANDARD, STEEL, SX, SY, TNUT, TRIM_END, WALL, X, Y,
                 Ids, anim, blend_layer, cond_bool, document, ellipse, f, fill, frames, group, hold_keys, hold_shape, keyed, kf, loop_layer,
                 machine, poly, rect, shape, smooth, stroke, text_block, tnut_grid, trigger_layer, view_model)

HERE = Path(__file__).parent
OUT_DIR = HERE / "candidates"
FONT_SRC = HERE / "fonts" / "Anton-Regular.ttf"

# The stamp word in every locale the app ships (editor.saveState.saved), so one
# subset font covers what the app may set the run to at runtime
SAVED_WORDS = ["SAVED", "SALVA", "GUARDADO"]

FAST, BASE, EMPHASIS, EXIT3D = frames(150), frames(200), frames(350), frames(700)


def plate(i, w, h, color=CREAM, shadow=True, r=0, x=0, y=0, sw=3):
    """Poster plate: fill, ink outline and a hard ink drop shadow (ADR-005)."""
    body = shape(i(), "Plate", rect(w, h, r), fill(color) + stroke(INK, sw), x=x, y=y)
    drop = shape(i(), "Plate shadow", rect(w, h, r), fill(INK), x=x + 5, y=y + 5) if shadow else ""
    return body + drop


# ================================================================ loading overlay

def loading_bolt_on():
    """Five holds bolt onto a strip of wall as the models load; each takes a fifth of the bar."""
    i = Ids()
    W, H = 320, 160
    vm_xml, vm, inst, p = view_model(i, "LoadingVM", [("progress", "number", 0), ("reduceMotion", "boolean", "false")])
    kinds = ["jug", "crimp", "sloper", "pinch", "pocket"]
    hold_ids = [i() for _ in kinds]
    holds = "".join(hold_shape(i, k, 48 + n * 56, 80, sid=hold_ids[n], scale=0) for n, k in enumerate(kinds))
    scene = holds + tnut_grid(i, 10, 3, 28, 34, 52) + plate(i, 296, 116, color="E9E4DA", x=W / 2, y=H / 2)
    stops = []
    for k in range(len(kinds) + 1):
        aid = i()
        body = "".join(hold_keys(h, SX, 1 if n < k else 0) + hold_keys(h, SY, 1 if n < k else 0) for n, h in enumerate(hold_ids))
        stops.append((k * 20, aid, anim(aid, f"Progress {k * 20}", 1, body)))
    sm = i()
    sm_xml = machine(sm, "Loading", [blend_layer(i, "Progress", p, "progress", [(v, a) for v, a, _ in stops])])
    return "LoadingBoltOn", document(i, "LoadingBoltOn", W, H, sm_xml, sm, vm_xml, vm, inst, "".join(x for _, _, x in stops), scene)


def loading_rope():
    """A carabiner clips along a rope; the rope behind it is drawn in ink, ahead in chalk. The rope sways while it waits."""
    i = Ids()
    W, H = 320, 160
    vm_xml, vm, inst, p = view_model(i, "LoadingVM", [("progress", "number", 0), ("reduceMotion", "boolean", "false")])
    trim, biner, rope_grp = i(), i(), i()
    pts = [(20, 80), (90, 92), (160, 96), (230, 92), (300, 80)]
    done = shape(i(), "Rope done", smooth(pts, False), stroke(INK, 7, trim=trim))
    ahead = shape(i(), "Rope ahead", smooth(pts, False), stroke(SAND, 7))
    ring = shape(i(), "Carabiner", poly([(-9, -16), (9, -16), (12, 16), (-12, 16)]), stroke(STEEL, 5) + fill(CREAM), rot=0.2)
    scene = group(biner, "Biner", 20, 80, [ring]) + group(rope_grp, "Rope", 0, 0, [done, ahead]) + plate(i, 304, 120, x=W / 2, y=H / 2)
    a0, a100 = i(), i()
    stops = (anim(a0, "Progress 0", 1, hold_keys(trim, TRIM_END, 0) + hold_keys(biner, X, 20) + hold_keys(biner, Y, 80))
             + anim(a100, "Progress 100", 1, hold_keys(trim, TRIM_END, 1) + hold_keys(biner, X, 300) + hold_keys(biner, Y, 80)))
    sway, rest = i(), i()
    loops = (anim(sway, "Sway", 120, keyed(rope_grp, Y, [kf(0, 0, STANDARD), kf(4, 60, STANDARD), kf(0, 120)]), loop=True)
             + anim(rest, "Still", 1, hold_keys(rope_grp, Y, 0)))
    sm = i()
    sm_xml = machine(sm, "Loading", [blend_layer(i, "Progress", p, "progress", [(0, a0), (100, a100)]), loop_layer(i, "Sway", p, sway, rest)])
    return "LoadingRope", document(i, "LoadingRope", W, H, sm_xml, sm, vm_xml, vm, inst, stops + loops, scene)


def loading_poster_bar():
    """A skewed poster bar fills with progress; a chalk cap at the leading edge pulses while it waits."""
    i = Ids()
    W, H = 320, 160
    vm_xml, vm, inst, p = view_model(i, "LoadingVM", [("progress", "number", 0), ("reduceMotion", "boolean", "false")])
    fill_grp, cap, cap_shape = i(), i(), i()
    skew = [(-136, 18), (-124, -18), (136, -18), (124, 18)]
    frame = shape(i(), "Bar frame", poly(skew), stroke(INK, 4) + fill(CREAM), x=W / 2, y=H / 2)
    shadow = shape(i(), "Bar shadow", poly(skew), fill(INK), x=W / 2 + 6, y=H / 2 + 6)
    inner = shape(i(), "Fill", poly([(0, 14), (10, -14), (260, -14), (250, 14)]), fill(STEEL))
    fill_node = group(fill_grp, "Fill group", W / 2 - 128, H / 2, [inner], sx=0)
    cap_node = group(cap, "Cap", W / 2 - 128, H / 2, [shape(cap_shape, "Chalk cap", poly([(-4, 14), (6, -14), (12, -14), (2, 14)]), fill("FFFFFF") + stroke(INK, 2))])
    scene = cap_node + fill_node + frame + shadow
    a0, a100 = i(), i()
    stops = (anim(a0, "Progress 0", 1, hold_keys(fill_grp, SX, 0) + hold_keys(cap, X, W / 2 - 128))
             + anim(a100, "Progress 100", 1, hold_keys(fill_grp, SX, 1) + hold_keys(cap, X, W / 2 + 128)))
    pulse, rest = i(), i()
    loops = (anim(pulse, "Pulse", 60, keyed(cap_shape, OPACITY, [kf(1, 0, STANDARD), kf(0.35, 30, STANDARD), kf(1, 60)]), loop=True)
             + anim(rest, "Still", 1, hold_keys(cap_shape, OPACITY, 1)))
    sm = i()
    sm_xml = machine(sm, "Loading", [blend_layer(i, "Progress", p, "progress", [(0, a0), (100, a100)]), loop_layer(i, "Pulse", p, pulse, rest)])
    return "LoadingPosterBar", document(i, "LoadingPosterBar", W, H, sm_xml, sm, vm_xml, vm, inst, stops + loops, scene)


# ================================================================ empty wall

def wall_panel(i, w, h, x, y, cols, rows):
    pitch = min(w / (cols + 1), h / (rows + 1))
    x0 = x - (cols - 1) * pitch / 2
    y0 = y - (rows - 1) * pitch / 2
    return tnut_grid(i, cols, rows, pitch, x0, y0) + plate(i, w, h, color=WALL, x=x, y=y)


def empty_wall_ghost():
    """A ghost hold waits over a bolt; a tap ring ripples from it."""
    i = Ids()
    W, H = 320, 220
    vm_xml, vm, inst, p = view_model(i, "EmptyWallVM", [("reduceMotion", "boolean", "false")])
    ring = i()
    ghost = shape(i(), "Ghost hold", ellipse(52, 36), stroke(INK, 3), x=W / 2, y=H / 2)
    ripple = shape(ring, "Tap ring", ellipse(40, 40), stroke(STEEL, 3), x=W / 2, y=H / 2, opacity=0)
    dot = shape(i(), "Tap", ellipse(12, 12), fill(STEEL), x=W / 2, y=H / 2)
    scene = dot + ripple + ghost + wall_panel(i, 280, 180, W / 2, H / 2, 7, 4)
    loop_id, still_id = i(), i()
    anims = (anim(loop_id, "Ripple", 96, keyed(ring, SX, [kf(0.4, 0, OUT), kf(2.2, 60), kf(2.2, 96)]) + keyed(ring, SY, [kf(0.4, 0, OUT), kf(2.2, 60), kf(2.2, 96)])
                  + keyed(ring, OPACITY, [kf(1, 0, STANDARD), kf(0, 60, "hold"), kf(0, 96)]), loop=True)
             + anim(still_id, "Still", 1, hold_keys(ring, OPACITY, 0)))
    sm = i()
    return "EmptyWallGhost", document(i, "EmptyWallGhost", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


def empty_wall_drop_in():
    """A jug drops onto a bolt, lands on the hold spring's settle, waits, and fades for the next one."""
    i = Ids()
    W, H = 320, 220
    vm_xml, vm, inst, p = view_model(i, "EmptyWallVM", [("reduceMotion", "boolean", "false")])
    jug = i()
    scene = hold_shape(i, "jug", W / 2, H / 2, sid=jug, scale=1.4) + wall_panel(i, 280, 180, W / 2, H / 2, 7, 4)
    loop_id, still_id = i(), i()
    land = frames(380)
    anims = (anim(loop_id, "Drop in", 150,
                  keyed(jug, Y, [kf(H / 2 - 60, 0, OUT), kf(H / 2, land, "hold"), kf(H / 2, 150)])
                  + keyed(jug, SX, [kf(0.6, 0, OUT), kf(1.4, land, "hold"), kf(1.4, 150)])
                  + keyed(jug, SY, [kf(0.6, 0, OUT), kf(1.4, land, "hold"), kf(1.4, 150)])
                  + keyed(jug, OPACITY, [kf(0, 0, OUT), kf(1, BASE, "hold"), kf(1, 110, STANDARD), kf(0, 140, "hold"), kf(0, 150)]), loop=True)
             + anim(still_id, "Still", 1, hold_keys(jug, Y, H / 2) + hold_keys(jug, SX, 1.4) + hold_keys(jug, SY, 1.4) + hold_keys(jug, OPACITY, 1)))
    sm = i()
    return "EmptyWallDropIn", document(i, "EmptyWallDropIn", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


def empty_wall_bolt_wave():
    """The T-nuts light up in a diagonal wave across an empty panel: every bolt is a place a hold can go."""
    i = Ids()
    W, H = 320, 220
    vm_xml, vm, inst, p = view_model(i, "EmptyWallVM", [("reduceMotion", "boolean", "false")])
    cols, rows, pitch = 8, 5, 30
    x0, y0 = W / 2 - (cols - 1) * pitch / 2, H / 2 - (rows - 1) * pitch / 2
    nuts = [(i(), c, r) for c in range(cols) for r in range(rows)]
    scene = "".join(shape(nid, "T-nut", ellipse(6, 6), fill(INK), x=x0 + c * pitch, y=y0 + r * pitch, opacity=0.35) for nid, c, r in nuts)
    scene += plate(i, 280, 180, color=WALL, x=W / 2, y=H / 2)
    loop_id, still_id = i(), i()
    span = 120
    body = ""
    for nid, c, r in nuts:
        t = (c + r) * 6
        body += keyed(nid, SX, [kf(1, 0, "hold"), kf(1, t, STANDARD), kf(1.9, t + 12, STANDARD), kf(1, t + 30, "hold"), kf(1, span)])
        body += keyed(nid, SY, [kf(1, 0, "hold"), kf(1, t, STANDARD), kf(1.9, t + 12, STANDARD), kf(1, t + 30, "hold"), kf(1, span)])
        body += keyed(nid, OPACITY, [kf(0.35, 0, "hold"), kf(0.35, t, STANDARD), kf(1, t + 12, STANDARD), kf(0.35, t + 30, "hold"), kf(0.35, span)])
    stillb = "".join(hold_keys(nid, SX, 1) + hold_keys(nid, SY, 1) + hold_keys(nid, OPACITY, 0.6) for nid, _, _ in nuts)
    anims = anim(loop_id, "Wave", span, body, loop=True) + anim(still_id, "Still", 1, stillb)
    sm = i()
    return "EmptyWallBoltWave", document(i, "EmptyWallBoltWave", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


# ================================================================ empty wall library

PROFILE = [(-70, 50), (-70, -10), (-40, -50), (10, -50), (60, -20), (70, 50)]


def empty_library_frame():
    """A blank wall card; the outline of a wall profile draws itself on, waits, and clears."""
    i = Ids()
    W, H = 280, 180
    vm_xml, vm, inst, p = view_model(i, "EmptyLibraryVM", [("reduceMotion", "boolean", "false")])
    trim = i()
    profile = shape(i(), "Profile", poly(PROFILE, closed=False), stroke(STEEL, 4, trim=trim), x=W / 2, y=H / 2)
    scene = profile + plate(i, 200, 140, x=W / 2, y=H / 2)
    loop_id, still_id = i(), i()
    anims = (anim(loop_id, "Draw", 180, keyed(trim, TRIM_END, [kf(0, 0, STANDARD), kf(1, 72, "hold"), kf(1, 140, EXIT), kf(0, 170, "hold"), kf(0, 180)]), loop=True)
             + anim(still_id, "Still", 1, hold_keys(trim, TRIM_END, 1)))
    sm = i()
    return "EmptyLibraryFrame", document(i, "EmptyLibraryFrame", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


def empty_library_cards():
    """Three blank cards fanned out; the top one lifts and settles, as if offering a slot."""
    i = Ids()
    W, H = 280, 180
    vm_xml, vm, inst, p = view_model(i, "EmptyLibraryVM", [("reduceMotion", "boolean", "false")])
    top = i()
    back = group(i(), "Back", W / 2 - 30, H / 2 + 6, [plate(i, 110, 80, color=SAND)], rot=-0.16)
    mid = group(i(), "Middle", W / 2 + 30, H / 2 + 6, [plate(i, 110, 80, color=PAPER)], rot=0.14)
    front = group(top, "Top", W / 2, H / 2, [shape(i(), "Plus", poly([(-10, 0), (10, 0)], False), stroke(STEEL, 4)),
                                             shape(i(), "Plus", poly([(0, -10), (0, 10)], False), stroke(STEEL, 4)), plate(i, 110, 80)])
    scene = front + mid + back
    loop_id, still_id = i(), i()
    anims = (anim(loop_id, "Lift", 150, keyed(top, Y, [kf(H / 2, 0, "hold"), kf(H / 2, 40, OUT), kf(H / 2 - 14, 64, STANDARD), kf(H / 2, 96, "hold"), kf(H / 2, 150)])
                  + keyed(top, ROT, [kf(0, 0, "hold"), kf(0, 40, OUT), kf(-0.05, 64, STANDARD), kf(0, 96, "hold"), kf(0, 150)]), loop=True)
             + anim(still_id, "Still", 1, hold_keys(top, Y, H / 2) + hold_keys(top, ROT, 0)))
    sm = i()
    return "EmptyLibraryCards", document(i, "EmptyLibraryCards", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


def empty_library_peg():
    """An empty name tag hangs from a peg and sways a little."""
    i = Ids()
    W, H = 280, 180
    vm_xml, vm, inst, p = view_model(i, "EmptyLibraryVM", [("reduceMotion", "boolean", "false")])
    tag = i()
    string = shape(i(), "String", poly([(0, 0), (0, 34)], False), stroke(INK, 3))
    card = group(i(), "Card", 0, 70, [shape(i(), "Hole", ellipse(8, 8), fill(INK), y=-26), plate(i, 120, 70, color=SAND)])
    swing = group(tag, "Tag", W / 2, 36, [card, string])
    peg = shape(i(), "Peg", ellipse(18, 18), fill(STEEL) + stroke(INK, 3), x=W / 2, y=36)
    scene = peg + swing + plate(i, 240, 160, color=PAPER, x=W / 2, y=H / 2)
    loop_id, still_id = i(), i()
    anims = (anim(loop_id, "Sway", 160, keyed(tag, ROT, [kf(-0.09, 0, STANDARD), kf(0.09, 80, STANDARD), kf(-0.09, 160)]), loop=True)
             + anim(still_id, "Still", 1, hold_keys(tag, ROT, 0)))
    sm = i()
    return "EmptyLibraryPeg", document(i, "EmptyLibraryPeg", W, H, machine(sm, "Empty", [loop_layer(i, "Idle", p, loop_id, still_id)]), sm, vm_xml, vm, inst, anims, scene)


# ================================================================ feedback stamps

def seam_icon(i, trim, flap):
    """A panel with a diagonal seam drawn in ink; the far piece hinges open on it."""
    piece = group(flap, "Far piece", 12, -12, [shape(i(), "Far", poly([(-12, 12), (16, -16), (16, 12)]), fill(SKY) + stroke(INK, 3))])
    seam = shape(i(), "Seam", poly([(-16, 16), (16, -16)], False), stroke(INK, 4, trim=trim))
    near = shape(i(), "Near", poly([(-16, -16), (16, -16), (-16, 16)]), fill(WALL) + stroke(INK, 3))
    return seam + piece + near


def stamp_content(i, kind, font):
    """Returns (scene, keyed animations for the full play, poses for the still play) of what sits inside a stamp."""
    if kind == "saved":
        return text_block(i, font, SAVED_WORDS[0], 40, INK), "", ""
    trim, flap = i(), i()
    play = (keyed(trim, TRIM_END, [kf(0, 0, "hold"), kf(0, 8, STANDARD), kf(1, 8 + EMPHASIS)])
            + keyed(flap, ROT, [kf(0, 0, "hold"), kf(0, 8 + EMPHASIS, OUT), kf(0.18, 8 + EMPHASIS + BASE)]))
    pose = hold_keys(trim, TRIM_END, 1) + hold_keys(flap, ROT, 0.18)
    return seam_icon(i, trim, flap), play, pose


def stamp_rubber(kind):
    """A rubber stamp thumps down from 1.6x, settles tilted, holds, and fades."""
    i = Ids()
    W, H = 240, 120
    font = i()
    vm_xml, vm, inst, p = view_model(i, "StampVM", [("stamp", "trigger", None), ("reduceMotion", "boolean", "false")])
    st = i()
    inner, play_extra, pose = stamp_content(i, kind, font)
    border = shape(i(), "Border", rect(170, 70, 8), stroke(STEEL, 5, cap="butt"))
    border2 = shape(i(), "Border inner", rect(156, 56, 5), stroke(STEEL, 2, cap="butt"))
    scene = group(st, "Stamp", W / 2, H / 2, [inner, border2, shape(i(), "Pad", rect(170, 70, 8), fill(CREAM, 0.92)), border], opacity=0, rot=-0.105)
    rest_id, play_id, quiet_id = i(), i(), i()
    end = 60
    anims = (anim(rest_id, "Rest", 1, hold_keys(st, OPACITY, 0))
             + anim(play_id, "Stamp", end,
                    keyed(st, OPACITY, [kf(0, 0, OUT), kf(1, 4, "hold"), kf(1, end - BASE, EXIT), kf(0, end)])
                    + keyed(st, SX, [kf(1.6, 0, EXIT), kf(0.94, 7, OUT), kf(1.02, 10, STANDARD), kf(1, 14)])
                    + keyed(st, SY, [kf(1.6, 0, EXIT), kf(0.94, 7, OUT), kf(1.02, 10, STANDARD), kf(1, 14)])
                    + keyed(st, ROT, [kf(-0.25, 0, EXIT), kf(-0.105, 7)]) + play_extra)
             + anim(quiet_id, "Stamp still", end,
                    keyed(st, OPACITY, [kf(0, 0, STANDARD), kf(1, FAST, "hold"), kf(1, end - BASE, EXIT), kf(0, end)])
                    + hold_keys(st, SX, 1) + hold_keys(st, SY, 1) + hold_keys(st, ROT, -0.105) + pose))
    sm = i()
    sm_xml = machine(sm, "Stamp", [trigger_layer(i, "Stamp", p, "stamp", rest_id, play_id, quiet_id)])
    roots = f'<FontAsset file="Anton.ttf" name="Anton" id="{font}"/>' if kind == "saved" else ""
    name = f"Stamp{kind.title()}Rubber"
    return name, document(i, name, W, H, sm_xml, sm, vm_xml, vm, inst, anims, scene, roots)


def stamp_slab(kind):
    """A skewed poster slab with a hard ink shadow slides in, holds, and slides off the other way."""
    i = Ids()
    W, H = 240, 120
    font = i()
    vm_xml, vm, inst, p = view_model(i, "StampVM", [("stamp", "trigger", None), ("reduceMotion", "boolean", "false")])
    slab = i()
    inner, play_extra, pose = stamp_content(i, kind, font)
    skew = [(-86, 30), (-74, -30), (86, -30), (74, 30)]
    body = shape(i(), "Slab", poly(skew), fill(SKY) + stroke(INK, 4))
    drop = shape(i(), "Slab shadow", poly(skew), fill(INK), x=7, y=7)
    scene = group(slab, "Slab group", -140, H / 2, [inner, body, drop])
    rest_id, play_id, quiet_id = i(), i(), i()
    end = 66
    cx = W / 2
    anims = (anim(rest_id, "Rest", 1, hold_keys(slab, X, -140) + hold_keys(slab, OPACITY, 1))
             + anim(play_id, "Slide", end,
                    keyed(slab, X, [kf(-140, 0, OUT), kf(cx, BASE + 4, "hold"), kf(cx, end - BASE, EXIT), kf(W + 140, end)]) + hold_keys(slab, OPACITY, 1) + play_extra)
             + anim(quiet_id, "Slide still", end,
                    hold_keys(slab, X, cx) + keyed(slab, OPACITY, [kf(0, 0, STANDARD), kf(1, FAST, "hold"), kf(1, end - BASE, EXIT), kf(0, end)]) + pose))
    sm = i()
    sm_xml = machine(sm, "Stamp", [trigger_layer(i, "Stamp", p, "stamp", rest_id, play_id, quiet_id)])
    roots = f'<FontAsset file="Anton.ttf" name="Anton" id="{font}"/>' if kind == "saved" else ""
    name = f"Stamp{kind.title()}Slab"
    return name, document(i, name, W, H, sm_xml, sm, vm_xml, vm, inst, anims, scene, roots)


def stamp_tape(kind):
    """A strip of gym tape unrolls from the left with the word on it, then lifts away."""
    i = Ids()
    W, H = 240, 120
    font = i()
    vm_xml, vm, inst, p = view_model(i, "StampVM", [("stamp", "trigger", None), ("reduceMotion", "boolean", "false")])
    roll, content_grp, whole = i(), i(), i()
    inner, play_extra, pose = stamp_content(i, kind, font)
    tape_pts = [(0, -26), (200, -26), (194, -16), (200, -6), (194, 4), (200, 14), (194, 26), (0, 26), (6, 14), (0, 4), (6, -6), (0, -16)]
    tape = group(roll, "Roll", 20, 0, [shape(i(), "Tape", poly(tape_pts), fill(SAND) + stroke(INK, 3))], sx=0)
    content = group(content_grp, "Content", W / 2, 0, [inner], opacity=0)
    scene = group(whole, "Tape group", 0, H / 2, [content, tape], rot=-0.06)
    rest_id, play_id, quiet_id = i(), i(), i()
    end = 66
    anims = (anim(rest_id, "Rest", 1, hold_keys(roll, SX, 0) + hold_keys(content_grp, OPACITY, 0) + hold_keys(whole, OPACITY, 1) + hold_keys(whole, Y, H / 2))
             + anim(play_id, "Unroll", end,
                    keyed(roll, SX, [kf(0, 0, OUT), kf(1, BASE + 2)])
                    + keyed(content_grp, OPACITY, [kf(0, 0, "hold"), kf(0, BASE - 4, STANDARD), kf(1, BASE + FAST)])
                    + keyed(whole, Y, [kf(H / 2, 0, "hold"), kf(H / 2, end - BASE, EXIT), kf(H / 2 - 24, end)])
                    + keyed(whole, OPACITY, [kf(1, 0, "hold"), kf(1, end - BASE, EXIT), kf(0, end)]) + play_extra)
             + anim(quiet_id, "Unroll still", end,
                    hold_keys(roll, SX, 1) + hold_keys(content_grp, OPACITY, 1) + hold_keys(whole, Y, H / 2)
                    + keyed(whole, OPACITY, [kf(0, 0, STANDARD), kf(1, FAST, "hold"), kf(1, end - BASE, EXIT), kf(0, end)]) + pose))
    sm = i()
    sm_xml = machine(sm, "Stamp", [trigger_layer(i, "Stamp", p, "stamp", rest_id, play_id, quiet_id)])
    roots = f'<FontAsset file="Anton.ttf" name="Anton" id="{font}"/>' if kind == "saved" else ""
    name = f"Stamp{kind.title()}Tape"
    return name, document(i, name, W, H, sm_xml, sm, vm_xml, vm, inst, anims, scene, roots)


# ================================================================ landing hero options (see hero-contract.md)

HERO_W, HERO_H = 960, 800
# The pictures are composed on a 960x640 field and centred in the 6:5 artboard the landing card frames (hero-contract.md)
FIELD_H = 640


def hero_stage(i, stage_id, children):
    """The stage node sits at the artboard centre so hover scales about the middle; the field hangs off it."""
    field = group(i(), "Field", -HERO_W / 2, -FIELD_H / 2, children)
    return group(stage_id, "Stage", HERO_W / 2, HERO_H / 2, [field])
HERO_PROPS = [("enter", "trigger", None), ("hover", "boolean", "false"), ("reduceMotion", "boolean", "false")]


def hero_machine(i, p, scene_ids, enter_body, rest_body, hover_obj):
    """Rest is the finished picture, so the page is complete before anything plays; enter replays the build-up into it."""
    rest_id, enter_id, quiet_id, h_off, h_on = i(), i(), i(), i(), i()
    end = max(int(k) for k in re.findall(r'frame="(\d+)"', enter_body))
    anims = (anim(rest_id, "Rest", 1, rest_body) + anim(enter_id, "Enter", end, enter_body) + anim(quiet_id, "Enter still", 1, rest_body)
             + anim(h_off, "Hover off", BASE, keyed(hover_obj, SX, [kf(1, 0)]) + keyed(hover_obj, SY, [kf(1, 0)]))
             + anim(h_on, "Hover on", BASE, keyed(hover_obj, SX, [kf(1.03, 0)]) + keyed(hover_obj, SY, [kf(1.03, 0)])))
    hover_layer_id, s_off, s_on = i(), i(), i()
    hover = f"""<StateMachineLayer name="Hover" id="{hover_layer_id}">
            <AnyState x="0" y="-120"/><ExitState x="480" y="0"/>
            <EntryState x="0" y="0"><StateTransition stateToId="{s_off}"/></EntryState>
            <AnimationState x="240" y="-80" animationId="{h_off}" id="{s_off}"><StateTransition stateToId="{s_on}" duration="{int(BASE * 1000 / 60)}">{_hover_cond(p, "true")}</StateTransition></AnimationState>
            <AnimationState x="240" y="80" animationId="{h_on}" id="{s_on}"><StateTransition stateToId="{s_off}" duration="{int(BASE * 1000 / 60)}">{_hover_cond(p, "false")}</StateTransition></AnimationState>
        </StateMachineLayer>"""
    sm = i()
    return sm, machine(sm, "Hero", [trigger_layer(i, "Enter", p, "enter", rest_id, enter_id, quiet_id), hover]), anims


def _hover_cond(p, v):
    """Hover only lifts the picture when motion is allowed; letting go always settles it."""
    if v == "true":
        return cond_bool(p["hover"], v) + cond_bool(p["reduceMotion"], "false")
    return cond_bool(p["hover"], v)


def hero_route():
    """A wall panel; holds bolt on one after another, then the route line draws through them."""
    i = Ids()
    vm_xml, vm, inst, p = view_model(i, "HeroVM", HERO_PROPS)
    stage, trim = i(), i()
    spots = [("jug", 250, 520), ("crimp", 380, 430), ("sloper", 330, 300), ("pinch", 500, 250), ("pocket", 610, 330), ("jug", 700, 170)]
    hold_ids = [i() for _ in spots]
    holds = "".join(hold_shape(i, k, x, y, sid=h, scale=2.2) for (k, x, y), h in zip(spots, hold_ids))
    route = shape(i(), "Route", smooth([(x, y) for _, x, y in spots], False), stroke(STEEL, 6, trim=trim))
    wall = wall_panel(i, 700, 560, HERO_W / 2, FIELD_H / 2, 12, 9)
    scene = hero_stage(i, stage, [holds, route, wall])
    enter = ""
    for n, h in enumerate(hold_ids):
        t = 6 + n * 8
        enter += keyed(h, SX, [kf(0, 0, "hold"), kf(0, t, OUT), kf(2.2, t + 16)]) + keyed(h, SY, [kf(0, 0, "hold"), kf(0, t, OUT), kf(2.2, t + 16)])
    enter += keyed(trim, TRIM_END, [kf(0, 0, "hold"), kf(0, 60, STANDARD), kf(1, 60 + EXIT3D)])
    rest = "".join(hold_keys(h, SX, 2.2) + hold_keys(h, SY, 2.2) for h in hold_ids) + hold_keys(trim, TRIM_END, 1)
    sm, sm_xml, anims = hero_machine(i, p, None, enter, rest, stage)
    return "HeroRoute", document(i, "HeroRoute", HERO_W, HERO_H, sm_xml, sm, vm_xml, vm, inst, anims, scene)


def hero_stickers():
    """A poster sheet; hold stickers slap on with a slight tilt each, like a THPS sticker board."""
    i = Ids()
    vm_xml, vm, inst, p = view_model(i, "HeroVM", HERO_PROPS)
    stage = i()
    spots = [("volume", 300, 260, -0.2), ("jug", 520, 220, 0.15), ("sloper", 690, 330, -0.1), ("crimp", 400, 430, 0.12), ("pinch", 600, 470, -0.18), ("pocket", 760, 190, 0.2)]
    ids = [i() for _ in spots]
    stickers = "".join(group(sid, "Sticker", x, y, [hold_shape(i, k, 0, 0, scale=3), shape(i(), "Backing", ellipse(150, 120), fill("FFFFFF") + stroke(INK, 4)),
                                                    shape(i(), "Backing shadow", ellipse(150, 120), fill(INK), x=8, y=8)], rot=r)
                       for (k, x, y, r), sid in zip(spots, ids))
    sheet = plate(i, 760, 520, color=SAND, x=HERO_W / 2, y=FIELD_H / 2)
    scene = hero_stage(i, stage, [stickers, sheet])
    enter, rest = "", ""
    for n, ((_, _, _, r), sid) in enumerate(zip(spots, ids)):
        t = n * 7
        enter += (keyed(sid, SX, [kf(1.5, 0, "hold"), kf(1.5, t, EXIT), kf(1, t + 10)]) + keyed(sid, SY, [kf(1.5, 0, "hold"), kf(1.5, t, EXIT), kf(1, t + 10)])
                  + keyed(sid, OPACITY, [kf(0, 0, "hold"), kf(0, t, STANDARD), kf(1, t + 4)]) + keyed(sid, ROT, [kf(r * 2.5, 0, "hold"), kf(r * 2.5, t, OUT), kf(r, t + 14)]))
        rest += hold_keys(sid, SX, 1) + hold_keys(sid, SY, 1) + hold_keys(sid, OPACITY, 1) + hold_keys(sid, ROT, r)
    sm, sm_xml, anims = hero_machine(i, p, None, enter, rest, stage)
    return "HeroStickers", document(i, "HeroStickers", HERO_W, HERO_H, sm_xml, sm, vm_xml, vm, inst, anims, scene)


def hero_profile():
    """The wall seen from the side bends from flat into slab, vertical and overhang: the editor's hinged faces."""
    i = Ids()
    vm_xml, vm, inst, p = view_model(i, "HeroVM", HERO_PROPS)
    stage = i()
    flat = [(300, 580), (300, 440), (300, 300), (300, 160), (300, 60)]
    bent = [(300, 580), (260, 440), (260, 300), (400, 160), (560, 120)]
    vids = [i() for _ in flat]
    verts = "".join(f'<StraightVertex x="{f(x)}" y="{f(y)}" name="V" id="{vid}"/>' for (x, y), vid in zip(flat, vids))
    profile = f'<Shape x="0" y="0" name="Profile" id="{i()}"><PointsPath isClosed="false" name="Path">{verts}</PointsPath>{stroke(INK, 14)}</Shape>'
    hinges = "".join(shape(i(), "Hinge", ellipse(22, 22), fill(SKY) + stroke(INK, 4), x=x, y=y) for x, y in bent[1:-1])
    hinge_grp = i()
    floor = shape(i(), "Floor", poly([(160, 600), (800, 600)], False), stroke(INK, 6))
    mat = shape(i(), "Mat", rect(520, 30, 4), fill(SAND) + stroke(INK, 4), x=470, y=585)
    scene = hero_stage(i, stage, [group(hinge_grp, "Hinges", 0, 0, [hinges], opacity=0), profile, mat, floor,
                                         plate(i, 760, 600, color=PAPER, x=HERO_W / 2, y=FIELD_H / 2)])
    enter = ""
    for vid, (fx, fy), (bx, by) in zip(vids, flat, bent):
        enter += keyed(vid, 24, [kf(fx, 0, "hold"), kf(fx, 10, OUT), kf(bx, 10 + 36)]) + keyed(vid, 25, [kf(fy, 0, "hold"), kf(fy, 10, OUT), kf(by, 10 + 36)])
    enter += keyed(hinge_grp, OPACITY, [kf(0, 0, "hold"), kf(0, 40, STANDARD), kf(1, 40 + BASE)])
    rest = "".join(hold_keys(vid, 24, bx) + hold_keys(vid, 25, by) for vid, (bx, by) in zip(vids, bent)) + hold_keys(hinge_grp, OPACITY, 1)
    sm, sm_xml, anims = hero_machine(i, p, None, enter, rest, stage)
    return "HeroProfile", document(i, "HeroProfile", HERO_W, HERO_H, sm_xml, sm, vm_xml, vm, inst, anims, scene)


# ================================================================ projects

CANDIDATES = {
    "loading": [loading_bolt_on, loading_rope, loading_poster_bar],
    "empty-wall": [empty_wall_ghost, empty_wall_drop_in, empty_wall_bolt_wave],
    "empty-library": [empty_library_frame, empty_library_cards, empty_library_peg],
    "stamp-saved": [lambda: stamp_rubber("saved"), lambda: stamp_slab("saved"), lambda: stamp_tape("saved")],
    "stamp-cut": [lambda: stamp_rubber("cut"), lambda: stamp_slab("cut"), lambda: stamp_tape("cut")],
    "hero": [hero_route, hero_stickers, hero_profile],
}


def moment_of(project):
    """The moment a generated project belongs to, for build.sh's output folders."""
    for moment, builders in CANDIDATES.items():
        if any(slug(build()[0]) == project for build in builders):
            return moment
    raise KeyError(project)


def subset_font(dest):
    letters = "".join(sorted(set("".join(SAVED_WORDS))))
    subprocess.run(["pyftsubset", str(FONT_SRC), f"--text={letters}", f"--output-file={dest}", "--layout-features=*"], check=True)


def slug(name):
    out = ""
    for ch in name:
        out += ("-" + ch.lower()) if ch.isupper() and out else ch.lower()
    return out


if __name__ == "__main__":
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    written = []
    for moment, builders in CANDIDATES.items():
        for build in builders:
            artboard, rml = build()
            proj = slug(artboard)
            d = OUT_DIR / proj
            d.mkdir(parents=True)
            (d / "rive.yaml").write_text(f"name: {proj}\nmain: {artboard}\nlogs:\n  file: build/rive.log\n  problems: build/problems.log\n")
            (d / f"{proj}.rml").write_text(rml)
            if "Anton.ttf" in rml:
                subset_font(d / "Anton.ttf")
            written.append(f"{moment}/{proj}")
    print("wrote", len(written), "projects:", ", ".join(written))
