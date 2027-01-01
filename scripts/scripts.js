const headerMeta = document.getElementById('headerMeta');

(async function () {
  const airlines = {
    DL: { name: 'Delta Air Lines', file: 'DL-Winter-11.json', season: 'Winter 2011/12' },
    NW: { name: 'Northwest Airlines', file: 'NW-Winter-08.json', season: 'Winter 2008/09' },
    AA: { name: 'American Airlines', file: 'AA-Winter-07.json', season: 'Winter 2006/07' },
    SA: { name: 'Star Alliance', file: 'STARALLIANCE-08.json', season: 'Summer 2008' },
    OF: { name: 'Openflights', file: 'openflights-12.json', season: 'Summer 2012' }
  };

  const DELTA_SCHEDULES = {
    'DL-Winter-11.json': 'Winter 2011',
    'DL-summer-16.json': 'Summer 2016',
    'DL-winter-16.json': 'Winter 2016',
    'DL-summer-17.json': 'Summer 2017',
    'DL-winter-17.json': 'Winter 2017',
    'DL-summer-18.json': 'Summer 2018',
    'DL-winter-18.json': 'Winter 2018'
  };

  const STAR_ALLIANCE_SCHEDULES = {
    'STARALLIANCE-08.json': 'Summer 2008',
    'staralliance-09.json': '2009',
    'staralliance-11.json': '2011',
    'staralliance-12.json': '2012'
  };

  const STAR_ALLIANCE_AIRLINES = {
    AC: 'Air Canada',
    BD: 'bmi',
    CA: 'Air China',
    CO: 'Continental',
    FM: 'Shanghai Airlines',
    JK: 'Spanair',
    LH: 'Lufthansa',
    LO: 'LOT Polish Airlines',
    LX: 'SWISS',
    MS: 'EgyptAir',
    NH: 'ANA',
    NZ: 'Air New Zealand',
    OS: 'Austrian',
    OZ: 'Asiana Airlines',
    SA: 'South African Airways',
    SK: 'Scandinavian Airlines',
    SQ: 'Singapore Airlines',
    TG: 'THAI',
    TK: 'Turkish Airlines',
    TP: 'TAP Portugal',
    UA: 'United',
    US: 'US Airways'
  };

  const TABLE_ROW_STEP = 250;

  const deltaScheduleGroup = document.getElementById('deltaScheduleGroup');
  const deltaScheduleSelect = document.getElementById('deltaScheduleSelect');
  const memberAirlineGroup = document.getElementById('memberAirlineGroup');
  const memberAirlineSelect = document.getElementById('memberAirlineSelect');
  const starAllianceScheduleGroup = document.getElementById('starAllianceScheduleGroup');
  const starAllianceScheduleSelect = document.getElementById('starAllianceScheduleSelect');
  const openflightsAirlineGroup = document.getElementById('openflightsAirlineGroup');
  const openflightsAirlineInput = document.getElementById('openflightsAirlineInput');
  const openflightsAircraftGroup = document.getElementById('openflightsAircraftGroup');
  const openflightsAircraftInput = document.getElementById('openflightsAircraftInput');
  const familyGroup = document.getElementById('familyGroup');

  const [dictionaryResponse, routesResponse] = await Promise.all([
    fetch('./source/dictionary.json'),
    fetch(`./source/${airlines.DL.file}`)
  ]);
  if (!dictionaryResponse.ok) {
    throw new Error(`Failed to load dictionary.json: ${dictionaryResponse.status}`);
  }
  if (!routesResponse.ok) {
    throw new Error(`Failed to load ${airlines.DL.file}: ${routesResponse.status}`);
  }

  const [dictionary, initialSchedule] = await Promise.all([
    dictionaryResponse.json(),
    routesResponse.json()
  ]);

  const familyByAircraft = new Map();
  dictionary.families.forEach(([family, ...aircraftTypes]) => {
    aircraftTypes.forEach((type) => familyByAircraft.set(type, family));
  });

  const MAP_REGIONS = [
    {
      id: 'conus',
      extent: [-135, -45, 5, 65],
      viewport: [28, 58, 744, 525],
      projection: { type: 'albers', lon0: -96, lat0: 23, standard1: 29.5, standard2: 45.5 }
    },
    {
      id: 'eurasia',
      extent: [-25, 180, -28, 75],
      viewport: [798, 55, 374, 155],
      projection: { type: 'equirectangular' }
    },
    {
      id: 'alaska',
      extent: [-195, -125, 48, 74],
      viewport: [798, 267, 374, 111],
      projection: { type: 'equirectangular' }
    },
    {
      id: 'hawaii',
      extent: [-162, -154, 18, 24],
      viewport: [798, 432, 164, 145],
      projection: { type: 'equirectangular' }
    },
    {
      id: 'south-america',
      extent: [-85, -30, -60, 15],
      viewport: [998, 432, 174, 145],
      projection: { type: 'albers', lon0: -60, lat0: -30, standard1: -5, standard2: -42 }
    }
  ];

  function projectRaw(lon, lat, projection) {
    if (projection.type === 'equirectangular') return [lon, lat];

    const toRadians = (degrees) => degrees * Math.PI / 180;
    const phi = toRadians(lat);
    const phi1 = toRadians(projection.standard1);
    const phi2 = toRadians(projection.standard2);
    const n = (Math.sin(phi1) + Math.sin(phi2)) / 2;
    const c = Math.cos(phi1) ** 2 + 2 * n * Math.sin(phi1);
    const rho = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(phi))) / n;
    const rho0 = Math.sqrt(c - 2 * n * Math.sin(toRadians(projection.lat0))) / n;
    const theta = n * (toRadians(lon) - toRadians(projection.lon0));
    return [rho * Math.sin(theta), rho0 - rho * Math.cos(theta)];
  }

  function getProjectedBounds(region) {
    const [west, east, south, north] = region.extent;
    const points = [];
    for (let step = 0; step <= 128; step++) {
      const fraction = step / 128;
      const lon = west + (east - west) * fraction;
      const lat = south + (north - south) * fraction;
      points.push(
        projectRaw(lon, south, region.projection),
        projectRaw(lon, north, region.projection),
        projectRaw(west, lat, region.projection),
        projectRaw(east, lat, region.projection)
      );
    }
    return {
      minX: Math.min(...points.map(([x]) => x)),
      maxX: Math.max(...points.map(([x]) => x)),
      minY: Math.min(...points.map(([, y]) => y)),
      maxY: Math.max(...points.map(([, y]) => y))
    };
  }

  MAP_REGIONS.forEach((region) => {
    region.projectedBounds = getProjectedBounds(region);
  });

  function project(lat, longitude) {
    for (const region of MAP_REGIONS) {
      const [west, east, south, north] = region.extent;
      const center = (west + east) / 2;
      let lon = longitude;
      while (lon - center > 180) lon -= 360;
      while (lon - center < -180) lon += 360;
      if (lon < west || lon > east || lat < south || lat > north) continue;

      const [rawX, rawY] = projectRaw(lon, lat, region.projection);
      const { minX, maxX, minY, maxY } = region.projectedBounds;
      const [x, y, width, height] = region.viewport;
      const scale = Math.min(width / (maxX - minX), height / (maxY - minY));
      const offsetX = x + (width - (maxX - minX) * scale) / 2;
      const offsetY = y + (height - (maxY - minY) * scale) / 2;
      return {
        x: offsetX + (rawX - minX) * scale,
        y: offsetY + (maxY - rawY) * scale,
        region: region.id
      };
    }
    return null;
  }

  let coordCache = new Map();

  function buildData(schedule) {
    coordCache = new Map();

    const scheduledPairs = new Set();
    for (let i = 0; i < schedule.length; i++) {
      const flight = schedule[i];
      scheduledPairs.add(`${flight.FROM.toUpperCase()}|${flight.TO.toUpperCase()}`);
    }

    const routesByKey = new Map();
    const airportSet = new Set();
    for (let i = 0; i < dictionary.airports.length; i++) {
      airportSet.add(dictionary.airports[i].toUpperCase());
    }

    const addFlightToRoute = (origin, destination, aircraftType, carrier, flight, isInferred) => {
      airportSet.add(origin);
      airportSet.add(destination);
      const family = familyByAircraft.get(aircraftType) || 'Undefined';
      const key = `${origin}|${destination}|${family}|${carrier}`;
      let route = routesByKey.get(key);
      if (!route) {
        route = {
          origin,
          destination,
          family,
          carrier,
          flights: 0,
          flightDetails: [],
          aircraftTypes: new Set(),
          flightTimes: new Map(),
          distances: new Map()
        };
        routesByKey.set(key, route);
      }
      route.flights += 1;
      route.aircraftTypes.add(aircraftType);
      if (!isInferred) {
        route.flightDetails.push({
          flightNumber: flight.FLT,
          departure: flight.DEP,
          arrival: flight.ARR,
          aircraftType
        });
      }
      const flightTime = flight.FLTTIME ?? flight['FLT TIME'] ?? '—';
      route.flightTimes.set(flightTime, (route.flightTimes.get(flightTime) || 0) + 1);
      route.distances.set(flight.DIST, (route.distances.get(flight.DIST) || 0) + 1);
    };

    for (let i = 0; i < schedule.length; i++) {
      const flight = schedule[i];
      const origin = flight.FROM.toUpperCase();
      const destination = flight.TO.toUpperCase();
      const aircraftType = flight.EQP.toUpperCase();
      const carrier = flight.AIRLINE ? String(flight.AIRLINE).toUpperCase() : 'ALL';

      addFlightToRoute(origin, destination, aircraftType, carrier, flight, false);
      if (!scheduledPairs.has(`${destination}|${origin}`)) {
        addFlightToRoute(destination, origin, aircraftType, carrier, flight, true);
      }
    }

    const routes = Array.from(routesByKey.values(), (route) => {
      const { distances, flightTimes, ...routeData } = route;
      return {
        ...routeData,
        aircraftTypes: Array.from(route.aircraftTypes).sort(),
        flightTime: Array.from(flightTimes.entries())
          .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0],
        distance: Array.from(distances.entries())
          .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0]
      };
    });

    const airports = Array.from(airportSet)
      .filter((code) => dictionary.coordinates[code])
      .sort();

    const families = dictionary.families.map(([family]) => family);
    if (routes.some((route) => route.family === 'Undefined') && !families.includes('Undefined')) {
      families.push('Undefined');
    }

    const carriers = Array.from(new Set(
      routes.map((route) => route.carrier).filter((code) => code && code !== 'ALL')
    )).sort();

    return { families, carriers, airports, routes, coordinates: dictionary.coordinates };
  }

  let DATA = buildData(initialSchedule);
  let activeAirline = 'DL';
  let activeDeltaFile = airlines.DL.file;
  let activeStarAllianceFile = airlines.SA.file;
  let tableRowLimit = TABLE_ROW_STEP;

  const familySelect = document.getElementById('familySelect');
  const airportInput = document.getElementById('airportInput');
  const airportDatalist = document.getElementById('airportDatalist');
  const clearBtn = document.getElementById('clearBtn');
  const mapStage = document.getElementById('mapStage');
  const mapBase = document.getElementById('mapBase');
  const arcsLayer = document.getElementById('mapArcsLayer');
  const nodesLayer = document.getElementById('mapNodesLayer');
  const tooltip = document.getElementById('mapTooltip');
  const routeListTitle = document.getElementById('routeListTitle');
  const routeListMeta = document.getElementById('routeListMeta');
  const routeTableBody = document.getElementById('routeTableBody');
  const brandTitle = document.getElementById('brandTitle');
  const mapPanelTitle = document.getElementById('mapPanelTitle');
  const footerMeta = document.getElementById('footerMeta');
  const airlineButtons = Array.from(document.querySelectorAll('.airline-toggle button'));

  const state = {
    family: 'ALL',
    origin: '',
    memberAirline: 'ALL',
    openflightsAirlines: '',
    openflightsAircraft: ''
  };

  function debounce(fn, wait = 140) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  function parseCsvCodes(value) {
    return String(value || '')
      .split(',')
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
  }

  function getActiveSeasonLabel() {
    if (activeAirline === 'DL') {
      return DELTA_SCHEDULES[activeDeltaFile] || airlines.DL.season;
    }
    if (activeAirline === 'SA') {
      return STAR_ALLIANCE_SCHEDULES[activeStarAllianceFile] || airlines.SA.season;
    }
    return airlines[activeAirline].season;
  }

  function getCoords(code) {
    if (coordCache.has(code)) return coordCache.get(code);
    const coordinates = DATA.coordinates[code];
    const point = coordinates ? project(coordinates[0], coordinates[1]) : null;
    coordCache.set(code, point);
    return point;
  }

  function buildArcPath(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(42, dist * 0.18);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2 - lift;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  function formatScheduleTime(value) {
    const time = String(value ?? '');
    const match = time.match(/^(\d{1,4})(.*)$/);
    if (!match) return time || '—';
    const digits = match[1].padStart(4, '0');
    return `${digits.slice(0, 2)}:${digits.slice(2)}${match[2]}`;
  }

  function populateControls() {
    const isDelta = activeAirline === 'DL';
    const isStarAlliance = activeAirline === 'SA';
    const isOpenflights = activeAirline === 'OF';

    familyGroup.hidden = isOpenflights;
    openflightsAirlineGroup.hidden = !isOpenflights;
    openflightsAircraftGroup.hidden = !isOpenflights;

    familySelect.innerHTML = '';
    const allOpt = document.createElement('option');
    allOpt.value = 'ALL';
    allOpt.textContent = 'All Aircraft Families';
    familySelect.appendChild(allOpt);

    DATA.families.forEach((fam) => {
      const opt = document.createElement('option');
      opt.value = fam;
      opt.textContent = fam;
      familySelect.appendChild(opt);
    });
    familySelect.value = state.family;

    deltaScheduleGroup.hidden = !isDelta;
    deltaScheduleSelect.innerHTML = '';
    if (isDelta) {
      Object.entries(DELTA_SCHEDULES).forEach(([file, label]) => {
        const opt = document.createElement('option');
        opt.value = file;
        opt.textContent = label;
        deltaScheduleSelect.appendChild(opt);
      });
      deltaScheduleSelect.value = activeDeltaFile;
    }

    memberAirlineGroup.hidden = !isStarAlliance;
    memberAirlineSelect.innerHTML = '';
    starAllianceScheduleGroup.hidden = !isStarAlliance;
    starAllianceScheduleSelect.innerHTML = '';

    const allCarriersOpt = document.createElement('option');
    allCarriersOpt.value = 'ALL';
    allCarriersOpt.textContent = 'All Airlines';
    memberAirlineSelect.appendChild(allCarriersOpt);

    if (isStarAlliance) {
      Object.entries(STAR_ALLIANCE_SCHEDULES).forEach(([file, label]) => {
        const opt = document.createElement('option');
        opt.value = file;
        opt.textContent = label;
        starAllianceScheduleSelect.appendChild(opt);
      });
      starAllianceScheduleSelect.value = activeStarAllianceFile;

      const codes = Array.from(new Set([
        ...Object.keys(STAR_ALLIANCE_AIRLINES),
        ...(DATA.carriers || [])
      ])).sort((a, b) =>
        (STAR_ALLIANCE_AIRLINES[a] || a).localeCompare(STAR_ALLIANCE_AIRLINES[b] || b)
      );

      codes.forEach((code) => {
        const opt = document.createElement('option');
        opt.value = code;
        opt.textContent = STAR_ALLIANCE_AIRLINES[code]
          ? `${STAR_ALLIANCE_AIRLINES[code]} (${code})`
          : code;
        memberAirlineSelect.appendChild(opt);
      });
    }
    memberAirlineSelect.value = state.memberAirline;

    openflightsAirlineInput.value = state.openflightsAirlines;
    openflightsAircraftInput.value = state.openflightsAircraft;

    airportDatalist.innerHTML = '';
    DATA.airports.forEach((code) => {
      const opt = document.createElement('option');
      opt.value = code;
      airportDatalist.appendChild(opt);
    });

    const airline = airlines[activeAirline];
    const seasonLabel = getActiveSeasonLabel();
    document.documentElement.dataset.airline = activeAirline;
    document.documentElement.dataset.mapLayout = 'default';
    headerMeta.textContent = `${DATA.routes.length.toLocaleString()} route/family entries \u2022 ${DATA.airports.length} airports`;
    brandTitle.textContent = `${airline.name.replace(' Airlines', '')} Route Map & Explorer`;
    mapPanelTitle.textContent = `${airline.name} Route Map`;
    footerMeta.textContent = `${airline.name} Route Explorer \u2022 ${seasonLabel} Schedule`;
    document.title = `${airline.name} — Route Map & Explorer`;
    document.getElementById('routeMapSvg').setAttribute('aria-label', `Interactive ${airline.name} route network map`);

    if (mapBase) {
      mapBase.setAttribute(
        'href',
        activeAirline === 'NW' ? './source/map-land-northwest.svg' : './source/map-land.svg'
      );
    }

    airlineButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.airline === activeAirline));
    });
  }

  function getFilteredRoutes() {
    if (activeAirline === 'OF') {
      const airlineFilters = parseCsvCodes(state.openflightsAirlines);
      const aircraftFilters = parseCsvCodes(state.openflightsAircraft);
      if (!airlineFilters.length && !aircraftFilters.length) return DATA.routes;

      const airlineSet = airlineFilters.length ? new Set(airlineFilters) : null;
      const aircraftSet = aircraftFilters.length ? new Set(aircraftFilters) : null;
      return DATA.routes.filter((route) => {
        const matchesCarrier = !airlineSet || airlineSet.has(route.carrier);
        const matchesAircraft =
          !aircraftSet || route.aircraftTypes.some((type) => aircraftSet.has(type));
        return matchesCarrier && matchesAircraft;
      });
    }

    return DATA.routes.filter((route) => {
      const matchesFamily = state.family === 'ALL' || route.family === state.family;
      const matchesCarrier =
        activeAirline !== 'SA' ||
        state.memberAirline === 'ALL' ||
        route.carrier === state.memberAirline;
      return matchesFamily && matchesCarrier;
    });
  }

  function showTooltip(evt, html) {
    const rect = mapStage.getBoundingClientRect();
    const x = evt.clientX - rect.left + mapStage.scrollLeft + 12;
    const y = evt.clientY - rect.top - 28;
    tooltip.innerHTML = html;
    tooltip.style.left = `${Math.max(8, Math.min(rect.width - 180, x))}px`;
    tooltip.style.top = `${Math.max(8, y)}px`;
    tooltip.style.opacity = '1';
  }

  function hideTooltip() {
    tooltip.style.opacity = '0';
  }

  function render() {
    const filtered = getFilteredRoutes();
    const origin = (state.origin || '').trim().toUpperCase();

    const originCounts = new Map();
    const outbound = [];
    let totalFlights = 0;

    for (let i = 0; i < filtered.length; i++) {
      const route = filtered[i];
      originCounts.set(route.origin, (originCounts.get(route.origin) || 0) + 1);
      if (!origin || route.origin === origin) {
        outbound.push(route);
        totalFlights += route.flights;
      }
    }

    outbound.sort((a, b) => a.destination.localeCompare(b.destination) || a.family.localeCompare(b.family));

    const destSet = new Set();
    const activeCodes = new Set();
    for (let i = 0; i < outbound.length; i++) {
      const route = outbound[i];
      destSet.add(route.destination);
      activeCodes.add(route.origin);
      activeCodes.add(route.destination);
    }

    const activeRoutes = origin ? outbound : filtered;
    if (!origin) {
      for (let i = 0; i < filtered.length; i++) {
        const route = filtered[i];
        activeCodes.add(route.origin);
        activeCodes.add(route.destination);
      }
    }

    // Render arcs
    const arcsFrag = document.createDocumentFragment();
    const mapRoutesMap = new Map();
    for (let i = 0; i < activeRoutes.length; i++) {
      const route = activeRoutes[i];
      const pairKey = `${route.origin}|${route.destination}`;
      if (!mapRoutesMap.has(pairKey)) mapRoutesMap.set(pairKey, route);
    }
    const mapRoutes = Array.from(mapRoutesMap.values());
    const sampleArcs = origin
      ? mapRoutes
      : mapRoutes.filter((_, idx) => idx % 4 === 0);

    for (let i = 0; i < sampleArcs.length; i++) {
      const route = sampleArcs[i];
      const start = getCoords(route.origin);
      const end = getCoords(route.destination);
      if (!start || !end) continue;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const sameRegion = start.region === end.region;
      path.setAttribute(
        'd',
        sameRegion
          ? buildArcPath(start.x, start.y, end.x, end.y)
          : `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`
      );
      path.setAttribute(
        'class',
        sameRegion
          ? `route-arc${origin ? ' active' : ''}`
          : 'route-arc inter-region'
      );
      if (sameRegion) path.setAttribute('clip-path', `url(#clip-${start.region})`);
      arcsFrag.appendChild(path);
    }
    arcsLayer.innerHTML = '';
    arcsLayer.appendChild(arcsFrag);

    // Render nodes
    const nodesFrag = document.createDocumentFragment();
    activeCodes.forEach((code) => {
      const point = getCoords(code);
      if (!point) return;
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', point.x.toFixed(1));
      circle.setAttribute('cy', point.y.toFixed(1));
      let cls = 'airport-node';
      let radius = 3.2;
      if (code === origin) {
        cls = 'airport-node origin';
        radius = 6.2;
      } else if (destSet.has(code)) {
        cls = 'airport-node dest';
        radius = 4.4;
      }
      circle.setAttribute('r', radius);
      circle.setAttribute('class', cls);
      circle.addEventListener('mouseenter', (e) => {
        const count = originCounts.get(code) || 0;
        showTooltip(e, `${code} &bull; ${count} route entries`);
      });
      circle.addEventListener('mouseleave', hideTooltip);
      nodesFrag.appendChild(circle);
      if (code === origin) {
        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', (point.x + 7).toFixed(1));
        label.setAttribute('y', (point.y - 6).toFixed(1));
        label.setAttribute('class', 'map-airport-label');
        label.textContent = code;
        nodesFrag.appendChild(label);
      }
    });
    nodesLayer.innerHTML = '';
    nodesLayer.appendChild(nodesFrag);

    // Render alphabetical table (capped for responsiveness)
    const filterLabel = activeAirline === 'OF'
      ? [
          parseCsvCodes(state.openflightsAirlines).join(', ') || 'All Airlines',
          parseCsvCodes(state.openflightsAircraft).join(', ') || 'All Aircraft'
        ].join(' / ')
      : (state.family === 'ALL' ? 'All Aircraft Families' : state.family);

    routeListTitle.textContent = origin
      ? `Routes to ${origin} (${filterLabel})`
      : `All Routes (${filterLabel})`;
    routeListMeta.textContent = `${outbound.length.toLocaleString()} entries \u2022 ${totalFlights.toLocaleString()} flights \u2022 Select a route to view flights`;

    routeTableBody.innerHTML = '';
    if (!outbound.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'empty-row';
      td.textContent = `No routes found for ${origin || 'selection'} under ${filterLabel}.`;
      tr.appendChild(td);
      routeTableBody.appendChild(tr);
      return;
    }

    const visibleRoutes = outbound.slice(0, tableRowLimit);
    const rowsFrag = document.createDocumentFragment();

    visibleRoutes.forEach((route, index) => {
      const tr = document.createElement('tr');
      tr.className = `route-entry-row${index % 2 ? ' route-row-alt' : ''}`;
      tr.tabIndex = 0;
      tr.setAttribute('aria-expanded', 'false');
      tr.setAttribute('aria-controls', `flight-details-${index}`);
      tr.setAttribute(
        'aria-label',
        `${route.origin} to ${route.destination}, ${route.family}, ${route.flights} flights`
      );

      const tdDest = document.createElement('td');
      tdDest.className = 'dest-code';
      tdDest.textContent = `${route.origin} \u2192 ${route.destination}`;

      const tdFam = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'family-badge';
      badge.textContent = route.family;
      tdFam.appendChild(badge);

      const tdTypes = document.createElement('td');
      tdTypes.textContent = route.aircraftTypes.join(', ');

      const tdFlightTime = document.createElement('td');
      tdFlightTime.className = 'num';
      tdFlightTime.textContent = route.flightTime;

      const tdDistance = document.createElement('td');
      tdDistance.className = 'num';
      tdDistance.textContent = route.distance;

      const tdFlights = document.createElement('td');
      tdFlights.className = 'num';
      tdFlights.textContent = route.flights.toLocaleString();

      tr.append(tdDest, tdFam, tdTypes, tdFlightTime, tdDistance, tdFlights);
      const detailsRow = document.createElement('tr');
      detailsRow.className = 'flight-details-row';
      detailsRow.hidden = true;
      detailsRow.id = `flight-details-${index}`;
      const detailsCell = document.createElement('td');
      detailsCell.colSpan = 6;

      detailsRow.appendChild(detailsCell);
      const populateDetails = () => {
        if (detailsCell.firstChild) return;
        if (!route.flightDetails.length) {
          const note = document.createElement('p');
          note.className = 'inferred-route-note';
          note.textContent = 'This reciprocal route is inferred; no individual flights are scheduled in this direction.';
          detailsCell.appendChild(note);
          return;
        }

        const detailTable = document.createElement('table');
        detailTable.className = 'flight-details-table';
        detailTable.setAttribute('aria-label', `Scheduled flights from ${route.origin} to ${route.destination}`);
        const detailHead = document.createElement('thead');
        const detailHeadRow = document.createElement('tr');
        ['Flight Number', 'Departure', 'Arrival', 'Aircraft Type'].forEach((label) => {
          const th = document.createElement('th');
          th.textContent = label;
          detailHeadRow.appendChild(th);
        });
        detailHead.appendChild(detailHeadRow);
        detailTable.appendChild(detailHead);

        const detailBody = document.createElement('tbody');
        route.flightDetails.forEach((flight) => {
          const flightRow = document.createElement('tr');
          [flight.flightNumber, formatScheduleTime(flight.departure), formatScheduleTime(flight.arrival), flight.aircraftType]
            .forEach((value) => {
              const cell = document.createElement('td');
              cell.textContent = value || '—';
              flightRow.appendChild(cell);
            });
          detailBody.appendChild(flightRow);
        });
        detailTable.appendChild(detailBody);
        detailsCell.appendChild(detailTable);
      };
      const toggleDetails = () => {
        const expanded = tr.getAttribute('aria-expanded') === 'true';
        if (!expanded) populateDetails();
        tr.setAttribute('aria-expanded', String(!expanded));
        detailsRow.hidden = expanded;
      };
      tr.addEventListener('click', toggleDetails);
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleDetails();
        }
      });
      rowsFrag.appendChild(tr);
      rowsFrag.appendChild(detailsRow);
    });

    if (outbound.length > visibleRoutes.length) {
      const remaining = outbound.length - visibleRoutes.length;
      const moreRow = document.createElement('tr');
      moreRow.className = 'load-more-row';
      const moreCell = document.createElement('td');
      moreCell.colSpan = 6;
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'load-more-btn';
      moreBtn.textContent = `Show ${Math.min(TABLE_ROW_STEP, remaining)} more (${remaining.toLocaleString()} remaining)`;
      moreBtn.addEventListener('click', () => {
        tableRowLimit += TABLE_ROW_STEP;
        render();
      });
      moreCell.appendChild(moreBtn);
      moreRow.appendChild(moreCell);
      rowsFrag.appendChild(moreRow);
    }

    routeTableBody.appendChild(rowsFrag);
  }

  const debouncedRender = debounce(render, 140);

  deltaScheduleSelect.addEventListener('change', async (e) => {
    const nextFile = e.target.value;
    if (!nextFile || nextFile === activeDeltaFile) return;

    const prevFile = activeDeltaFile;
    deltaScheduleSelect.disabled = true;
    airlineButtons.forEach((toggle) => { toggle.disabled = true; });
    headerMeta.textContent = `Loading Delta Air Lines (${DELTA_SCHEDULES[nextFile] || nextFile}) schedule...`;

    try {
      const response = await fetch(`./source/${nextFile}`);
      if (!response.ok) {
        throw new Error(`Failed to load ${nextFile}: ${response.status}`);
      }
      const schedule = await response.json();
      DATA = buildData(schedule);
      activeDeltaFile = nextFile;
      tableRowLimit = TABLE_ROW_STEP;
      state.family = 'ALL';
      if (!DATA.routes.some((route) => route.origin === state.origin)) {
        state.origin = '';
        airportInput.value = '';
      }
      populateControls();
      render();
    } catch (error) {
      console.error(`Unable to load Delta schedule ${nextFile}:`, error);
      deltaScheduleSelect.value = prevFile;
      headerMeta.textContent = `Unable to load Delta Air Lines schedule.`;
    } finally {
      deltaScheduleSelect.disabled = false;
      airlineButtons.forEach((toggle) => { toggle.disabled = false; });
    }
  });

  starAllianceScheduleSelect.addEventListener('change', async (e) => {
    const nextFile = e.target.value;
    if (!nextFile || nextFile === activeStarAllianceFile) return;

    const prevFile = activeStarAllianceFile;
    starAllianceScheduleSelect.disabled = true;
    airlineButtons.forEach((toggle) => { toggle.disabled = true; });
    headerMeta.textContent = `Loading Star Alliance (${STAR_ALLIANCE_SCHEDULES[nextFile] || nextFile}) schedule...`;

    try {
      const response = await fetch(`./source/${nextFile}`);
      if (!response.ok) {
        throw new Error(`Failed to load ${nextFile}: ${response.status}`);
      }
      const schedule = await response.json();
      DATA = buildData(schedule);
      activeStarAllianceFile = nextFile;
      tableRowLimit = TABLE_ROW_STEP;
      state.family = 'ALL';
      if (!DATA.routes.some((route) => route.origin === state.origin)) {
        state.origin = '';
        airportInput.value = '';
      }
      populateControls();
      render();
    } catch (error) {
      console.error(`Unable to load Star Alliance schedule ${nextFile}:`, error);
      starAllianceScheduleSelect.value = prevFile;
      headerMeta.textContent = `Unable to load Star Alliance schedule.`;
    } finally {
      starAllianceScheduleSelect.disabled = false;
      airlineButtons.forEach((toggle) => { toggle.disabled = false; });
    }
  });

  memberAirlineSelect.addEventListener('change', (e) => {
    state.memberAirline = e.target.value;
    tableRowLimit = TABLE_ROW_STEP;
    render();
  });

  openflightsAirlineInput.addEventListener('input', (e) => {
    state.openflightsAirlines = e.target.value;
    tableRowLimit = TABLE_ROW_STEP;
    debouncedRender();
  });

  openflightsAircraftInput.addEventListener('input', (e) => {
    state.openflightsAircraft = e.target.value;
    tableRowLimit = TABLE_ROW_STEP;
    debouncedRender();
  });

  familySelect.addEventListener('change', (e) => {
    state.family = e.target.value;
    tableRowLimit = TABLE_ROW_STEP;
    render();
  });

  airportInput.addEventListener('input', (e) => {
    state.origin = e.target.value.trim().toUpperCase();
    tableRowLimit = TABLE_ROW_STEP;
    debouncedRender();
  });

  clearBtn.addEventListener('click', () => {
    state.origin = '';
    state.family = 'ALL';
    state.memberAirline = 'ALL';
    state.openflightsAirlines = '';
    state.openflightsAircraft = '';
    tableRowLimit = TABLE_ROW_STEP;
    airportInput.value = '';
    familySelect.value = 'ALL';
    memberAirlineSelect.value = 'ALL';
    openflightsAirlineInput.value = '';
    openflightsAircraftInput.value = '';
    render();
  });

  airlineButtons.forEach((button) => {
    button.addEventListener('click', async () => {
      const nextAirline = button.dataset.airline;
      const targetFile =
        nextAirline === 'DL' ? activeDeltaFile :
        nextAirline === 'SA' ? activeStarAllianceFile :
        airlines[nextAirline].file;
      if (nextAirline === activeAirline && DATA.routes.length) return;

      airlineButtons.forEach((toggle) => { toggle.disabled = true; });
      deltaScheduleSelect.disabled = true;
      starAllianceScheduleSelect.disabled = true;
      headerMeta.textContent = `Loading ${airlines[nextAirline].name} schedule...`;
      try {
        const response = await fetch(`./source/${targetFile}`);
        if (!response.ok) {
          throw new Error(`Failed to load ${targetFile}: ${response.status}`);
        }
        const schedule = await response.json();
        DATA = buildData(schedule);
        activeAirline = nextAirline;
        tableRowLimit = TABLE_ROW_STEP;
        state.memberAirline = 'ALL';
        state.family = 'ALL';
        state.openflightsAirlines = '';
        state.openflightsAircraft = '';
        if (!DATA.routes.some((route) => route.origin === state.origin)) {
          state.origin = '';
          airportInput.value = '';
        }
        populateControls();
        render();
      } catch (error) {
        console.error(`Unable to load ${airlines[nextAirline].name} schedule:`, error);
        headerMeta.textContent = `Unable to load ${airlines[nextAirline].name} schedule.`;
      } finally {
        airlineButtons.forEach((toggle) => { toggle.disabled = false; });
        deltaScheduleSelect.disabled = false;
        starAllianceScheduleSelect.disabled = false;
      }
    });
  });

  populateControls();
  airportInput.value = state.origin;
  render();
})().catch((error) => {
  console.error('Unable to load route explorer data:', error);
  headerMeta.textContent = 'Unable to load schedule data. Check the browser console.';
});
