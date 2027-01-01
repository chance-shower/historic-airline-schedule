const headerMeta = document.getElementById('headerMeta');

(async function () {
  const airlines = {
    DL: { name: 'Delta Air Lines', file: 'DL-Winter-11.json', season: 'Winter 2011/12', center: [33.6, -84.4], zoom: 4 },
    NW: { name: 'Northwest Airlines', file: 'NW-Winter-08.json', season: 'Winter 2008/09', center: [44.9, -93.2], zoom: 4 },
    AA: { name: 'American Airlines', file: 'AA-Winter-07.json', season: 'Winter 2006/07', center: [32.9, -97.0], zoom: 4 },
    SA: { name: 'Star Alliance', file: 'STARALLIANCE-08.json', season: 'Summer 2008', center: [38.0, 5.0], zoom: 2 },
    OF: { name: 'Openflights', file: 'openflights-12.json', season: 'Summer 2012', center: [25.0, 10.0], zoom: 2 }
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

  const scheduleCache = new Map();
  let loadSeq = 0;

  async function loadSchedule(file) {
    if (scheduleCache.has(file)) return scheduleCache.get(file);
    const response = await fetch(`./source/${file}`);
    if (!response.ok) {
      throw new Error(`Failed to load ${file}: ${response.status}`);
    }
    const json = await response.json();
    scheduleCache.set(file, json);
    return json;
  }

  const [dictionaryResponse, initialSchedule] = await Promise.all([
    fetch('./source/dictionary.json'),
    loadSchedule(airlines.DL.file)
  ]);
  if (!dictionaryResponse.ok) {
    throw new Error(`Failed to load dictionary.json: ${dictionaryResponse.status}`);
  }
  const dictionary = await dictionaryResponse.json();

  const familyByAircraft = new Map();
  dictionary.families.forEach(([family, ...aircraftTypes]) => {
    aircraftTypes.forEach((type) => familyByAircraft.set(type, family));
  });

  function buildData(schedule) {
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

  const map = L.map('routeMap', {
    preferCanvas: true,
    worldCopyJump: true,
    minZoom: 2,
    maxZoom: 10,
    dragging: !L.Browser.touch
  }).setView(airlines.DL.center, airlines.DL.zoom);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19
  }).addTo(map);

  const canvasRenderer = L.canvas({ padding: 0.5 });
  const arcsLayer = L.layerGroup().addTo(map);
  const nodesLayer = L.layerGroup().addTo(map);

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

  function getLatLon(code) {
    const coords = DATA.coordinates[code];
    return coords ? [coords[0], coords[1]] : null;
  }

  function buildCurvePoints(start, end, segments = 16) {
    const [lat1, lon1] = start;
    let [lat2, lon2] = end;
    if (lon2 - lon1 > 180) lon2 -= 360;
    if (lon2 - lon1 < -180) lon2 += 360;

    const midLat = (lat1 + lat2) / 2;
    const midLon = (lon1 + lon2) / 2;
    const dLat = lat2 - lat1;
    const dLon = lon2 - lon1;
    const dist = Math.hypot(dLat, dLon);
    const curveFactor = Math.min(0.18, 8 / Math.max(dist, 1));
    const ctrlLat = midLat + Math.abs(dLon) * curveFactor;
    const ctrlLon = midLon - dLat * curveFactor * 0.1;

    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const inv = 1 - t;
      pts.push([
        inv * inv * lat1 + 2 * inv * t * ctrlLat + t * t * lat2,
        inv * inv * lon1 + 2 * inv * t * ctrlLon + t * t * lon2
      ]);
    }
    return pts;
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

    const routeMapEl = document.getElementById('routeMap');
    if (routeMapEl) {
      routeMapEl.setAttribute('aria-label', `Interactive ${airline.name} route network map`);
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

    // Render Leaflet canvas arcs and markers
    const styles = getComputedStyle(document.documentElement);
    const routeColor = styles.getPropertyValue('--map-route').trim() || '#1D5686';
    const activeColor = styles.getPropertyValue('--delta-red').trim() || '#C01933';
    const darkBlue = styles.getPropertyValue('--delta-dark-blue').trim() || '#00264D';
    const destFill = styles.getPropertyValue('--delta-yellow').trim() || '#D7C700';

    arcsLayer.clearLayers();
    nodesLayer.clearLayers();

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
      const start = getLatLon(route.origin);
      const end = getLatLon(route.destination);
      if (!start || !end) continue;

      L.polyline(buildCurvePoints(start, end), {
        renderer: canvasRenderer,
        color: origin ? activeColor : routeColor,
        weight: origin ? 1.8 : 1.1,
        opacity: origin ? 0.78 : 0.45,
        interactive: false
      }).addTo(arcsLayer);
    }

    activeCodes.forEach((code) => {
      const latlon = getLatLon(code);
      if (!latlon) return;

      const isOrigin = code === origin;
      const isDest = destSet.has(code);
      const marker = L.circleMarker(latlon, {
        renderer: canvasRenderer,
        radius: isOrigin ? 6.5 : isDest ? 4 : 3,
        color: isOrigin ? '#FFFFFF' : darkBlue,
        weight: isOrigin ? 2 : 1,
        fillColor: isOrigin ? activeColor : isDest ? destFill : '#FFFFFF',
        fillOpacity: 1
      });

      const count = originCounts.get(code) || 0;
      marker.bindTooltip(`${code} &bull; ${count} route entries`.replace('&bull;', '•'), {
        className: 'airport-tooltip',
        direction: 'top',
        offset: [0, -6]
      });

      marker.on('click', () => {
        state.origin = code;
        airportInput.value = code;
        tableRowLimit = TABLE_ROW_STEP;
        render();
      });

      marker.addTo(nodesLayer);
    });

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
    const seq = ++loadSeq;
    deltaScheduleSelect.disabled = true;
    airlineButtons.forEach((toggle) => { toggle.disabled = true; });
    headerMeta.textContent = `Loading Delta Air Lines (${DELTA_SCHEDULES[nextFile] || nextFile}) schedule...`;

    try {
      const schedule = await loadSchedule(nextFile);
      if (seq !== loadSeq) return;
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
      if (seq !== loadSeq) return;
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
    const seq = ++loadSeq;
    starAllianceScheduleSelect.disabled = true;
    airlineButtons.forEach((toggle) => { toggle.disabled = true; });
    headerMeta.textContent = `Loading Star Alliance (${STAR_ALLIANCE_SCHEDULES[nextFile] || nextFile}) schedule...`;

    try {
      const schedule = await loadSchedule(nextFile);
      if (seq !== loadSeq) return;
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
      if (seq !== loadSeq) return;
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

      const seq = ++loadSeq;
      airlineButtons.forEach((toggle) => { toggle.disabled = true; });
      deltaScheduleSelect.disabled = true;
      starAllianceScheduleSelect.disabled = true;
      headerMeta.textContent = `Loading ${airlines[nextAirline].name} schedule...`;
      try {
        const schedule = await loadSchedule(targetFile);
        if (seq !== loadSeq) return;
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
        const nextView = airlines[nextAirline];
        map.setView(nextView.center, nextView.zoom, { animate: true });
      } catch (error) {
        if (seq !== loadSeq) return;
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
