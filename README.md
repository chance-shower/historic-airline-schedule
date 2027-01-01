# Historic Airline Schedule

A static viewer for historic airline schedules, with an interactive route map.

## Local map data

The map uses airport coordinates bundled in `source/dictionary.json` and
Leaflet for interaction and route rendering. Leaflet is loaded from unpkg, and
the basemap tiles are provided by OpenStreetMap without an API key. Touch
devices require a two-finger gesture to pan or zoom the map. The page also
includes regional SVG map assets under `source/`. Northwest's Open Sans font is
bundled locally under its SIL Open Font License; the Delta view uses the system
Verdana font.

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
