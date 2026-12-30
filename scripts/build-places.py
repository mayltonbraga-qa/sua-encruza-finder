"""Gera public/places/: os Pontos de força do Brasil, tirados da cópia do OpenStreetMap publicada pela Overture Maps.

Uso: pip install pyarrow shapely && python3 scripts/build-places.py [versao]
Sem versão, usa a mais nova. Leva cerca de 2 minutos. Rode de novo de tempos em tempos para atualizar os lugares.

Cada arquivo cobre um quadrado de TILE graus: {"v": versao, "p": [[id, tipo, nome|0, horario|0, linhas, referencia?], ...]}.
A referência ("4,5 km a oeste de Porto Belo") só existe nas pedreiras sem nome, para diferenciar umas das outras na lista.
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
import unicodedata
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

KINDS = ["cachoeira", "praia", "mina", "mata", "lago", "rio", "mangue", "cemiterio", "pedreira"]
TILE = 1
SCALE = 10000  # ~11 m
SIMPLIFY = 0.0006  # ~65 m
BORDER = 0.05  # keeps places just across the border
W, S, E, N = -74.1, -33.9, -34.5, 5.4
OUT = Path(__file__).resolve().parent.parent / "public" / "places"
BUCKET = "overturemaps-us-west-2/release"
NOT_A_LAKE = {"river", "canal", "stream", "stream_pool", "reservoir", "basin", "wastewater", "ditch", "moat", "lock", "fountain",
              "reflecting_pool", "fish_pass", "pool", "tidal_pool", "rapids", "waterfall"}
# All of these are matched against names in lower case and without accents.
# Names that show the map drew something else: pools, fountains, squares, plantations, sewage ponds, parts of a cemetery.
WRONG_NAME = {
    "praia": r"^(parquinho|quadra|campo|rua|areia|volei|cachoeira|vegetacao)\b|^[a-z]\d+$|playgroun|piscina|condominio|residencial|parque aquatico|descanso",
    "mina": r"^(chafariz|praca|monumento)\b",
    "pedreira": r"\bmina\b|minera|garimpo|britador|britagem|"  # working plants and other ores
                r"\b(cdr|ctr|cgr|aterros?|lixao|lixoes|residuos?)\b",  # landfills: some are drawn as "quarry"
    "cemiterio": r"^(jardim|quadra|setor|bloco|ala|lote|ps) ?\d+$|mortuari|velorio|\bfeira\b",
    "mata": r"^(plantio|plantac|laranja|(re)?florestamento|canteiro|jardim|jardins|praca|terreno|companhia|quartel|centro de instru|lab_|uc-|fazenda|sitio|"
            r"chacara|sistema|mato$|matos$)|eucal|pinus|silvicultur|manejada|agroflorest|area verde|condominio|residencia|campus|universidade|clube|servidao",
    "lago": r"^(quadra|fonte|chafariz|espelho|tanque|viveiro|conjunto|pesque|barraginha|barreiro|barrero|na )|pi[s]?cina|fountain|clube|condominio|hotel|resort|"
            r"aquatic|aquario|esgoto|pluvia|tratamento|estabiliza|decanta|residuo|efluente|carcinicultura|piscicultura|reservatorio|sabesp|captac|estacao|jazida",
    "rio": r"^rua\b|canaleta|esgoto|drenagem|escoamento|aducao|extravasor",
}
# Woods, lakes and quarries are drawn for any plot, tank or pit: a name must also say that it is one.
RIGHT_NAME = {
    "pedreira": r"\bpedreiras?\b|\bpedras?\b|\bgranitos?\b|\bardosia\b|\bbasalto\b",
    "mata": r"\b(mata|matas|matinha|floresta|florestal|bosque|bosques|parque|reserva|ilha|ilhas|serra|serrinha|morro|morros|monte|pico|caatinga|cerrado|capao|"
            r"horto|refugio|rppn|ecologica|app|restinga|selva|vegetacao|ambiental|preservacao|monumento natural|terra indigena|bambu|bambuzal|carnaubal)\b",
    "lago": r"lago|logoa|lgoa|lagu|ac+ud|\brepresa|\bbarrage|\bpoco|\bpocao|\bnascente|\bbaia|\bmeandro|\bbrejo|\bvarzea|\bbanhado|\bcacimba|\bolho d|\bagua",
}
NO_NAME = {"cachoeira", "cascata", "mangue", "manguezal", "cemiterio", "cementerio", "nascente", "nascente de agua", "agua", "fonte", "sem nome", "pedreira"}
# "Quarry" in OpenStreetMap is any open pit: what is said to be another ore, sand, clay or borrowed earth is left out.
STONE = r"stone|rock|granit|aggregate|brita|slate|basa|marble|gneiss"
NOT_STONE = r"garimp|emprest|\bgold\b|ouro|arei|barr[eo]|argila|\bsand\b|\bclay\b|saibr|cascalh|minera"
RIVER_NAME = r"(rio|ribeirao|corrego|riacho|arroio|igarape|canal|furo|parana)\b(?! de agua$)"
LAKE_NAME = r"(lagoa|lago|lagoinha|laguna|acude|baia)\b"

proxy = os.environ.get("HTTPS_PROXY")
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": proxy} if proxy else {}))
field = pc.field


def table(release, path, where, columns):
    data = ds.dataset(f"{BUCKET}/{release}/{path}/", filesystem=s3, format="parquet")
    return data.to_table(filter=where, columns=columns).to_pylist()


def plain(name):
    return unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower().strip()


def kind_of(t, name):
    kind = kind_by_tags(t, name)
    said = plain(name)
    if kind == "lago" and re.match(RIVER_NAME, said):
        kind = "rio"  # the water surface of a wide river
    elif kind == "rio" and re.match(LAKE_NAME, said):
        kind = "lago"  # a river line drawn across a lake
    if name and kind in WRONG_NAME and re.search(WRONG_NAME[kind], said):
        return None
    return None if name and kind in RIGHT_NAME and not re.search(RIGHT_NAME[kind], said) else kind


def kind_by_tags(t, name):
    if t.get("access") in ("private", "no"):
        return None
    if t.get("waterway") == "waterfall":
        return "cachoeira"
    if t.get("landuse") == "cemetery" or t.get("amenity") == "grave_yard":
        return None if t.get("cemetery") == "pet" or re.search(r"\b(animal|animais|pet|pets)\b", name, re.I) else "cemiterio"
    if t.get("wetland") == "mangrove":
        return "mangue"
    if t.get("landuse") == "landfill" or t.get("amenity", "").startswith("waste_") or "landfill:waste" in t:
        return None
    if t.get("landuse") == "quarry" or (t.get("natural") in ("cliff", "bare_rock") and "pedreira" in plain(name)):
        said = plain(" ".join(t.get(k, "") for k in ("note", "ref", "description", "operator")))
        other = t.get("natural") in ("sand", "water") or "man_made" in t or re.search(NOT_STONE, said)
        return None if other or not re.search(STONE, t.get("resource", "stone")) else "pedreira"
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


DIRECTIONS = ["ao norte", "a nordeste", "a leste", "a sudeste", "ao sul", "a sudoeste", "a oeste", "a noroeste"]
VAGUE_PLACE = r"^(centro|setor|zona|quadra|area|gleba|distrito industrial|condominio|residencial|loteamento|ocupacao|conjunto|cohab|bnh)\b|\d"


class Towns:
    """Cities, villages and districts, to say where a place without a name is."""

    def __init__(self, rows):
        found = [(shapely.from_wkb(r["geometry"]), ((r["names"] or {}).get("primary") or "").strip()) for r in rows]
        # Names all in capitals are a bulk import of tiny settlements that nobody would recognise.
        found = [(p, name) for p, name in found if name and not name.isupper() and not re.search(VAGUE_PLACE, plain(name))]
        self.names = [name for _, name in found]
        self.points = [p for p, _ in found]
        self.tree = shapely.STRtree(self.points)

    def near(self, g):
        """"4,5 km a oeste de Porto Belo", from the nearest one; 0 when there is none around."""
        x, y = (g.bounds[0] + g.bounds[2]) / 2, (g.bounds[1] + g.bounds[3]) / 2
        shrink = math.cos(math.radians(y))
        best = min(((math.hypot((x - self.points[i].x) * shrink, y - self.points[i].y) * 111.2, i)
                    for i in self.tree.query(shapely.box(x - 0.3, y - 0.3, x + 0.3, y + 0.3))), default=None)
        if not best:
            return 0
        km, i = best
        angle = math.degrees(math.atan2((x - self.points[i].x) * shrink, y - self.points[i].y))
        far = f"{max(100, round(km * 10) * 100)} m" if km < 0.95 else f"{km:.1f} km".replace(".0 ", " ").replace(".", ",")
        return f"{far} {DIRECTIONS[round(angle / 45) % 8]} de {self.names[i]}"


def gold_country(g):
    """In the Amazon a pit without a name or an ore is nearly always gold digging, not a stone quarry."""
    return g.bounds[0] < -46 and g.bounds[1] > -14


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
        ("theme=base/type=land_use", box & (cls == "quarry"), cols),
        ("theme=base/type=land", box & named & cls.isin(["cliff", "bare_rock"]), cols),
        ("theme=base/type=water", box & cls.isin(["waterfall", "spring"]), cols),
        ("theme=base/type=water", box & named & cls.isin(["river", "lake", "lagoon", "pond", "oxbow", "water"]), cols),
        ("theme=base/type=land", box & (field("subtype") == "wetland"), cols),
        ("theme=base/type=land", box & named & cls.isin(["beach", "wood", "forest"]), cols),
        ("theme=divisions/type=division_area", (field("country") == "BR") & (field("subtype") == "country"), ["geometry"]),
        ("theme=divisions/type=division", (field("country") == "BR") & (cls.isin(["city", "town", "village"]) | field("subtype").isin(["neighborhood", "macrohood"])),
         ["names", "geometry"]),
    ]
    with futures.ThreadPoolExecutor(3) as pool:
        *groups, country, towns = pool.map(lambda j: table(release, *j), jobs)
    towns = Towns(towns)
    brazil = shapely.union_all([shapely.from_wkb(r["geometry"]).simplify(0.01) for r in country]).buffer(BORDER)
    shapely.prepare(brazil)

    tiles = collections.defaultdict(dict)
    count = collections.Counter()
    seen = set()
    for row in (r for g in groups for r in g):
        name = ((row["names"] or {}).get("primary") or "").strip()
        tags = dict(row["source_tags"] or [])
        kind = kind_of(tags, name)
        if plain(name) in NO_NAME or "sem nome" in plain(name):
            name = ""  # the app names it by kind and distance
            if kind in ("praia", "mata", "lago", "rio"):
                continue  # shown only with a real name
        pid = place_id(row["sources"][0]["record_id"])
        g = shapely.from_wkb(row["geometry"])
        if not kind or pid in seen or not brazil.intersects(g) or (kind == "pedreira" and not name and "resource" not in tags and gold_country(g)):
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
        near = towns.near(g) if kind == "pedreira" and not name else 0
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
                    tiles[(i, j)][key] = [pid, KINDS.index(kind), name or 0, hours or 0, lines, *([near] if near else [])]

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
