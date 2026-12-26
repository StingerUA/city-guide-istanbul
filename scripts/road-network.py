#!/usr/bin/env python3
"""Builds the compact road network of İstanbul for the taxi price estimate (lib/road-network.ts).

Input: a .osm.pbf cut to İstanbul with drivable roads only (see .github/workflows/road-network.yml).
Output: public/map/roads/istanbul-roads.bin (gzip), a few hundred KB to a few MB:

  "CGR1", uint32 nodes, uint32 edges, then varint streams (zigzag deltas):
    nodes  : latitude and longitude in 1e-5 degrees, ordered along a Morton curve
    edges  : per node its outgoing edges: count, then target delta, metres, kind
  kind = road class (bits 0-3) | both directions (bit 4) | toll road (bit 5) | crossing (bits 6-8)
  An edge open in both directions is stored once, at the node with the smaller number.

Data: (c) OpenStreetMap contributors, ODbL 1.0. The file is a derivative database under the same licence.
"""
import gzip, math, struct, sys
from collections import defaultdict
import osmium

CLASSES = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'unclassified': 5,
           'residential': 6, 'living_street': 7, 'motorway_link': 8, 'trunk_link': 9, 'primary_link': 10,
           'secondary_link': 10, 'tertiary_link': 10}
# The middle of the Bosphorus, south to north. A road that crosses it is one of the four crossings.
STRAIT = [(40.930, 28.985), (41.005, 28.995), (41.025, 29.000), (41.0451, 29.0344), (41.060, 29.044), (41.075, 29.052),
          (41.0912, 29.0613), (41.110, 29.066), (41.130, 29.068), (41.160, 29.060), (41.180, 29.075), (41.2030, 29.1117), (41.230, 29.130)]
# The bridges and the tunnel are priced on their own, so the toll tag on their approaches does not count.
PRICED = [(41.0451, 29.0344), (41.0912, 29.0613), (41.0030, 28.9950)]
CROSSINGS = {1: '15 Temmuz', 2: 'Fatih Sultan Mehmet', 3: 'Yavuz Sultan Selim', 4: 'Avrasya'}


def crossing_at(lat):
    return 4 if lat < 41.02 else 1 if lat < 41.07 else 2 if lat < 41.15 else 3


def metres(a, b):
    r = math.pi / 180
    x = (b[1] - a[1]) * r * math.cos((a[0] + b[0]) / 2 * r)
    y = (b[0] - a[0]) * r
    return 6371008.8 * math.hypot(x, y)


