"""What real climbers' bodies do, for the figure's numbers to land in (ADR-033): python measure.py"""
import numpy as np

from bodies import every_body

climbs = {}
for climb, on, body in every_body():
    climbs.setdefault(climb, []).append(body)


def spread(name, value, digits=0):
    """The median over all frames, then the lowest and highest a single climb gets"""
    per = [value(bodies) for bodies in climbs.values()]
    print(f'{name:<38}{value([b for bodies in climbs.values() for b in bodies]):>8.{digits}f}{min(per):>10.{digits}f}{max(per):>8.{digits}f}')


def degrees(key, percentile):
    return lambda bodies: np.degrees(np.percentile(np.abs([v for b in bodies for v in np.atleast_1d(b[key])]), percentile))


print(f'{sum(map(len, climbs.values()))} frames, {len(climbs)} climbs{"":<14}all    lowest highest')
spread('knee bends mostly sideways, %', lambda bodies: 100 * np.mean([v for b in bodies for v in b['sideways']]))
spread('thigh off straight in, deg', degrees('thighs', 50))
for key in ('turn', 'tilt', 'twist', 'side'):
    spread(f'{key}, deg', degrees(key, 50))
    spread(f'{key}, 90th percentile', degrees(key, 90))
spread('lean off the wall, deg', lambda bodies: np.degrees(np.median([b['lean'] for b in bodies])))
spread('hips off the wall, share of height', lambda bodies: np.median([b['off_wall'] for b in bodies]), 2)
spread('longer arm, share of its length', lambda bodies: np.median([max(b['arms']) for b in bodies]), 2)
spread('shorter arm', lambda bodies: np.median([min(b['arms']) for b in bodies]), 2)
spread('longer leg', lambda bodies: np.median([max(b['legs']) for b in bodies]), 2)
spread('shorter leg', lambda bodies: np.median([min(b['legs']) for b in bodies]), 2)
spread('knee out from straight ahead, deg', lambda bodies: np.degrees(np.median([v for b in bodies for v in b['knees']])))
spread('spread of that, deg', lambda bodies: np.degrees(np.std([v for b in bodies for v in b['knees']])))
spread('elbow down from straight out, deg', lambda bodies: np.degrees(np.median([v for b in bodies for v in b['elbows']])))
spread('spread of that, deg', lambda bodies: np.degrees(np.std([v for b in bodies for v in b['elbows']])))
