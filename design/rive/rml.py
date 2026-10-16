"""RML building blocks for the moments in gen_moments.py.

Adapted from cola-eleitoral's design/rive pipeline (a separate repo, so nothing
here could be imported): Python writes RML, the `rive` CLI compiles it.
Property keys are Rive core keys: x 13, y 14, rotation 15, scaleX 16, scaleY 17,
opacity 18, trim end 115.
"""
import math

X, Y, ROT, SX, SY, OPACITY, TRIM_END = 13, 14, 15, 16, 17, 18, 115

# ADR-005 palette, light chrome: ink on cream. Moments carry their own plates,
# so the same file reads on the light and the dark page.
INK = "183F57"
CREAM = "FAF3E7"
PAPER = "F6F0E4"
SAND = "E8D5B7"
STEEL = "214F6B"
SKY = "B5D9EC"
WALL = "E9E4DA"
TNUT = "9AA3A9"
HOLD = {"jug": "25E712", "crimp": "C1121C", "sloper": "2874B2", "pinch": "E75B12", "pocket": "904684", "volume": "7D7F7D"}

FPS = 60


def frames(ms):
    """Rive animations here run at 60 fps; motion tokens are in ms (ADR-017)."""
    return round(ms * FPS / 1000)


def argb(rgb, alpha=1.0):
    return f"{round(alpha * 255):02X}{rgb}"


class Ids:
    def __init__(self, client=1):
        self.client, self.n = client, 0

    def __call__(self):
        self.n += 1
        return f"{self.client}:{self.n}"


def f(v):
    return f"{v:.3f}".rstrip("0").rstrip(".")


def cubic(x1, y1, x2, y2):
    return f'<CubicEaseInterpolator x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}"/>'


# ease.standard and ease.exit from lib/motion.ts, plus a quick out for landings
STANDARD = cubic(0.4, 0, 0.2, 1)
EXIT = cubic(0.11, 0, 0.5, 0)
OUT = cubic(0.16, 1, 0.3, 1)


def kf(value, frame, ease=None):
    if ease is None:
        return f'<KeyFrameDouble value="{f(value)}" frame="{frame}" interpolationType="linear"/>'
    if ease == "hold":
        return f'<KeyFrameDouble value="{f(value)}" frame="{frame}" interpolationType="hold"/>'
    return f'<KeyFrameDouble value="{f(value)}" frame="{frame}" interpolationType="cubic">{ease}</KeyFrameDouble>'


def keyed(obj, key, kfs):
    return f'<KeyedObject objectId="{obj}"><KeyedProperty propertyKey="{key}">{"".join(kfs)}</KeyedProperty></KeyedObject>'


def hold_keys(obj, key, value):
    """A one-frame pose: the value every still and rest animation pins."""
    return keyed(obj, key, [kf(value, 0, "hold")])


def fill(color, alpha=1.0):
    return f'<Fill name="Fill"><SolidColor colorValue="{argb(color, alpha)}" name="C"/></Fill>'


def stroke(color, w, cap="round", trim=None, alpha=1.0):
    t = f'<TrimPath start="0" end="0" name="Trim" id="{trim}"/>' if trim else ""
    return (f'<Stroke thickness="{f(w)}" cap="{cap}" join="round" name="Stroke">'
            f'<SolidColor colorValue="{argb(color, alpha)}" name="C"/>{t}</Stroke>')


def ellipse(w, h):
    return f'<Ellipse width="{f(w)}" height="{f(h)}" originX="0.5" originY="0.5" name="Path"/>'


def rect(w, h, r=0):
    return (f'<Rectangle width="{f(w)}" height="{f(h)}" cornerRadiusTL="{f(r)}" cornerRadiusTR="{f(r)}" '
            f'cornerRadiusBL="{f(r)}" cornerRadiusBR="{f(r)}" linkCornerRadius="true" originX="0.5" originY="0.5" name="Path"/>')


def poly(points, closed=True):
    verts = "".join(f'<StraightVertex x="{f(x)}" y="{f(y)}"/>' for x, y in points)
    return f'<PointsPath isClosed="{"true" if closed else "false"}" name="Path">{verts}</PointsPath>'


def smooth(points, closed):
    n = len(points)
    out = []
    for k, (x, y) in enumerate(points):
        px, py = points[k - 1] if closed else points[max(k - 1, 0)]
        nx, ny = points[(k + 1) % n] if closed else points[min(k + 1, n - 1)]
        ang = math.atan2(ny - py, nx - px)
        dist = math.hypot(nx - px, ny - py) / 6
        out.append(f'<CubicMirroredVertex x="{f(x)}" y="{f(y)}" rotation="{f(ang)}" distance="{f(dist)}"/>')
    return f'<PointsPath isClosed="{"true" if closed else "false"}" name="Path">{"".join(out)}</PointsPath>'


