# Historic Airline Schedule

A static viewer for historic airline schedules, with an interactive route map.

## Local map data

The map uses airport coordinates bundled in `source/dictionary.json` and the
regional SVG in `source/map-land.svg`. Both are served from this repository;
the page does not call an external map service or load a mapping library.
Northwest's Open Sans font is also bundled locally under its SIL Open Font
License; the Delta view uses the system Verdana font.

Airport coordinates are based on [OurAirports](https://ourairports.com/data/)
(CC0), with historic-airport coordinates included for schedule codes no longer
in the current airport dataset. Land outlines are from
[Natural Earth](https://www.naturalearthdata.com/) (public domain).

To regenerate the SVG, download Natural Earth's 1:50m Admin 0 Countries
GeoJSON and run:

```sh
python3 scripts/build-map-land.py ne_50m_admin_0_countries.geojson
python3 scripts/build-map-land.py ne_50m_admin_0_countries.geojson source/map-land-northwest.svg --palette northwest
```
