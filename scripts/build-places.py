"""Gera public/places/: os Pontos de força do Brasil, tirados da cópia do OpenStreetMap publicada pela Overture Maps.

Uso: pip install pyarrow shapely && python3 scripts/build-places.py [versao]
Sem versão, usa a mais nova. Leva cerca de 2 minutos. Rode de novo de tempos em tempos para atualizar os lugares.

Cada arquivo cobre um quadrado de TILE graus: {"v": versao, "p": [[id, tipo, nome|0, horario|0, linhas], ...]}.
Uma linha é [x, y, dx, dy, dx, dy...] em 1/SCALE de grau, a partir do canto sudoeste do quadrado; um ponto é [x, y].
O formato é lido por src/lib/place-tiles.ts, e os tipos seguem a ordem de PLACE_KINDS em src/lib/places.ts.
"""
import collections
import concurrent.futures as futures
import json
import math
import os
import re
import shutil
import sys
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

KINDS = ["cachoeira", "praia", "mina", "mata", "lago", "rio", "mangue", "cemiterio"]
TILE = 1
SCALE = 10000  # ~11 m
SIMPLIFY = 0.0006  # ~65 m
BORDER = 0.05  # keeps places just across the border
W, S, E, N = -74.1, -33.9, -34.5, 5.4
OUT = Path(__file__).resolve().parent.parent / "public" / "places"
BUCKET = "overturemaps-us-west-2/release"
NOT_A_LAKE = {"river", "canal", "stream", "stream_pool", "reservoir", "basin", "wastewater", "ditch", "moat", "lock", "fountain",
              "reflecting_pool", "fish_pass", "pool", "tidal_pool", "rapids", "waterfall"}
# Names that show the map drew something else: pools, fountains, squares, plantations, sewage ponds.
WRONG_NAME = {
    "praia": r"(parquinho|quadra|campo|rua|areia|v[ôo]lei)\b",
    "mina": r"(chafariz|praça|monumento)\b",
    "mata": r"(plantio|planta[çc]|eucal|pinus|laranja|(re)?florestamento|canteiro|jardim|jardins|praça|terreno|companhia|quartel|centro de instru|lab_|uc-|"
            r"fazenda|sítio|chácara|sistema|trees?\b|(matos?|árvores?|arvores?|arauc[áa]rias?|mangueiras?)$)",
    "lago": r"(pi[s]?cinas?|quadra|fonte|chafariz|espelho|tanque|viveiro|tratamento|resíduos|carcinicultura|reservat[óo]rio|barraginha|barreiro|barrero|"
            r"sabesp|capta[çc]|aquário|esta[çc][ãa]o|conjunto|pesque|na$)",
}
RIVER_NAME = r"(rio|río|ribeirão|ribeirao|córrego|corrego|riacho|arroio|igarapé|igarape)\b"

proxy = os.environ.get("HTTPS_PROXY")
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": proxy} if proxy else {}))
field = pc.field


def table(release, path, where, columns):
    data = ds.dataset(f"{BUCKET}/{release}/{path}/", filesystem=s3, format="parquet")
    return data.to_table(filter=where, columns=columns).to_pylist()


def kind_of(t, name):
    kind = kind_by_tags(t, name)
    if kind == "lago" and re.match(RIVER_NAME, name, re.I):
        return "rio"  # the water surface of a wide river
    return None if kind in WRONG_NAME and re.match(WRONG_NAME[kind], name, re.I) else kind


def kind_by_tags(t, name):
    if t.get("access") in ("private", "no"):
        return None
    if t.get("waterway") == "waterfall":
        return "cachoeira"
    if t.get("landuse") == "cemetery" or t.get("amenity") == "grave_yard":
        return None if t.get("cemetery") == "pet" or re.search(r"\b(animal|animais|pet|pets)\b", name, re.I) else "cemiterio"
    if t.get("wetland") == "mangrove":
        return "mangue"
    if t.get("natural") == "spring":
        return "mina"
    if not name:
        return None  # unnamed beaches, woods, lakes and rivers are mostly sand courts, plots and farm ponds
    if t.get("natural") == "beach":
        return "praia"
    if t.get("waterway") == "river":
        return None if t.get("tunnel") else "rio"
    if t.get("natural") == "water":
        return None if t.get("water") in NOT_A_LAKE else "lago"
    if t.get("natural") == "wood" or t.get("landuse") == "forest":
        return "mata"
    return None


def place_id(record):
    m = re.match(r"([nwr])(\d+)", record)
    return int(m[2]) + {"n": 0, "w": 10**14, "r": 2 * 10**14}[m[1]]