def shape(sid, name, geom, paint, x=0, y=0, rot=0, opacity=1, scale=1, sx=None, sy=None):
    sx = scale if sx is None else sx
    sy = scale if sy is None else sy
    return (f'<Shape x="{f(x)}" y="{f(y)}" rotation="{f(rot)}" scaleX="{f(sx)}" scaleY="{f(sy)}" opacity="{f(opacity)}" name="{name}" id="{sid}">'
            f'{geom}{paint}</Shape>')


def group(nid, name, x, y, children, opacity=1, rot=0, scale=1, sx=None, sy=None):
    sx = scale if sx is None else sx
    sy = scale if sy is None else sy
    return (f'<Node x="{f(x)}" y="{f(y)}" rotation="{f(rot)}" scaleX="{f(sx)}" scaleY="{f(sy)}" opacity="{f(opacity)}" name="{name}" id="{nid}">'
            f'{"".join(children)}</Node>')


def hold_shape(i, kind, x, y, scale=1, sid=None, opacity=1):
    """A sticker hold: colour body, ink outline, two bolt holes. Drawn like the hold card glyphs."""
    body = {"jug": (34, 24), "crimp": (40, 12), "sloper": (36, 30), "pinch": (14, 34), "pocket": (28, 26), "volume": (44, 40)}[kind]
    w, h = body
    geom = poly([(-w / 2, h / 2), (0, -h / 2), (w / 2, h / 2)]) if kind == "volume" else ellipse(w, h)
    bolts = "" if kind == "volume" else "".join(
        shape(i(), "Bolt", ellipse(4, 4), fill(INK), x=bx, y=0) for bx in (-w / 4, w / 4))
    return group(sid or i(), f"Hold {kind}", x, y, [bolts, shape(i(), "Body", geom, fill(HOLD[kind]) + stroke(INK, 3))], scale=scale, opacity=opacity)


def tnut_grid(i, cols, rows, pitch, x0, y0, r=2.2, color=TNUT):
    return "".join(shape(i(), "T-nut", ellipse(r * 2, r * 2), fill(color), x=x0 + c * pitch, y=y0 + rr * pitch)
                   for c in range(cols) for rr in range(rows))


def text_block(i, font_id, text, size, color, run_name="Word", x=0, y=0, tid=None):
    style = i()
    return (f'<Text x="{f(x)}" y="{f(y)}" sizingValue="autoWidth" originX="0.5" originY="0.5" name="{run_name} text" id="{tid or i()}">'
            f'<TextStylePaint fontSize="{f(size)}" fontAssetId="{font_id}" name="Style" id="{style}">{fill(color)}</TextStylePaint>'
            f'<TextValueRun styleId="{style}" text="{text}" name="{run_name}"/></Text>')


# ---------------------------------------------------------------- view model and state machines

TAG = {"number": "Number", "boolean": "Boolean", "trigger": "Trigger"}


def view_model(i, name, props):
    """props: (name, kind, default) with kind number | boolean | trigger. Returns xml, ids and source paths."""
    vm, inst = i(), i()
    ids = {n: i() for n, _, _ in props}
    decl = "".join(f'<ViewModelProperty{TAG[k]} name="{n}" id="{ids[n]}"/>' for n, k, _ in props)
    vals = "".join(
        f'<ViewModelInstanceTrigger viewModelPropertyId="{ids[n]}"/>' if k == "trigger" else
        f'<ViewModelInstance{TAG[k]} propertyValue="{d}" viewModelPropertyId="{ids[n]}"/>'
        for n, k, d in props)
    xml = (f'<ViewModel defaultInstanceId="{inst}" name="{name}" id="{vm}">{decl}'
           f'<ViewModelInstance exports="true" name="Default" id="{inst}">{vals}</ViewModelInstance></ViewModel>')
    return xml, vm, inst, {n: f"{vm}-{ids[n]}" for n in ids}


def cond_bool(path, value):
    return (f'<TransitionViewModelCondition opValue="equal"><TransitionPropertyViewModelComparator><BindablePropertyBoolean>'
            f'<DataBindContext sourcePathIds="{path}" propertyKey="634"/></BindablePropertyBoolean>'
            f'</TransitionPropertyViewModelComparator><TransitionValueBooleanComparator value="{value}"/></TransitionViewModelCondition>')


