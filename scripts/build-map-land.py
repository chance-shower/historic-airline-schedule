#!/usr/bin/env python3
"""Build the bundled map SVG from a Natural Earth GeoJSON file."""

import argparse
import json
import math
from pathlib import Path
from xml.sax.saxutils import escape


WIDTH = 1200
HEIGHT = 620
REGIONS = [
    {
        "id": "conus",
        "label": "CONTIGUOUS U.S. & CARIBBEAN",
        "box": (15, 20, 770, 580),
        "viewport": (28, 58, 744, 525),
        "extent": (-135, -45, 5, 65),
        "projection": ("albers", -96, 23, 29.5, 45.5),
        "graticule": (10, 10),
    },
    {
        "id": "eurasia",
        "label": "EUROPE / AFRICA / ASIA",
        "box": (785, 20, 400, 205),
        "viewport": (798, 55, 374, 155),
        "extent": (-25, 180, -28, 75),
        "projection": ("equirectangular",),
        "graticule": (30, 15),
    },
    {
        "id": "alaska",
        "label": "ALASKA",
        "box": (785, 235, 400, 155),
        "viewport": (798, 267, 374, 111),
        "extent": (-195, -125, 48, 74),
        "projection": ("equirectangular",),
        "graticule": (20, 10),
    },
    {
        "id": "hawaii",
        "label": "HAWAII",
        "box": (785, 400, 190, 190),
        "viewport": (798, 432, 164, 145),
        "extent": (-162, -154, 18, 24),
        "projection": ("equirectangular",),
        "graticule": (2, 2),
    },
    {
        "id": "south-america",
        "label": "SOUTH AMERICA",
        "box": (985, 400, 200, 190),
        "viewport": (998, 432, 174, 145),
        "extent": (-85, -30, -60, 15),
        "projection": ("albers", -60, -30, -5, -42),
        "graticule": (15, 15),
    },
]


def forward(lon, lat, projection):
    if projection[0] == "equirectangular":
        return lon, lat

    _, lon0, lat0, standard1, standard2 = projection
    phi = math.radians(lat)
    phi1 = math.radians(standard1)
    phi2 = math.radians(standard2)
    n = (math.sin(phi1) + math.sin(phi2)) / 2
    c = math.cos(phi1) ** 2 + 2 * n * math.sin(phi1)
    rho = math.sqrt(max(0, c - 2 * n * math.sin(phi))) / n
    rho0 = math.sqrt(c - 2 * n * math.sin(math.radians(lat0))) / n
    theta = n * (math.radians(lon) - math.radians(lon0))
    return rho * math.sin(theta), rho0 - rho * math.cos(theta)


def projected_bounds(region):
    west, east, south, north = region["extent"]
    points = []
    for step in range(129):
        fraction = step / 128
        lon = west + (east - west) * fraction
        lat = south + (north - south) * fraction
        points.extend(
            [
                forward(lon, south, region["projection"]),
                forward(lon, north, region["projection"]),
                forward(west, lat, region["projection"]),
                forward(east, lat, region["projection"]),
            ]
        )
    xs, ys = zip(*points)
    return min(xs), max(xs), min(ys), max(ys)


def screen_point(region, lon, lat):
    west, east, south, north = region["extent"]
    center = (west + east) / 2
    while lon - center > 180:
        lon -= 360
    while lon - center < -180:
        lon += 360
    px, py = forward(lon, lat, region["projection"])
    min_x, max_x, min_y, max_y = region["projected_bounds"]
    x, y, width, height = region["viewport"]
    scale = min(width / (max_x - min_x), height / (max_y - min_y))
    offset_x = x + (width - (max_x - min_x) * scale) / 2
    offset_y = y + (height - (max_y - min_y) * scale) / 2
    return (
        offset_x + (px - min_x) * scale,
        offset_y + (max_y - py) * scale,
    )


def unwrapped_ring(ring, region):
    west, east, _, _ = region["extent"]
    center = (west + east) / 2
    result = []
    previous_lon = None
    for lon, lat, *_ in ring:
        while lon - center > 180:
            lon -= 360
        while lon - center < -180:
            lon += 360
        if previous_lon is not None:
            while lon - previous_lon > 180:
                lon -= 360
            while lon - previous_lon < -180:
                lon += 360
        result.append((lon, lat))
        previous_lon = lon
    return result


def path_for_rings(rings, region):
    commands = []
    for ring in rings:
        points = [screen_point(region, *point) for point in unwrapped_ring(ring, region)]
        simplified = []
        for point in points:
            if not simplified or math.dist(point, simplified[-1]) >= 0.35:
                simplified.append(point)
        if len(simplified) > 1 and math.dist(simplified[0], simplified[-1]) < 0.35:
            simplified.pop()
        if len(simplified) < 4:
            continue
        x, y = simplified[0]
        commands.append(f"M{x:.2f},{y:.2f}")
        for x, y in simplified[1:]:
            commands.append(f"L{x:.2f},{y:.2f}")
        commands.append("Z")
    return " ".join(commands)


