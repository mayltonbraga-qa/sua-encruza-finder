"""Gera public/crossings/: a cópia própria das encruzilhadas das regiões com mais ruas do Brasil.

Uso: pip install pyarrow shapely numpy && python3 scripts/build-crossings.py [versao] (precisa também do bun)
Sem versão, usa a mais nova. Rode de novo de tempos em tempos para atualizar.

As ruas vêm da cópia do OpenStreetMap publicada pela Overture Maps. Escolhe os quadrados de BLOCK/10 graus com mais
ruas até somar SHARE do país, converte cada um para o formato do Overpass e deixa a detecção para o próprio código do
app (scripts/detect-crossings.ts). A lista dos quadrados prontos vai para src/lib/crossing-coverage.json.
"""
import concurrent.futures as futures
import json
import math
import multiprocessing
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

SHARE = 0.5
PER_DEG = 10  # files per degree: TILES_PER_DEG in src/lib/crossing-tiles.ts
BLOCK = 2  # files per side of the square processed at once
MARGIN = 0.004  # ~440 m of streets around it, so its edges see the same as its middle
W, S, E, N = -74.1, -33.9, -34.5, 5.4
ROADS = ["trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "track"]
NOT_A_STREET = ("driveway", "parking_aisle", "link")
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "crossings"
COVERAGE = ROOT / "src" / "lib" / "crossing-coverage.json"
BUCKET = "overturemaps-us-west-2/release"
SEGMENT = ["names", "class", "subclass", "road_flags", "access_restrictions", "sources", "geometry", "speed_limits"]

field = pc.field


def dataset(release, path):
    proxy = os.environ.get("HTTPS_PROXY")
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": proxy} if proxy else {}))
    return ds.dataset(f"{BUCKET}/{release}/{path}/", filesystem=s3, format="parquet")


def inside(w, s, e, n):
    return (field("bbox", "xmin") < e) & (field("bbox", "xmax") > w) & (field("bbox", "ymin") < n) & (field("bbox", "ymax") > s)


def choose(release):
    """Blocks to build, most streets first, and every file square that has a street."""
    country = dataset(release, "theme=divisions/type=division_area").to_table(
        filter=(field("country") == "BR") & (field("subtype") == "country"), columns=["geometry"])
    brazil = shapely.union_all([shapely.from_wkb(g.as_py()).simplify(0.01) for g in country["geometry"]])
    shapely.prepare(brazil)
    roads = dataset(release, "theme=transportation/type=segment").to_table(
        filter=inside(W, S, E, N) & field("class").isin(ROADS),
        columns={k: field("bbox", k) for k in ("xmin", "ymin", "xmax", "ymax")})
    x1, y1, x2, y2 = (roads[k].to_numpy() for k in ("xmin", "ymin", "xmax", "ymax"))
    cell = lambda v: np.floor(v.astype(float) * PER_DEG).astype(int)
    used = set()
    for xs in (x1, x2):
        for ys in (y1, y2):
            used |= set(map(tuple, np.unique(np.c_[cell(xs), cell(ys)], axis=0).tolist()))
    home = shapely.contains_xy(brazil, x1, y1)
    blocks, count = np.unique(np.c_[cell(x1[home]) // BLOCK, cell(y1[home]) // BLOCK], axis=0, return_counts=True)
    order = np.argsort(-count, kind="stable")
    last = np.searchsorted(np.cumsum(count[order]), SHARE * count.sum()) + 1
    return [tuple(b) for b in blocks[order][:last].tolist()], used


def osm_id(record, letter):
    return int(record[1:].split("@")[0]) if record and record[0] == letter else None


def place_id(x, y):
    """A junction without an OpenStreetMap id gets one from its position: the same in every build, far from the real ones."""
    return 5 * 10**14 + round((x - W) * 1e5) * 10**7 + round((y - S) * 1e5)


def closed(row):
    """Private and customers-only streets, slip roads and streets being built: the live search leaves them out too."""
    if row["subclass"] in NOT_A_STREET:
        return True
    flags = {v for f in row["road_flags"] or [] for v in f["values"]}
    if flags & {"is_link", "is_under_construction"}:
        return True
    for rule in row["access_restrictions"] or []:
        when = rule["when"] or {}
        if not rule["between"] and not when.get("mode") and not when.get("vehicle"):
            if {"as_private", "as_customer"} & set(when.get("recognized") or []):
                return True
    return False


def streets(segments, connectors):
    """Overture streets as Overpass "way" elements."""
    # One batch at a time: a whole block of São Paulo as Python objects takes gigabytes.
    rows = lambda table: (r for batch in table.to_batches(5000) for r in batch.to_pylist())
    node = {}
    for r in rows(connectors):
        osm = osm_id(r["sources"][0]["record_id"], "n")
        if osm:
            x, y = shapely.from_wkb(r["geometry"]).coords[0][:2]
            node[(round(x, 7), round(y, 7))] = osm
    out = []
    for r in rows(segments):
        if closed(r):
            continue
        line = [(round(x, 7), round(y, 7)) for x, y, *_ in shapely.from_wkb(r["geometry"]).coords]
        ids = [node.get(p) or place_id(*p) for p in line]
        stretch = math.cos(math.radians(line[0][1]))
        reach = [0.0]
        for a, b in zip(line, line[1:]):
            reach.append(reach[-1] + math.hypot((a[0] - b[0]) * stretch, a[1] - b[1]))
        total = reach[-1] or 1
        ways = [(s["between"] or [0, 1], osm_id(s["record_id"], "w")) for s in r["sources"] if not s["property"]]
        names = r["names"] or {}
        for (start, end), way in [w for w in ways if w[1]] or [([0, 1], place_id(*line[0]))]:
            part = [i for i, d in enumerate(reach) if start - 1e-4 <= d / total <= end + 1e-4]
            if len(part) < 2:
                continue
            middle = (start + end) / 2
            here = lambda rule: not rule["between"] or rule["between"][0] <= middle <= rule["between"][1]
            name = names.get("primary")
            for rule in names.get("rules") or []:
                if rule["variant"] == "common" and rule["between"] and here(rule):
                    name = rule["value"]
            tags = {"highway": r["class"]}
            if name:
                tags["name"] = name
            speeds = [s["max_speed"]["value"] for s in r["speed_limits"] or [] if s["max_speed"] and here(s)]
            if speeds:
                tags["maxspeed"] = str(max(speeds))
            out.append({"type": "way", "id": way, "nodes": [ids[i] for i in part],
                        "geometry": [{"lat": line[i][1], "lon": line[i][0]} for i in part], "tags": tags})
    return out


def split(release, kind, where, columns, blocks, folder):
    """Reads the whole country once and keeps, for each block, everything that touches it or its margin."""
    wanted = np.zeros((round((E - W) * PER_DEG / BLOCK) + 4, round((N - S) * PER_DEG / BLOCK) + 4), bool)
    west, south = math.floor(W * PER_DEG / BLOCK) - 1, math.floor(S * PER_DEG / BLOCK) - 1
    for bx, by in blocks:
        wanted[bx - west, by - south] = True
    corners = {k: field("bbox", k) for k in ("xmin", "ymin", "xmax", "ymax")}
    scan = dataset(release, f"theme=transportation/type={kind}").scanner(
        filter=where, columns={**{c: field(c) for c in columns}, **corners}, batch_size=20000, batch_readahead=8, fragment_readahead=2)
    schema = pa.schema([*(scan.projected_schema.field(c) for c in columns), pa.field("block", pa.string())])

    def pieces():
        for batch in scan.to_batches():
            if not len(batch):
                continue
            low = lambda k, base, limit: np.clip(np.floor((batch[k].to_numpy().astype(float) - MARGIN) * PER_DEG / BLOCK).astype(int) - base, 0, limit - 1)
            high = lambda k, base, limit: np.clip(np.floor((batch[k].to_numpy().astype(float) + MARGIN) * PER_DEG / BLOCK).astype(int) - base, 0, limit - 1)
            x1, x2 = low("xmin", west, wanted.shape[0]), high("xmax", west, wanted.shape[0])
            y1, y2 = low("ymin", south, wanted.shape[1]), high("ymax", south, wanted.shape[1])
            rows = batch.select(columns)
            for i in range((x2 - x1).max() + 1):
                for j in range((y2 - y1).max() + 1):
                    x, y = np.minimum(x1 + i, x2), np.minimum(y1 + j, y2)
                    keep = np.flatnonzero((x1 + i <= x2) & (y1 + j <= y2) & wanted[x, y])
                    if len(keep):
                        names = pa.array([f"{a + west}_{b + south}" for a, b in zip(x[keep], y[keep])])
                        yield pa.record_batch([*rows.take(pa.array(keep)).columns, names], schema=schema)

    ds.write_dataset(pieces(), f"{folder}/{kind}", schema=schema, format="parquet", partitioning=["block"],
                     max_partitions=len(blocks) + 1, max_open_files=800, use_threads=False)


def build(job):
    (bx, by), folder, out = job
    read = lambda kind: ds.dataset(f"{folder}/{kind}/{bx}_{by}", format="parquet").to_table()
    ways = streets(read("segment"), read("connector"))
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(ways, f)
        f.flush()
        subprocess.run(["bun", str(ROOT / "scripts" / "detect-crossings.ts"), f.name, out, str(bx * BLOCK), str(by * BLOCK), str(BLOCK)],
                       check=True, stdout=subprocess.DEVNULL)


def main():
    proxy = os.environ.get("HTTPS_PROXY")
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", **({"proxy_options": proxy} if proxy else {}))
    releases = sorted(f.base_name for f in s3.get_file_info(fs.FileSelector(BUCKET)))
    release = sys.argv[1] if len(sys.argv) > 1 else releases[-1]
    spawn = multiprocessing.get_context("spawn")  # the S3 client does not survive a fork
    with futures.ProcessPoolExecutor(1, mp_context=spawn) as pool:  # on its own: it gives its gigabytes back at the end
        blocks, used = pool.submit(choose, release).result()
    print("versão", release, "|", len(blocks), "quadrados", flush=True)
    if not COVERAGE.exists():
        COVERAGE.write_text('{"files":[],"empty":[]}\n')  # read by detect-crossings.ts through the app code
    with tempfile.TemporaryDirectory() as out, tempfile.TemporaryDirectory() as folder:
        area = inside(W, S, E, N)
        with futures.ProcessPoolExecutor(2, mp_context=spawn) as pool:
            for job in [pool.submit(split, release, "segment", area & field("class").isin(ROADS), SEGMENT, blocks, folder),
                        pool.submit(split, release, "connector", area, ["sources", "geometry"], blocks, folder)]:
                job.result()
        print("ruas separadas por quadrado", flush=True)
        with futures.ProcessPoolExecutor(4, mp_context=spawn, max_tasks_per_child=10) as pool:
            for i, _ in enumerate(pool.map(build, [(b, folder, out) for b in blocks]), 1):
                if i % 50 == 0:
                    print(i, "prontos", flush=True)
        shutil.rmtree(OUT, ignore_errors=True)
        shutil.copytree(out, OUT)
    files = {p.stem: p.stat().st_size for p in OUT.glob("*.json")}
    inner = {(bx * BLOCK + i, by * BLOCK + j) for bx, by in blocks for i in range(BLOCK) for j in range(BLOCK)}
    near = {(x + i, y + j) for x, y in inner for i in (-1, 0, 1) for j in (-1, 0, 1)}
    # Built without finding any crossing, or beside a built square and without any street (open sea).
    empty = {f"{x}_{y}" for x, y in near if (x, y) in inner or (x, y) not in used} - files.keys()
    COVERAGE.write_text(json.dumps({"release": release, "files": sorted(files), "empty": sorted(empty)}, separators=(",", ":")) + "\n")
    print(len(files), "arquivos,", round(sum(files.values()) / 1e6, 1), "MB; maior", round(max(files.values()) / 1e3), "kB;", len(empty), "vazios")


if __name__ == "__main__":
    main()