def cond_trigger(path):
    return (f'<TransitionViewModelCondition><TransitionPropertyViewModelComparator><BindablePropertyTrigger>'
            f'<DataBindContext sourcePathIds="{path}" propertyKey="686"/></BindablePropertyTrigger>'
            f'</TransitionPropertyViewModelComparator><TransitionValueTriggerComparator/></TransitionViewModelCondition>')


def anim(aid, name, duration, body, loop=False):
    lv = ' loopValue="loop"' if loop else ""
    return f'<LinearAnimation{lv} fps="{FPS}" duration="{duration}" name="{name}" id="{aid}">{body}</LinearAnimation>'


def loop_layer(i, name, p, loop_id, still_id):
    """Idle loop, or the still pose while reduceMotion is on; follows the flag live."""
    layer, s_loop, s_still = i(), i(), i()
    to_loop = f'<StateTransition stateToId="{s_loop}">{cond_bool(p["reduceMotion"], "false")}</StateTransition>'
    to_still = f'<StateTransition stateToId="{s_still}">{cond_bool(p["reduceMotion"], "true")}</StateTransition>'
    return f"""<StateMachineLayer name="{name}" id="{layer}">
            <AnyState x="0" y="-120"/>
            <ExitState x="560" y="0"/>
            <EntryState x="0" y="0">{to_still}{to_loop}</EntryState>
            <AnimationState x="240" y="-80" animationId="{loop_id}" id="{s_loop}">{to_still}</AnimationState>
            <AnimationState x="240" y="80" animationId="{still_id}" id="{s_still}">{to_loop}</AnimationState>
        </StateMachineLayer>"""


def trigger_layer(i, name, p, trigger, rest_id, play_id, still_play_id):
    """Rest, then on the trigger the full play, or the travel-free play under reduceMotion; back to rest at the end."""
    layer, s_rest, s_play, s_still = i(), i(), i(), i()
    go = (f'<StateTransition stateToId="{s_play}">{cond_trigger(p[trigger])}{cond_bool(p["reduceMotion"], "false")}</StateTransition>'
          f'<StateTransition stateToId="{s_still}">{cond_trigger(p[trigger])}{cond_bool(p["reduceMotion"], "true")}</StateTransition>')
    back = f'<StateTransition stateToId="{s_rest}" enableExitTime="true" exitTimeIsPercetange="true" exitTime="100"/>'
    return f"""<StateMachineLayer name="{name}" id="{layer}">
            <AnyState x="0" y="-120"/>
            <ExitState x="720" y="0"/>
            <EntryState x="0" y="0"><StateTransition stateToId="{s_rest}"/></EntryState>
            <AnimationState x="240" y="0" animationId="{rest_id}" id="{s_rest}">{go}</AnimationState>
            <AnimationState x="400" y="-80" animationId="{play_id}" reset="true" id="{s_play}">{back}{go}</AnimationState>
            <AnimationState x="400" y="80" animationId="{still_play_id}" reset="true" id="{s_still}">{back}{go}</AnimationState>
        </StateMachineLayer>"""


def blend_layer(i, name, p, prop, points):
    """A 1D blend over a number property: points is [(value, animation id)]."""
    layer, blend = i(), i()
    anims = "".join(f'<BlendAnimation1D animationId="{a}" value="{v}"/>' for v, a in points)
    return f"""<StateMachineLayer name="{name}" id="{layer}">
            <AnyState x="0" y="-120"/>
            <ExitState x="480" y="0"/>
            <EntryState x="0" y="0"><StateTransition stateToId="{blend}"/></EntryState>
            <BlendState1DViewModel x="240" y="0" id="{blend}">
                <BindablePropertyNumber><DataBindContext sourcePathIds="{p[prop]}" propertyKey="636"/></BindablePropertyNumber>
                {anims}
            </BlendState1DViewModel>
        </StateMachineLayer>"""


def machine(sm, name, layers):
    return f'<StateMachine name="{name}" id="{sm}">{"".join(layers)}</StateMachine>'


def document(i, art_name, w, h, sm_xml, sm, vm_xml, vm, inst, anims, scene, roots=""):
    art, sty = i(), i()
    return f"""<Rive version="1" kind="fragment">
    <Artboard defaultStateMachineId="{sm}" viewModelId="{vm}" viewModelInstanceId="{inst}" x="0" y="0" width="{w}" height="{h}" styleId="{sty}" name="{art_name}" id="{art}">
        <LayoutComponentStyle name="Artboard Style" id="{sty}"/>
        {sm_xml}
        {anims}
        {scene}
    </Artboard>
    {vm_xml}
    {roots}
</Rive>
"""