def graticule_path(region, longitude=None, latitude=None):
    west, east, south, north = region["extent"]
    if longitude is not None:
        start = math.ceil(west / longitude) * longitude
        lines = [
            [(value, south + (north - south) * i / 80) for i in range(81)]
            for value in range(int(start), int(east) + 1, longitude)
        ]
    else:
        start = math.ceil(south / latitude) * latitude
        lines = [
            [(west + (east - west) * i / 100, value) for i in range(101)]
            for value in range(int(start), int(north) + 1, latitude)
        ]
    commands = []
    for line in lines:
        points = [screen_point(region, lon, lat) for lon, lat in line]
        commands.append(f"M{points[0][0]:.2f},{points[0][1]:.2f}")
        commands.extend(f"L{x:.2f},{y:.2f}" for x, y in points[1:])
    return " ".join(commands)


def geometry_paths(geometry, region):
    if geometry["type"] == "Polygon":
        polygons = [geometry["coordinates"]]
    elif geometry["type"] == "MultiPolygon":
        polygons = geometry["coordinates"]
    else:
        return

    west, east, south, north = region["extent"]
    for polygon in polygons:
        points = [point for ring in polygon for point in unwrapped_ring(ring, region)]
        if not points:
            continue
        min_lon = min(point[0] for point in points)
        max_lon = max(point[0] for point in points)
        min_lat = min(point[1] for point in points)
        max_lat = max(point[1] for point in points)
        if max_lon < west or min_lon > east or max_lat < south or min_lat > north:
            continue
        yield path_for_rings(polygon, region)


def build_map(geojson, palette):
    if palette == "northwest":
        colors = {
            "background": "#B1B4B6",
            "panel": "#B1B4B6",
            "panel_stroke": "#8A8F94",
            "land": "#A4A7AA",
            "land_stroke": "#8A8F94",
            "graticule": "#8A8F94",
            "label": "#1C1F24",
        }
    else:
        colors = {
            "background": "#E9EFF5",
            "panel": "#F8FAFC",
            "panel_stroke": "#9bacc0",
            "land": "#e2e9ef",
            "land_stroke": "#a8b7c5",
            "graticule": "#dbe3eb",
            "label": "#194267",
        }

    for region in REGIONS:
        region["projected_bounds"] = projected_bounds(region)

    output = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}" viewBox="0 0 {WIDTH} {HEIGHT}">',
        "<style>",
        f'.panel{{fill:{colors["panel"]};stroke:{colors["panel_stroke"]};stroke-width:1.5}}',
        f'.panel-title{{fill:{colors["label"]};font:700 12px Arial,sans-serif;letter-spacing:1px}}',
        f'.graticule{{fill:none;stroke:{colors["graticule"]};stroke-width:.7;stroke-dasharray:3 4;opacity:.5}}',
        f'.land{{fill:{colors["land"]};stroke:{colors["land_stroke"]};stroke-width:.65;stroke-linejoin:round;fill-rule:evenodd}}',
        "</style>",
        f'<rect width="1200" height="620" fill="{colors["background"]}"/>',
        "<defs>",
    ]
    for region in REGIONS:
        x, y, width, height = region["viewport"]
        output.append(
            f'<clipPath id="clip-{region["id"]}"><rect x="{x}" y="{y}" width="{width}" height="{height}"/></clipPath>'
        )
    output.append("</defs>")

    for region in REGIONS:
        x, y, width, height = region["box"]
        output.append(f'<rect class="panel" x="{x}" y="{y}" width="{width}" height="{height}" rx="5"/>')
        output.append(
            f'<text class="panel-title" x="{x + 12}" y="{y + 23}">{escape(region["label"])}</text>'
        )
        lon_step, lat_step = region["graticule"]
        output.append(
            f'<path class="graticule" clip-path="url(#clip-{region["id"]})" '
            f'd="{graticule_path(region, longitude=lon_step)} {graticule_path(region, latitude=lat_step)}"/>'
        )
        output.append(f'<g class="land" clip-path="url(#clip-{region["id"]})">')
        for feature in geojson["features"]:
            geometry = feature.get("geometry")
            if not geometry:
                continue
            for path_data in geometry_paths(geometry, region):
                if path_data:
                    output.append(f'<path d="{path_data}"/>')
        output.append("</g>")
    output.append("</svg>")
    return "\n".join(output) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("geojson", type=Path, help="Natural Earth GeoJSON countries file")
    parser.add_argument(
        "output",
        nargs="?",
        type=Path,
        default=Path("source/map-land.svg"),
        help="Output SVG path",
    )
    parser.add_argument(
        "--palette",
        choices=("delta", "northwest"),
        default="delta",
        help="Map color palette (default: delta)",
    )
    args = parser.parse_args()
    geojson = json.loads(args.geojson.read_text(encoding="utf-8"))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(build_map(geojson, args.palette), encoding="utf-8")


if __name__ == "__main__":
    main()