def cross(a, b):
    """Which Bosphorus crossing the segment a-b is part of, 0 for none."""
    def side(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    if max(a[1], b[1]) < 28.98 or min(a[1], b[1]) > 29.14:
        return 0
    for p, q in zip(STRAIT, STRAIT[1:]):
        if side(p, q, a) * side(p, q, b) < 0 and side(a, b, p) * side(a, b, q) < 0:
            return crossing_at((a[0] + b[0]) / 2)
    return 0


class Roads(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways, self.names = [], defaultdict(set)

    def way(self, w):
        t = w.tags
        kind = CLASSES.get(t.get('highway', ''))
        if kind is None or t.get('area') == 'yes':
            return
        allowed = t.get('motorcar') or t.get('motor_vehicle') or t.get('vehicle') or t.get('access')
        if allowed in ('no', 'private', 'agricultural', 'forestry', 'delivery', 'customers'):
            return
        points = [(n.ref, n.location.lat, n.location.lon) for n in w.nodes if n.location.valid()]
        if len(points) < 2:
            return
        way = t.get('oneway')
        back = way == '-1'
        one = way in ('yes', 'true', '1', '-1') or t.get('junction') in ('roundabout', 'circular') or (kind == 0 and way != 'no')
        if back:
            points.reverse()
        toll = t.get('toll') == 'yes' and all(metres(points[0][1:], p) > 4500 for p in PRICED)
        self.ways.append((points, kind, one, toll))
        for (_, la, lo), (_, lb, lp) in zip(points, points[1:]):
            c = kind < 2 and cross((la, lo), (lb, lp))
            if c:
                self.names[c].add((t.get('name') or t.get('bridge:name') or t.get('tunnel:name') or '?', t.get('highway'), t.get('ref', '')))


def main(source, target):
    roads = Roads()
    roads.apply_file(source, locations=True)
    print('ways', len(roads.ways))
    for c, names in sorted(roads.names.items()):
        print('crossing', c, CROSSINGS[c], sorted(names))
    uses, place = defaultdict(int), {}
    for points, *_ in roads.ways:
        for i, (ref, lat, lng) in enumerate(points):
            uses[ref] += 2 if i in (0, len(points) - 1) else 1
            place[ref] = (lat, lng)
    # directed graph between junctions: out[a][b] = (metres, class, toll, crossing)
    out, into = defaultdict(dict), defaultdict(dict)

    def add(a, b, edge):
        if a != b and (b not in out[a] or out[a][b][0] > edge[0]):
            out[a][b] = edge
            into[b][a] = edge

    for points, kind, one, toll in roads.ways:
        start, length, over = points[0], 0.0, 0
        for p, q in zip(points, points[1:]):
            length += metres(p[1:], q[1:])
            over = over or (cross(p[1:], q[1:]) if kind < 2 else 0)  # shore streets may touch the line
            if uses[q[0]] >= 2:
                edge = (length, kind, toll, over)
                add(start[0], q[0], edge)
                if not one:
                    add(q[0], start[0], edge)
                start, length, over = q, 0.0, 0
    print('junctions', len(set(out) | set(into)))

    # keep the largest part in which every point can be reached from every other one
    def reach(first, graph):
        seen, stack = {first}, [first]
        while stack:
            for n in graph[stack.pop()]:
                if n not in seen:
                    seen.add(n)
                    stack.append(n)
        return seen
    seed = min(out, key=lambda n: metres(place[n], (41.0370, 28.9850)))  # Taksim
    keep = reach(seed, out) & reach(seed, into)
    for n in list(out):
        if n not in keep:
            for m in list(out[n]):
                into[m].pop(n, None)
            del out[n]
    for n in list(into):
        if n not in keep:
            for m in list(into[n]):
                out[m].pop(n, None)
            del into[n]
    print('connected', len(keep))

    def drop(n):
        for m in list(out[n]):
            into[m].pop(n, None)
        for m in list(into[n]):
            out[m].pop(n, None)
        out.pop(n, None)
        into.pop(n, None)

    changed = True
    while changed:
        changed = False
        for n in list(keep):
            around = set(out[n]) | set(into[n])
            if not around:
                drop(n); keep.discard(n); changed = True
                continue
            if len(around) == 1:
                m = next(iter(around))
                e = out[n].get(m) or into[n].get(m)
                if e[1] in (5, 6, 7) and e[0] < 250:  # short dead ends: the address snaps to the street they leave
                    drop(n); keep.discard(n); changed = True
                continue
            if len(around) == 2:
                a, b = around
                pairs = [(x, y) for x, y in ((a, b), (b, a)) if n in out[x] and y in out[n]]
                if not pairs or any((n in out[x]) != any(p[0] == x for p in pairs) for x in (a, b)):
                    continue
                joined = []
                for x, y in pairs:
                    p, q = out[x][n], out[n][y]
                    if p[1] != q[1] or p[2] != q[2] or p[0] + q[0] > 900:
                        break
                    joined.append((x, y, (p[0] + q[0], p[1], p[2], p[3] or q[3])))
                else:
                    if any(y in out[x] for x, y, _ in joined):
                        continue
                    drop(n); keep.discard(n)
                    for x, y, e in joined:
                        add(x, y, e)
                    changed = True

    def morton(n):
        lat, lng = place[n]
        x, y, z = int((lng - 27) * 20000), int((lat - 40) * 20000), 0
        for i in range(17):
            z |= (x >> i & 1) << (2 * i) | (y >> i & 1) << (2 * i + 1)
        return z
    order = sorted(keep, key=morton)
    number = {n: i for i, n in enumerate(order)}
    body = bytearray()

    def varint(v):
        while v > 127:
            body.append(v & 127 | 128); v >>= 7
        body.append(v)

    def signed(v):
        varint(v * 2 if v >= 0 else -v * 2 - 1)
    lat = lng = 0
    for n in order:
        a, b = round(place[n][0] * 1e5), round(place[n][1] * 1e5)
        signed(a - lat); signed(b - lng)
        lat, lng = a, b
    edges = 0
    for i, n in enumerate(order):
        mine = []
        for m, e in out[n].items():
            j = number[m]
            both = n in out[m] and abs(out[m][n][0] - e[0]) < 1 and out[m][n][1:] == e[1:]
            if both and j < i:
                continue
            mine.append((j, max(1, round(e[0])), e[1] | both << 4 | e[2] << 5 | e[3] << 6))
        varint(len(mine)); edges += len(mine)
        for j, m, kind in sorted(mine):
            signed(j - i); varint(m); varint(kind)
    data = gzip.compress(b'CGR1' + struct.pack('<II', len(order), edges) + bytes(body), 9, mtime=0)
    open(target, 'wb').write(data)
    print('nodes', len(order), 'edges', edges, 'raw', len(body), 'gzip', len(data))


main(sys.argv[1], sys.argv[2])