def lines_of(g):
    """Points and outlines of any geometry, as coordinate lists."""
    if g.geom_type.startswith("Multi") or g.geom_type == "GeometryCollection":
        return [line for part in g.geoms for line in lines_of(part)]
    if g.geom_type == "Polygon":
        return [list(r.coords) for r in (g.exterior, *g.interiors)]
    return [list(g.coords)] if not g.is_empty else []


def outline(g):
    return shapely.boundary(g) if "Polygon" in g.geom_type else g


def encode(coords, x0, y0):
    pts = [(round((x - x0) * SCALE), round((y - y0) * SCALE)) for x, y, *_ in coords]
    out = list(pts[0])
    for a, b in zip(pts, pts[1:]):
        if a != b:
            out += [b[0] - a[0], b[1] - a[1]]
    return out


def main():
    releases = sorted(f.base_name for f in s3.get_file_info(fs.FileSelector(BUCKET)))
    release = sys.argv[1] if len(sys.argv) > 1 else releases[-1]
    print("versão", release)
    box = (field("bbox", "xmin") < E) & (field("bbox", "xmax") > W) & (field("bbox", "ymin") < N) & (field("bbox", "ymax") > S)
    named = field("names", "primary").is_valid()
    cls = field("class")
    cols = ["names", "geometry", "source_tags", "sources"]
    jobs = [
        ("theme=base/type=land_use", box & cls.isin(["cemetery", "grave_yard"]), cols),
        ("theme=base/type=water", box & cls.isin(["waterfall", "spring"]), cols),
        ("theme=base/type=water", box & named & cls.isin(["river", "lake", "lagoon", "pond", "oxbow", "water"]), cols),
        ("theme=base/type=land", box & (field("subtype") == "wetland"), cols),
        ("theme=base/type=land", box & named & cls.isin(["beach", "wood", "forest"]), cols),
        ("theme=divisions/type=division_area", (field("country") == "BR") & (field("subtype") == "country"), ["geometry"]),
    ]
    with futures.ThreadPoolExecutor(3) as pool:
        *groups, country = pool.map(lambda j: table(release, *j), jobs)
    brazil = shapely.union_all([shapely.from_wkb(r["geometry"]).simplify(0.01) for r in country]).buffer(BORDER)
    shapely.prepare(brazil)

    tiles = collections.defaultdict(dict)
    count = collections.Counter()
    seen = set()
    for row in (r for g in groups for r in g):
        name = ((row["names"] or {}).get("primary") or "").strip()
        tags = dict(row["source_tags"] or [])
        kind = kind_of(tags, name)
        pid = place_id(row["sources"][0]["record_id"])
        g = shapely.from_wkb(row["geometry"])
        if not kind or pid in seen or not brazil.intersects(g):
            continue
        seen.add(pid)
        count[kind] += 1
        if kind == "cemiterio":  # reached by its gate: the middle is enough
            x1, y1, x2, y2 = g.bounds
            g = shapely.Point((x1 + x2) / 2, (y1 + y2) / 2)
        elif kind in ("cachoeira", "mina") and g.geom_type != "Point":
            g = g.representative_point()
        else:
            g = shapely.simplify(outline(g), SIMPLIFY)
        x1, y1, x2, y2 = g.bounds
        hours = (tags.get("opening_hours") or "").strip()[:120]
        for i in range(math.floor(x1 / TILE), math.floor(x2 / TILE) + 1):
            for j in range(math.floor(y1 / TILE), math.floor(y2 / TILE) + 1):
                x0, y0 = i * TILE, j * TILE
                part = g if g.geom_type == "Point" else shapely.clip_by_rect(g, x0, y0, x0 + TILE, y0 + TILE)
                lines = [encode(c, x0, y0) for c in lines_of(part) if c]
                if not lines:
                    continue
                # pieces of one river are one entry; the smallest id is the stable one
                key = (kind, name.lower()) if kind == "rio" else pid
                old = tiles[(i, j)].get(key)
                if old:
                    old[0] = min(old[0], pid)
                    old[4] += lines
                else:
                    tiles[(i, j)][key] = [pid, KINDS.index(kind), name or 0, hours or 0, lines]

    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    sizes = []
    for (i, j), places in tiles.items():
        text = json.dumps({"v": release, "p": sorted(places.values(), key=lambda p: p[0])}, ensure_ascii=False, separators=(",", ":"))
        (OUT / f"{i}_{j}.json").write_text(text, encoding="utf-8")
        sizes.append(len(text.encode()))
    print(dict(count))
    print(len(sizes), "arquivos,", round(sum(sizes) / 1e6, 1), "MB; maior", round(max(sizes) / 1e3), "kB; médio", round(sum(sizes) / len(sizes) / 1e3), "kB")


main()
