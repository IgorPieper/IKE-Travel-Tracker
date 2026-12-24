"use strict";

const byId = (id) => document.getElementById(id);
const canvas = byId("atlas");
const ctx = canvas.getContext("2d");
const tooltip = byId("tooltip");
const search = byId("search");
const results = byId("results");
const status = byId("status");
const tabs = [...document.querySelectorAll("[data-preset]")];
const defaultPresets = {
  continents: { label: "Kontynenty", english: "Continents", category: "kontynent", min: 0, zoom: 0, max: 4 },
  countries: { label: "Państwa", english: "Countries", category: "panstwo", min: 0, zoom: 0, max: 4 },
  regions: { label: "Rejony", english: "Regions", category: "miasto", min: 1, zoom: 4, max: 12 },
  subregions: { label: "Podregiony", english: "Subregions", category: "rejon", min: 0, zoom: 7, max: 19 },
  "capital-cities": { label: "Stolice", english: "Capitals", category: "miasto", min: 0, zoom: 7, max: 16 },
  cities: { label: "Miasta", english: "Cities", category: "miasto", min: 6, zoom: 10.75, max: 15 },
  settlements: { label: "Wsie", english: "Villages", category: "miasto", min: 9, zoom: 11.25, max: 16 },
  visited: { label: "Zaznaczone", english: "Marked", category: "miasto", min: 0, zoom: 0, max: 16 },
  "visited-only": { label: "Odwiedzone", english: "Visited", category: "miasto", min: 0, zoom: 0, max: 16, savedStatus: "visited" },
  "planned-only": { label: "Zaplanowane", english: "Planned", category: "miasto", min: 0, zoom: 0, max: 16, savedStatus: "planned" },
};
const layerLabels = { forests: ["Lasy", "Forests"], lakes: ["Jeziora", "Lakes"], rivers: ["Rzeki", "Rivers"],
  seas: ["Morza i oceany", "Seas and oceans"],
  capitals: ["Obrysy stolic", "Capital boundaries"], warnings: ["Ostrzeżenia dla państw", "Travel advisories"] };
// Compact states are represented by their country boundary rather than local districts.
const compactCountries = new Set("VA MC SM LI AD MT SG BH MV NR TV MH PW KN GD VC BB AG DM SC ST FM LC".split(" "));
const presetLabel = (preset) => tr(preset.label, preset.english);
const visibilityKeys = [...Object.keys(defaultPresets), ...Object.keys(layerLabels)];
let visibility = Object.fromEntries(visibilityKeys.map((key) => [key, true]));
visibility.subregions = false;
visibility.settlements = false;
visibility.regions = false;
visibility.cities = false;
visibility.seas = false;
visibility["visited-only"] = false;
visibility["planned-only"] = false;
const isSavedPreset = (id = activePreset) => id === "visited" || Boolean(defaultPresets[id]?.savedStatus);
function rowInSavedPreset(row, id = activePreset) {
  if (row.kategoria === "kontynent") return false;
  const status = defaultPresets[id]?.savedStatus;
  return !status || (row.tryb === "plan") === (status === "planned");
}
// U.S. Department of State, whole-country Level 4 advisories.
const warningSnapshotDate = "2026-11-18";
const warningCountries = new Set("AF BF BY CD CF HT IR IQ KP LB LY ML MM NE RU SD SO SS SY TD UA UG YE".split(" "));
const maxZoomLevel = 19;
const mapZoomRange = { min: 0, max: maxZoomLevel };
const presets = Object.fromEntries(Object.entries(defaultPresets).map(([id, preset]) => [id, { ...preset }]));
const clampZoom = (zoom, preset) => Math.min(preset.max, Math.max(preset.min, zoom));
const presetZoom = (preset) => clampZoom(preset.zoom, preset);
const regions = new Intl.DisplayNames(["pl"], { type: "region", fallback: "none" });
const englishRegions = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
let optionalTerritoryMetadata=[];
const englishRegion = (code) => optionalTerritoryMetadata.find(p=>p.code===code)?.english || (/^[A-Z]{2}$/.test(code) ? (code === "RU" ? "russia" : englishRegions.of(code)) : undefined);
const localRegionName = code => optionalTerritoryMetadata.find(p=>p.code===code)?.name || regions.of(code);
const normalize = (s) => s.toLocaleLowerCase("pl").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l");
const key = (place) => place.category + ":" + place.id;
const basePlaceName = (place) => place.id==='region:ES:529d0ae5ff6f' ? tr('Wyspy Kanaryskie','Canary Island') : place.category === "panstwo" && place.code === "RU" ? tr("rosja", "russia") : tr(place.name,
  (place.category === "panstwo" ? englishRegion(place.code) : place.original) || place.name);
const displayPlaceName = (place) => {
  const name = basePlaceName(place);
  const reading = areaFocusActive() ? placeReading(place) : "";
  return reading ? `${name} (${reading})` : name;
};
let placeReadings = { byCountry: {}, byName: {} };
function placeReading(place) {
  const name = (place.name !== undefined ? basePlaceName(place) : place.nazwa)?.trim();
  if (!name || !/(?!\p{Script=Latin})\p{L}/u.test(name)) return "";
  const saved = place.id && savedPlaces.get("miasto:" + place.id);
  const country = place.country || place.code || places.panstwo.find((item) => item.id === (place.panstwo_id || saved?.panstwo_id))?.code || "";
  const known = placeReadings.byCountry[country]?.[name] || placeReadings.byName[name];
  if (known) return known;
  if (place.original && !/(?!\p{Script=Latin})\p{L}/u.test(place.original)) return place.original;
  return (place.category || place.kategoria) === "panstwo" ? englishRegion(country) || "" : "";
}
function appendPlaceReading(parent, place) {
  if (areaFocusActive()) return;
  const reading = placeReading(place);
  if (!reading) return;
  const line = document.createElement("small");
  line.className = "place-reading";
  line.textContent = reading;
  line.lang = "und-Latn";
  parent.append(line);
}
function displayRegionName(place) {
  if (place.country === "PL" && place.region?.includes(" · ")) {
    return tr(place.region, place.region.replace(/^wieś · /, "Village · ").replace(" · powiat ", " · County of "));
  }
  return tr(place.region, englishRegion(place.country) || place.region);
}
const view = { x: 500, y: 252, zoom: 2 ** presetZoom(presets.countries) };
const pointers = new Map();
let mapTouchSequence = 0;
let places = { kontynent: [], panstwo: [], miasto: [] };
const continentsById = new Map();
let marked = new Set();
let planned = new Set();
let markingsHidden = false;
let pendingMapClick;
let lastRightMapClick;
const defaultVisitColours = {visited_color: "#b695e5", planned_color: "#f5c689"};
let visitColor = defaultVisitColours.visited_color;
let planColor = defaultVisitColours.planned_color;
let category = "panstwo";
let activePreset = "countries";
let cityMap;
let cityProblem = false;
let savedRows = [];
let savedPlaces = new Map();
let editedPlace;
let editorRequest = 0;
let editorSidebarScroll = 0;
const placeForm = byId("place-form");
const placePlanned = byId("place-planned");
const placeDate = byId("place-date");
const placeDeparture = byId("place-departure");
const placeDepartureUncertain = byId("place-departure-uncertain");
const placeVisitDates = byId("place-visit-dates");
const addPlaceVisit = byId("add-place-visit");
const placeRating = byId("place-rating");
const placeNote = byId("place-note");
const placeSave = byId("save-place");
const placeRemove = byId("remove-place");
const pinLayerElement = byId("map-pins");
const addPinButton = byId("add-pin");
const pinName = byId("pin-name");
const pinDate = byId("pin-date");
const pinDeparture = byId("pin-departure");
const pinDepartureUncertain = byId("pin-departure-uncertain");
const placeDateUncertain = byId("place-date-uncertain");
const pinDateUncertain = byId("pin-date-uncertain");
const pinVisitDates = byId("pin-visit-dates");
const addPinVisit = byId("add-pin-visit");
const pinLong = byId("pin-long");
const pinColor = byId("pin-color");
const pinDraft = byId("pin-draft");
const pinRemove = byId("remove-pin");
const pinSave = byId("save-pin");
let pinPlacement = false;
let editedPin;
let pinMarkers = [];
let cityPlaces = new Map();
const cityContainer = byId("city-map");
const cityLayer = "city-fill";
const polishCityLayer = "polish-cities";
const majorCityLayer = "major-cities";
const polishMajorLayer = "polish-major-cities";
const villageLayer = "polish-villages";
const visitedCitiesSource = "visited-cities";
const visitedPlaceLayer = "visited-place-outlines";
const visitedCountryLayer = "visited-country-outlines";
const countryFillLayer = "country-fill";
const continentFillLayer = "continent-fill";
const continentOutlineLayer = "continent-outline";
const visitedPinLayer = "visited-place-pins";
const overviewCities = "overview-cities";
const overviewVillages = "overview-villages";
const capitalLayer = "capital-outlines";
const warningLayer = "country-warnings";
const forestLayer = "world-forests";
const markerLayer = (source) => source + "-markers";
const regionLayer = "regional-boundaries";
const subregionLayer = "subregional-boundaries";
const visitedRegionLayer = "visited-regional-boundaries";
const adminRegions = new Map();
let regionData;
let regionCatalogueRequest;
let regionViewportKey;
let regionViewportRequest;
let visitedOutlinesRequest;
let visitedOutlinesKey = null;
const hasInteractiveMap = () => Boolean(cityMap && cityContainer.classList.contains("ready"));
const archiveBase = "https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/";
const fallbackRelease = "2026-10-21.0";
let loadedOvertureRelease;
let hovered = null;
let dragged = false;
let visitQueue = Promise.resolve();
const visitUpdates = location.protocol === "file:" || typeof BroadcastChannel === "undefined"
  ? null : new BroadcastChannel("atlas-visits");
let ready = false;
let frame = 0;

async function request(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

function readMarked(rows) {
  savedRows = rows;
  savedPlaces = new Map();
  for (const row of rows) {
    const id = row.kategoria + ":" + row.id;
    if (row.tryb !== "plan" || !savedPlaces.has(id)) savedPlaces.set(id, row);
  }
  marked = new Set(rows.filter((row) => row.tryb !== "plan").map((row) => row.kategoria + ":" + row.id));
  planned = new Set(rows.filter((row) => row.tryb === "plan").map((row) => row.kategoria + ":" + row.id));
  paintVisits();
  paintCityPins();
  syncVisitedCountries();
  syncCapitalOutlines();
  paintRegions();
  loadRegions();
  loadVisitedOutlines();
  document.dispatchEvent(new Event("atlas-visits-change"));
}

function cityPosition(x, y) {
  function projectedY(lat) {
    const p = lat * Math.PI / 180;
    const p2 = p * p;
    const p4 = p2 * p2;
    return 260 - 182.75 * p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  }
  let south = -85, north = 85;
  for (let i = 0; i < 24; i++) {
    const middle = (south + north) / 2;
    if (projectedY(middle) > y) south = middle;
    else north = middle;
  }
  const lat = (south + north) / 2;
  const p2 = (lat * Math.PI / 180) ** 2;
  const p4 = p2 * p2;
  const width = 182.75 * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  return [Math.max(-180, Math.min(180, (x - 500) / width * 180 / Math.PI)), lat];
}

function statusColor(category, field, fallback, formatId = (id) => id) {
  if (markingsHidden) return fallback;
  const rows = savedRows.filter((row) => row.kategoria === category && (areaFocusActive() || !isSavedPreset() || rowInSavedPreset(row)));
  const matches = (planning) => ["in", ["get", field], ["literal",
    rows.filter((row) => usesPlannedColour(row) === planning).map((row) => formatId(row.id))]];
  return ["case", matches(false), visitColor, matches(true), planColor, fallback];
}

function usesPlannedColour(row) {
  if (!row) return false;
  const visits = [row, ...(row.kolejne_wizyty || [])];
  const hasPlan = visits.some(visit => (visit.tryb ?? row.tryb) === 'plan');
  const hasVisit = visits.some(visit => (visit.tryb ?? row.tryb) !== 'plan');
  return hasPlan && (!hasVisit || layout.mixed_visits_planned_color === 'on');
}

function mapBorderColor(role) {
  const colour=layout[role+'_border_color'] || {birth:'#d5a522',residence:'#2682d9',important:'#26985c',capital:'#c33e4f',lodging:'#b56ad9'}[role];
  return appearanceColour(role,colour);
}

function refreshMapColours() {
  syncVisitColours();
  paintVisits();paintCityPins();paintRegions();syncVisitedCountries();
  for(const [id,planning] of [['visited-pin',false],['planned-pin',true]]) {
    if(cityMap?.hasImage(id))cityMap.updateImage(id,pinImage(visitPinColour(planning)));
  }
  for(const id of [visitedPlaceLayer,visitedRegionLayer,visitedCountryLayer]) {
    if(cityMap?.getLayer(id))cityMap.setPaintProperty(id,'fill-outline-color',visitPinColour());
  }
  if (cityMap?.getLayer(capitalLayer)) cityMap.setPaintProperty(capitalLayer,'line-color',mapBorderColor('capital'));
  if (cityMap?.hasImage('capital-pin')) cityMap.updateImage('capital-pin',pinImage(mapBorderColor('capital')));
  document.documentElement.style.setProperty('--capital-border-color',mapBorderColor('capital'));
  if(typeof personalPlacesChanged==='function')personalPlacesChanged();
  scheduleDraw();
}

function syncVisitColours() {
  visitColor=appearanceColour('visited',layout.visited_color || defaultVisitColours.visited_color);
  planColor=appearanceColour('planned',layout.planned_color || defaultVisitColours.planned_color);
  document.documentElement.style.setProperty('--visited-colour',visitColor);
  document.documentElement.style.setProperty('--default-pin-colour',layout.pin_default_color || visitColor);
  document.documentElement.style.setProperty('--planned-colour',planColor);
  document.documentElement.style.setProperty('--visited-border-colour',visitPinColour());
  document.documentElement.style.setProperty('--planned-border-colour',visitPinColour(true));
  if (typeof editedPin !== "undefined" && editedPin?.usesDefaultColour) {
    pinColor.value = layout.pin_default_color || layout.visited_color || defaultVisitColours.visited_color;
    pinDraft.style.setProperty("--pin-color", "var(--default-pin-colour)");
  }
}

function visitPinColour(planning=false) {
  const colour=planning?planColor:visitColor;
  if(colour.toLowerCase()===defaultVisitColours[planning?'planned_color':'visited_color'])return planning?'#ba7428':'#8057b6';
  return '#'+colour.slice(1).match(/../g).map(channel=>Math.round(parseInt(channel,16)*.75).toString(16).padStart(2,'0')).join('');
}

function paintVisits() {
  if(typeof paintLocatedSearch==='function')paintLocatedSearch();
  if (cityMap?.getLayer("area-focus-status")) cityMap.setPaintProperty("area-focus-status", "fill-color",
    statusColor("miasto", "id", "rgba(0,0,0,0)"));
  const fill = statusColor("miasto", "division_id", "#ffffff");
  for (const layer of [polishCityLayer, polishMajorLayer, cityLayer, overviewCities, villageLayer, overviewVillages,
    visitedPlaceLayer, "area-capital-fill"]) {
    if (cityMap?.getLayer(layer)) cityMap.setPaintProperty(layer, "fill-color", fill);
  }
  if (cityMap?.getLayer(majorCityLayer)) cityMap.setPaintProperty(majorCityLayer, "fill-color",
    statusColor("miasto", "division_id", "#ffffff", (id) => id.replace(/^overture:/, "")));
  if (cityMap?.getLayer(visitedPlaceLayer)) cityMap.setFilter(visitedPlaceLayer,
    ["in", ["get", "division_id"], ["literal", savedCityRows().map((row) => row.id)]]);
  if (cityMap?.getLayer(visitedPinLayer)) cityMap.setFilter(visitedPinLayer,
    ["in", ["get", "id"], ["literal", savedCityRows().map((row) => row.id)]]);
  for (const source of [villageSource, overviewVillages]) {
    const layer = markerLayer(source);
    if (cityMap?.getLayer(layer)) cityMap.setPaintProperty(layer, "circle-color", fill);
  }
}

function syncVisitedCountries() {
  if (!cityMap?.getLayer(visitedCountryLayer)) return;
  const ids = savedRows.filter((row) => row.kategoria === "panstwo" && rowInSavedPreset(row)).map((row) => row.id);
  const selected = ["in", ["get", "country_id"], ["literal", ids]];
  cityMap.setFilter(visitedCountryLayer, ["all", ["==", ["get", "kind"], "country"], selected]);
  const fill = statusColor("panstwo", "country_id", "rgba(0,0,0,0)");
  cityMap.setPaintProperty(visitedCountryLayer, "fill-color", fill);
  const compactView = !areaFocusActive() && activePreset === "regions";
  cityMap.setFilter(countryFillLayer, compactView ? ["all", ["==", ["get", "kind"], "country"],
    ["in", ["get", "country_id"], ["literal", places.panstwo.filter((place) => compactCountries.has(place.code)).map((place) => place.id)]]]
    : ["==", ["get", "kind"], "country"]);
  cityMap.setPaintProperty(countryFillLayer, "fill-color", (areaFocusActive() ? focusShowsCountries() : activePreset === "countries" || compactView) ? fill : "rgba(0,0,0,0)");
  cityMap.setPaintProperty(continentFillLayer, "fill-color", statusColor("kontynent", "id", "#fff"));
  syncSealandOutline();
}

// Enlarge the actual platform silhouette at distant zooms, never its ownership geometry.
function syncSealandOutline() {
  if(!cityMap?.getSource('sealand-display'))return;
  const place=optionalTerritoryMetadata.find(p=>p.key==='sealand'),id=place?.id;
  const visible=id&&places.panstwo.some(p=>p.id===id)&&activePreset!=='continents'&&
    (!areaFocusActive()||focusShowsCountries()||areaFocus.place?.id===id)&&
    (!isSavedPreset()||savedRows.some(row=>row.id===id&&rowInSavedPreset(row)));
  const features=[];
  if(visible&&place.geometry) {
    const polygons=place.geometry.type==='Polygon'?[place.geometry.coordinates]:place.geometry.coordinates;
    const center=cityMap.project(place.position),points=polygons.flat(2).map(p=>cityMap.project(p));
    const width=Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x));
    const height=Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y));
    const scale=Math.max(1,12/Math.max(width,height,.00001));
    const coordinates=polygons.map(rings=>rings.map(ring=>ring.map(p=>{
      const screen=cityMap.project(p);return cityMap.unproject([center.x+(screen.x-center.x)*scale,center.y+(screen.y-center.y)*scale]).toArray();
    })));
    features.push({type:'Feature',properties:{kind:'country',country_id:id},geometry:{type:'MultiPolygon',coordinates}});
  }
  cityMap.getSource('sealand-display').setData({type:'FeatureCollection',features});
  cityMap.setPaintProperty('sealand-display-fill','fill-color',statusColor('panstwo','country_id','#fff'));
}

function syncCapitalOutlines() {
  if (!cityMap?.getLayer(capitalLayer)) return;
  const ids = savedRows.filter((row) => row.kategoria === "miasto" && rowInSavedPreset(row)).map((row) => row.id);
  const filter = areaFocusActive() && areaFocus.area.country ? ["==",["get","country"],areaFocus.area.country]
    : isSavedPreset() && !areaFocusActive() ? ["in", ["get", "division_id"], ["literal", ids]] : null;
  cityMap.setFilter(capitalLayer, filter);
  if(cityMap.getLayer('area-capital-fill'))cityMap.setFilter('area-capital-fill',filter);
}

function paintRegions() {
  if (!cityMap?.getLayer(regionLayer)) return;
  const ids = savedRows.filter((row) => row.kategoria === "rejon" && rowInSavedPreset(row)).map((row) => row.id);
  const selected = ["in", ["get", "id"], ["literal", ids]];
  const fill = statusColor("rejon", "id", "#fff");
  cityMap.setPaintProperty(regionLayer, "fill-color", fill);
  if (cityMap.getLayer(subregionLayer)) cityMap.setPaintProperty(subregionLayer, "fill-color", fill);
  cityMap.setPaintProperty(visitedRegionLayer, "fill-color", fill);
  cityMap.setFilter(visitedRegionLayer, isSavedPreset() && !areaFocusActive() ? selected : ["all", selected,
    [(areaFocusActive() ? focusShowsSubregions() : activePreset === "subregions") ? "==" : "!=", ["get", "level"], "subregion"],
    ...(focusShowsSubregions() && areaFocus.area.category === "rejon" ? [["==", ["get", "parent_id"], areaFocus.area.id]] : [])]);
}

function getRegionCatalogue() {
  regionCatalogueRequest ||= request("/api/rejony?catalogue=1").then((data) => ({ ...data,
    features: data.features.filter((feature) => !compactCountries.has(feature.properties.country)),
  })).catch((error) => {
    regionCatalogueRequest = undefined;
    throw error;
  });
  return regionCatalogueRequest;
}

function loadRegions() {
  if (!basemapReady || !(["regions", "subregions"].includes(activePreset) || isSavedPreset() || focusShowsRegions() || focusShowsSubregions()) || regionData ||
    (!(isSavedPreset() && !areaFocusActive()) && !densityState()[activePreset === "subregions" ? "subregions" : "regions"] && !savedRows.some((row) => row.kategoria === "rejon") && search.value.trim().length < 2) ||
    (isSavedPreset() && !areaFocusActive() && !savedRows.some((row) => row.kategoria === "rejon" && rowInSavedPreset(row)))) return;
  const profile=territoryRefreshGeneration;
  regionData = getRegionCatalogue().then((data) => {
    if(profile!==territoryRefreshGeneration)return;
    for (const { properties: props } of data.features) {
      const region = localRegionName(props.country) || props.country;
      adminRegions.set(props.id, { id: props.id, category: "rejon", name: props.name, region, country: props.country,
        level: props.level || "region", parent_id: props.parent_id,
        searchText: normalize(props.name + " " + props.alias + " " + region),
        getPosition: () => [props.lon, props.lat] });
    }
    cityMap.addSource("admin-regions", { type: "geojson", data: emptyFeatures(), maxzoom: 10, tolerance: 0.3 });
    cityMap.addLayer({ id: regionLayer, type: "fill", source: "admin-regions",
      filter: ["!=", ["get", "level"], "subregion"],
      paint: { "fill-color": "#fff", "fill-opacity": 0.7, "fill-outline-color": "#797084" } }, visitedCountryLayer);
    cityMap.addLayer({ id: subregionLayer, type: "fill", source: "admin-regions",
      filter: ["==", ["get", "level"], "subregion"],
      paint: { "fill-color": "#fff", "fill-opacity": 0.7, "fill-outline-color": "#797084" } }, visitedCountryLayer);
    cityMap.addLayer({ id: visitedRegionLayer, type: "fill", source: "admin-regions",
      paint: { "fill-color": visitColor, "fill-opacity": 0.7, "fill-outline-color": visitPinColour() } }, visitedPlaceLayer);
    syncSavedMarkerTheme();
    paintRegions();
    syncPresetLayers();
    updateSidebar();
    updateCityView();
  }).catch((error) => {
    console.error(error);
    regionData = undefined;
    if (activePreset === "regions") byId("map-hint").textContent = tr("Nie udało się wczytać granic rejonów.",
      "Region boundaries could not be loaded.");
  });
}

function syncRegionViewport() {
  if (!cityMap?.getSource("admin-regions")) return;
  const focused = areaFocusActive();
  const details = densityState();
  // Do not decode and re-tile saved administrative outlines in unrelated views.
  if (!(isSavedPreset() || ["regions", "subregions"].includes(activePreset) || focusShowsRegions() || focusShowsSubregions())) {
    regionViewportRequest?.abort();
    regionViewportKey = undefined;
    return;
  }
  const levels = [];
  if ((focused ? focusShowsRegions() && !focusShowsSubregions() : activePreset === "regions") && details.regions) levels.push("region");
  if ((focused ? focusShowsSubregions() : activePreset === "subregions") && (focused && focusShowsRegions() ? details.regions : details.subregions)) levels.push("subregion");
  const ids = savedRows.filter((row) => row.kategoria === "rejon" && rowInSavedPreset(row)).map((row) => row.id).sort();
  const bounds = (levels.length ? mapBounds() : [-180, -90, 180, 90]).map((value) => Math.round(value * 1000) / 1000);
  const params = new URLSearchParams({ bbox: bounds.join(","), levels: levels.join(","), ids: ids.join(","),
    country: focused ? areaFocus.area.country : "", parent: focused && focusShowsSubregions() && areaFocus.area.category === "rejon" ? areaFocus.area.id : "" });
  const key = params.toString();
  if (key === regionViewportKey) return;
  regionViewportKey = key;
  regionViewportRequest?.abort();
  const controller = regionViewportRequest = new AbortController();
  request("/api/rejony?" + key, { signal: controller.signal }).then((data) => {
    if (regionViewportRequest !== controller) return;
    data.features = data.features.filter((feature) => !compactCountries.has(feature.properties.country));
    cityMap.getSource("admin-regions").setData(data);
  }).catch((error) => {
    if (error.name === "AbortError" || regionViewportRequest !== controller) return;
    regionViewportKey = undefined;
    console.error(error);
  });
}

async function loadVisitedOutlines() {
  const source = cityMap?.getSource(visitedPlaceLayer);
  if (!source || !(isSavedPreset() || wantsCityDetails())) return;
  const outlineKey = savedRows.filter((row) => row.kategoria === "miasto").map((row) => row.id).sort().join("|");
  if (visitedOutlinesKey === outlineKey) return;
  visitedOutlinesKey = outlineKey;
  visitedOutlinesRequest?.abort();
  if (!outlineKey) { source.setData(emptyFeatures()); return; }
  const controller = new AbortController();
  visitedOutlinesRequest = controller;
  try {
    const data = await request("/api/odwiedzone-obrysy", { signal: controller.signal });
    if (!controller.signal.aborted) source.setData(data);
  } catch (error) {
    if (!controller.signal.aborted) { visitedOutlinesKey = null; console.error(error); }
  }
}

function savedCityPosition(row) {
  const capital = capitalOutlines.get(row.id);
  if (capital) return capital.getPosition();
  if (row.lon != null && row.lat != null && row.lon !== "" && row.lat !== "") {
    return [Number(row.lon), Number(row.lat)];
  }
  const place = polishCities.get(row.id) || majorCities.get(row.id);
  if (place) return place.getPosition();
  const legacy = legacyCities.get(row.id) || legacyCities.get(normalize(row.nazwa));
  if (legacy) return cityPosition(legacy.x, legacy.y);
}

function paintCityPins() {
  const source = cityMap?.getSource(visitedCitiesSource);
  if (!source) return;
  const features = [];
  for (const row of savedRows) {
    if (row.kategoria !== "miasto" || (!areaFocusActive() && isSavedPreset() && !rowInSavedPreset(row))) continue;
    const position = savedCityPosition(row);
    if (!position || !position.every(Number.isFinite)) continue;
    const village = row.id.startsWith("simc:");
    const major = isMajorCity(row.id);
    const pinLayer = major ? "visited-major-city-pins"
      : village ? "visited-village-pins"
        : row.id.startsWith("prg:") ? "visited-polish-city-pins" : "visited-city-pins";
    features.push({ type: "Feature", geometry: { type: "Point", coordinates: position },
      properties: { id: row.id, name: row.nazwa, pinLayer, planned: usesPlannedColour(row) } });
  }
  source.setData({ type: "FeatureCollection", features });
}

function pinImage(color) {
  const icon = document.createElement("canvas");
  icon.width = 28;
  icon.height = 34;
  const pen = icon.getContext("2d");
  pen.fillStyle = document.documentElement.dataset.theme === 'dark' ? themeMapColour(color) : color;
  pen.strokeStyle = "#ffffff";
  pen.lineWidth = 2;
  pen.lineJoin = "round";
  pen.beginPath();
  pen.moveTo(14, 31);
  pen.bezierCurveTo(11, 27, 3, 20, 3, 13);
  pen.arc(14, 13, 11, Math.PI, 0);
  pen.bezierCurveTo(25, 20, 17, 27, 14, 31);
  pen.closePath();
  pen.fill();
  pen.stroke();
  pen.beginPath();
  pen.moveTo(9, 13);
  pen.lineTo(13, 17);
  pen.lineTo(19, 10);
  pen.stroke();
  return pen.getImageData(0, 0, 28, 34);
}

function syncSavedMarkerTheme() {
  if (!cityMap) return;
  const dark = document.documentElement.dataset.theme === 'dark';
  for (const [layer, light, night] of [[visitedCountryLayer, .45, .8], [visitedRegionLayer, .7, .9]]) {
    if (cityMap.getLayer(layer)) cityMap.setPaintProperty(layer, 'fill-opacity', dark ? night : light);
  }
  for (const [id, planning] of [['visited-pin', false], ['planned-pin', true]]) {
    if (cityMap.hasImage(id)) cityMap.updateImage(id, pinImage(visitPinColour(planning)));
  }
  for (const id of [...Object.keys(pinZoom), visitedPinLayer]) {
    if (cityMap.getLayer(id)) cityMap.setLayoutProperty(id, 'icon-size', dark ? 1.3 : 1);
  }
}

function outlineCenter(feature) {
  const { type, coordinates } = feature.geometry;
  const rings = type === "MultiPolygon" ? coordinates.flat() : coordinates;
  const bounds = [Infinity, Infinity, -Infinity, -Infinity];
  for (const ring of rings) for (const [lon, lat] of ring) {
    bounds[0] = Math.min(bounds[0], lon);
    bounds[1] = Math.min(bounds[1], lat);
    bounds[2] = Math.max(bounds[2], lon);
    bounds[3] = Math.max(bounds[3], lat);
  }
  return [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2];
}

function cityFromFeature(feature) {
  if (!feature) return null;
  const props = feature.properties;
  const id = props.division_id;
  const name = (props["@name"] || props.name)?.trim();
  if (!id || !name) return null;
  const code = props.country;
  const region = props.label || (/^[A-Z]{2}$/.test(code) ? (code === "RU" ? "rosja" : regions.of(code)) || code : "");
  const alias = capitalAliases.get(normalize(name + " " + region));
  return { id: id.includes(":") || props.legacy_id === id ? id : "overture:" + id, name, region,
    country: code, major: props.major === true, category: "miasto",
    searchText: normalize([name, props.original, placeReading({ category: "miasto", name, country: code }), region, englishRegion(code), alias].filter(Boolean).join(" ")),
    getPosition: () => Number.isFinite(props.lon) && Number.isFinite(props.lat)
      ? [props.lon, props.lat] : outlineCenter(feature) };
}

function eligibleCityFeature(feature) {
  const id = feature.properties.division_id;
  return polishCities.has(id) || capitalOutlines.has(id) || /^(simc|overture|osm|ne|jp):/.test(id) ||
    majorCities.has("overture:" + id);
}

const cityZoom = 9;
const worldCitySource = "world-settlements";
const polishCityZoom = 8;
const majorCityZoom = 6;
const villageZoom = 9;
const regionZoom = 3;
const worldWaterZoom = 8;
const polishWaterZoom = 9;
const villageSource = "polish-rural-settlements";
const polishWaterSource = "polish-water";
const pinZoom = {
  "visited-city-pins": cityZoom,
  "visited-polish-city-pins": polishCityZoom,
  "visited-major-city-pins": majorCityZoom,
  "visited-village-pins": villageZoom,
};
const pinLayers = [...Object.keys(pinZoom), visitedPinLayer, "area-capital-pins"];
const geographyUrl = "/podklad.json";
const worldOutlineRequests = new Map();
let territoryProfilePending=false;
let worldOutlineApplied;
let fallbackOutlineApplied;

function worldOutlineLevel(zoom, simple) {
  return simple ? 'simple' : zoom >= 5 ? 'detail' : 'overview';
}

function currentWorldOutlineLevel() {
  return worldOutlineLevel(cityMap ? cityMap.getZoom() : Math.log2(view.zoom), layout.map_simple === 'on');
}

function worldOutlineKey(level=currentWorldOutlineLevel()) {
  const territories=Object.keys(layout).filter(key=>key.startsWith('territory_')).sort().map(key=>key+'='+layout[key]).join(',');
  return level+(layout.hide_antarctica==='on'?':no-antarctica':'')+(territories?':'+territories:'');
}
function visibleWorldOutlines(data) {
  if(layout.hide_antarctica!=='on')return data;
  const country=places.panstwo.find(place=>place.code==='AQ')?.id;
  return {
    countries:{...data.countries,features:data.countries.features.filter(feature=>feature.properties.country_id!==country)},
    continents:{...data.continents,features:data.continents.features.filter(feature=>feature.properties.id!=='antarctica')},
  };
}
function worldPlaceVisible(place) {
  return layout.hide_antarctica!=='on' || place.code!=='AQ' && place.id!=='antarctica';
}

function syncWorldCameraBounds() {
  if (!cityMap || areaFocusActive()) return;
  const wrapping=layout.horizontal_map_wrapping!=='off';
  cityMap.setRenderWorldCopies(wrapping);
  // The viewport must never span more than one world, even on wide screens.
  const worldMinimum=wrapping?Math.max(mapZoomRange.min,Math.log2((cityMap.getCanvas().clientWidth+2)/512)):mapZoomRange.min;
  cityMap.setMinZoom(worldMinimum);
  // MapLibre wraps both exact ±180° endpoints to the same x (a zero-width range).
  if(layout.hide_antarctica==='on'&&!wrapping)cityMap.setMaxBounds([[-179.999999,-60],[179.999999,85.051129]]);
  else if(cityMap.getMaxBounds())cityMap.setMaxBounds(null);
  if(wrapping&&layout.hide_antarctica==='on') {
    const south=mercatorY(-60),height=cityMap.getCanvas().clientHeight;
    cityMap.setMinZoom(Math.max(worldMinimum,Math.log2(height/(512*south))));
    constrainWrappedLatitude();
  }
  positionCustomPins();
}
function mercatorY(lat) {
  return (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;
}
let constrainingWrappedLatitude=false;
function constrainWrappedLatitude() {
  if(constrainingWrappedLatitude||!cityMap||areaFocusActive()||layout.horizontal_map_wrapping==='off'||layout.hide_antarctica!=='on')return;
  const center=cityMap.getCenter(),half=cityMap.getCanvas().clientHeight/(2*512*2**cityMap.getZoom());
  const y=mercatorY(center.lat),clamped=Math.max(half,Math.min(mercatorY(-60)-half,y));
  if(Math.abs(y-clamped)<1e-8)return;
  constrainingWrappedLatitude=true;
  try {cityMap.jumpTo({center:[center.lng,Math.atan(Math.sinh(Math.PI*(1-2*clamped)))*180/Math.PI]});}
  finally {constrainingWrappedLatitude=false;}
}
function nearestWorldPosition(position) {
  const [lon,lat]=position;
  if(!cityMap?.getRenderWorldCopies())return position;
  return [lon+360*Math.round((cityMap.getCenter().lng-lon)/360),lat];
}

function loadWorldOutlines(level) {
  const cacheKey=worldOutlineKey(level).replace(':no-antarctica','');
  if (!worldOutlineRequests.has(cacheKey)) {
    const urls = level === 'detail' ? ['/api/podklad?kind=country', '/kontynenty-obrysy.json']
      : level === 'simple' ? ['/panstwa-proste.json', '/kontynenty-proste.json']
        : ['/panstwa-lekkie.json', '/kontynenty-lekkie.json'];
    worldOutlineRequests.set(cacheKey, Promise.all(urls.map((url) => request(url))).then(([countries, continents]) => ({countries, continents}))
      .catch((error) => {worldOutlineRequests.delete(cacheKey);throw error;}));
  }
  return worldOutlineRequests.get(cacheKey);
}

async function syncWorldOutlines(force=false) {
  if(territoryProfilePending&&!force)return;
  const level = currentWorldOutlineLevel(),key=worldOutlineKey(level);
  const needsMap = basemapReady && worldOutlineApplied !== key;
  const needsFallback = !hasInteractiveMap() && fallbackOutlineApplied !== key;
  if (!needsMap && !needsFallback) return;
  try {
    const data = visibleWorldOutlines(await loadWorldOutlines(level));
    // A late response must not overwrite a newer zoom or checkbox choice.
    if (key !== worldOutlineKey() || territoryProfilePending&&!force) return;
    if (basemapReady && worldOutlineApplied !== key) {
      cityMap.getSource('basemap').setData(data.countries);
      cityMap.getSource('continents').setData(data.continents);
      worldOutlineApplied = key;
    }
    if (!hasInteractiveMap() && fallbackOutlineApplied !== key) {
      const countries = new Map(data.countries.features.map((f) => [f.properties.country_id, f.geometry]));
      const continents = new Map(data.continents.features.map((f) => [f.properties.id, f.geometry]));
      for (const place of places.panstwo) if (countries.has(place.id)) place.path = projectedPolygon(countries.get(place.id));
      for (const place of places.kontynent) if (continents.has(place.id)) place.path = projectedPolygon(continents.get(place.id));
      fallbackOutlineApplied = key;
      scheduleDraw();
    }
  } catch (error) { console.error(error);if(force)throw error; }
}
const mapColors = { river: "#93bed8", lake: "#dceef8", lakeBorder: "#9ac3db" };
const retryMap = byId("retry-map");
const waterView = {};
let worldWaterLoading = false;
let worldWaterUnavailable = false;
const worldCitiesView = {};
let basemapReady = false;
let searchSignature = "";
let collectCityView = false;
const legacyCities = new Map();
const capitalAliases = new Map();
const capitalRecords = new Map();
const capitalOutlines = new Map();
const capitalOutlineNames = new Set();
const polishCities = new Map();
const majorCities = new Map();
let loadedVillageBounds;
let villageBoundsRequest;
let placeSearchRequest;
let placeSearchTimer;
let placeSearchResults = [];
let placeSearchQuery = "";
let placeSearchPending = false;

function isMajorCity(id) {
  return Boolean(polishCities.get(id)?.major || majorCities.has(id) || capitalRecords.has(id));
}

function isCapitalCity(id) {
  return capitalOutlines.has(id) || capitalRecords.has(id);
}

function capitalLocations() {
  return [...capitalOutlines.values(), ...[...capitalRecords.values()].filter((place) =>
    ![place.name, place.original].filter(Boolean).some((name) => capitalOutlineNames.has(normalize(name + " " + place.region))))];
}

function capitalPointData() {
  return { type: "FeatureCollection", features: capitalLocations().map((place) => ({
    type: "Feature", properties: { id: place.id, name: place.name, country: place.country, hasOutline: capitalOutlines.has(place.id) },
    geometry: { type: "Point", coordinates: place.getPosition() },
  })) };
}

function placeInPreset(place) {
  if (areaFocusActive()) return focusPlaceAllowed(place);
  if (activePreset === "major") return isMajorCity(place.id);
  if (activePreset === "capital-cities") return isCapitalCity(place.id);
  if (activePreset === "cities") return !place.id.startsWith("simc:");
  return true;
}

function renderZoom(kind) {
  const fallback = { regions: 3, subregions: 6, cities: 7, villages: 9 };
  const value = Number(layout["render_" + kind] ?? fallback[kind]);
  return Number.isFinite(value) ? Math.max(0, Math.min(16, value)) : fallback[kind];
}

function settlementTiles([west, south, east, north]) {
  if (!(east > west && north > south)) return [];
  const columns = Math.ceil((east - west) / 2.4), rows = Math.ceil((north - south) / 1.9);
  if (columns * rows > 64) return [];
  const tiles = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) tiles.push([
    west + (east - west) * x / columns, south + (north - south) * y / rows,
    west + (east - west) * (x + 1) / columns, south + (north - south) * (y + 1) / rows,
  ]);
  return tiles;
}

async function loadSettlementViewport(endpoint, bounds, signal) {
  const tiles = settlementTiles(bounds);
  if (!tiles.length) throw new Error("Viewport too large");
  const features = new Map();
  let next = 0;
  async function worker() {
    while (next < tiles.length) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      const tile = tiles[next++];
      const data = await request(endpoint + "?bbox=" + tile.join(","), { signal });
      for (const feature of data.features) features.set(feature.properties.division_id + ":" + feature.geometry.type, feature);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, tiles.length) }, worker));
  return { type: "FeatureCollection", features: [...features.values()] };
}

function polishSettlementViewport(bounds, padding = 0) {
  const [west, south, east, north] = bounds;
  const dx = (east - west) * padding, dy = (north - south) * padding;
  const clipped = [Math.max(14, west - dx), Math.max(48.9, south - dy), Math.min(24.3, east + dx), Math.min(55.1, north + dy)];
  return settlementTiles(clipped).length ? clipped : null;
}

function densityState() {
  const zoom = cityMap?.getZoom() ?? Math.log2(view.zoom);
  const fits = cityMap ? settlementTiles(visibleWorldBounds()).length > 0 : false;
  return { regions: zoom >= renderZoom("regions"), subregions: zoom >= renderZoom("subregions"), major: zoom >= majorCityZoom,
    cities: zoom >= renderZoom("cities") && fits, villages: zoom >= renderZoom("villages") && fits };
}

function wantsCityDetails() {
  return areaFocusActive() ? focusShowsCities() || focusShowsVillages() : ["major", "cities", "settlements"].includes(activePreset);
}

function savedCityRows() {
  return savedRows.filter((row) => row.kategoria === "miasto" &&
    (isSavedPreset() && !areaFocusActive() ? rowInSavedPreset(row)
      : wantsCityDetails() && (activePreset !== "major" || areaFocusActive() || isMajorCity(row.id)) &&
        (areaFocusActive() ? (row.id.startsWith("simc:") ? focusShowsVillages() : focusShowsCities()) : (!row.id.startsWith("simc:") || activePreset === "settlements"))));
}

function zoomRequirementHint(preset = activePreset, useFocus = true) {
  const focused = useFocus && areaFocusActive();
  if (!cityMap || (isSavedPreset(preset) && !focused)) return "";
  const details = densityState();
  const villageView = focused ? focusShowsVillages() : preset === "settlements";
  const cityView = focused ? focusShowsCities() : preset === "cities";
  const regionView = focused ? focusShowsRegions() : preset === "regions";
  if (villageView && !details.villages) return tr("Przybliż mapę, aby zobaczyć wsie.", "Zoom in to see villages.");
  if (cityView && !details.cities) return tr("Przybliż mapę, aby zobaczyć miasta.", "Zoom in to see cities.");
  if (regionView && !details.regions) return tr("Przybliż mapę, aby zobaczyć granice rejonów.", "Zoom in to see region boundaries.");
  if (!focused && preset === "subregions" && !details.subregions) return tr("Przybliż mapę, aby zobaczyć granice podregionów.", "Zoom in to see subregion boundaries.");
  if (!focused && preset === "major" && !details.major) return tr("Przybliż mapę, aby zobaczyć duże miasta.", "Zoom in to see major cities.");
  return "";
}

function updatePresetDistanceWarnings() {
  for (const tab of tabs) {
    const message = zoomRequirementHint(tab.dataset.preset, false);
    tab.classList.toggle("zoom-required", Boolean(message));
    tab.title = message;
    if (message) tab.setAttribute("aria-description", message);
    else tab.removeAttribute("aria-description");
  }
  const villages = byId("area-focus-villages-option");
  const message = areaFocusActive() && focusShowsVillages() && !densityState().villages
    ? tr("Przybliż mapę, aby zobaczyć wsie.", "Zoom in to see villages.") : "";
  villages.classList.toggle("zoom-required", Boolean(message));
  villages.title = [tr("Ze względu na liczbę wsi wczytywanie może chwilę potrwać.", "Loading may take a moment due to the number of villages."), message].filter(Boolean).join(" ");
}

function syncPresetLayers() {
  const focused = areaFocusActive();
  const detailedFocus = focused && focusDetailedActive();
  const details = densityState();
  const onlyMajor = activePreset === "major" && !focused && details.major;
  const onlyCapitals = activePreset === "capital-cities" && !focused;
  const visited = isSavedPreset() && !focused;
  const wantedRegions = focused ? focusShowsRegions() && !focusShowsSubregions() : activePreset === "regions";
  const showRegions = wantedRegions && details.regions;
  const wantedSubregions = focused ? focusShowsSubregions() : activePreset === "subregions";
  const showVillages = (focused ? focusShowsVillages() : activePreset === "settlements") && details.villages;
  const showCities = (focused ? focusShowsCities() : ["cities", "settlements"].includes(activePreset)) && details.cities;
  if (onlyMajor || showCities) ensurePolishCities();
  const savedCities = visited || wantsCityDetails();
  const showWorld = showCities && !viewportInsidePoland();
  const viewBounds = visibleWorldBounds();
  const villageDetailBounds = polishSettlementViewport(viewBounds, 0);
  const detailCities = containsBounds(worldCitiesView.bounds, viewBounds);
  const detailVillages = villageDetailBounds && containsBounds(loadedVillageBounds, villageDetailBounds);
  const zoom = cityMap.getZoom();
  const shown = {
    "land-mask": visibility.seas,
    [countryFillLayer]: focused ? focusShowsCountries() : (["countries", "regions"].includes(activePreset) || visited),
    countries: activePreset !== "continents" || focused,
    [continentFillLayer]: activePreset === "continents" && !focused,
    [continentOutlineLayer]: activePreset === "continents" && !focused,
    [warningLayer]: !focused && visibility.warnings && !visited && activePreset !== "continents",
    [capitalLayer]: !detailedFocus && visibility.capitals && (onlyMajor || onlyCapitals || showCities || visited || focusShowsRegions()),
    "area-capital-fill": !detailedFocus && (onlyCapitals || (focused && focusShowsRegions())),
    "area-capital-pins": !detailedFocus && (onlyCapitals || (focused && focusShowsRegions())),
    [regionLayer]: showRegions,
    [subregionLayer]: wantedSubregions && (focused && focusShowsRegions() ? details.regions : details.subregions),
    [visitedRegionLayer]: visited || wantedRegions || wantedSubregions,
    [visitedCountryLayer]: visited,
    [visitedPlaceLayer]: savedCities,
    [visitedPinLayer]: savedCities,
    'saved-marker-clusters':savedCities&&!markingsHidden,
    [polishMajorLayer]: onlyMajor,
    [majorCityLayer]: onlyMajor || showCities,
    [polishCityLayer]: showCities,
    [cityLayer]: showWorld && detailCities,
    [overviewCities]: false,
    [villageLayer]: showVillages && Boolean(detailVillages),
    [overviewVillages]: false,
    [markerLayer(villageSource)]: showVillages && Boolean(detailVillages),
    [markerLayer(overviewVillages)]: false,
    "visited-city-pins": false,
    "visited-polish-city-pins": false,
    "visited-major-city-pins": false,
    "visited-village-pins": false,
    "polish-rivers": presetShowsWater() && visibility.rivers,
    "polish-lakes": presetShowsWater() && visibility.lakes,
  };
  cityMap.setPaintProperty("map-background", "background-color", visibility.seas ? mapColors.lake : "#fff");
  for (const [id, show] of Object.entries(shown)) setLayerVisible(id, show);
  if(typeof syncPersonalBorders==='function')syncPersonalBorders();
  if (cityMap.getLayer(subregionLayer)) cityMap.setFilter(subregionLayer, ["all",
    ["==", ["get", "level"], "subregion"],
    ...(focusShowsSubregions() && areaFocus.area.category === "rejon" ? [["==", ["get", "parent_id"], areaFocus.area.id]] : [])]);
  if (cityMap.getLayer("area-capital-pins")) {
    cityMap.setLayerZoomRange("area-capital-pins", 0, cityZoom);
    cityMap.setFilter("area-capital-pins", focused ? ["==",["get","country"],areaFocus.area.country || ""] : null);
  }
  if (cityMap.getLayer(capitalLayer)) cityMap.setLayerZoomRange(capitalLayer, onlyCapitals ? 0 : 4, 24);
  for (const [id, minimum] of [[regionLayer, renderZoom("regions")], [subregionLayer, renderZoom(focused && focusShowsRegions() ? "regions" : "subregions")], [polishCityLayer, renderZoom("cities")], [cityLayer, renderZoom("cities")],
    [polishMajorLayer, majorCityZoom], [majorCityLayer, activePreset === "major" && !focused ? majorCityZoom : renderZoom("cities")],
    [villageLayer, renderZoom("villages")], [markerLayer(villageSource), renderZoom("villages")]]) {
    if (cityMap.getLayer(id)) cityMap.setLayerZoomRange(id, minimum, 24);
  }
  if (cityMap.getLayer(visitedPinLayer)) cityMap.setLayerZoomRange(visitedPinLayer, 0,
    visited ? 24 : activePreset === "settlements" || focusShowsVillages() ? renderZoom("villages") : activePreset === "major" ? majorCityZoom : renderZoom("cities"));

  for (const source of [villageSource, overviewVillages]) {
    const layer = markerLayer(source);
    if (shown[layer] && cityMap.getLayer(layer) && cityMap.getFilter(layer)?.[2]?.[2] !== zoom) cityMap.setFilter(layer, [
      "all", ["==", ["geometry-type"], "Point"], [">", ["get", "markerZoom"], zoom],
    ]);
  }
  updatePresetDistanceWarnings();
  loadRegions();
  syncRegionViewport();
  syncAreaFocusLayers();
}

function setLayerVisible(id, show) {
  if (markingsHidden && [visitedPlaceLayer, visitedCountryLayer, visitedRegionLayer, visitedPinLayer,
    "visited-city-pins", "visited-polish-city-pins", "visited-major-city-pins", "visited-village-pins"].includes(id)) show = false;
  const next = show ? "visible" : "none";
  if (cityMap.getLayer(id) && (cityMap.getLayoutProperty(id, "visibility") || "visible") !== next) {
    cityMap.setLayoutProperty(id, "visibility", next);
  }
}

function addOverview(id, url) {
  if (!basemapReady || cityMap.getSource(id)) return;
  cityMap.addSource(id, { type: "geojson", data: url, maxzoom: 11, tolerance: 0 });
  cityMap.addLayer({ id, type: "fill", source: id,
    paint: { "fill-color": "#fff", "fill-outline-color": "#797084" } }, "river-2");
  if (id === overviewVillages) addVillageMarkers(id);
  paintVisits();
}

function addVillageMarkers(source) {
  cityMap.addLayer({ id: markerLayer(source), type: "circle", source,
    filter: ["==", ["geometry-type"], "Point"],
    paint: { "circle-radius": 1.7, "circle-stroke-width": 1,
      "circle-stroke-color": "#8a8194", "circle-color": "#ffffff" } }, "river-2");
}

function emptyFeatures() {
  return { type: "FeatureCollection", features: [] };
}

function containsBounds(outer, inner) {
  return outer && outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
}

function mapBounds(map = cityMap) {
  const bounds = map.getBounds();
  const west=bounds.getWest(),east=bounds.getEast();
  const shift=360*Math.floor(((west+east)/2+180)/360);
  return [west-shift, bounds.getSouth(), east-shift, bounds.getNorth()];
}

function visibleWorldBounds() {
  const [west, south, east, north] = mapBounds();
  return [Math.max(-180, west), Math.max(-90, south), Math.min(180, east), Math.min(90, north)];
}

function settlementViewportFits([west, south, east, north]) {
  return east > west && north > south && east - west <= 2.5 && north - south <= 2;
}

function polishViewport(bounds, padding = 0.2) {
  const [west, south, east, north] = bounds;
  const horizontal = Math.max(0, Math.min((east - west) * padding, (2.49 - (east - west)) / 2));
  const vertical = Math.max(0, Math.min((north - south) * padding, (1.99 - (north - south)) / 2));
  const clipped = [Math.max(14, west - horizontal), Math.max(48.9, south - vertical),
    Math.min(24.3, east + horizontal), Math.min(55.1, north + vertical)];
  return clipped[2] > clipped[0] && clipped[3] > clipped[1] &&
    clipped[2] - clipped[0] <= 2.5 && clipped[3] - clipped[1] <= 2 ? clipped : null;
}

async function loadPolishWater(bounds, zoom, map = cityMap, viewCache = waterView, source = polishWaterSource) {
  const nearby = polishViewport(bounds);
  if (!nearby) return;
  const detail = Math.min(12, Math.max(polishWaterZoom, Math.floor(zoom)));
  if (viewCache.detail === detail && containsBounds(viewCache.bounds, bounds)) return;
  if (viewCache.pending?.detail === detail && containsBounds(viewCache.pending.bounds, bounds)) return;
  viewCache.pending?.controller.abort();
  const controller = new AbortController();
  viewCache.pending = { controller, detail, bounds: nearby };
  try {
    const data = await request("/api/woda?bbox=" + nearby.join(",") + "&z=" + detail, { signal: controller.signal });
    if (controller.signal.aborted) return;
    viewCache.detail = detail;
    viewCache.bounds = nearby;
    map.getSource(source).setData(data);
  } catch (error) {
    if (!controller.signal.aborted) console.error(error);
  } finally {
    if (viewCache.pending?.controller === controller) viewCache.pending = undefined;
  }
}

function updateMapWater() {
  if (!basemapReady) return;
  const zoom = cityMap.getZoom();
  if (presetShowsWater() && (visibility.rivers || visibility.lakes) && zoom >= worldWaterZoom) loadLocalWater();
  if (presetShowsWater() && (visibility.rivers || visibility.lakes) && zoom >= polishWaterZoom) {
    loadPolishWater(mapBounds(), zoom);
  }
  ensureWorldBasemap();
  updateWaterFallback();
}

let localWaterRequest;
function loadLocalWater() {
  if (localWaterRequest) return;
  localWaterRequest = request('/api/podklad?kind=water').then((data) => {
    cityMap.getSource('local-water').setData(data);
  }).catch((error) => { localWaterRequest = undefined; console.error(error); });
}

const presetShowsWater = () => areaFocusActive() ? focusShowsCities() : ["regions", "subregions", "cities", "settlements"].includes(activePreset);

function updateWaterFallback() {
  const zoom = cityMap.getZoom();
  const hasPolishDetail = zoom >= polishWaterZoom && mapCenterInPoland() &&
    containsBounds(waterView.bounds, mapBounds());
  for (const kind of ["river", "lake"]) {
    const world = "world-" + kind + "s";
    const hasWorldDetail = cityMap.getLayer(world) && cityMap.getLayoutProperty(world, "visibility") !== "none" &&
      cityMap.isSourceLoaded("world-water") && !worldWaterUnavailable;
    const show = presetShowsWater() && visibility[kind + "s"] && !hasPolishDetail && !hasWorldDetail;
    for (let i = 2; i <= 8; i++) {
      setLayerVisible(kind + "-" + i, show);
    }
  }
}

async function loadVisibleVillages() {
  const source = cityMap?.getSource(villageSource);
  if (!source || (areaFocusActive() ? !focusShowsVillages() : activePreset !== "settlements") || !densityState().villages) {
    villageBoundsRequest?.controller.abort();
    villageBoundsRequest = undefined;
    return;
  }
  const bounds = visibleWorldBounds();
  const viewBounds = polishSettlementViewport(bounds, 0);
  if (!viewBounds) return;
  if (containsBounds(loadedVillageBounds, viewBounds) || containsBounds(villageBoundsRequest?.bounds, viewBounds)) return;
  const nearby = polishSettlementViewport(bounds, 0.1);
  villageBoundsRequest?.controller.abort();
  const controller = new AbortController();
  villageBoundsRequest = { controller, bounds: nearby };
  try {
    const data = await loadSettlementViewport("/api/wsie", nearby, controller.signal);
    if (controller.signal.aborted) return;
    source.setData(data);
    loadedVillageBounds = nearby;
    syncPresetLayers();
  } catch (error) {
    if (!controller.signal.aborted) console.error(error);
  } finally {
    if (villageBoundsRequest?.controller === controller) villageBoundsRequest = undefined;
  }
}

function schedulePlaceSearch() {
  const query = normalize(search.value.trim());
  if (typeof locatedSearch !== "undefined" && locatedSearch.place && query !== locatedSearch.query) clearLocatedSearch();
  if (query === placeSearchQuery) return;
  placeSearchQuery = query;
  clearTimeout(placeSearchTimer);
  placeSearchRequest?.abort();
  placeSearchResults = [];
  placeSearchPending = query.length >= 2;
  if (!placeSearchPending) return;

  const controller = new AbortController();
  placeSearchRequest = controller;
  const isCurrent = () => !controller.signal.aborted && placeSearchRequest === controller;
  const addResults = (places) => {
    if (!isCurrent()) return;
    placeSearchResults.push(...places);
    updateSidebar();
  };
  placeSearchTimer = setTimeout(async () => {
    const suffix = "?q=" + encodeURIComponent(query);
    const settlementResults = (path, defaultCountry) => request(path + suffix, { signal: controller.signal }).then((rows) =>
      addResults(rows.map((place) => ({
        ...place, country: place.country || defaultCountry, category: "miasto",
        region: place.region || localRegionName(place.country || defaultCountry),
        getPosition: () => place.position,
      }))));
    const regions = getRegionCatalogue().then(({ features }) => addResults(features
      .map(({ properties }) => properties)
      .filter((place) => normalize(place.name + " " + (place.alias || "")).includes(query))
      .slice(0, 50)
      .map((place) => ({ ...place, category: "rejon", region: localRegionName(place.country),
        getPosition: () => [place.lon, place.lat] }))));
    const outcomes = await Promise.allSettled([settlementResults("/api/miasta"), settlementResults("/api/wsie", "PL"), regions]);
    if (!isCurrent()) return;
    placeSearchPending = false;
    updateSidebar();
    if (!results.childElementCount && outcomes.some(({ status }) => status === "rejected")) {
      byId("empty").textContent = tr("Część wyników jest niedostępna.", "Some search results are unavailable.");
    }
  }, 180);
}

async function loadPolishCities(dataRequest) {
  try {
    const data = await dataRequest;
    for (const feature of data.features) {
      const place = cityFromFeature(feature);
      if (place) polishCities.set(place.id, place);
    }
    cityMap.addSource("polish-settlements", { type: "geojson", data, maxzoom: 13, tolerance: 0 });
    cityMap.addLayer({ id: polishCityLayer, type: "fill", source: "polish-settlements",
      paint: { "fill-color": "#ffffff", "fill-outline-color": "#797084" } }, "river-2");
    cityMap.addLayer({ id: polishMajorLayer, type: "fill", source: "polish-settlements",
      filter: ["==", ["get", "major"], true],
      paint: { "fill-color": "#ffffff", "fill-outline-color": "#797084" } }, "river-2");
    syncPresetLayers();
    paintVisits();
    paintCityPins();
    updateSidebar();
  } catch (error) {
    polishCitiesRequest = undefined;
    console.error(error);
  }
}

let polishCitiesRequest;
function ensurePolishCities() {
  if (!polishCitiesRequest && !cityMap.getSource('polish-settlements')) polishCitiesRequest = loadPolishCities(request('/miasta-polska.json'));
  return polishCitiesRequest;
}

async function loadMajorCities(dataRequest, capitalRequest) {
  const profile=territoryRefreshGeneration;
  try {
    const [data, capitals] = await Promise.all([dataRequest, capitalRequest]);
    if(profile!==territoryRefreshGeneration)return;
    for (const feature of data.features) {
      const place = cityFromFeature(feature);
      if (place) majorCities.set(place.id, place);
    }
    const extra = [];
    for (const feature of capitals.features) {
      const place = cityFromFeature(feature);
      if (!place) continue;
      place.capital = true;
      feature.properties.capital = true;
      capitalOutlines.set(place.id, place);
      capitalOutlineNames.add(normalize(place.name + " " + place.region));
      const legacy = capitalRecords.get(feature.properties.legacy_id);
      if (legacy) {
        legacy.getPosition = place.getPosition;
        [legacy.x, legacy.y] = project(...place.getPosition());
      }
      if (legacy) for (const name of [legacy.name, legacy.original].filter(Boolean))
        capitalOutlineNames.add(normalize(name + " " + legacy.region));
      if (majorCities.has(place.id) || place.id.startsWith("prg:")) continue;
      majorCities.set(place.id, place);
      extra.push({ ...feature, properties: { ...feature.properties,
        division_id: place.id.replace(/^overture:/, ""), capital: true } });
    }
    data.features.push(...extra);
    cityMap.getSource(capitalLayer).setData(capitals);
    cityMap.getSource("area-capital-points").setData(capitalPointData());
    if(cityMap.getSource('major-settlements'))cityMap.getSource('major-settlements').setData(data);
    else {
      cityMap.addSource("major-settlements", { type: "geojson", data, maxzoom: 10, tolerance: 0 });
      cityMap.addLayer({ id: majorCityLayer, type: "fill", source: "major-settlements",
        paint: { "fill-color": "#ffffff", "fill-outline-color": "#797084" } }, "river-2");
    }
    syncPresetLayers();
    paintVisits();
    paintCityPins();
    updateSidebar();
  } catch (error) {
    console.error(error);
  }
}

function updateCityView(collect = false) {
  if (!cityMap) return;
  updatePresetDistanceWarnings();
  if (updateFocusHint()) { retryMap.hidden = true; updateControls(); return; }
  byId("map-hint").hidden = false;
  const zoomHint = zoomRequirementHint();
  if (zoomHint) {
    retryMap.hidden = true;
    byId("map-hint").hidden = true;
    byId("map-hint").textContent = "";
    updateControls();
    return;
  }
  if (activePreset === "continents") {
    retryMap.hidden = true;
    byId("map-hint").textContent = tr("Kliknij lewym przyciskiem kontynent, aby otworzyć jego szczegóły.", "Left-click a continent to open its details.");
    updateControls();
    return;
  }
  if (activePreset === "countries") {
    retryMap.hidden = true;
    byId("map-hint").textContent = tr("Kliknij lewym przyciskiem państwo, aby otworzyć jego szczegóły.", "Left-click a country to open its details.");
    updateControls();
    return;
  }
  if (activePreset === "capital-cities") {
    retryMap.hidden = true;
    byId("map-hint").textContent = tr("Kliknij stolicę, aby otworzyć jej szczegóły.", "Click a capital to open its details.");
    updateControls();
    return;
  }
  if (isSavedPreset() || ["regions", "subregions"].includes(activePreset)) {
    retryMap.hidden = true;
    byId("map-hint").textContent = isSavedPreset()
      ? activePreset === "visited-only" ? tr("Wyświetlane są tylko odwiedzone miejsca.", "Only visited places are shown.")
        : activePreset === "planned-only" ? tr("Wyświetlane są tylko zaplanowane miejsca.", "Only planned places are shown.")
          : tr("Kolory oznaczają miejsca odwiedzone i zaplanowane. Sprawdź legendę.", "Colours show visited and planned places. See the legend.")
      : activePreset === "subregions" ? tr("Kliknij podregion, aby otworzyć jego szczegóły.", "Click a subregion to open its details.")
        : adminRegions.size ? tr("Kliknij lewym przyciskiem rejon, aby otworzyć jego szczegóły.", "Left-click a region to open its details.")
        : tr("Wczytywanie granic rejonów…", "Loading region boundaries…");
    updateControls();
    return;
  }
  const zoom = cityMap.getZoom();
  const needsWorld = activePreset !== "major" && densityState().cities && !viewportInsidePoland();
  if (collect) {
    const layers = [cityLayer, polishCityLayer, polishMajorLayer, majorCityLayer, villageLayer, overviewCities, overviewVillages,
      markerLayer(villageSource), markerLayer(overviewVillages)]
      .filter((layer) => cityMap.getLayer(layer));
    const unique = new Map();
    for (const feature of layers.length ? cityMap.queryRenderedFeatures({ layers }) : []) {
      if (!eligibleCityFeature(feature)) continue;
      const place = cityFromFeature(feature);
      if (place && placeInPreset(place) && !unique.has(place.id)) unique.set(place.id, place);
    }
    cityPlaces = unique;
  }
  retryMap.hidden = !needsWorld || !cityProblem;
  byId("map-hint").textContent = !basemapReady
    ? tr("Wczytywanie podkładu mapy…", "Loading the basemap…")
    : cityPlaces.size ? tr("Kliknij lewym przyciskiem miejscowość, aby otworzyć jej szczegóły.", "Click a place to open its details.")
      : activePreset === "major" ? tr("Przesuń mapę lub wyszukaj duże miasto.", "Pan the map or search for a major city.")
      : needsWorld && cityProblem ? tr("Część obrysów chwilowo niedostępna. Podkład mapy jest nadal widoczny.", "Some boundaries are temporarily unavailable.")
        : needsWorld && worldCitiesView.pending ? tr("Wczytywanie obrysów miast…", "Loading city boundaries…")
        : tr("Przesuń mapę albo wyszukaj miejscowość.", "Pan the map or search for a place.");
  updateControls();
  if (search.value && collect) {
    const signature = [...cityPlaces.keys()].sort().join(",");
    if (signature !== searchSignature) {
      searchSignature = signature;
      updateSidebar();
    }
  }
}

function archiveUrl(release, theme) {
  return archiveBase + release + "/" + theme + ".pmtiles";
}

let baseNetworkController = new AbortController();
const onlineEnabled = (key) => layout[key] !== "off";
const baseOnlineEnabled = () => visibility.forests || (onlineEnabled("online_water") && (visibility.rivers || visibility.lakes));
function timedArchive(url) {
  const source = new pmtiles.FetchSource(url);
  const networkSignal = baseNetworkController.signal;
  return new pmtiles.PMTiles({
    getKey: () => source.getKey(),
    getBytes: (offset, count, signal, etag) => source.getBytes(offset, count,
      AbortSignal.any([networkSignal, ...(signal ? [signal] : []), AbortSignal.timeout(12000)]), etag),
  });
}

function findBaseArchive() {
  const theme = "base";
  const fallback = timedArchive(archiveUrl(fallbackRelease, theme));
  const checkedFallback = fallback.getHeader().then((header) => ({ archive: fallback, header, release: fallbackRelease }));
  const checkedLatest = request("https://stac.overturemaps.org/catalog.json", {
    signal: AbortSignal.any([baseNetworkController.signal, AbortSignal.timeout(2500)]),
  }).then(async ({ latest }) => {
    if (!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(latest) || latest === fallbackRelease) return checkedFallback;
    const archive = timedArchive(archiveUrl(latest, theme));
    return { archive, header: await archive.getHeader(), release: latest };
  });
  return Promise.any([checkedFallback, checkedLatest]);
}

let baseArchiveRequest;
function baseArchive() {
  if (!baseOnlineEnabled()) return Promise.reject(new DOMException("Online layers disabled", "AbortError"));
  if (baseNetworkController.signal.aborted) baseNetworkController = new AbortController();
  baseArchiveRequest ??= findBaseArchive().catch((error) => {
    baseArchiveRequest = undefined;
    throw error;
  });
  return baseArchiveRequest;
}

function mapCenterInPoland() {
  const { lng, lat } = cityMap.getCenter().wrap();
  return pointInPoland(lng, lat);
}

function pointInPoland(lng, lat) {
  const poland = places.panstwo.find((place) => place.name === "Polska");
  if (!poland) return false;
  const point = project(lng, lat);
  ctx.save();
  ctx.resetTransform();
  const inside = ctx.isPointInPath(poland.path, ...point, "evenodd");
  ctx.restore();
  return inside;
}

function viewportInsidePoland() {
  if (!cityMap) return false;
  const [west, south, east, north] = mapBounds();
  return west >= 14 && east <= 24.3 && south >= 48.9 && north <= 55.1 &&
    [[west, south], [east, south], [west, north], [east, north]].every(([lon, lat]) => pointInPoland(lon, lat));
}

async function ensureWorldBasemap() {
  const showWorld = onlineEnabled("online_water") && presetShowsWater() &&
    cityMap.getZoom() >= worldWaterZoom && !mapCenterInPoland();
  const showForest = visibility.forests && (areaFocusActive() ? focusShowsCities() : (activePreset !== "continents" && !isSavedPreset())) && cityMap.getZoom() >= 5;
  if (cityMap.getSource("world-water")) {
    setLayerVisible("world-rivers", showWorld && visibility.rivers);
    setLayerVisible("world-lakes", showWorld && visibility.lakes);
    setLayerVisible(forestLayer, showForest);
    return;
  }
  if ((!showForest && !(showWorld && (visibility.rivers || visibility.lakes))) ||
      worldWaterLoading || worldWaterUnavailable) return;
  worldWaterLoading = true;
  try {
    const { archive, header, release } = await baseArchive();
    if (!baseOnlineEnabled()) return;
    mapTileProtocol().add(archive);
    cityMap.addSource("world-water", {
      type: "vector", tiles: ["pmtiles://" + archive.source.getKey() + "/{z}/{x}/{y}"],
      minzoom: header.minZoom, maxzoom: header.maxZoom,
    });
    const shared = { source: "world-water", "source-layer": "water", minzoom: worldWaterZoom };
    const inland = ["in", ["get", "subtype"], ["literal", ["lake", "pond", "reservoir", "river", "stream", "canal"]]];
    cityMap.addLayer({ id: "world-rivers", type: "line", ...shared,
      filter: ["all", inland, ["==", ["geometry-type"], "LineString"]],
      paint: { "line-color": mapColors.river, "line-width": 1.1 } }, "polish-rivers");
    cityMap.addLayer({ id: "world-lakes", type: "fill", ...shared,
      filter: ["all", inland, ["==", ["geometry-type"], "Polygon"]],
      paint: { "fill-color": mapColors.lake } }, "polish-rivers");
    cityMap.addLayer({ id: forestLayer, type: "fill", source: "world-water", "source-layer": "land_cover",
      minzoom: 5, filter: ["==", ["get", "subtype"], "forest"],
      paint: { "fill-color": "#deefdf", "fill-opacity": 0.8 } }, "countries");
    loadedOvertureRelease = release;
    renderDataDates();
    ensureWorldBasemap();
  } catch (error) {
    console.warn(error);
    if (baseOnlineEnabled()) worldWaterUnavailable = true;
  } finally {
    worldWaterLoading = false;
  }
}

async function loadVisibleCities() {
  const source = cityMap?.getSource(worldCitySource);
  if (!source || (areaFocusActive() ? !focusShowsCities() : !["cities", "settlements"].includes(activePreset)) || !densityState().cities || viewportInsidePoland()) {
    worldCitiesView.pending?.controller.abort();
    worldCitiesView.pending = undefined;
    return;
  }
  const [west, south, east, north] = mapBounds();
  const viewport = [Math.max(-180, west), Math.max(-90, south), Math.min(180, east), Math.min(90, north)];
  if (viewport[0] >= viewport[2] || viewport[1] >= viewport[3] ||
    containsBounds(worldCitiesView.bounds, viewport) || containsBounds(worldCitiesView.pending?.bounds, viewport)) return;
  const dx = Math.max(0, Math.min((east - west) * 0.2, (2.49 - (east - west)) / 2));
  const dy = Math.max(0, Math.min((north - south) * 0.2, (1.99 - (north - south)) / 2));
  const nearby = [Math.max(-180, west - dx), Math.max(-90, south - dy), Math.min(180, east + dx), Math.min(90, north + dy)];
  if (!settlementTiles(nearby).length) return;
  worldCitiesView.pending?.controller.abort();
  const controller = new AbortController();
  worldCitiesView.pending = { controller, bounds: nearby };
  cityProblem = false;
  updateCityView();
  try {
    const data = await loadSettlementViewport("/api/miasta", nearby, controller.signal);
    if (controller.signal.aborted) return;
    source.setData(data);
    worldCitiesView.bounds = nearby;
    syncPresetLayers();
  } catch (error) {
    if (!controller.signal.aborted) {
      console.error(error);
      cityProblem = true;
    }
  } finally {
    if (worldCitiesView.pending?.controller === controller) worldCitiesView.pending = undefined;
    updateCityView();
  }
}

let cityProtocol;
function mapTileProtocol() {
  if (!cityProtocol) {
    cityProtocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", cityProtocol.tile);
  }
  return cityProtocol;
}

function refreshPreset() {
  syncMarkingsButton();
  updateLayerLegend();
  positionCustomPins();
  if (!basemapReady) return;
  syncWorldOutlines();
  syncPresetLayers();
  paintVisits();
  paintRegions();
  paintCityPins();
  syncVisitedCountries();
  syncCapitalOutlines();
  updateCityView();
  collectCityView = true;
  loadVisitedOutlines();
  loadVisibleCities();
  loadVisibleVillages();
  updateMapWater();
}

async function openCityMap() {
  const base = { source: "basemap" };
  const waterLayers = (kind, type, paint) => Array.from({ length: 7 }, (_, i) => ({
    id: kind + "-" + (i + 2), type, source: 'local-water', minzoom: worldWaterZoom + Math.floor(i / 2),
    filter: ["all", ["==", ["get", "kind"], kind], ["==", ["get", "detail"], i + 2]], paint,
  }));
  // HTTP validation reuses cached geography and detects coastline updates.
  const outlineLevel = currentWorldOutlineLevel();
  const geography = visibleWorldOutlines(await loadWorldOutlines(outlineLevel));
  worldOutlineApplied = worldOutlineKey(outlineLevel);
  cityMap = new maplibregl.Map({
    container: cityContainer,
    center: cityPosition(view.x, view.y),
    zoom: Math.log2(view.zoom),
    minZoom: mapZoomRange.min,
    maxZoom: mapZoomRange.max,
    zoomSnap: 0,
    maxTileCacheSize: 192,
    renderWorldCopies: layout.horizontal_map_wrapping !== 'off',
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        basemap: { type: "geojson", data: geography.countries, maxzoom: 12, tolerance: .6 },
        'local-water': { type: 'geojson', data: emptyFeatures(), maxzoom: 12, tolerance: 0.55 },
        continents: { type: "geojson", data: geography.continents, maxzoom: 10, tolerance: 0.8 },
      },
      layers: [
        { id: "map-background", type: "background", paint: { "background-color": "#fff" } },
        { id: "land-mask", type: "fill", source: "basemap", filter: ["==", ["get", "kind"], "country"], layout: { visibility: "none" },
          paint: { "fill-color": "#fff", "fill-antialias": false } },
        { id: warningLayer, type: "fill", ...base,
          filter: ["in", ["get", "country_id"], ["literal",
            places.panstwo.filter((place) => warningCountries.has(place.code)).map((place) => place.id)]],
          paint: { "fill-color": "#fae1e6" } },
        { id: continentFillLayer, type: "fill", source: "continents", layout: { visibility: "none" },
          paint: { "fill-color": "#fff" } },
        { id: countryFillLayer, type: "fill", ...base, filter: ["==", ["get", "kind"], "country"],
          paint: { "fill-color": "rgba(0,0,0,0)" } },
        { id: "countries", type: "line", ...base, filter: ["==", ["get", "kind"], "country"],
          paint: { "line-color": "#8b8498", "line-width": 1 } },
        { id: continentOutlineLayer, type: "line", source: "continents", layout: { visibility: "none" },
          paint: { "line-color": "#8b8498", "line-width": 1 } },
        ...waterLayers("river", "line", { "line-color": mapColors.river,
          "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 11, 1.4] }),
        ...waterLayers("lake", "fill", { "fill-color": mapColors.lake, "fill-outline-color": mapColors.lakeBorder }),
      ],
    },
  });
  cityMap.touchZoomRotate.disableRotation();
  cityMap.touchPitch?.disable();
  registerThemedMap(cityMap);
  cityMap.boxZoom.disable();
  cityMap.doubleClickZoom.disable();
  cityMap.on("load", () => {
    cityMap.addSource('sealand-display',{type:'geojson',data:emptyFeatures(),tolerance:0,maxzoom:24});
    cityMap.addLayer({id:'sealand-display-fill',type:'fill',source:'sealand-display',paint:{'fill-color':'#fff'}});
    cityMap.addLayer({id:'sealand-display-line',type:'line',source:'sealand-display',paint:{'line-color':'#8b8498','line-width':1}});
    cityMap.addSource(polishWaterSource, { type: "geojson", data: emptyFeatures(), maxzoom: 14, tolerance: 0.55 });
    cityMap.addLayer({ id: "polish-rivers", type: "line", source: polishWaterSource, minzoom: polishWaterZoom,
      filter: ["==", ["get", "kind"], "river"], paint: { "line-color": mapColors.river, "line-width": 1.1 } });
    cityMap.addLayer({ id: "polish-lakes", type: "fill", source: polishWaterSource, minzoom: polishWaterZoom,
      filter: ["!=", ["get", "kind"], "river"],
      paint: { "fill-color": mapColors.lake } });
    cityMap.addSource(worldCitySource, { type: "geojson", data: emptyFeatures(), maxzoom: 14, tolerance: 0.55 });
    cityMap.addLayer({ id: cityLayer, type: "fill", source: worldCitySource,
      paint: { "fill-color": "#fff", "fill-outline-color": "#797084" } }, "river-2");
    cityMap.addSource(villageSource, { type: "geojson", data: emptyFeatures(), maxzoom: 14, tolerance: 0.7 });
    cityMap.addLayer({ id: villageLayer, type: "fill", source: villageSource,
      paint: { "fill-color": "#fff", "fill-outline-color": "#8a8194" } }, "river-2");
    addVillageMarkers(villageSource);
    cityMap.addLayer({ id: visitedCountryLayer, type: "fill", source: "basemap",
      paint: { "fill-color": visitColor, "fill-opacity": 0.45, "fill-outline-color": visitPinColour() } }, "river-2");
    syncVisitedCountries();
    cityMap.addSource(visitedPlaceLayer, { type: "geojson", data: emptyFeatures(), maxzoom: 14, tolerance: 0 });
    cityMap.addLayer({ id: visitedPlaceLayer, type: "fill", source: visitedPlaceLayer,
      paint: { "fill-color": visitColor, "fill-outline-color": visitPinColour() } }, "river-2");
    cityMap.addSource(visitedCitiesSource, {
      type: "geojson", data: { type: "FeatureCollection", features: [] },cluster:true,clusterMaxZoom:7,clusterRadius:44,
    });
    cityMap.addImage("visited-pin", pinImage(visitPinColour()), { pixelRatio: 2 });
    cityMap.addImage("planned-pin", pinImage(visitPinColour(true)), { pixelRatio: 2 });
    cityMap.addImage("capital-pin", pinImage(mapBorderColor('capital')), { pixelRatio: 2 });
    const pinLayout = { "icon-image": ["case", ["get", "planned"], "planned-pin", "visited-pin"],
      "icon-anchor": "bottom", "icon-allow-overlap": true };
    Object.entries(pinZoom).forEach(([id, zoom]) => cityMap.addLayer({
      id, type: "symbol", source: visitedCitiesSource, maxzoom: zoom,
      filter: ["==", ["get", "pinLayer"], id],
      layout: pinLayout,
    }));
    cityMap.addLayer({ id: visitedPinLayer, type: "symbol", source: visitedCitiesSource,
      layout: pinLayout });
    cityMap.addLayer({id:'saved-marker-clusters',type:'symbol',source:visitedCitiesSource,filter:['has','point_count'],
      layout:{'icon-image':['concat','saved-cluster-',['to-string',['get','point_count']]],'icon-allow-overlap':true}});
    cityMap.addSource(capitalLayer, { type: "geojson", data: emptyFeatures(), maxzoom: 13, tolerance: 0 });
    cityMap.addLayer({ id: "area-capital-fill", type: "fill", source: capitalLayer, layout: { visibility: "none" },
      paint: { "fill-color": "#fff", "fill-outline-color": "#797084" } });
    cityMap.addSource("area-capital-points", { type: "geojson", data: capitalPointData() });
    cityMap.addLayer({ id: "area-capital-pins", type: "symbol", source: "area-capital-points", maxzoom: cityZoom,
      layout: { visibility: "none", "icon-image": "capital-pin", "icon-anchor": "bottom", "icon-allow-overlap": true } });
    cityMap.addLayer({ id: capitalLayer, type: "line", source: capitalLayer, minzoom: 4,
      paint: { "line-color": mapBorderColor('capital'), "line-width": 1.4 } });
    syncCapitalOutlines();
    basemapReady = true;
    syncSavedMarkerTheme();
    syncWorldCameraBounds();
    if(typeof syncPersonalBorders==='function')syncPersonalBorders();
    syncWorldOutlines();
    syncPresetLayers();
    paintVisits();
    paintCityPins();
    loadVisitedOutlines();
    // Reveal the final projection only after the correctly sized map paints.
    cityMap.resize();
    cityMap.once('render',()=>{
      cityContainer.classList.add('ready');canvas.hidden=true;byId('map-loading').hidden=true;
      positionCustomPins();updateMapScale();
      const readCityLayer = (url) => request(url).catch((error) => {
        console.error(error);
        return emptyFeatures();
      });
      loadMajorCities(readCityLayer("/duze-miasta.json"), readCityLayer("/stolice.json"));
      loadStartupDetails();
    });
    positionCustomPins();
    updateCityView(true);
    loadVisibleCities();
    loadVisibleVillages();
    updateMapWater();
  });
  cityMap.on("webglcontextlost", () => {
    cityContainer.classList.remove("ready");
    byId('map-loading').hidden=true;
    canvas.hidden = false;
    scheduleDraw();
    byId("map-hint").textContent = tr("Przywracanie interaktywnej mapy. Wyświetlam lokalny podkład.", "Restoring the interactive map. Showing the local basemap.");
  });
  cityMap.on("webglcontextrestored", () => {
    cityContainer.classList.add("ready");
    canvas.hidden = true;
    updateCityView(true);
  });
  cityMap.on("idle", () => {
    updateCityView(true);
    updateWaterFallback();
  });
  const selectableSources = new Set(["polish-settlements", "major-settlements", villageSource, worldCitySource,
    overviewCities, overviewVillages]);
  cityMap.on("sourcedata", (event) => {
    if (selectableSources.has(event.sourceId) && event.isSourceLoaded) collectCityView = true;
  });
  cityMap.on("render", () => {
    if (!collectCityView) return;
    collectCityView = false;
    updateCityView(true);
  });
  cityMap.on("move", updateMapScale);
  cityMap.on('move',constrainWrappedLatitude);
  cityMap.on('zoom',syncSealandOutline);
  cityMap.on('touchstart',event=>{if (event.originalEvent.touches.length > 1) ++mapTouchSequence;});
  cityMap.on("move", positionCustomPins);
  cityMap.on("zoomend", positionCustomPins);

  cityMap.on("moveend", () => {
    const { lng, lat } = cityMap.getCenter().wrap();
    [view.x, view.y] = project(lng, lat);
    view.zoom = 2 ** cityMap.getZoom();
    syncWorldOutlines();
    cityPlaces.clear();
    collectCityView = true;
    syncPresetLayers();
    updateCityView();
    loadVisibleCities();
    loadVisibleVillages();
    updateMapWater();
  });
  const landLayers = ['sealand-display-fill',countryFillLayer, continentFillLayer];
  const landPlace = (features) => {
    const countryId = features.find((feature) => ['sealand-display-fill',countryFillLayer].includes(feature.layer.id))?.properties.country_id;
    const continentId = features.find((feature) => feature.layer.id === continentFillLayer)?.properties.id;
    if (continentId) return continentsById.get(continentId);
    return places.panstwo.find((place) => place.id === countryId);
  };
  cityMap.on("error", (event) => {
    console.error(event.error);
    if (event.sourceId === "world-water") {
      worldWaterUnavailable = true;
      return;
    }

  });
  cityMap.on('styleimagemissing',event=>{
    if(event.id.startsWith('saved-cluster-')&&!cityMap.hasImage(event.id))cityMap.addImage(event.id,savedClusterImage(Number(event.id.slice(14))),{pixelRatio:2});
  });
  const cityLayers = [polishCityLayer, polishMajorLayer, cityLayer, majorCityLayer, villageLayer,
    overviewCities, overviewVillages, markerLayer(villageSource), markerLayer(overviewVillages), visitedPlaceLayer, "area-capital-fill"];
  const regionLayers = [regionLayer, subregionLayer, visitedRegionLayer];
  function placeAt(event) {
    const position=event.lngLat.wrap().toArray();
    if(typeof locatedSearch!=='undefined'&&locatedSearch.place&&cityMap.getLayer('search-location-fill')){
      const hits=cityMap.queryRenderedFeatures(mapQueryPoint(event.point),{layers:['search-location-fill','search-location-line','search-location-point']});
      if(hits.length)return {place:locatedSearch.place};
    }
    if (!focusContains(position)) return {place:focusNeighborAt(position)};
    if (areaFocus.area?.category === 'miasto') return {place:areaFocus.place};
    const layers = [...cityLayers, ...pinLayers, ...regionLayers, ...landLayers]
      .filter((layer) => cityMap.getLayer(layer) && cityMap.getLayoutProperty(layer, "visibility") !== "none");
    const features = cityMap.queryRenderedFeatures(mapQueryPoint(event.point), { layers });
    const city = features.find((feature) => cityLayers.includes(feature.layer.id) && eligibleCityFeature(feature));
    if (city) {
      const place = cityFromFeature(city);
      if (city.geometry.type !== "Point") place.getPosition = () => event.lngLat.wrap().toArray();
      return { place };
    }
    const pin = features.find((feature) => pinLayers.includes(feature.layer.id));
    if (pin) {
      const { id, name } = pin.properties;
      return { place: capitalOutlines.get(id) || capitalRecords.get(id) || { id, name, category: "miasto", getPosition: () => pin.geometry.coordinates } };
    }
    const region = features.find((feature) => regionLayers.includes(feature.layer.id));
    if (region) return { place: adminRegions.get(region.properties.id) };
    return { place: areaFocus.area?.category==='miasto' ? areaFocus.place : landPlace(features) };
  }
  cityMap.on("mousemove", event => {
    const place=placeAt(event).place;
    showHover(place,event.point.x,event.point.y);
    cityMap.getCanvas().style.cursor=place ? "pointer" : "";
  });
  cityMap.on("mouseout",()=>showHover(null));
  cityMap.on("click", (event) => {
    if (event.originalEvent.target?.closest?.('.map-pin')) return;
    const clusters=cityMap.getLayer('saved-marker-clusters')?cityMap.queryRenderedFeatures(mapQueryPoint(event.point),{layers:['saved-marker-clusters']}):[];
    if(clusters.length){cityMap.easeTo({center:event.lngLat,zoom:Math.min(19,cityMap.getZoom()+2),duration:220});return;}
    selectMapPlace(event.originalEvent, placeAt(event).place, event.lngLat.wrap().toArray());
  });
  bindMapPointerNavigation(cityMap.getCanvas(), (dx, dy) => cityMap.panBy([-dx, -dy], { duration: 0 }), () => {});
  updateCityView();
}

function size() {
  const stage=byId('map-stage');
  return { w: stage.clientWidth, h: stage.clientHeight };
}

function scale() {
  const { w, h } = size();
  return Math.min(w / 1050, h / 550) * view.zoom;
}

function screen(x, y) {
  const { w, h } = size();
  const s = scale();
  return [(x - view.x) * s + w / 2, (y - view.y) * s + h / 2];
}

function world(x, y) {
  const { w, h } = size();
  const s = scale();
  return [(x - w / 2) / s + view.x, (y - h / 2) / s + view.y];
}
function fallbackPosition(x,y) {
  let [px,py]=world(x,y);
  if(layout.horizontal_map_wrapping!=='off'&&!areaFocusActive())px=((px%1000)+1000)%1000;
  return cityPosition(px,py);
}

const scaleNumbers = Object.fromEntries(["pl", "en"].map((language) =>
  [language, new Intl.NumberFormat(language, { maximumFractionDigits: 1 })]));

function geographicDistance([lon1, lat1], [lon2, lat2]) {
  const radians = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * radians / 2) ** 2 +
    Math.cos(lat1 * radians) * Math.cos(lat2 * radians) *
    Math.sin((lon2 - lon1) * radians / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function updateDistanceScale(stage, pointAt, bar, label) {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  const pixels = Math.min(110, width / 2);
  const distance = geographicDistance(pointAt((width - pixels) / 2), pointAt((width + pixels) / 2));
  if (!Number.isFinite(distance) || distance <= 0) return;
  const magnitude = 10 ** Math.floor(Math.log10(distance));
  const mark = magnitude * (distance >= 5 * magnitude ? 5 : distance >= 2 * magnitude ? 2 : 1);
  const formatter = scaleNumbers[document.documentElement.lang] || scaleNumbers.en;
  const scaleText = mark >= 1000 ? formatter.format(mark / 1000) + " km" : formatter.format(mark) + " m";
  if (label.textContent !== scaleText) label.textContent = scaleText;
  bar.style.width = Math.round(pixels * mark / distance) + "px";
}

function updateMapScale() {
  const stage = byId("map-stage");
  const usingCityMap = hasInteractiveMap();
  const pointAt = (x) => usingCityMap
    ? cityMap.unproject([x, stage.clientHeight / 2]).toArray()
    : fallbackPosition(x, stage.clientHeight / 2);
  updateDistanceScale(stage, pointAt, byId("scale-bar"), byId("scale-distance"));
}

function keepInBounds() {
  view.x = layout.horizontal_map_wrapping!=='off'&&!areaFocusActive() ? ((view.x%1000)+1000)%1000 : Math.min(1000, Math.max(0, view.x));
  view.y = Math.min(520, Math.max(0, view.y));
  if (layout.hide_antarctica==='on' && !areaFocusActive() && scale()>0) {
    const bottom=project(0,-60)[1],half=size().h/(2*scale());
    view.y=Math.min(view.y,Math.max(0,bottom-half));
  }
}

function project(lon, lat) {
  const p = lat * Math.PI / 180;
  const p2 = p * p;
  const p4 = p2 * p2;
  const x = lon * Math.PI / 180 * (0.8707 - 0.131979 * p2
    + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [500 + 182.75 * x, 260 - 182.75 * y];
}

function projectedPolygon(geometry) {
  const path = new Path2D();
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      path.moveTo(...project(...ring[0]));
      for (let index = 1; index < ring.length; index++) path.lineTo(...project(...ring[index]));
      path.closePath();
    }
  }
  return path;
}

function draw() {
  frame = 0;
  // The canvas is only the WebGL fallback. Never paint the hidden world twice.
  if (canvas.hidden || hasInteractiveMap()) return;
  if (ready) syncWorldOutlines();
  const { w, h } = size();
  if (!w || !h) return;
  updateMapScale();
  const dpr = window.devicePixelRatio || 1;
  const s = scale();
  const [left, top] = screen(0, 0);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = themeMapColour(visibility.seas ? mapColors.lake : '#fff');
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(left, top);
  ctx.scale(s, s);
  ctx.lineWidth = Math.min(1.15, 0.55 + 0.45 * s) / s;
  ctx.lineJoin = "round";
  const wrapping=layout.horizontal_map_wrapping!=='off'&&!areaFocusActive();
  const firstCopy=wrapping?Math.floor(world(0,0)[0]/1000)-1:0;
  const lastCopy=wrapping?Math.ceil(world(w,0)[0]/1000):0;
  for(let copy=firstCopy;copy<=lastCopy;copy++) {
  ctx.save();ctx.translate(copy*1000,0);
  const continents = activePreset === "continents" && !areaFocusActive();
  const visited = isSavedPreset() && !areaFocusActive();
  if (!continents && visibility.seas) {
    ctx.fillStyle = themeMapColour('#fff');
    for (const place of places.panstwo.filter(worldPlaceVisible)) ctx.fill(place.path, "evenodd");
  }
  if (continents) {
    for (const place of places.kontynent.filter(worldPlaceVisible)) {
      ctx.fillStyle = !markingsHidden && (marked.has(key(place)) || planned.has(key(place)))
        ? usesPlannedColour(savedPlaces.get(key(place))) ? planColor : visitColor : themeMapColour('#fff');
      ctx.fill(place.path, "evenodd");
      if (continents) {
        ctx.strokeStyle = "#8b8498";
        ctx.stroke(place.path);
      }
    }
  }
  for (const place of continents ? [] : places.panstwo.filter(worldPlaceVisible)) {
    const countryStatus = activePreset === "countries" || visited || (activePreset === "regions" && compactCountries.has(place.code));
    const active = !markingsHidden && !areaFocusActive() && countryStatus && marked.has(key(place))
      && (!visited || rowInSavedPreset({ kategoria: "panstwo", tryb: "" }));
    const inPlans = !markingsHidden && !areaFocusActive() && countryStatus && planned.has(key(place))
      && (!visited || rowInSavedPreset({ kategoria: "panstwo", tryb: "plan" }));
    const warning = visibility.warnings && !visited && warningCountries.has(place.code);
    if (active || inPlans || place === hovered || warning) {
      ctx.fillStyle = active || inPlans ? usesPlannedColour(savedPlaces.get(key(place))) ? planColor : visitColor
        : place === hovered ? "#eee5fb" : themeMapColour('#fae1e6');
      ctx.fill(place.path, "evenodd");
    }
    ctx.strokeStyle = active ? visitPinColour(usesPlannedColour(savedPlaces.get(key(place)))) : "#8b8498";
    ctx.stroke(place.path);
  }
  drawAreaFocusOverlay();
  if(typeof drawPersonalFallback==='function')drawPersonalFallback(ctx,s);
  ctx.restore();
  }
  ctx.restore();
  positionCustomPins();

}

function scheduleDraw() {
  if (!frame) frame = requestAnimationFrame(draw);
}

function findAt(x, y) {
  const position=fallbackPosition(x,y);
  if (!focusContains(position)) return focusNeighborAt(position);
  let [px, py] = world(x, y);
  if(layout.horizontal_map_wrapping!=='off'&&!areaFocusActive())px=((px%1000)+1000)%1000;
  ctx.save();
  ctx.resetTransform();
  const hit = (place) => worldPlaceVisible(place) && ctx.isPointInPath(place.path, px, py, "evenodd");
  const place = (activePreset === "continents" && !areaFocusActive() ? places.kontynent : places.panstwo).find(hit);
  ctx.restore();
  return place;
}

function showHover(place, x, y) {
  if (place && areaFocusActive() && Number.isFinite(x) && Number.isFinite(y)) {
    const position = hasInteractiveMap() ? cityMap.unproject([x, y]).wrap().toArray() : fallbackPosition(x,y);
    if (!focusContains(position) && !place.focusNeighbor) place = null;
  }
  if (hovered !== place) {
    hovered = place;
    scheduleDraw();
  }
  canvas.classList.toggle("target", Boolean(place));
  if (!place) {
    tooltip.hidden = true;
    return;
  }
  const warning = place.category === "panstwo" && visibility.warnings && warningCountries.has(place.code);
  const label = displayPlaceName(place) + (marked.has(key(place)) ? tr(" · odwiedzone", " · visited")
    : planned.has(key(place)) ? tr(" · w planach", " · planned") : "") +
    (warning ? tr(" · ostrzeżenie poziomu 4", " · Level 4 travel advisory") : "");
  showMapTooltip(label, x, y, areaFocusActive() ? "" : placeReading(place));
}

function showMapTooltip(label, x, y, reading = "") {
  const stage = byId("map-stage");
  tooltip.textContent = label;
  if (reading) {
    const line = document.createElement("small");
    line.className = "place-reading";
    line.lang = "und-Latn";
    line.textContent = reading;
    tooltip.append(line);
  }
  tooltip.hidden = false;
  tooltip.style.left = Math.max(4, Math.min(x + 12, stage.clientWidth - tooltip.offsetWidth - 8)) + "px";
  tooltip.style.top = stage.offsetTop + Math.max(4, y - 34) + "px";
}

function zoomAt(factor, x, y) {
  const previousZoom = view.zoom;
  const before = world(x, y);
  view.zoom = 2 ** clampZoom(Math.log2(view.zoom * factor), mapZoomRange);

  const after = world(x, y);
  view.x += before[0] - after[0];
  view.y += before[1] - after[1];
  keepInBounds();
  showHover(null);
  updateControls();
  scheduleDraw();
}

function updateControls() {
  updateMapScale();
  if (hasInteractiveMap()) {
    byId("zoom-out").disabled = cityMap.getZoom() <= cityMap.getMinZoom() + 1e-6;
    byId("zoom-in").disabled = cityMap.getZoom() >= cityMap.getMaxZoom();
    return;
  }
  byId("zoom-out").disabled = view.zoom <= 2 ** mapZoomRange.min;
  byId("zoom-in").disabled = view.zoom >= 2 ** mapZoomRange.max;
}

function coordinates(event) {
  const r = canvas.getBoundingClientRect();
  return [event.clientX - r.left, event.clientY - r.top];
}

canvas.addEventListener("wheel", (event) => {
  if (!event.deltaY) return;
  event.preventDefault();
  zoomAt(event.deltaY < 0 ? 1.23 : 1 / 1.23, ...coordinates(event));
}, { passive: false });

canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("pointerdown", (event) => {
  if (![0, 2].includes(event.button) || pointers.size >= 2) return;
  const [x, y] = coordinates(event);
  if (!pointers.size) dragged = false;
  else dragged = true;
  pointers.set(event.pointerId, { x, y, startX: x, startY: y });
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  const [x, y] = coordinates(event);
  const previous = pointers.get(event.pointerId);
  if (!previous) {
    if (!pointers.size && event.pointerType === "mouse") showHover(findAt(x, y), x, y);
    return;
  }
  if (Math.hypot(x - previous.startX, y - previous.startY) > 5) { dragged = true; lastRightMapClick = undefined; }
  if (!dragged) return;
  canvas.classList.add("dragging");
  const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
  if (other) {
    view.x -= (x - previous.x) / (2 * scale());
    view.y -= (y - previous.y) / (2 * scale());
    const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
    if (oldDistance > 0) zoomAt(Math.hypot(x - other.x, y - other.y) / oldDistance, (x + other.x) / 2, (y + other.y) / 2);
  } else {
    view.x -= (x - previous.x) / scale();
    view.y -= (y - previous.y) / scale();
  }
  previous.x = x;
  previous.y = y;
  keepInBounds();
  showHover(null);
  scheduleDraw();
});

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (!dragged && event.type === "pointerup") {
    const position = coordinates(event);
    const place = ["continents", "countries", "regions"].includes(activePreset) || isSavedPreset() ? findAt(...position) : null;
    selectMapPlace(event, place, fallbackPosition(...position));
  }
  if (!pointers.size) {
    canvas.classList.remove("dragging");
  }
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("lostpointercapture", endPointer);
canvas.addEventListener("pointerleave", () => showHover(null));
function mapQueryPoint(point) {
  // Plain {x, y} is treated as options by MapLibre, querying the entire viewport.
  return Array.isArray(point) ? point : [point.x, point.y];
}
function isTouchMapEvent(event) {
  return event.pointerType === 'touch' || Boolean(event.sourceCapabilities?.firesTouchEvents) || /^touch/.test(event.type || '');
}
function selectMapPlace(event, place, position) {
  if ((event.button !== 0 && !isTouchMapEvent(event)) || /cancel$/.test(event.type || '')) return;
  if (placePinAt(event, position)) return;
  if(place?.category==='pinezka'&&place.pin){openPinEditor(place.pin,true);return;}
  if (place?.focusNeighbor) { selectFocusArea(place); return; }
  if (focusDetailedActive() && !(areaFocus.area?.category==='miasto'&&place?.id===areaFocus.place?.id)) {
    if (areaFocus.selecting && place) consumeFocusSelection(place);
    return;
  }
  if (!place) return;
  if (event.shiftKey) { lastRightMapClick = undefined; quicklyRemovePlace(place); }
  else if (event.ctrlKey) { lastRightMapClick = undefined; planPlace(place); }
  else {
    const now = performance.now();
    if (!isTouchMapEvent(event) && lastRightMapClick?.key === key(place) && now - lastRightMapClick.time < 500) {
      lastRightMapClick = undefined;
      planPlace(place);
    } else {
      lastRightMapClick = isTouchMapEvent(event) ? undefined : { key: key(place), time: now };
      queuePlaceClick(place, () => openPlace(place));
    }
  }
}

// MapLibre handles left-button navigation itself; right dragging is navigation too.
function bindMapPointerNavigation(element, pan, select, bothButtons = false, nativeTouch = false) {
  let gesture;
  const touches = new Set();
  element.addEventListener("contextmenu", (event) => event.preventDefault());
  element.addEventListener("pointerdown", (event) => {
    if ((typeof nativeTouch === 'function' ? nativeTouch() : nativeTouch) && event.pointerType === 'touch') {
      touches.add(event.pointerId);
      if (touches.size > 1) { if (gesture) gesture.dragged = true; return; }
      gesture = {id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,dragged:false,touch:true,sequence:mapTouchSequence};
      return;
    }
    if (event.button !== 2 && !(bothButtons && event.button === 0)) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, dragged: false };
    lastRightMapClick = event.button === 0 ? undefined : lastRightMapClick;
    element.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  element.addEventListener("pointermove", (event) => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 5) gesture.dragged = true;
    if (gesture.touch) return; // Let MapLibre combine touch pan/pinch gestures.
    if (!gesture.dragged) return;
    lastRightMapClick = undefined;
    pan(event.clientX - gesture.x, event.clientY - gesture.y);
    gesture.x = event.clientX; gesture.y = event.clientY;
    showHover(null);
  });
  element.addEventListener("pointerup", (event) => {
    touches.delete(event.pointerId);
    if (!gesture || gesture.id !== event.pointerId) return;
    const click = !gesture.dragged && (!gesture.touch || gesture.sequence === mapTouchSequence)
      && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) <= 5;
    gesture = undefined;
    if (click && bothButtons && event.button === 0) select(event);
  });
  for (const name of ["pointercancel", "lostpointercapture"]) element.addEventListener(name, event => { touches.delete(event.pointerId);gesture = undefined; });
}
function changePresetZoom(direction) {
  if (hasInteractiveMap()) {
    const zoom = clampZoom(cityMap.getZoom() + 0.5 * direction, mapZoomRange);
    cityMap.easeTo({ zoom, duration: 160 });
  } else {
    const { w, h } = size();
    zoomAt(2 ** (0.4 * direction), w / 2, h / 2);
  }
}

byId("zoom-in").addEventListener("click", () => changePresetZoom(1));
byId("zoom-out").addEventListener("click", () => changePresetZoom(-1));
function resetMapView() {
  if (areaFocusActive() && cityMap) {
    fitFocusedArea();
    return;
  }
  const zoom = presetZoom(presets[activePreset]);
  if (hasInteractiveMap()) {
    cityMap.jumpTo({ zoom });
    return;
  }
  view.zoom = 2 ** zoom;
  showHover(null);
  updateControls();
  scheduleDraw();
}
new ResizeObserver(() => {
  if (byId("map-view").hidden) return;
  if (areaFocusActive() && cityMap) fitFocusedArea(true);
    else {cityMap?.resize();syncWorldCameraBounds();}
  updateControls();
  scheduleDraw();
}).observe(byId("map-stage"));

function updateSidebar(focusKey) {
  byId("continent-count").textContent = places.kontynent.filter((place) => marked.has(key(place))).length;
  byId("country-count").textContent = places.panstwo.filter((p) => marked.has(key(p))).length;
  const visits = savedRows.filter((row) => row.tryb !== "plan");
  const cityVisits = visits.filter((row) => row.kategoria === "miasto");
  byId("capital-city-count").textContent = new Set(cityVisits.filter((row) => isCapitalCity(row.id)).map((row) => row.id)).size;
  byId("city-count").textContent = cityVisits.filter((row) => !row.id.startsWith("simc:")).length;
  byId("settlement-count").textContent = cityVisits.length;
  byId("region-count").textContent = visits.filter((row) => row.kategoria === "rejon" && (row.level || adminRegions.get(row.id)?.level) !== "subregion").length;
  byId("subregion-count").textContent = visits.filter((row) => row.kategoria === "rejon" && (row.level || adminRegions.get(row.id)?.level) === "subregion").length;
  byId("visited-count").textContent = visits.filter((row) => row.kategoria !== "kontynent").length;
  byId("visited-only-count").textContent = savedRows.filter((row) => rowInSavedPreset(row, "visited-only")).length;
  byId("planned-only-count").textContent = savedRows.filter((row) => rowInSavedPreset(row, "planned-only")).length;
  const query = normalize(search.value.trim());
  const empty = byId("empty");
  byId("list-title").hidden = !query;
  results.replaceChildren();
  if (!query) {
    empty.hidden = true;
    if (focusKey) search.focus({ preventScroll: true });
    return;
  }
  const all=[...places.panstwo,...places.kontynent,...places.miasto,...adminRegions.values(),...polishCities.values(),...majorCities.values(),...capitalRecords.values(),
    ...pinMarkers.map(({pin})=>({id:pin.id,category:'pinezka',name:pin.nazwa,pin,getPosition:()=>pin.position}))];
  const localMatches = all.filter((place) => normalize([place.name, place.original, place.region, place.searchText, basePlaceName(place)].filter(Boolean).join(" ")).includes(query));
  const countryIds = new Map(places.panstwo.map(({ code, id }) => [code, id]));
  const visitedCountries = new Set(visits.flatMap((row) =>
    row.kategoria === "panstwo" ? [row.id] : row.panstwo_id ? [row.panstwo_id] : []));
  const wasInCountry = (place) => visitedCountries.has(countryIds.get(place.country));
  const relevance = (place) => {
    const name = normalize(place.name);
    return name === query ? 0 : name.startsWith(query) ? 1 : 2;
  };
  const candidates = [...new Map([...localMatches, ...placeSearchResults]
    .map((place) => [key(place), { ...place, navigateOnly: true }])).values()];
  candidates.sort((a, b) => relevance(a) - relevance(b)
    || Number(wasInCountry(b)) - Number(wasInCountry(a))
    || Number(savedPlaces.has(key(b))) - Number(savedPlaces.has(key(a)))
    || Number(b.id.startsWith("prg:")) - Number(a.id.startsWith("prg:")));
  const matches = [];
  const settlements = new Map();
  const municipalCities = new Map(candidates
    .filter((place) => place.id.startsWith("prg:") && place.major)
    .map((place) => [normalize(place.name), place.getPosition?.()]));
  for (const place of candidates) {
    const position = place.getPosition?.();
    const label = normalize(place.name);
    if (place.category === "rejon" && place.level === "subregion" && place.country === "PL") {
      const city = municipalCities.get(label);
      if (city && position && Math.abs(position[0] - city[0]) < .02 && Math.abs(position[1] - city[1]) < .02) continue;
    }
    if (place.category === "miasto") {
      const others = settlements.get(label) || [];
      if (position && others.some(({ id, country, position: other }) =>
        (!country || !place.country || country === place.country)
        && !(id.startsWith("simc:") && place.id.startsWith("simc:"))
        && !(id.startsWith("prg:") && place.id.startsWith("prg:"))
        && Math.abs(position[0] - other[0]) < .10 && Math.abs(position[1] - other[1]) < .065)) continue;
      if (position) {
        others.push({ id: place.id, country: place.country, position });
        settlements.set(label, others);
      }
    }
    matches.push(place);
    if (matches.length === 50) break;
  }
  let focusTarget;
  for (const place of matches) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const label = document.createElement("span");
    const icon = document.createElement("strong");
    const active = marked.has(key(place));
    const inPlans = !active && planned.has(key(place));
    button.className = "result";
    button.type = "button";
    label.textContent = displayPlaceName(place);
    appendPlaceReading(label, place);
    if (place.region || inPlans) {
      const region = document.createElement("small");
      region.textContent = [displayRegionName(place), inPlans ? tr("W planach", "Planned") : ""].filter(Boolean).join(" · ");
      label.append(region);
    }
    icon.textContent = inPlans ? "◇" : active ? "✓" : place.navigateOnly ? "↗" : "+";
    icon.classList.toggle("planned-icon", inPlans);
    icon.setAttribute("aria-hidden", "true");
    button.append(label, icon);
    const select = () => {
      if(areaFocusActive()&&!focusPlaceAllowed(place))leaveAreaFocus();
      if(place.navigateOnly){
        if(areaFocus.selecting)setAreaSelection(false);
        locateSearchPlace(place);
        if(place.category==='pinezka')openPinEditor(place.pin,true);
        else openPlace(place,{focus:true,fromSearch:true});
        return;
      }
      if(place.category==='pinezka'){openPinEditor(place.pin,true);return;}
      if (consumeFocusSelection(place)) return;
      if (savedPlaces.has(key(place))) {
        if (place.category === "rejon" && place.getPosition) {
          cityMap?.jumpTo({ center: place.getPosition(), zoom: clampZoom(place.level === "subregion" ? 7 : 6, mapZoomRange) });
        }
        openPlace(place, { focus: true });
        return;
      }
      if (place.category === "rejon") {
        const preset = presets[place.level === "subregion" ? "subregions" : "regions"];
        cityMap.jumpTo({ center: place.getPosition(), zoom: clampZoom(6, preset) });
      }
      if (place.capital) {
        cityMap?.jumpTo({ center: place.getPosition(), zoom: presetZoom(presets[activePreset]) });
      }
      if (place.category === "panstwo") {
        const zoom = clampZoom(1, presets.countries);
        if (hasInteractiveMap()) {
          cityMap.jumpTo({ center: cityPosition(place.x, place.y), zoom });
        } else {
          Object.assign(view, { x: place.x, y: place.y, zoom: 2 ** zoom });
          updateControls();
          scheduleDraw();
        }
      }
      openPlace(place, { focus: true });
    };
    button.addEventListener("click", (event) => {
      if (event.shiftKey) quicklyRemovePlace(place);
      else if (event.ctrlKey) planPlace(place, true);
      else if (place.navigateOnly || !event.detail) select();
      else queuePlaceClick(place, select);
    });
    if (!place.navigateOnly) button.addEventListener("dblclick", (event) => {
      if (!event.shiftKey) planPlace(place, true);
    });
    if (focusKey === key(place)) focusTarget = button;
    item.append(button);
    results.append(item);
  }
  if (focusKey) (focusTarget || search).focus({ preventScroll: true });
  empty.textContent = placeSearchPending ? tr("Wyszukiwanie…", "Searching…") : tr("Brak wyników.", "No results.");
  empty.hidden = matches.length > 0;
}

function queuePlaceClick(place, select) {
  if (consumeFocusSelection(place)) return;
  if (pendingMapClick) {
    if (pendingMapClick.key === key(place)) return;
    clearTimeout(pendingMapClick.timer);
    pendingMapClick.select();
    pendingMapClick = undefined;
  }
  select();
}

function cancelPlaceClick(place) {
  if (pendingMapClick?.key === key(place)) {
    clearTimeout(pendingMapClick.timer);
    pendingMapClick = undefined;
  }
}

function planPlace(place, focus = false) {
  cancelPlaceClick(place);
  openPlace(place, { planning: true, focus });
}

function updatePlaceLabels() {
  updateUncertainDateLabels();
  if (!editedPlace) return;
  byId("place-details-title").textContent = displayPlaceName(editedPlace.place);
  const reading = byId("place-details-reading");
  reading.textContent = areaFocusActive() ? "" : placeReading(editedPlace.place);
  reading.hidden = !reading.textContent;
  for (const button of placeVisitDates.querySelectorAll(".repeat-visit-remove")) {
    labelRepeatVisitRemove(button);
  }
  byId("place-date-label").textContent = placePlanned.checked
    ? tr("Przyjazd", "Arrival") : tr("Data przyjazdu", "Arrival date");
  byId("place-departure-label").textContent = placePlanned.checked ? tr("Odjazd", "Departure") : tr("Data odjazdu", "Departure date");
  byId("place-rating-label").textContent = placePlanned.checked
    ? tr("Chęć odwiedzenia (1–10)", "How much you want to visit (1–10)") : tr("Ocena wizyty (1–10)", "Visit rating (1–10)");
}

function dateIsUncertain(row) {
  return row?.data_niepewna === true || row?.data_niepewna === "1";
}

function uncertaintyPrefix(text, row) {
  return text && dateIsUncertain(row) ? "~" + text : text;
}

function bindUncertainDate(date, checkbox, prefix) {
  date.uncertaintyInput = checkbox;
  date.syncUncertainty = () => { prefix.hidden = !(date.value && checkbox.checked); };
  date.addEventListener("input", date.syncUncertainty);
  checkbox.addEventListener("change", date.syncUncertainty);
  date.syncUncertainty();
}

function updateUncertainDateLabels() {
  for(const text of document.querySelectorAll("[data-repeat-status]"))text.textContent=tr("Zaplanowane","Planned");
  for (const label of document.querySelectorAll(".visit-arrival-label")) label.textContent = tr("Data przyjazdu", "Arrival date");
  for (const label of document.querySelectorAll(".visit-departure-label")) label.textContent = tr("Data odjazdu", "Departure date");
  for (const text of document.querySelectorAll("[data-uncertain-date-label]")) text.textContent = tr("Około", "Approximate");
  for (const label of document.querySelectorAll(".uncertain-date-option")) label.title = tr("Data niepewna", "Uncertain date");
}

function readVisitDates(container) {
  return [...container.querySelectorAll('input[data-visit-id]')].map((date) => ({
    id: date.dataset.visitId, data: dateInputValue(date), data_niepewna: date.uncertaintyInput.checked,
    data_konca: date.departureInput?dateInputValue(date.departureInput):'', data_konca_niepewna: date.departureInput?.uncertaintyInput.checked || false,
    ...(date.modeExplicit?{tryb:date.modeInput.checked?"plan":""}:{}),
    ...(date.attractionEditor?.attractions.length ? { atrakcje: date.attractionEditor.attractions } : {}),
    ...(date.photoEditor?.photos.length ? { zdjecia: date.photoEditor.photos } : {}),
  }));
}
function dateInputValue(input){return typeof parseTravelDate==='function'?(parseTravelDate(input.value)??input.value):input.value;}

bindUncertainDate(placeDate, placeDateUncertain, byId("place-date-approx"));
bindUncertainDate(pinDate, pinDateUncertain, byId("pin-date-approx"));
bindUncertainDate(placeDeparture, placeDepartureUncertain, byId("place-departure-approx"));
bindUncertainDate(pinDeparture, pinDepartureUncertain, byId("pin-departure-approx"));

function bindVisitRange(arrival, departure) {
  arrival.syncDepartureRange = () => { departure.min = arrival.value; };
  arrival.addEventListener("input", arrival.syncDepartureRange);
  arrival.syncDepartureRange();
}
bindVisitRange(placeDate, placeDeparture);
bindVisitRange(pinDate, pinDeparture);

function visitDateField(date, labelText, approximate, labelClass) {
  const field = document.createElement("div");
  const label = document.createElement("label");
  label.htmlFor = date.id;
  label.className = "visit-date-label " + labelClass;
  label.textContent = labelText;
  const line = document.createElement("div");
  line.className = "visit-date-line";
  const value = document.createElement("span");
  value.className = "visit-date-value";
  const prefix = document.createElement("span");
  prefix.textContent = "~";
  prefix.setAttribute("aria-hidden", "true");
  const uncertainLabel = document.createElement("label");
  uncertainLabel.className = "uncertain-date-option";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = dateIsUncertain({ data_niepewna: approximate });
  const text = document.createElement("span");
  text.dataset.uncertainDateLabel = "";
  text.textContent = tr("Około", "Approximate");
  uncertainLabel.append(checkbox, text);
  value.append(prefix, date);
  line.append(value, uncertainLabel);
  bindUncertainDate(date, checkbox, prefix);
  field.append(label, line);
  return field;
}

function labelRepeatVisitRemove(button) {
  button.title = tr("Usuń wizytę", "Remove visit");
  button.setAttribute("aria-label", button.title);
}

function appendVisitDate({ id = crypto.randomUUID(), data = "", data_niepewna = "", data_konca = "", data_konca_niepewna = "", tryb, atrakcje = [], zdjecia = [] } = {}, container = placeVisitDates, addButton = addPlaceVisit, expanded = false) {
  const entry = document.createElement("div");
  entry.className = "repeat-visit-entry";
  const disclosure = document.createElement("details");
  disclosure.className = "repeat-visit";
  disclosure.open = expanded;
  const summary = document.createElement("summary");
  const row = document.createElement("div");
  row.className = "place-return-visit";
  const pair = document.createElement("div");
  pair.className = "visit-date-pair";
  const date = document.createElement("input");
  date.type = "date";
  date.id = "place-visit-" + id;
  date.dataset.visitId = id;
  date.max = placeDate.max;
  date.required = true;
  date.value = data;
  const departure = document.createElement("input");
  departure.type = "date";
  departure.id = "place-departure-" + id;
  departure.max = placeDate.max;
  departure.value = data_konca;
  date.departureInput = departure;
  bindVisitRange(date, departure);
  pair.append(visitDateField(date, tr("Data przyjazdu", "Arrival date"), data_niepewna, "visit-arrival-label"),
    visitDateField(departure, tr("Data odjazdu", "Departure date"), data_konca_niepewna, "visit-departure-label"));
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "repeat-visit-remove";
  remove.textContent = "×";
  labelRepeatVisitRemove(remove);
  remove.addEventListener("click", () => {
    date.photoEditor.dispose();
    entry.remove();
    addButton.disabled = false;
    addButton.focus();
  });
  const planningLabel=document.createElement('label');planningLabel.className='repeat-visit-planning';
  const planning=document.createElement('input');planning.type='checkbox';planning.checked=tryb==='plan' || tryb===undefined && container===placeVisitDates && placePlanned.checked;
  const planningText=document.createElement('span');planningText.textContent=tr('Zaplanowane','Planned');planningText.dataset.repeatStatus='';planningLabel.append(planning,planningText);
  date.modeInput=planning;date.modeExplicit=tryb!==undefined;date.required=!planning.checked;
  planning.addEventListener('change',()=>{date.modeExplicit=true;date.required=!planning.checked;});
  row.append(pair, planningLabel);
  const attractions = document.createElement("div");
  attractions.id = "visit-attractions-" + id;
  date.attractionEditor = {};
  mountAttractions(attractions, date.attractionEditor, atrakcje);
  row.append(attractions);
  const photos = document.createElement("div");
  photos.className = "photo-picker repeat-visit-photos";
  date.photoEditor = {};
  date.photoEditor.dispose = photoPicker(photos, date.photoEditor, zdjecia);
  row.append(photos);
  const updateSummary = () => {
    const arrival = parseTravelDate(date.value);
    summary.textContent = arrival ? uncertaintyPrefix(formatTravelDate(arrival), {data_niepewna: date.uncertaintyInput.checked})
      : tr("Kolejna wizyta", "Additional visit");
  };
  row.addEventListener("input", updateSummary);
  row.addEventListener("invalid", () => { disclosure.open = true; }, true);
  updateSummary();
  disclosure.append(summary, row);
  entry.append(disclosure, remove);
  container.append(entry);
  addButton.disabled = container.childElementCount >= 100;
  return date;
}

function resetVisitDates(container) {
  for (const date of container.querySelectorAll("input[data-visit-id]")) date.photoEditor?.dispose();
  container.replaceChildren();
}

function visitPhotoUploads(container) {
  return [...container.querySelectorAll("input[data-visit-id]")].map((date) => date.photoEditor?.photoUpload);
}

function readAttractionNames(saved) {
  let names;
  try { names = Array.isArray(saved) ? saved : JSON.parse(saved || "[]"); } catch { names = []; }
  return Array.isArray(names) ? names.filter((name) => typeof name === "string") : [];
}

function mountAttractions(container, editor, saved, onChange = updateEditorSaveLabels) {
  editor.attractions = readAttractionNames(saved);

  container.classList.add("attraction-editor");
  const label = document.createElement("label");
  label.htmlFor = container.id + "-name";
  label.textContent = tr("Odwiedzone atrakcje", "Visited attractions");
  const list = document.createElement("ul");
  list.className = "attraction-chips";
  const entry = document.createElement("div");
  entry.className = "attraction-entry";
  const input = document.createElement("input");
  input.id = label.htmlFor;
  input.type = "text";
  input.autocomplete = "off";
  input.maxLength = 100;
  input.placeholder = tr("Nazwa atrakcji", "Attraction name");
  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary-action";
  add.textContent = tr("Dodaj", "Add");
  const status = document.createElement("p");
  status.className = "attraction-status";
  status.setAttribute("role", "status");
  entry.append(input, add);
  container.replaceChildren(label, list, entry, status);

  function draw() {
    list.replaceChildren();
    for (const [index, name] of editor.attractions.entries()) {
      const chip = document.createElement("li");
      const text = document.createElement("span");
      text.textContent = name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", tr("Usuń atrakcję ", "Remove attraction ") + name);
      remove.addEventListener("click", () => {
        editor.attractions.splice(index, 1);
        status.textContent = "";
        draw();
        (list.children[index]?.querySelector("button") || input).focus();
        onChange();
      });
      chip.append(text, remove);
      list.append(chip);
    }
    list.hidden = !editor.attractions.length;
  }
  function addAttraction() {
    const name = input.value.trim();
    if (!name) return;
    if (editor.attractions.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
      status.textContent = tr("Ta atrakcja jest już na liście.", "This attraction is already listed.");
    } else if (editor.attractions.length >= 50) {
      status.textContent = tr("Możesz dodać do 50 atrakcji.", "You can add up to 50 attractions.");
    } else {
      editor.attractions.push(name);
      input.value = "";
      status.textContent = "";
      draw();
      onChange();
    }
    input.focus();
  }
  add.addEventListener("click", addAttraction);
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    event.preventDefault();
    addAttraction();
  });
  input.addEventListener("input", () => { status.textContent = ""; });
  draw();
}

function fillPlaceFields(row, planning = false) {
  photoPicker(byId("place-photos"), editedPlace, row?.zdjecia);
  placePlanned.checked = row ? row.tryb === "plan" : planning;
  placeDate.value = row?.data || "";
  placeDateUncertain.checked = dateIsUncertain(row);
  placeDate.syncUncertainty();
  placeDeparture.value = row?.data_konca || "";
  placeDepartureUncertain.checked = dateIsUncertain({ data_niepewna: row?.data_konca_niepewna });
  placeDeparture.syncUncertainty();
  placeDate.syncDepartureRange();
  const rating = String(row?.ocena ?? "");
  placeRating.value = tr(rating.replace(".", ","), rating.replace(",", "."));
  placeRating.setCustomValidity("");
  placeNote.value = row?.notatka || "";
  mountAttractions(byId("place-attractions"), editedPlace, row?.atrakcje);
  resetVisitDates(placeVisitDates);
  addPlaceVisit.disabled = false;
  for (const visit of row?.kolejne_wizyty || []) appendVisitDate(visit);
  if(typeof mountPersonalEditor==='function')mountPersonalEditor('place',editedPlace.place);
  updatePlaceLabels();
}

function setPlaceEditorBusy(busy) {
  byId("place-fields").disabled = busy;
  placeSave.disabled = busy;
  placeRemove.disabled = busy;
}

async function openPlace(place, { planning = false, focus = false, fromJournal = false, fromSearch = false } = {}) {
  if (!ready) return;
  if (!fromJournal && !fromSearch && consumeFocusSelection(place)) return;
  if (editedPlace && key(editedPlace.place) === key(place)) {
    if (planning && !placePlanned.checked) {
      placePlanned.checked = true;
      savePlacePlanning();
    }
    if (focus) byId("place-details-title").focus({ preventScroll: true });
    return;
  }
  const requestId = ++editorRequest;
  if (!await closePlaceDetails() || !await closePinEditor() || requestId !== editorRequest) return;
  if(typeof ensurePersonalPlaces==='function')await ensurePersonalPlaces().catch(()=>{});
  if(requestId!==editorRequest)return;
  setMapSidebarOpen(true);
  const row = savedPlaces.get(key(place));
  const editor = { place, busy: false, smartTagsPending: !row,preview:fromSearch&&(!row||row.tryb==='auto'),fromSearch };
  editedPlace = editor;
  fillPlaceFields(row, planning);
  editor.initialSnapshot = JSON.stringify(readPlaceChange(false));
  updateEditorSaveLabels();
  syncEditorSidebar();
  placeRemove.hidden = !row;
  setPlaceEditorBusy(false);
  byId("place-details").hidden = false;
  byId("map-sidebar").scrollTop = 0;
  if (focus) byId("place-details-title").focus({ preventScroll: true });
  if (!editor.preview&&(!row || row.tryb === 'auto')) commitPlace(editor, { odwiedzone: true, planowane: planning, tylko_nowe: true });
}

async function closePlaceDetails(restoreFocus = false, discard = false) {
  if (!editedPlace) return true;
  const editor = editedPlace;
  if (!discard) {
    if (editor.closing) return editor.closing;
    editor.closing = (async () => {
      await visitQueue;
      await Promise.all([editor.photoUpload, ...visitPhotoUploads(placeVisitDates)]);
      if (editedPlace !== editor) return true;
      const change = readPlaceChange(false);
      if (JSON.stringify(change) !== editor.initialSnapshot) {
        if (!readPlaceChange(true)) return false;
        if (!await commitPlace(editor, change)) return false;
      }
      return closePlaceDetails(restoreFocus, true);
    })();
    try { return await editor.closing; }
    finally { editor.closing = undefined; }
  }
  const focusKey = restoreFocus ? key(editedPlace.place) : null;
  editedPlace = undefined;
  byId("place-details").hidden = true;
  syncEditorSidebar();
  if (focusKey) updateSidebar(focusKey);
  return true;
}

function syncEditorSidebar() {
  const panel = byId("map-sidebar");
  const open = Boolean(editedPlace || editedPin);
  if (open && !panel.classList.contains("editor-open")) editorSidebarScroll = panel.scrollTop;
  panel.classList.toggle("editor-open", open);
  const searching=typeof locatedSearch!=='undefined'&&Boolean(search.value.trim()&&(locatedSearch.place||editedPlace?.fromSearch||editedPin?.fromSearch));
  panel.classList.toggle('search-active',searching);
  panel.classList.toggle('search-located',searching&&normalize(search.value.trim())===locatedSearch.query);
  byId("map-places").hidden = open&&!searching;
  if (!open) panel.scrollTop = editorSidebarScroll;
}

function setPinPlacement(active) {
  if (active && areaFocus.selecting) setAreaSelection(false);
  pinPlacement = active;
  byId("map-stage").classList.toggle("pin-placement", active);
  byId("pin-placement-hint").hidden = !active;
  addPinButton.setAttribute("aria-pressed", String(active));
}

function placePinAt(event, position) {
  if (areaFocus.selecting || areaFocus.loading) return false;
  if (!ready || (!pinPlacement && !event.altKey)) return false;
  if (!focusContains(position)) return true;
  if (pendingMapClick) clearTimeout(pendingMapClick.timer);
  pendingMapClick = undefined;
  setPinPlacement(false);
  showHover(null);
  openPinEditor({ id: crypto.randomUUID(), position, nazwa: "", opis_dlugi: "", kolor: "" }, false);
  return true;
}

function positionCustomPins() {
  if (workspace.hidden) return;
  const pinParent = hasInteractiveMap() ? cityMap.getCanvasContainer() : byId('map-stage');
  if (pinLayerElement.parentElement !== pinParent) pinParent.append(pinLayerElement);
  const draft = editedPin && !editedPin.saved;
  if (!draft) pinDraft.hidden = true;
  if (!pinMarkers.length && !draft) {if(typeof clusterCustomPins==='function')clusterCustomPins([]);return;}
  const width = pinLayerElement.clientWidth;
  const height = pinLayerElement.clientHeight;
  const interactive = hasInteractiveMap();
  const showSavedPins = !markingsHidden && (areaFocusActive() || isSavedPreset());
  const markers = draft ? [...pinMarkers, { pin: editedPin.pin, element: pinDraft }] : pinMarkers;
  const clusterCandidates = [];
  for (const { pin, element } of markers) {
    const isDraft = element === pinDraft;
    if ((!isDraft && (!showSavedPins || (!areaFocusActive() && !rowInSavedPreset(pin)))) || !focusContains(pin.position)) {
      element.hidden = true;
      continue;
    }
    const [lon, lat] = pin.position;
    let x, y;
    if (interactive) ({ x, y } = cityMap.project(nearestWorldPosition(pin.position)));
    else {
      const [px,py]=project(lon,lat),copy=layout.horizontal_map_wrapping!=='off'&&!areaFocusActive()?1000*Math.round((view.x-px)/1000):0;
      [x,y]=screen(px+copy,py);
    }
    const visible = x >= -26 && x <= width + 26 && y >= -29 && y <= height + 29;
    element.hidden = !visible;
    if (visible) element.style.transform = `translate(${x}px, ${y - 10.5}px) translate(-50%, -50%)`;
    if (interactive && !isDraft) clusterCandidates.push({ pin, element, x, y, visible });
  }
  if(typeof clusterCustomPins==='function')clusterCustomPins(clusterCandidates);
}

function renderCustomPins(rows) {
  tooltip.hidden = true;
  pinMarkers = rows.map((row) => {
    const pin = { ...row, position: [Number(row.lon), Number(row.lat)] };
    const element = document.createElement("button");
    const glyph = document.createElement("span");
    element.type = "button";
    element.className = "map-pin";
    element.setAttribute("aria-label", pin.nazwa);
    element.style.setProperty("--pin-color", pin.kolor || "var(--default-pin-colour)");
    glyph.className = "pin-glyph";
    glyph.setAttribute("aria-hidden", "true");
    element.append(glyph);
    const showName = () => {
      const marker = element.getBoundingClientRect();
      const overlay = pinLayerElement.getBoundingClientRect();
      showMapTooltip(pin.nazwa, marker.left - overlay.left + marker.width / 2, marker.top - overlay.top + marker.height / 2);
    };
    const hideName = () => { tooltip.hidden = true; };
    element.addEventListener("mouseenter", showName);
    element.addEventListener("mouseleave", hideName);
    element.addEventListener("focus", showName);
    element.addEventListener("blur", hideName);
    const selectPin = (event) => {
      if (event.shiftKey) {
        const visitCount = 1 + (pin.kolejne_wizyty?.length || 0);
        if (visitCount > 1 && !window.confirm(tr(
          `${pin.nazwa} — liczba zapisanych wizyt: ${visitCount}. Czy usunąć je wszystkie?`,
          `${pin.nazwa} has ${visitCount} saved visits. Delete them all?`,
        ))) return;
        const editor = editedPin?.pin.id === pin.id ? editedPin : { pin };
        saveCustomPin({ usun: true }, editor);
      } else if (!placePinAt(event, pin.position)) openPinEditor(pin, true);
    };
    element.addEventListener("click", (event) => { event.stopPropagation();if (event.detail === 0) selectPin(event); });
    bindMapPointerNavigation(element, (dx, dy) => {
      if (hasInteractiveMap()) cityMap.panBy([-dx, -dy], { duration: 0 });
      else { view.x -= dx / scale(); view.y -= dy / scale(); keepInBounds(); scheduleDraw(); }
    }, selectPin, true, hasInteractiveMap);
    element.addEventListener("dblclick", (event) => event.stopPropagation());
    return { pin, element };
  });
  pinLayerElement.replaceChildren(...pinMarkers.map(({ element }) => element), pinDraft);
  positionCustomPins();
  document.dispatchEvent(new Event("atlas-pins-change"));
}

function updatePinTitle() {
  updateUncertainDateLabels();
  if (!editedPin) return;
  for (const button of pinVisitDates.querySelectorAll(".repeat-visit-remove")) labelRepeatVisitRemove(button);
  byId("pin-details-title").textContent = editedPin.saved ? editedPin.pin.nazwa : tr("Nowa pinezka", "New pin");
}

async function openPinEditor(pin, saved) {
  const requestId = ++editorRequest;
  if (!await closePlaceDetails() || (editedPin?.pin.id !== pin.id && !await closePinEditor()) || requestId !== editorRequest) return;
  if(typeof ensurePersonalPlaces==='function')await ensurePersonalPlaces().catch(()=>{});
  if(requestId!==editorRequest)return;
  setMapSidebarOpen(true);
  if (editedPin?.pin.id !== pin.id) {
    editedPin = { pin, saved, busy: false,fromSearch:typeof locatedSearch!=='undefined'&&locatedSearch.place?.category==='pinezka'&&locatedSearch.place.id===pin.id };
    editedPin.usesDefaultColour = !pin.kolor;
    photoPicker(byId("pin-photos"), editedPin, pin.zdjecia);
    pinName.value = pin.nazwa;
    pinName.setCustomValidity("");
    pinLong.value = pin.opis_dlugi || "";
    mountAttractions(byId("pin-attractions"), editedPin, pin.atrakcje);
    pinDate.value = pin.data || "";
    pinDateUncertain.checked = dateIsUncertain(pin);
    pinDate.syncUncertainty();
    pinDeparture.value = pin.data_konca || "";
    pinDepartureUncertain.checked = dateIsUncertain({ data_niepewna: pin.data_konca_niepewna });
    pinDeparture.syncUncertainty();
    pinDate.syncDepartureRange();
    resetVisitDates(pinVisitDates);
    addPinVisit.disabled = false;
    for (const visit of pin.kolejne_wizyty || []) appendVisitDate(visit, pinVisitDates, addPinVisit);
    pinColor.value = pin.kolor || layout.pin_default_color || layout.visited_color || defaultVisitColours.visited_color;
    pinRemove.hidden = !saved;
    setPinEditorBusy(false);
    updatePinTitle();
    if(typeof mountPersonalEditor==='function')mountPersonalEditor('pin',{category:'pinezka',id:pin.id});
    editedPin.initialSnapshot = JSON.stringify(readPinChange(false));
    updateEditorSaveLabels();
  }
  syncEditorSidebar();
  byId("pin-details").hidden = false;
  byId("map-sidebar").scrollTop = 0;
  pinDraft.style.setProperty("--pin-color", editedPin.usesDefaultColour ? "var(--default-pin-colour)" : pinColor.value);
  positionCustomPins();
  pinName.focus({ preventScroll: true });
}

async function closePinEditor(restoreFocus = false, discard = false) {
  if (!editedPin) return true;
  const editor = editedPin;
  if (!discard) {
    if (editor.closing) return editor.closing;
    editor.closing = (async () => {
      await visitQueue;
      await Promise.all([editor.photoUpload, ...visitPhotoUploads(pinVisitDates)]);
      if (editedPin !== editor) return true;
      const change = readPinChange(false);
      if (JSON.stringify(change) !== editor.initialSnapshot) {
        if (!readPinChange(true)) return false;
        if (!await saveCustomPin(change, editor)) return false;
      }
      return closePinEditor(restoreFocus, true);
    })();
    try { return await editor.closing; }
    finally { editor.closing = undefined; }
  }
  const marker = pinMarkers.find(({ pin }) => pin.id === editedPin.pin.id)?.element;
  editedPin = undefined;
  pinDraft.hidden = true;
  byId("pin-details").hidden = true;
  syncEditorSidebar();
  if (restoreFocus) (marker && !marker.hidden ? marker : addPinButton).focus({ preventScroll: true });
  return true;
}

function setPinEditorBusy(busy) {
  byId("pin-fields").disabled = busy;
  pinSave.disabled = busy;
  byId("cancel-pin").disabled = busy;
  pinRemove.disabled = busy;
}

function saveCustomPin(change, editor = editedPin) {
  if (!editor || editor.busy) return Promise.resolve(false);
  editor.busy = true;
  if (editedPin === editor) setPinEditorBusy(true);
  return visitQueue = visitQueue.then(async () => {
    status.textContent = "";
    try {
      const rows = await request("/api/pinezki", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editor.pin.id, pozycja: editor.pin.position, ...Object.fromEntries(Object.entries(change).filter(([name])=>name!=="personal")) }),
      });
      renderCustomPins(rows);
      if(change.personal)await savePersonalPlace({category:'pinezka',id:editor.pin.id},change.personal);
      visitUpdates?.postMessage("pins");
      if (editedPin !== editor) return true;
      if (change.usun) closePinEditor(true, true);
      else {
        editor.pin = pinMarkers.find(({ pin }) => pin.id === editor.pin.id).pin;
        editor.saved = true;
        pinDraft.hidden = true;
        pinRemove.hidden = false;
        updatePinTitle();
        editor.initialSnapshot = JSON.stringify(readPinChange(false));
      }
      return true;
    } catch {
      status.textContent = tr("Nie udało się zapisać pinezki.", "Could not save the pin.");
      return false;
    } finally {
      editor.busy = false;
      if (editedPin === editor) setPinEditorBusy(false);
    }
  });
}

addPinButton.addEventListener("click", (event) => {
  if (!ready) return;
  setPinPlacement(!pinPlacement);
  if (pinPlacement && event.detail === 0 && hasInteractiveMap()) cityMap.getCanvas().focus();
});
pinDraft.addEventListener("click", (event) => {
  if (event.shiftKey) closePinEditor(true, true);
  else pinName.focus({ preventScroll: true });
});
pinColor.addEventListener("input", () => {
  if (!editedPin) return;
  editedPin.usesDefaultColour = false;
  pinDraft.style.setProperty("--pin-color", pinColor.value);
});
byId("reset-pin-color").addEventListener("click", () => {
  if (!editedPin) return;
  editedPin.usesDefaultColour = true;
  syncVisitColours();
  positionCustomPins();
});
byId("close-pin-details").addEventListener("click", () => closePinEditor(true));
byId("cancel-pin").addEventListener("click", () => closePinEditor(true, true));
pinName.addEventListener("input", () => pinName.setCustomValidity(""));
function readPinChange(validate = true) {
  if(validate&&typeof normalizeDateInputs==='function'&&!normalizeDateInputs(byId('pin-form'))){byId('pin-form').reportValidity();return null;}
  const name = pinName.value.trim();
  if (validate && !name) {
    pinName.setCustomValidity(tr("Wpisz nazwę pinezki.", "Enter a name for the pin."));
    pinName.reportValidity();
    return null;
  }
  if (validate && !byId("pin-form").reportValidity()) return null;
  return {
    nazwa: name, opis_dlugi: pinLong.value, kolor: editedPin?.usesDefaultColour ? "" : pinColor.value, data: dateInputValue(pinDate), data_niepewna: pinDateUncertain.checked,
    data_konca: dateInputValue(pinDeparture), data_konca_niepewna: pinDepartureUncertain.checked,
    kolejne_wizyty: readVisitDates(pinVisitDates), zdjecia: editedPin?.photos || [],frequent:byId('pin-frequent')?.checked || false,
    atrakcje: editedPin?.attractions || [],
    personal:typeof personalValues==='function'?personalValues('pin'):undefined,
  };
}
byId("pin-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const editor = editedPin;
  await editor?.photoUpload;
  if (editedPin !== editor) return;
  await closePinEditor(true);
});
addPinVisit.addEventListener("click", () => appendVisitDate({}, pinVisitDates, addPinVisit, true).focus());
pinRemove.addEventListener("click", () => saveCustomPin({ usun: true }));

function commitPlace(editor, change) {
  if (editor.busy) return Promise.resolve(false);
  editor.busy = true;
  const restoreSaveFocus = editedPlace === editor && document.activeElement === placeSave;
  if (editedPlace === editor) setPlaceEditorBusy(true);
  return visitQueue = visitQueue.then(async () => {
    const saved = await saveVisit(editor.place, {...change, smart_new: Boolean(editor.smartTagsPending && change.data)});
    if (saved && change.data) editor.smartTagsPending = false;
    if(saved&&change.odwiedzone)editor.preview=false;
    editor.busy = false;
    if (editedPlace !== editor) return saved;
    setPlaceEditorBusy(false);
    const row = savedPlaces.get(key(editor.place));
    placeRemove.hidden = !row;
    if (row && change.tylko_nowe) {
      const photos = editor.photos;
      fillPlaceFields(row);
      photoPicker(byId("place-photos"), editor, photos);
    }
    if (saved) editor.initialSnapshot = JSON.stringify(readPlaceChange(false));
    updateEditorSaveLabels();
    if (saved && !change.odwiedzone) closePlaceDetails(true, true);
    else if (restoreSaveFocus && document.activeElement === document.body) placeSave.focus({ preventScroll: true });
    return saved;
  });
}

function quicklyRemovePlace(place) {
  if (consumeFocusSelection(place)) return;
  cancelPlaceClick(place);
  const placeKey = key(place);
  const row = savedPlaces.get(placeKey);
  if (!ready || !row) return;
  const editor = editedPlace && key(editedPlace.place) === placeKey ? editedPlace : { place };
  if (editor.busy) return;
  const visitCount = 1 + (row.kolejne_wizyty?.length || 0);
  if (visitCount > 1 && !window.confirm(tr(
    `${displayPlaceName(place)} — liczba zapisanych wizyt: ${visitCount}. Czy usunąć je wszystkie?`,
    `${displayPlaceName(place)} has ${visitCount} saved visits. Delete them all?`,
  ))) return;
  commitPlace(editor, { odwiedzone: false });
}

function savePlacePlanning() {
  updatePlaceLabels();
  const editor=editedPlace, planning=placePlanned.checked;
  if(!editor)return;
  visitQueue=visitQueue.then(async()=> {
    if(!await saveVisit(editor.place,{odwiedzone:true,planowane:planning}) && editedPlace===editor){
      placePlanned.checked=savedPlaces.get(key(editor.place))?.tryb==='plan';updatePlaceLabels();
    }
  });
}
placePlanned.addEventListener("change", savePlacePlanning);
placeDate.addEventListener('change', () => {
  if (layout.smart_planned !== 'off' && placeDate.value && placeDate.value > layout.current_date) {
    const changed=!placePlanned.checked;
    placePlanned.checked = true;
    if(changed)savePlacePlanning();else updatePlaceLabels();
    updateEditorSaveLabels();
  }
});
addPlaceVisit.addEventListener("click", () => appendVisitDate({}, placeVisitDates, addPlaceVisit, true).focus());
placeRating.addEventListener("input", () => placeRating.setCustomValidity(""));
function readPlaceChange(validate = true) {
  if(validate&&typeof normalizeDateInputs==='function'&&!normalizeDateInputs(placeForm)){placeForm.reportValidity();return null;}
  const rating = placeRating.value.trim().replace(",", ".");
  if (validate && rating) {
    const [whole, fraction = ""] = rating.split(".");
    const value = Number(whole);
    if (!/^[0-9]+(?:\.[0-9]+)?$/.test(rating) || value < 1 || value > 10 || (value === 10 && /[1-9]/.test(fraction))) {
      placeRating.setCustomValidity(tr("Wpisz liczbę od 1 do 10.", "Enter a number from 1 to 10."));
      placeRating.reportValidity();
      return null;
    }
  }
  if (validate && !placeForm.reportValidity()) return null;
  return {
    odwiedzone: true, planowane: placePlanned.checked, data: dateInputValue(placeDate), data_niepewna: placeDateUncertain.checked,
    data_konca: dateInputValue(placeDeparture), data_konca_niepewna: placeDepartureUncertain.checked,
    ocena: rating, notatka: placeNote.value, zdjecia: editedPlace?.photos || [],frequent:byId('place-frequent')?.checked || false,
    atrakcje: editedPlace?.attractions || [],
    personal:typeof personalValues==='function'?personalValues('place'):undefined,
    kolejne_wizyty: readVisitDates(placeVisitDates),
  };
}
placeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editedPlace) return;
  const editor = editedPlace;
  await Promise.all([editor.photoUpload, ...visitPhotoUploads(placeVisitDates)]);
  if (editedPlace !== editor) return;
  if(editor.preview){const change=readPlaceChange();if(!change||!await commitPlace(editor,change))return;}
  await closePlaceDetails(true);
});
byId("close-place-details").addEventListener("click", () => closePlaceDetails(true));
function updateEditorSaveLabels() {
  for (const [editor, read, button, close] of [
    [editedPlace, readPlaceChange, placeSave, "close-place-details"],
    [editedPin, readPinChange, pinSave, "close-pin-details"],
  ]) {
    if (!editor) continue;
    const dates = button === pinSave ? pinVisitDates : placeVisitDates;
    const dirty = editor.photoUploading || [...dates.querySelectorAll("input[data-visit-id]")].some((date) => date.photoEditor?.photoUploading)
      || JSON.stringify(read(false)) !== editor.initialSnapshot;
    button.removeAttribute("data-en");
    button.textContent = button === pinSave || dirty || editor.preview ? tr("Zapisz", "Save") : tr("Wyjdź", "Exit");
    byId(close).hidden = layout.editor_auto_close === "off";
  }
}
for (const form of [placeForm, byId("pin-form")]) {
  for (const type of ["input", "change", "click", "atlas-photo-change"]) {
    form.addEventListener(type, () => queueMicrotask(updateEditorSaveLabels));
  }
}

function dismissEditorOutside(event) {
  if (!editedPlace && !editedPin) return;
  if (layout.editor_auto_close === "off") return;
  if (event.target.closest?.("#map-sidebar, #diary-place-editor")) return;
  // Let quick removal discard the selected editor instead of racing its save.
  if (event.shiftKey && event.target.closest?.("#city-map, #map-pins, #atlas")) return;
  closePlaceDetails();
  closePinEditor();
}
document.addEventListener("pointerdown", dismissEditorOutside, { capture: true });
document.addEventListener("click", (event) => { if (!event.detail) dismissEditorOutside(event); }, { capture: true });
placeRemove.addEventListener("click", () => {
  if (editedPlace) commitPlace(editedPlace, { odwiedzone: false });
});

async function saveVisit(place, change) {
  const {personal,...visitChange}=change;
  status.textContent = "";
  const previousRows = savedRows;
  const previous = savedPlaces.get(key(place));
  const optimistic = !(change.tylko_nowe && previous) && (!previous || !change.odwiedzone || (previous.tryb === 'plan') !== Boolean(change.planowane));
  let confirmed = false;
  if (optimistic) {
    const rows = savedRows.filter(row => row.kategoria !== place.category || row.id !== place.id);
    if (change.odwiedzone) rows.push({...previous,kategoria:place.category,id:place.id,nazwa:place.name,
      panstwo_id:place.country,tryb:change.planowane?'plan':'',...Object.fromEntries(
        ['data','data_niepewna','data_konca','data_konca_niepewna','ocena','notatka','zdjecia','kolejne_wizyty']
          .filter(field => change[field] !== undefined).map(field => [field,change[field]]))});
    readMarked(rows);
    scheduleDraw();
  }
  try {
    const rows = await request("/api/odwiedzone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategoria: place.category, id: place.id, nazwa: place.name, panstwo: place.country,
        pozycja: change.odwiedzone ? place.getPosition?.() || undefined : undefined, ...visitChange }),
    });
    readMarked(rows);
    confirmed = true;
    if (typeof announceAccessibility === 'function') announceAccessibility(change.odwiedzone
      ? tr('Zapisano miejsce: ', 'Place saved: ') + place.name
      : tr('Usunięto miejsce: ', 'Place removed: ') + place.name);
    if(personal)await savePersonalPlace(place,personal);
    visitUpdates?.postMessage("updated");
    showHover(null);
    updateSidebar();
    scheduleDraw();
    return true;
  } catch {
    if (optimistic && !confirmed) { readMarked(previousRows); updateSidebar(); scheduleDraw(); }
    status.textContent = tr("Zapis CSV się nie powiódł. Zamknij plik w edytorze i spróbuj ponownie.", "Could not save the CSV. Close it in your editor and try again.");
    return false;
  }
}

function refreshMapVisits() {
  const refresh = visitQueue.then(async () => {
    readMarked(await request("/api/odwiedzone"));
    updateSidebar();
    scheduleDraw();
  });
  visitQueue = refresh.catch(() => {});
  return refresh;
}

visitUpdates?.addEventListener("message", (event) => {
  if (event.data === "reset") {
    location.reload();
    return;
  }
  if (event.data === "journal") return;
  if (event.data === "pins") {
    visitQueue = visitQueue.then(async () => renderCustomPins(await request("/api/pinezki"))).catch(console.error);
  } else {
    refreshMapVisits().catch(console.error);
    if (event.data === "photos") visitQueue = visitQueue.then(async () => renderCustomPins(await request("/api/pinezki"))).catch(console.error);
  }
});

tabs.forEach((tab) => tab.addEventListener("click", () => {
  const next = tab.dataset.preset;
  if (activePreset === next || !visibility[next]) return;
  activePreset = next;
  category = areaFocusActive() ? focusSearchCategory() : presets[next].category;
  tabs.forEach((item) => item.setAttribute("aria-pressed", item === tab));
  updateSearchPrompt();
  cityPlaces.clear();
  searchSignature = "";
  schedulePlaceSearch();
  showHover(null);
  refreshPreset();
  updateSidebar();
  scheduleDraw();
}));

function updateSearchPrompt() {
  search.placeholder=tr('Wpisz nazwę miejsca…','Enter a place name…');
}

function updateLayerLegend() {
  const water = presetShowsWater() && (visibility.rivers || visibility.lakes);
  byId("water-key").hidden = !water;
  byId("water-key-label").textContent = visibility.rivers && visibility.lakes ? tr("Rzeki i jeziora", "Rivers and lakes")
    : visibility.rivers ? tr("Rzeki", "Rivers") : tr("Jeziora", "Lakes");
  byId("forest-key").hidden = !visibility.forests || (areaFocusActive() ? !focusShowsCities() : (activePreset === "continents" || isSavedPreset()));
  byId("warning-key").hidden = areaFocusActive() || !visibility.warnings || ["continents"].includes(activePreset) || isSavedPreset();
  byId("capital-key").hidden = !visibility.capitals || (areaFocusActive() ? focusShowsCountries() : ["continents", "countries", "regions", "subregions"].includes(activePreset));
}

const visibilityDialog = byId("visibility-settings");
const mapSimpleInput = byId('map-simple-outlines');
mapSimpleInput.addEventListener('change', async () => {
  const previous = layout.map_simple || 'off';
  layout.map_simple = mapSimpleInput.checked ? 'on' : 'off';
  mapSimpleInput.disabled = true;
  syncWorldOutlines();
  visibilityMessage.textContent = '';
  try {
    await request('/api/ustawienia', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({layout:{map_simple:layout.map_simple}})});
  } catch {
    layout.map_simple = previous;
    mapSimpleInput.checked = previous === 'on';
    syncWorldOutlines();
    visibilityMessage.textContent = tr('Nie udało się zapisać ustawienia.', 'Could not save this setting.');
  } finally {
    mapSimpleInput.disabled = false;
    document.dispatchEvent(new Event('atlas-settings-sync'));
  }
});
const parkLayerKeys = ["forests", "lakes", "rivers"];
const visibilityMessage = byId("visibility-message");
const visibilityInputs = new Map();
const visibilityLabels = new Map();
let visibilityQueue = Promise.resolve();
let savedVisibility = visibility;
let visibilityRevision = 0;
for (const key of visibilityKeys) {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = visibility[key];
  visibilityInputs.set(key, input);
  const layer = key in layerLabels;
  if (parkLayerKeys.includes(key)) label.dataset.parkLayer = "";
  const text = document.createElement("span");
  visibilityLabels.set(key, text);
  label.append(input, text);
  byId(layer ? "visible-layers" : "visible-presets").append(label);
  input.addEventListener("change", () => {
    const next = { ...visibility, [key]: input.checked };
    const revision = ++visibilityRevision;
    applyVisibility(next);
    visibilityMessage.textContent = "";
    visibilityQueue = visibilityQueue.then(async () => {
      try {
        const response = await request("/api/ustawienia", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visibility: next }),
        });
        savedVisibility = response.visibility;
      } catch {
        if (revision !== visibilityRevision) return;
        applyVisibility(savedVisibility);
        visibilityMessage.textContent = tr("Nie udało się zapisać widoczności w ustawienia.csv.", "Could not save visibility to ustawienia.csv.");
      }
    });
  });
}

function syncOnlineLayers() {
  if (!baseOnlineEnabled()) {
    baseNetworkController.abort();
    baseArchiveRequest = undefined;
    if (cityMap?.getSource("world-water")) {
      for (const id of ["world-rivers", "world-lakes", forestLayer]) {
        if (cityMap.getLayer(id)) cityMap.removeLayer(id);
      }
      cityMap.removeSource("world-water");
    }
  }
  worldWaterUnavailable = false;
  document.dispatchEvent(new Event("atlas-online-change"));
}

function applyVisibility(next) {
  const challengeLayersChanged = ["seas", ...parkLayerKeys].some((layer) => visibility[layer] !== next[layer]);
  visibility = next;
  syncOnlineLayers();
  const shown = tabs.filter((tab) => visibility[tab.dataset.preset]);
  for (const tab of tabs) tab.hidden = !visibility[tab.dataset.preset];
  for (const [key, input] of visibilityInputs) {
    input.checked = visibility[key];
    input.disabled = shown.length === 1 && shown[0].dataset.preset === key;
  }
  if (!visibility[activePreset]) shown[0].click();
  else refreshPreset();
  scheduleDraw();
  if (challengeLayersChanged) document.dispatchEvent(new Event("atlas-visibility-change"));
  document.dispatchEvent(new Event("atlas-settings-sync"));
}

function openVisibilitySettings(parkLayersOnly = false) {
  if (!ready) return;
  setToolbarPanel(null);
  visibilityDialog.classList.toggle("park-layer-options", parkLayersOnly);
  syncCustomizeTheme();
  visibilityDialog.showModal();
}
function syncCustomizeTheme() {
  const button=byId('customize-dark-mode');
  if(button.disabled!==!ready)button.disabled=!ready;
  const pressed=String(layout.dark_mode==='on');
  if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
}
byId('customize-dark-mode').addEventListener('click',()=>{
  if(!ready)return;
  saveLayout('dark_mode',layout.dark_mode==='on'?'off':'on');
  applyAppearance(layout);refreshMapColours();
  document.dispatchEvent(new Event('atlas-appearance-change'));
  syncMainSettings();
});
document.addEventListener('atlas-theme-change',syncCustomizeTheme);

byId("open-visibility-settings").addEventListener("click", () => openVisibilitySettings());
byId("close-visibility-settings").addEventListener("click", () => visibilityDialog.close());

const resetProgressDialog = byId("progress-reset-dialog");
const resetProgressStatus = byId("progress-reset-status");
const cancelProgressReset = byId("cancel-progress-reset");
const confirmProgressReset = byId("confirm-progress-reset");
function openProgressReset() {
  resetProgressStatus.textContent = "";
  resetProgressDialog.showModal();
}
cancelProgressReset.addEventListener("click", () => resetProgressDialog.close());
resetProgressDialog.addEventListener("cancel", (event) => {
  if (confirmProgressReset.disabled) event.preventDefault();
});
byId("progress-reset-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (confirmProgressReset.disabled) return;
  confirmProgressReset.disabled = cancelProgressReset.disabled = true;
  resetProgressStatus.textContent = "";
  if (pendingMapClick) {
    clearTimeout(pendingMapClick.timer);
    pendingMapClick = undefined;
  }
  try {
    await visitQueue;
    await request("/api/reset-postepu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ potwierdzam: true }),
    });
    visitUpdates?.postMessage("reset");
    location.reload();
  } catch {
    resetProgressStatus.textContent = tr("Nie udało się zresetować postępu.", "Could not reset progress.");
    confirmProgressReset.disabled = cancelProgressReset.disabled = false;
  }
});

search.addEventListener("input", () => {
  if(locatedSearch.place&&normalize(search.value.trim())!==locatedSearch.query)clearLocatedSearch();
  syncEditorSidebar();
  schedulePlaceSearch();
  updateSidebar();
});
search.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  const firstResult = results.querySelector("button");
  if (!firstResult || !search.value.trim() || sidebar.classList.contains("search-located")) return;
  event.preventDefault();
  firstResult.click();
});
retryMap.addEventListener("click", () => {
  cityProblem = false;
  loadVisibleCities();
  updateCityView();
});

function applyZoomRanges(settings) {
  for (const [id, range] of Object.entries(settings.ranges)) {
    if (presets[id]) Object.assign(presets[id], { min: range.min, max: range.max });
  }
  updateControls();
  scheduleDraw();
}

const workspace = document.querySelector(".workspace");
const sections = [...document.querySelectorAll(".atlas-nav [data-section]")];
function showSection(id) {
  ++editorRequest;
  closePlaceDetails();
  closePinEditor();
  if (id === "map-view" && (areaFocusActive() || areaFocus.selecting || areaFocus.loading)) leaveAreaFocus();
  if (id !== "map-view" && (areaFocus.selecting || areaFocus.loading)) setAreaSelection(false);
  byId("settings-view").hidden = id !== "settings-view";
  for (const item of sections) {
    const active = item.dataset.section === id;
    byId(item.dataset.section).hidden = !active;
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  }
  setToolbarPanel(null);
  setPinPlacement(false);
  showHover(null);
  if (!workspace.hidden) positionCustomPins();
  if (id === "settings-view") {
    developerProgressState.loaded = false;
    renderMainSettings();
  }
  document.dispatchEvent(new CustomEvent('atlas-section-change', { detail: { id } }));
}
for (const button of sections) {
  button.addEventListener("click", () => showSection(button.dataset.section));
}
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey
    || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k"
    || document.querySelector("dialog[open]") || !ready) return;
  event.preventDefault();
  if (workspace.hidden) showSection("map-view");
  setMapSidebarOpen(true);
  byId("map-places").hidden = false;
  sidebar.classList.add("search-active");
  sidebar.classList.remove("search-located");
  search.focus();
  search.select();
});
byId("brand-home").addEventListener("click", (event) => {
  event.preventDefault();
  showSection("map-view");
});
const sidebar = byId("map-sidebar");
const narrowLayout = matchMedia("(max-width: 640px)");
const languageSelect = byId("atlas-language");
const languageImportState = { busy: false, message: '' };
function syncLanguageOptions() {
  const value = layout.language;
  languageSelect.replaceChildren(new Option('Polski', 'pl'), new Option('English', 'en'));
  for (const pack of [...languagePacks.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    languageSelect.add(new Option(pack.name, pack.code));
  }
  languageSelect.value = value;
}
let layout = { language: "en", sidebar: "auto", dark_mode: "on", high_contrast: "off", colorblind_mode: "off", colorblind_type: "deuteranopia", online_details: "on", achievement_notifications: "on", editor_auto_close: "on", mixed_visits_planned_color: "off" };
const renderDistanceInputs = new Map();
for (const kind of ["regions", "subregions", "cities", "villages"]) {
  const input = document.createElement("input");
  Object.assign(input, { type: "number", min: "0", max: "16", step: "0.5", value: String(renderZoom(kind)) });
  input.addEventListener("change", () => {
    if (!input.value.trim()) { input.value = String(renderZoom(kind)); return; }
    const value = Number(input.value);
    if (!Number.isFinite(value)) return;
    const normalized = String(Math.max(0, Math.min(16, Math.round(value * 2) / 2)));
    input.value = normalized;
    saveLayout("render_" + kind, normalized);
    refreshPreset();
    syncMainSettings();
  });
  renderDistanceInputs.set(kind, input);
}
const achievementNotificationsEnabled = () => layout.achievement_notifications !== "off";
const achievementNotificationInput = document.createElement("input");
achievementNotificationInput.type = "checkbox";
achievementNotificationInput.checked = true;
achievementNotificationInput.addEventListener("change", () => {
  saveLayout("achievement_notifications", achievementNotificationInput.checked ? "on" : "off");
  document.dispatchEvent(new Event("atlas-achievement-notifications-change"));
});
const onlineLabels = {
  online_details: ["Szczegółowe mapy", "Detailed maps"],
  online_water: ["Szczegółowe rzeki i jeziora", "Detailed rivers and lakes"],
};
const onlineInputs = new Map();
let savedOnline = Object.fromEntries(Object.keys(onlineLabels).map((key) => [key, layout[key] || "on"]));
for (const key of Object.keys(onlineLabels)) {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = onlineEnabled(key);
  input.addEventListener("change", () => saveOnlineSettings({ [key]: input.checked ? "on" : "off" }));
  onlineInputs.set(key, input);
}
function saveOnlineSettings(updated, disableForests = false) {
  Object.assign(layout, updated);
  const next = { ...visibility, ...(disableForests ? { forests: false } : {}) };
  const revision = ++visibilityRevision;
  applyVisibility(next);
  visibilityMessage.textContent = "";
  visibilityQueue = visibilityQueue.then(async () => {
    try {
      const response = await request("/api/ustawienia", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visibility: next, layout: updated }),
      });
      savedVisibility = response.visibility;
      savedOnline = Object.fromEntries(Object.keys(onlineLabels).map((key) => [key, response.layout[key]]));
    } catch {
      if (revision !== visibilityRevision) return;
      Object.assign(layout, savedOnline);
      applyVisibility(savedVisibility);
      visibilityMessage.textContent = tr("Nie udało się zapisać ustawień internetu.", "Could not save internet settings.");
      syncMainSettings();
    }
  });
}
let layoutQueue = Promise.resolve();
let openToolbarPanel = null;
const toolbarPanels = ["legend", "shortcuts"];

function renderDataDates() {
  byId("warning-data-date").dateTime = warningSnapshotDate;
  const overture = byId("overture-data-date");
  overture.hidden = !loadedOvertureRelease;
  if (loadedOvertureRelease) overture.querySelector("time").dateTime = loadedOvertureRelease.split(".")[0];
  for (const element of byId("data-dates-panel").querySelectorAll("time[datetime]")) {
    element.textContent = formatTravelDate(element.dateTime);
  }
}

function setToolbarPanel(next) {
  openToolbarPanel = next;
  for (const id of toolbarPanels) {
    byId(id + "-panel").hidden = next !== id;
    byId("toggle-" + id).setAttribute("aria-expanded", String(next === id));
  }
}

for (const id of toolbarPanels) {
  byId("toggle-" + id).addEventListener("click", () => {
    setToolbarPanel(openToolbarPanel === id ? null : id);
  });
}
document.addEventListener("click", (event) => {
  if (openToolbarPanel && !event.target.closest("#map-view .toolbar-panel, #toggle-" + openToolbarPanel)) {
    setToolbarPanel(null);
  }
});
function canUseMapShortcuts(event) {
  return !workspace.hidden && !event.defaultPrevented && !document.querySelector("dialog[open]") &&
    !event.target.closest?.("input, select, textarea, [contenteditable]");
}

function syncMarkingsButton() {
  const button = byId("toggle-marks");
  button.hidden = isSavedPreset();
  if (button.hidden) markingsHidden = false;
  const label = (markingsHidden ? tr("Pokaż zaznaczenia", "Show markings") : tr("Ukryj zaznaczenia", "Hide markings")) +
    (shortcutActive('marks') ? ' ('+shortcutKeyLabel('marks')+')' : '');
  button.setAttribute("aria-pressed", String(markingsHidden));
  button.setAttribute("aria-label", label);
  button.title = label;
  for (const [id, action] of [["add-pin", "pin"], ["focus-area", "focus"]]) {
    const tool = byId(id);
    tool.title = tool.getAttribute("aria-label") + (shortcutActive(action)?' ('+shortcutKeyLabel(action)+')':'') + ' — ' + tr("wybierz miejsce lewym przyciskiem", "left-click a place");
    if(shortcutActive(action))tool.setAttribute('aria-keyshortcuts',shortcutKey(action));else tool.removeAttribute('aria-keyshortcuts');
  }
  if(shortcutActive('marks'))button.setAttribute('aria-keyshortcuts',shortcutKey('marks'));else button.removeAttribute('aria-keyshortcuts');
}

function toggleMapMarkings() {
  if (isSavedPreset()) return;
  markingsHidden = !markingsHidden;
  showHover(null);
  syncMarkingsButton();
  paintVisits();
  syncVisitedCountries();
  paintRegions();
  if (hasInteractiveMap()) syncPresetLayers();
  positionCustomPins();
  scheduleDraw();
}
byId("toggle-marks").addEventListener("click", toggleMapMarkings);

// Handle the view shortcut before MapLibre handles horizontal arrows as panning.
document.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  if (event.target?.classList?.contains('maplibregl-canvas')) return;
  if (areaFocusActive()) return;
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || !canUseMapShortcuts(event)) return;
  const visibleTabs = tabs.filter((tab) => visibility[tab.dataset.preset]);
  if (visibleTabs.length < 2) return;
  const index = visibleTabs.findIndex((tab) => tab.dataset.preset === activePreset);
  const step = event.key === "ArrowRight" ? 1 : -1;
  const next = visibleTabs[(index + step + visibleTabs.length) % visibleTabs.length];
  event.preventDefault();
  event.stopPropagation();
  next.click();
  if (tabs.includes(event.target)) next.focus({ preventScroll: true });
}, { capture: true });

document.addEventListener("keydown", (event) => {
  if (!canUseMapShortcuts(event) && !(!workspace.hidden && !document.querySelector('dialog[open]') && shortcutMatches(event,'close'))) return;
  if (shortcutMatches(event,'close')) {
    event.preventDefault();
    if (openToolbarPanel) {
      const button = byId("toggle-" + openToolbarPanel);
      setToolbarPanel(null);
      button.focus();
    } else if (pinPlacement) {
      setPinPlacement(false);
      addPinButton.focus();
    } else if (!sidebar.hidden) {
      if (editedPin) closePinEditor(true);
      else closePlaceDetails(true);
    }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const action=['pin','focus','marks'].find(action=>shortcutMatches(event,action));
  const tool=action && {pin:'add-pin',focus:'focus-area',marks:'toggle-marks'}[action];
  if (tool) {
    if (event.repeat || event.shiftKey || !ready) return;
    const button = byId(tool);
    if (button.hidden || button.disabled) return;
    button.click();
  } else if (shortcutMatches(event,'reset')) resetMapView();
  else if (!cityContainer.contains(event.target) && (event.key === "+" || event.key === "-")) {
    changePresetZoom(event.key === "+" ? 1 : -1);
  } else return;
  event.preventDefault();
});

function syncSidebarTiles() {
  const tiles=[...document.querySelectorAll('[data-sidebar-setting]')];
  for(const tile of tiles)tile.hidden=layout[tile.dataset.sidebarSetting]==='off';
  byId('sidebar-links').hidden=tiles.every(tile=>tile.hidden);
}

async function copyFeedbackEmail() {
  const email='mailbiznesowypike@gmail.com';
  try {
    if(!navigator.clipboard?.writeText)throw new Error('Clipboard API unavailable');
    await navigator.clipboard.writeText(email);
  } catch {
    const active=document.activeElement,field=document.createElement('textarea');
    field.value=email;field.readOnly=true;
    field.style.cssText='position:fixed;left:-9999px;top:0;';document.body.append(field);
    try {field.select();if(!document.execCommand('copy'))throw new Error('Copy failed');}
    finally {field.remove();active?.focus({preventScroll:true});}
  }
}
let feedbackStatusTimer;
byId('sidebar-feedback').addEventListener('click',async()=>{
  const button=byId('sidebar-feedback'),message=byId('sidebar-feedback-status');
  if(button.disabled)return;
  clearTimeout(feedbackStatusTimer);button.disabled=true;
  try {
    await copyFeedbackEmail();
    message.textContent=tr('Skopiowano adres e-mail.','Email address copied.');
    feedbackStatusTimer=setTimeout(()=>{message.hidden=true;},3500);
  } catch {
    message.textContent=tr('Nie udało się skopiować. Adres: ','Could not copy. Email: ')+'mailbiznesowypike@gmail.com';
  } finally {message.hidden=false;button.disabled=false;}
});

function syncSidebar() {
  syncSidebarTiles();
  const open = layout.sidebar === "auto" ? !narrowLayout.matches : layout.sidebar === "open";
  setMapSidebarOpen(open);
}

function setMapSidebarOpen(open) {
  sidebar.hidden = !open;
  workspace.classList.toggle("sidebar-closed", !open);
  byId("toggle-sidebar").setAttribute("aria-expanded", String(open));
  byId("sidebar-icon").textContent = open ? "«" : "»";
}

function syncLanguage() {
  syncLanguageOptions();
  translatePage(layout.language);
  syncMarkingsButton();
  renderDataDates();
  languageSelect.value = layout.language;
  for (const tab of tabs) tab.querySelector(".preset-label").textContent = presetLabel(presets[tab.dataset.preset]);
  for (const [key, label] of visibilityLabels) {
    label.textContent = key in layerLabels ? tr(...layerLabels[key]) : presetLabel(presets[key]);
  }
  updateSearchPrompt();
  updateLayerLegend();
  updateSidebar();
  updatePlaceLabels();
  updatePinTitle();
  updateEditorSaveLabels();
  updateCityView();
  status.textContent = "";
  document.dispatchEvent(new Event("atlas-language-change"));
}

function saveLayout(key, value) {
  layout[key] = value;
  if (key === "user_name") syncJournalUser();
  layoutQueue = layoutQueue.then(async () => {
    try {
      await request("/api/ustawienia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: { [key]: value } }),
      });
    } catch {
      status.textContent = tr("Nie udało się zapisać układu w ustawienia.csv.", "Could not save the layout to ustawienia.csv.");
      byId("main-settings-status").textContent = status.textContent;
    }
  });
}
async function reloadMapRecords(){
  await layoutQueue;
  const [rows,pins]=await Promise.all([request('/api/odwiedzone'),request('/api/pinezki')]);
  readMarked(rows);renderCustomPins(pins);refreshPreset();updateSidebar();scheduleDraw();
}
let challengePinRefresh;
document.addEventListener('atlas-challenge-mark-change',()=>{
  clearTimeout(challengePinRefresh);challengePinRefresh=setTimeout(()=>reloadMapRecords().catch(console.error),150);
});
document.addEventListener('atlas-theme-change',scheduleDraw);
document.addEventListener('atlas-theme-change',syncSavedMarkerTheme);

byId("toggle-sidebar").addEventListener("click", () => {
  if (ready) saveLayout("sidebar", sidebar.hidden ? "open" : "closed");
  else layout.sidebar = sidebar.hidden ? "open" : "closed";
  syncSidebar();
});
narrowLayout.addEventListener("change", syncSidebar);
languageSelect.addEventListener("change", () => {
  saveLayout("language", languageSelect.value);
  syncLanguage();
});
syncSidebar();

function loadStartupDetails() {
  request("/odczyt-nazw.json").then((readings) => {
    placeReadings = readings;
    if (search.value) updateSidebar();
    if (editedPlace) updatePlaceLabels();
  }).catch(console.error);
  if (["en", "pl"].includes(layout.language)) {
    request("/api/jezyki").then((languages) => {
      registerLanguages(languages);
      syncLanguageOptions();
    }).catch(console.error);
  }
}

async function start() {
  updateControls();
  try {
    const settingsRequest = request("/api/ustawienia").then(async (settings) => {
      layout = { ...layout, ...settings.layout };
      loadWorldOutlines(currentWorldOutlineLevel()).catch(() => {});
      if (!["en", "pl"].includes(layout.language)) registerLanguages(await request("/api/jezyki"));
      return settings;
    });
    const [data, rows, settings, continents, continentShapes, pins] = await Promise.all([
      request("/mapa.json"), request("/api/odwiedzone"), settingsRequest, request("/kontynenty.json"),
      request("/kontynenty-lekkie.json"), request("/api/pinezki"),
    ]);
    optionalTerritoryMetadata=data.optionalTerritories || [];
    applyZoomRanges(settings);
    places.panstwo = data.panstwo.map(([id, name, path, x, y, code]) =>
      ({ id, name, path: new Path2D(path), x, y, code, category: "panstwo",
        searchText: normalize([name, englishRegion(code)].filter(Boolean).join(" ")) }));
    const geometries = new Map(continentShapes.features.map((feature) => [feature.properties.id, feature.geometry]));
    places.kontynent = continents.map(({ id, name, english, center }) => {
      const place = { id, name, original: english, category: "kontynent", path: projectedPolygon(geometries.get(id)),
        getPosition: () => center, searchText: normalize(name + " " + english) };
      continentsById.set(id, place);
      return place;
    });
    places.miasto = data.miasto.map(([id, name, x, y, rank, code, country, original, capital]) => {
      const region = /^[A-Z]{2}$/.test(code) ? (code === "RU" ? "rosja" : regions.of(code)) || country : country;
      return { id, name, original, x, y, rank, region, capital, country: code, category: "miasto",
        getPosition: () => cityPosition(x, y),
        searchText: normalize([name, original, region, englishRegion(code)].filter(Boolean).join(" ")) };
    });
    for (const place of places.miasto) {
      legacyCities.set(place.id, place);
      const name = normalize(place.name);
      legacyCities.set(name, legacyCities.has(name) ? null : place);
      if (place.capital) {
        capitalRecords.set(place.id, place);
        capitalAliases.set(normalize(place.original + " " + place.region), place.name);
      }
    }
    readMarked(rows);
    renderCustomPins(pins);
    ready = true;
    layout = { ...layout, ...settings.layout };
    applyAppearance(layout);
    syncVisitColours();
    mapSimpleInput.checked = layout.map_simple === 'on';
    savedOnline = Object.fromEntries(Object.keys(onlineLabels).map((key) => [key, layout[key] || "on"]));
    document.dispatchEvent(new CustomEvent("atlas-settings-loaded", { detail: settings }));
    syncSidebar();
    savedVisibility = settings.visibility;
    applyVisibility(savedVisibility);
    syncLanguage();
    try {
      cityContainer.hidden = false;
      await openCityMap();
    } catch (error) {
      console.error(error);
      cityContainer.hidden = true;
      canvas.hidden=false;byId('map-loading').hidden=true;
      byId("map-hint").textContent = tr("WebGL jest niedostępny. Wyświetlam lokalny podkład państw.", "WebGL is unavailable. Showing the local country map.");
      loadStartupDetails();
    }
    scheduleDraw();
  } catch (error) {
    console.error(error);
    status.textContent = tr("Nie udało się wczytać mapy lub plików CSV. Odśwież stronę i spróbuj ponownie.", "Could not load the map or CSV files. Refresh the page to try again.");
  }
}

// Main settings use the same controls and save handlers as the map and challenges.
let territoryRefreshTimer;
let territoryRefreshGeneration=0;
let territoryRefreshController;
function scheduleTerritoryRefresh() {
  territoryProfilePending=true;
  clearTimeout(territoryRefreshTimer);
  territoryRefreshController?.abort();
  const generation=++territoryRefreshGeneration;
  territoryRefreshTimer=setTimeout(()=>refreshTerritoryProfile(generation),200);
}
async function refreshTerritoryProfile(generation) {
  try {
    await layoutQueue;
    if(generation!==territoryRefreshGeneration)return;
    const controller=territoryRefreshController=new AbortController(),options={signal:controller.signal};
    const hasRegions=Boolean(cityMap?.getSource('admin-regions'));
    const [data,rows,major,capitals,regionsData]=await Promise.all([
      request('/mapa.json',options),request('/api/odwiedzone',options),request('/duze-miasta.json',options),request('/stolice.json',options),
      hasRegions?request('/api/rejony?catalogue=1',options):null,
    ]);
    if(generation!==territoryRefreshGeneration)return;
    const camera=cityMap&&{center:cityMap.getCenter().toArray(),zoom:cityMap.getZoom()};
    const focused=areaFocus.place&&{...areaFocus.place},history=[...areaFocus.history];
    applyTerritoryCatalogue(data);
    worldOutlineRequests.clear();worldOutlineApplied=undefined;fallbackOutlineApplied=undefined;
    regionViewportRequest?.abort();regionViewportKey=undefined;
    worldCitiesView.pending?.controller.abort();worldCitiesView.bounds=undefined;
    cityMap?.getSource(worldCitySource)?.setData(emptyFeatures());
    adminRegions.clear();regionData=undefined;regionCatalogueRequest=undefined;
    if(hasRegions) {
      regionCatalogueRequest=Promise.resolve(regionsData);regionData=regionCatalogueRequest;
      for(const {properties:p} of regionsData.features) {
        if(compactCountries.has(p.country))continue;
        const region=localRegionName(p.country)||p.country;
        adminRegions.set(p.id,{id:p.id,category:'rejon',name:p.name,region,country:p.country,level:p.level||'region',parent_id:p.parent_id,
          searchText:normalize(p.name+' '+p.alias+' '+region),getPosition:()=>[p.lon,p.lat]});
      }
      cityMap.getSource('admin-regions').setData(emptyFeatures());
    }
    readMarked(rows);
    // Apply country geometry before city/region refreshes can request an old
    // cached outline. This also updates the source while Settings is open.
    await syncWorldOutlines(true);
    if(basemapReady)await loadMajorCities(Promise.resolve(major),Promise.resolve(capitals));
    if(generation!==territoryRefreshGeneration)return;
    if(focused) {
      let place=focused;
      const lifted=optionalTerritoryMetadata.find(p=>p.regions.includes(focused.id)&&layout['territory_'+p.key]==='on');
      if(lifted)place=places.panstwo.find(p=>p.id===lifted.id);
      else if(focused.category==='panstwo') {
        const metadata=optionalTerritoryMetadata.find(p=>p.id===focused.id);
        place=places.panstwo.find(p=>p.id===(data.countryRedirects?.[focused.id]||focused.id))||places.panstwo.find(p=>p.code===metadata?.parent);
      }
      if(place){await selectFocusArea(place);areaFocus.history=history;}
    }
    if(camera&&cityMap)cityMap.jumpTo(camera);
    territoryProfilePending=false;
    cityMap?.triggerRepaint();
    refreshPreset();updateSidebar();scheduleDraw();
  }catch(error) {
    if(error.name!=='AbortError'&&generation===territoryRefreshGeneration)
      byId('main-settings-status').textContent=tr('Nie udało się odświeżyć granic. Spróbuj ponownie.','Could not refresh boundaries. Please try again.');
  }finally {
    if(generation===territoryRefreshGeneration)territoryProfilePending=false;
  }
}
function applyTerritoryCatalogue(data) {
  optionalTerritoryMetadata=data.optionalTerritories||[];
  places.panstwo=data.panstwo.map(([id,name,path,x,y,code])=>({id,name,path:new Path2D(path),x,y,code,category:'panstwo',searchText:normalize([name,englishRegion(code)].filter(Boolean).join(' '))}));
  places.miasto=data.miasto.map(([id,name,x,y,rank,code,country,original,capital])=>{
    const region=/^[A-Z]{2}$/.test(code)?(code==='RU'?'rosja':localRegionName(code))||country:country;
    return {id,name,original,x,y,rank,region,capital,country:code,category:'miasto',getPosition:()=>cityPosition(x,y),searchText:normalize([name,original,region,englishRegion(code)].filter(Boolean).join(' '))};
  });
  legacyCities.clear();capitalRecords.clear();capitalAliases.clear();capitalOutlines.clear();capitalOutlineNames.clear();majorCities.clear();
  for(const place of places.miasto){legacyCities.set(place.id,place);const name=normalize(place.name);legacyCities.set(name,legacyCities.has(name)?null:place);
    if(place.capital){capitalRecords.set(place.id,place);capitalAliases.set(normalize(place.original+' '+place.region),place.name);}}
}
let mainSettingsMirrors = [];
const developerFillState = { preset: "countries", percentage: "10", status: "visited", arrivalFrom: null, arrivalUntil: null, stayMin: null, stayMax: null, allowRepeats: null, busy: false, result: null, error: false, refreshFailed: false };
const developerProgressState = { loaded: false, loading: false, busy: false, achievementsUnlocked: false,
  challenge: "all", last: null, error: false };
function renderDeveloperTools(panel) {
  renderDeveloperFill(panel);
  panel.querySelector(".developer-progress-tools")?.remove();
  const tools = document.createElement("div");
  tools.className = "developer-progress-tools";
  const fields = document.createElement("fieldset");
  fields.disabled = !ready || developerFillState.busy || developerProgressState.busy || developerProgressState.loading;
  const heading = document.createElement("h4");
  heading.textContent = tr("Osiągnięcia", "Achievements");
  fields.append(heading);
  function actionButton(parent, text, handler, reset = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    if (reset) button.className = "developer-reset";
    button.addEventListener("click", handler);
    parent.append(button);
    return button;
  }
  const achievementActions = document.createElement("div");
  achievementActions.className = "developer-actions";
  actionButton(achievementActions, tr("Odblokuj wszystkie", "Unlock all"), () => runDeveloperProgress("achievements", "unlock"));
  const resetAchievements = actionButton(achievementActions, tr("Resetuj sztuczne odblokowania", "Reset developer unlocks"),
    () => runDeveloperProgress("achievements", "reset"), true);
  resetAchievements.disabled = !developerProgressState.loaded || !developerProgressState.achievementsUnlocked;
  fields.append(achievementActions);
  const challengeHeading = document.createElement("h4");
  challengeHeading.textContent = tr("Wyzwania", "Challenges");
  fields.append(challengeHeading);
  const label = document.createElement("label");
  const labelText = document.createElement("span");
  labelText.textContent = tr("Wyzwanie", "Challenge");
  const select = document.createElement("select");
  for (const [value, pl, en] of [["all", "Wszystkie wyzwania", "All challenges"], ["parks", "Polskie Parki Narodowe", "Polish National Parks"],
    ["bliza", "Wyzwanie Bliza", "Bliza Challenge"], ["islands", "Greckie wyspy", "Greek Islands"], ["hewelion", "Hewelion", "Hewelion"],
    ["castles", "Zamki", "Castles"], ["seas", "Morza świata", "World Seas"], ["mountains", "Górskie szczyty", "Mountain summits"], ["buildings", "Ikony architektury", "Architectural Icons"],
    ["boars", "Dziki Krynicy Morskiej", "Krynica Morska boars"], ["calvary", "Kalwaria Wejherowska", "Wejherowo Calvary"],
    ["dwarfs", "Wrocławskie krasnale", "Wrocław dwarfs"], ["underground", "Kopalnie i jaskinie", "Mines and caves"]]) select.add(new Option(tr(pl, en), value));
  select.value = developerProgressState.challenge;
  select.addEventListener("change", () => { developerProgressState.challenge = select.value; });
  label.append(labelText, select);
  fields.append(label);
  const challengeActions = document.createElement("div");
  challengeActions.className = "developer-actions";
  actionButton(challengeActions, tr("Ukończ", "Complete"), () => runDeveloperProgress("challenges", "complete"));
  actionButton(challengeActions, tr("Resetuj", "Reset"), () => runDeveloperProgress("challenges", "reset"), true);
  fields.append(challengeActions);
  const message = document.createElement("p");
  message.className = "developer-fill-message";
  message.setAttribute("role", "status");
  if (developerProgressState.busy) message.textContent = tr("Zapisywanie…", "Saving…");
  else if (developerProgressState.error) message.textContent = tr("Nie udało się zmienić postępu.", "Could not update progress.");
  else if (developerProgressState.last) {
    const { kind, action } = developerProgressState.last;
    message.textContent = kind === "achievements"
      ? action === "unlock" ? tr("Wszystkie osiągnięcia odblokowane.", "All achievements unlocked.")
        : tr("Sztuczne odblokowania usunięte. Osiągnięcia z mapy zachowane.", "Developer unlocks removed. Earned achievements kept.")
      : action === "complete" ? tr("Wybrane wyzwania ukończone.", "Selected challenges completed.")
        : tr("Postęp wybranych wyzwań wyzerowany.", "Selected challenge progress reset.");
  }
  tools.append(fields, message);
  panel.append(tools);
  if (!developerProgressState.loaded && !developerProgressState.loading) {
    developerProgressState.loading = true;
    fields.disabled = true;
    request("/api/developer/progress").then((data) => {
      if (developerProgressState.achievementsUnlocked !== data.achievementsUnlocked) developerProgressState.last = null;
      developerProgressState.achievementsUnlocked = data.achievementsUnlocked;
      developerProgressState.error = false;
    }).catch(() => { developerProgressState.error = true; }).finally(() => {
      developerProgressState.loaded = true;
      developerProgressState.loading = false;
      const current = byId("settings-developer");
      if (current) renderDeveloperTools(current);
    });
  }
}

function runDeveloperProgress(kind, action) {
  if (developerProgressState.busy || developerFillState.busy || !ready) return;
  if (kind === "achievements" && action === "reset" && !developerProgressState.achievementsUnlocked) return;
  if (action === "reset" && !window.confirm(kind === "achievements"
    ? tr("Usunąć sztuczne odblokowania osiągnięć? Osiągnięcia z mapy zostaną zachowane.", "Remove developer achievement unlocks? Earned achievements will be kept.")
    : tr("Zresetować postęp wybranych wyzwań?", "Reset progress for the selected challenges?"))) return;
  const change = { kind, action, ...(kind === "challenges" ? { challenge: developerProgressState.challenge } : {}) };
  Object.assign(developerProgressState, { busy: true, last: null, error: false });
  renderDeveloperTools(byId("settings-developer"));
  visitQueue = visitQueue.then(async () => {
    try {
      const result = await request("/api/developer/progress", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change),
      });
      developerProgressState.achievementsUnlocked = result.achievementsUnlocked;
      developerProgressState.last = result;
      const tasks = [];
      document.dispatchEvent(new CustomEvent("atlas-developer-progress-change", { detail: { tasks, ...result } }));
      visitUpdates?.postMessage("developer-progress");
      await Promise.allSettled(tasks);
    } catch { developerProgressState.error = true; }
    finally {
      developerProgressState.busy = false;
      const current = byId("settings-developer");
      if (current) renderDeveloperTools(current);
    }
  });
}

function renderDeveloperFill(panel) {
  panel.querySelector(".developer-fill-form")?.remove();
  const form = document.createElement("form");
  form.className = "developer-fill-form";
  const heading = document.createElement("h4");
  heading.textContent = tr("Wypełnij mapę", "Fill map");
  const hint = document.createElement("p");
  hint.className = "developer-fill-hint";
  hint.textContent = tr("Każde kliknięcie losuje podany procent wolnych miejsc lub wszystkich miejsc po włączeniu powtórzeń. Zakres dat dotyczy przyjazdów; odjazd następuje po wybranej liczbie dni.",
    "Each click fills the selected percentage of empty places, or all places when repeats are enabled. Arrival dates use the chosen range; departures follow after the chosen stay.");
  const fields = document.createElement("fieldset");
  fields.disabled = developerFillState.busy || developerProgressState.busy || !ready;
  const preset = document.createElement("select");
  for (const [id, view] of Object.entries(presets)) {
    if (!isSavedPreset(id)) preset.add(new Option(presetLabel(view), id));
  }
  preset.value = developerFillState.preset;
  const percentage = document.createElement("input");
  Object.assign(percentage, { type: "number", min: "0", max: "100", step: "0.1", required: true, value: developerFillState.percentage });
  const status = document.createElement("select");
  status.add(new Option(tr("Odwiedzone", "Visited"), "visited"));
  status.add(new Option(tr("Zaplanowane", "Planned"), "planned"));
  status.value = developerFillState.status;
  for (const [input, text, key] of [[preset, tr("Widok mapy", "Map view"), "preset"],
    [percentage, tr("Losowane miejsca (%)", "Places to draw (%)"), "percentage"],
    [status, tr("Status miejsc", "Place status"), "status"]]) {
    const label = document.createElement("label");
    const name = document.createElement("span");
    name.textContent = text;
    label.append(name, input);
    fields.append(label);
    input.addEventListener("input", () => { developerFillState[key] = input.value; });
  }
  const reference=layout.current_date || new Date().toLocaleDateString('sv-SE');
  const [year,month,day]=reference.split('-').map(Number),pastYear=Math.max(1,year-30);
  const leap=pastYear%4===0 && (pastYear%100!==0 || pastYear%400===0);
  const defaultFrom=String(pastYear).padStart(4,'0')+'-'+String(month).padStart(2,'0')+'-'+String(month===2 && day===29 && !leap?28:day).padStart(2,'0');
  for(const [key,value] of Object.entries({arrivalFrom:layout.developer_arrival_from || defaultFrom,arrivalUntil:layout.developer_arrival_until || reference,stayMin:layout.developer_stay_min || '1',stayMax:layout.developer_stay_max || '7',allowRepeats:layout.developer_allow_repeats==='on'})){
    if(developerFillState[key]===null && ready)developerFillState[key]=value;
  }
  const inputs={};
  for(const [group,pl,en,definitions] of [
    ['arrival','Zakres dat przyjazdu','Arrival date range',[
      ['arrivalFrom','developer_arrival_from','Od','From','date',defaultFrom],['arrivalUntil','developer_arrival_until','Do','Until','date',reference]]],
    ['stay','Długość pobytu (dni)','Length of stay (days)',[
      ['stayMin','developer_stay_min','Minimum','Minimum','number','1'],['stayMax','developer_stay_max','Maksimum','Maximum','number','7']]],
  ]){
    const section=document.createElement('section');section.className='developer-date-settings';
    const title=document.createElement('h5');title.textContent=tr(pl,en);section.append(title);
    const pair=document.createElement('div');pair.className='developer-date-pair';section.append(pair);
    for(const [key,setting,pl,en,type,fallback] of definitions){
      const label=document.createElement('label'),text=document.createElement('span'),input=document.createElement('input');
      text.textContent=tr(pl,en);input.type=type;input.required=true;input.value=developerFillState[key] ?? fallback;
      input.min=type==='date'?'0001-01-01':'1';input.max=type==='date'?'9999-12-31':'3652058';if(type==='number')input.step='1';
      input.addEventListener('input',()=>{developerFillState[key]=input.value;inputs.arrivalUntil?.setCustomValidity('');inputs.stayMax?.setCustomValidity('');});
      input.addEventListener('change',()=>{if(input.checkValidity())saveLayout(setting,input.value);});
      label.append(text,input);pair.append(label);inputs[key]=input;
    }
    fields.append(section);
  }
  const repeatLabel=document.createElement('label');repeatLabel.className='developer-repeat-option';
  const repeatText=document.createElement('span'),repeat=document.createElement('input');repeat.type='checkbox';repeat.checked=Boolean(developerFillState.allowRepeats);
  repeatText.textContent=tr('Miejsca mogą się powtarzać','Places may repeat');repeatLabel.append(repeatText,repeat);fields.append(repeatLabel);
  repeat.addEventListener('change',()=>{developerFillState.allowRepeats=repeat.checked;saveLayout('developer_allow_repeats',repeat.checked?'on':'off');});
  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = developerFillState.busy ? tr("Wypełnianie…", "Filling…") : tr("Wypełnij", "Fill");
  fields.append(button);
  const message = document.createElement("p");
  message.className = "developer-fill-message";
  message.setAttribute("role", "status");
  const result = developerFillState.result;
  if (developerFillState.error) message.textContent = tr("Nie udało się wypełnić mapy.", "Could not fill the map.");
  else if (result) {
    const format = new Intl.NumberFormat(document.documentElement.lang);
    message.textContent=tr(`Dodano wizyt: ${format.format(result.added)}. Nowe miejsca: ${format.format(result.added_places)}. Powtórne wizyty: ${format.format(result.repeat_visits)}.`,
      `Visits added: ${format.format(result.added)}. New places: ${format.format(result.added_places)}. Repeat visits: ${format.format(result.repeat_visits)}.`);
    if(result.dates_exhausted)message.textContent+=' '+tr('Brakuje indywidualnych terminów. Zmień zakres dat przyjazdu lub długość pobytu.','Not enough unique dates. Change the arrival date range or length of stay.');
    else if(!result.added && result.remaining===0)message.textContent+=' '+tr('Brak wolnych miejsc.','No available places.');
    if (developerFillState.refreshFailed) message.textContent += tr(" Odśwież stronę, aby zobaczyć zmiany.", " Refresh the page to see the changes.");
  }
  form.append(heading, hint, fields, message);
  panel.append(form);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if(inputs.arrivalFrom.value>inputs.arrivalUntil.value)inputs.arrivalUntil.setCustomValidity(tr('Data końca musi być nie wcześniejsza niż początek.','End date must not precede start date.'));
    if(Number(inputs.stayMin.value)>Number(inputs.stayMax.value))inputs.stayMax.setCustomValidity(tr('Maksimum musi być nie mniejsze niż minimum.','Maximum must not be less than minimum.'));
    if (developerFillState.busy || !form.reportValidity()) return;
    const change = { preset: preset.value, percentage: Number(percentage.value), status: status.value,
      arrival_from:inputs.arrivalFrom.value,arrival_until:inputs.arrivalUntil.value,stay_min:Number(inputs.stayMin.value),stay_max:Number(inputs.stayMax.value),allow_repeats:repeat.checked };
    Object.assign(developerFillState, { preset: preset.value, percentage: percentage.value, status: status.value,
      busy: true, result: null, error: false, refreshFailed: false });
    renderDeveloperTools(panel);
    visitQueue = visitQueue.then(async () => {
      try {
        const result = await request("/api/developer/fill-map", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change),
        });
        developerFillState.result = result;
        if (result.added) {
          visitUpdates?.postMessage("updated");
          try {
            readMarked(await request("/api/odwiedzone"));
            updateSidebar();
            scheduleDraw();
          } catch { developerFillState.refreshFailed = true; }
        }
      } catch { developerFillState.error = true; }
      finally {
        developerFillState.busy = false;
        const currentPanel = byId("settings-developer");
        if (currentPanel) renderDeveloperTools(currentPanel);
      }
    });
  });
}
let settingsScrollFrame;
let settingsPage = "general";
let userNameTimer;
const settingsPages = {
  user: ["Użytkownik", "User"],
  general: ["Ustawienia główne", "General settings"],
  shortcuts: ["Skróty klawiszowe", "Keyboard shortcuts"],
  transfer: ["Import i eksport", "Import and export"],
  data: ["Dane", "Data"],
  information: ["Informacje", "Information"],
};
function openSettingsPage(page = "general") {
  settingsPage = page in settingsPages ? page : "general";
  showSection("settings-view");
  byId("main-settings-title").focus({ preventScroll: true });
}
function syncJournalUser() {
  const name = (layout.user_name || "").trim();
  const owner = byId("diary-user");
  owner.hidden = !name;
  owner.textContent = name ? tr("Autor: ", "By ") + name : "";
}
function updateSettingsCategory() {
  settingsScrollFrame = undefined;
  if (byId("settings-view").hidden) return;
  for (const button of byId("settings-category-nav").children) {
    if (button.dataset.settingsPage === settingsPage) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
}
function scheduleSettingsCategory() {
  if (!settingsScrollFrame) settingsScrollFrame = requestAnimationFrame(updateSettingsCategory);
}
window.addEventListener("scroll", scheduleSettingsCategory, { passive: true });
window.addEventListener("resize", scheduleSettingsCategory);
function syncMainSettings() {
  syncFooterVisibility();
  syncVisitColours();
  syncCustomizeTheme();
  for(const input of document.querySelectorAll('[data-layout-setting]')){
    input.checked=layout[input.dataset.layoutSetting]!=='off';input.disabled=!ready;
  }
  document.documentElement.style.setProperty('--capital-border-color',mapBorderColor('capital'));
  mapSimpleInput.checked = layout.map_simple === 'on';
  syncJournalUser();
  const userNameInput = byId("settings-user-name");
  if (userNameInput) userNameInput.disabled = !ready;
  for (const [kind, input] of renderDistanceInputs) { input.value = String(renderZoom(kind)); input.disabled = !ready; }
  achievementNotificationInput.checked = achievementNotificationsEnabled();
  achievementNotificationInput.disabled = !ready;
  for (const [key, input] of onlineInputs) input.checked = onlineEnabled(key);
  for (const input of document.querySelectorAll("[data-online-setting], [data-visibility-setting]")) {
    const source = input.dataset.onlineSetting ? onlineInputs.get(input.dataset.onlineSetting) : visibilityInputs.get(input.dataset.visibilitySetting);
    input.checked = source.checked;
    const disabled = !ready || source.disabled;
    if (input.disabled !== disabled) input.disabled = disabled;
  }
  for (const { source, input, text, label } of mainSettingsMirrors) {
    if (source.type === "checkbox") input.checked = source.checked;
    else input.value = source.value;
    const disabled = !ready || source.disabled;
    if (input.disabled !== disabled) input.disabled = disabled;
    if (text && text.textContent !== label()) text.textContent = label();
  }
  describeSettings();
  const messages = ["visibility-message", "island-options-status", "castle-options-status"]
    .map((id) => byId(id).textContent).filter(Boolean);
  if (messages.length) byId("main-settings-status").textContent = messages.join(" ");
}

const transferState = { format: "csv", file: null, content: null, busy: false, journalFormat: "pdf", journalTitle: "", journalPlanned: false };
const importDialog = byId("progress-import-dialog");
const confirmImport = byId("confirm-progress-import");
const cancelImport = byId("cancel-progress-import");
cancelImport.addEventListener("click", () => importDialog.close());
importDialog.addEventListener("cancel", (event) => {
  if (transferState.busy) event.preventDefault();
});
byId("progress-import-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (transferState.busy || !transferState.content) return;
  transferState.busy = true;
  confirmImport.disabled = cancelImport.disabled = true;
  byId("progress-import-status").textContent = tr("Importowanie…", "Importing…");
  try {
    await visitQueue;
    await request("/api/import-postepu", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...transferState.content, potwierdzam: true }),
    });
    visitUpdates?.postMessage("reset");
    location.reload();
  } catch {
    transferState.busy = false;
    transferState.sync?.();
    confirmImport.disabled = cancelImport.disabled = false;
    byId("progress-import-status").textContent = tr("Import nie powiódł się. Dotychczasowy postęp został zachowany.", "Import failed. Your existing progress was kept.");
  }
});

function renderProgressTransfer(section) {
  const body = document.createElement("div");
  body.className = "progress-transfer";
  const exportLabel = document.createElement("label");
  const labelText = document.createElement("span");
  labelText.textContent = tr("Format eksportu", "Export format");
  const format = document.createElement("select");
  format.id = "progress-export-format";
  for (const [value, label] of [["csv", "CSV"], ["json", "JSON"], ["kml", "KML · Google My Maps"]]) format.add(new Option(label, value));
  format.value = transferState.format;
  format.addEventListener("change", () => { transferState.format = format.value; });
  exportLabel.append(labelText, format);
  const exportButton = document.createElement("button");
  exportButton.type = "button";
  exportButton.id = "export-progress";
  exportButton.textContent = tr("Eksportuj postęp", "Export progress");
  const hint = document.createElement("p");
  hint.className = "transfer-hint";
  hint.textContent = tr("CSV i JSON: pełna kopia postępu. KML: mapa dla Google My Maps; duże eksporty są dzielone na pliki w ZIP.", "CSV and JSON: full progress backup. KML: map for Google My Maps; large exports are split into files in a ZIP.");
  const photosButton = document.createElement("button");
  photosButton.type = "button";
  photosButton.id = "export-photos";
  photosButton.textContent = tr("Eksportuj wszystkie zdjęcia (ZIP)", "Export all photos (ZIP)");
  const photosHint = document.createElement("p");
  photosHint.className = "transfer-hint";
  photosHint.textContent = tr("Zdjęcia i podpisy. Kopia CSV/JSON zawiera odnośniki; folder photos z ZIP przechowuj w data/user.", "Photos and captions. CSV/JSON backups contain references; keep the ZIP’s photos folder in data/user.");
  const journalHint = document.createElement("p");
  journalHint.className = "transfer-hint";
  journalHint.textContent = tr("Pamiątkowy pamiętnik z wycieczkami, wizytami i notatkami. Pełny dziennik, od najnowszych wpisów, niezależnie od filtrów.", "A keepsake with your trips, visits and notes. Your complete journal, newest entries first, regardless of filters.");
  const titleLabel = document.createElement("label");
  const titleText = document.createElement("span");
  titleText.textContent = tr("Tytuł pamiętnika", "Journal title");
  const journalTitle = document.createElement("input");
  journalTitle.type = "text";
  journalTitle.id = "journal-export-title";
  journalTitle.maxLength = 100;
  journalTitle.placeholder = tr("Dziennik podróży", "Travel journal");
  journalTitle.value = transferState.journalTitle;
  journalTitle.addEventListener("input", () => { transferState.journalTitle = journalTitle.value; });
  titleLabel.append(titleText, journalTitle);
  const journalFormatLabel = document.createElement("label");
  const journalFormatText = document.createElement("span");
  journalFormatText.textContent = tr("Format dziennika", "Journal format");
  const journalFormat = document.createElement("select");
  journalFormat.id = "journal-export-format";
  journalFormat.add(new Option("PDF", "pdf"));
  journalFormat.add(new Option("Word (.docx)", "docx"));
  journalFormat.value = transferState.journalFormat;
  journalFormat.addEventListener("change", () => { transferState.journalFormat = journalFormat.value; });
  journalFormatLabel.append(journalFormatText, journalFormat);
  const plannedLabel = document.createElement("label");
  plannedLabel.className = "journal-export-planned";
  const journalPlanned = document.createElement("input");
  journalPlanned.type = "checkbox";journalPlanned.id = "journal-export-planned";
  journalPlanned.checked = transferState.journalPlanned;
  journalPlanned.addEventListener("change", () => { transferState.journalPlanned = journalPlanned.checked; });
  const plannedText = document.createElement("span");
  plannedText.textContent = tr("Uwzględnij zaplanowane miejsca i wycieczki", "Include planned places and trips");
  plannedLabel.append(journalPlanned, plannedText);
  const journalButton = document.createElement("button");
  journalButton.type = "button";
  journalButton.id = "export-journal";
  journalButton.textContent = tr("Pobierz dziennik", "Download journal");
  const journalActions=document.createElement('div');journalActions.className='journal-export-actions';
  const journalPreview=document.createElement('button');journalPreview.type='button';journalPreview.id='preview-journal';journalPreview.textContent=tr('Podgląd PDF','Preview PDF');
  const journalShare=document.createElement('button');journalShare.type='button';journalShare.id='share-journal';journalShare.textContent=tr('Udostępnij','Share');
  journalActions.append(journalButton,journalPreview,journalShare);
  const fileLabel = document.createElement("label");
  fileLabel.className = "transfer-file";
  const fileText = document.createElement("span");
  fileText.textContent = tr("Importuj kopię CSV lub JSON", "Import a CSV or JSON backup");
  const file = document.createElement("input");
  file.type = "file";
  file.id = "progress-import-file";
  file.accept = ".csv,.json";
  fileLabel.append(fileText, file);
  const filename = document.createElement("p");
  filename.className = "transfer-hint";
  filename.textContent = transferState.file?.name || "";
  const importButton = document.createElement("button");
  importButton.type = "button";
  importButton.id = "import-progress";
  importButton.textContent = tr("Importuj i zastąp postęp", "Import and replace progress");
  const warning = document.createElement("p");
  warning.className = "transfer-hint";
  warning.textContent = tr("Import zastąpi cały obecny postęp. Ustawienia urządzenia zostaną zachowane.", "Import replaces all current progress. Device settings are kept.");
  const status = document.createElement("p");
  status.className = "transfer-status";
  status.setAttribute("role", "status");
  function sync() {
    photosButton.disabled = !ready || transferState.busy;
    for(const button of document.querySelectorAll('.journal-icon-action'))button.disabled=transferState.busy;
    format.disabled = file.disabled = exportButton.disabled = !ready || transferState.busy;
    journalPlanned.disabled = journalTitle.disabled = journalFormat.disabled = journalButton.disabled = journalPreview.disabled = journalShare.disabled = !ready || transferState.busy;
    importButton.disabled = !ready || transferState.busy || !transferState.file;
  }
  transferState.sync = sync;
  photosButton.addEventListener("click", async () => {
    if (transferState.busy) return;
    transferState.busy = true; sync();
    status.textContent = tr("Przygotowywanie zdjęć…", "Preparing photos…");
    try {
      await visitQueue;
      await downloadFile("/api/eksport-zdjec", "travel-tracker-photos.zip");
      status.textContent = tr("Eksport gotowy.", "Export ready.");
    } catch { status.textContent = tr("Eksport nie powiódł się.", "Export failed."); }
    finally { transferState.busy = false; transferState.sync(); }
  });
  file.addEventListener("change", () => {
    transferState.file = file.files[0] || null;
    transferState.content = null;
    filename.textContent = transferState.file?.name || "";
    status.textContent = "";
    sync();
  });
  exportButton.addEventListener("click", async () => {
    if (transferState.busy) return;
    transferState.busy = true;
    sync();
    status.textContent = tr("Przygotowywanie eksportu…", "Preparing export…");
    try {
      await visitQueue;
      await downloadFile("/api/eksport?format=" + encodeURIComponent(transferState.format), "travel-tracker." + transferState.format);
      status.textContent = tr("Eksport gotowy.", "Export ready.");
    } catch {
      status.textContent = tr("Eksport nie powiódł się. Spróbuj ponownie.", "Export failed. Please try again.");
    } finally {
      transferState.busy = false;
      transferState.sync();
    }
  });
  journalButton.addEventListener('click',()=>runJournalAction('download',status,transferState.journalFormat));
  journalPreview.addEventListener('click',()=>runJournalAction('preview',status));
  journalShare.addEventListener('click',()=>runJournalAction('share',status));
  importButton.addEventListener("click", async () => {
    if (transferState.busy || !transferState.file) return;
    transferState.busy = true;
    sync();
    status.textContent = tr("Sprawdzanie pliku…", "Checking file…");
    try {
      const selected = transferState.file;
      const extension = selected.name.split(".").pop().toLowerCase();
      if (!["csv", "json"].includes(extension) || selected.size > 64 * 1024 * 1024) throw new Error();
      const content = new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer());
      transferState.content = { format: extension, content };
      const result = await request("/api/import-postepu", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...transferState.content, potwierdzam: false }),
      });
      byId("progress-import-preview").textContent = selected.name + " · " + tr("Liczba wpisów: ", "Records: ") + result.records;
      byId("progress-import-status").textContent = "";
      confirmImport.disabled = cancelImport.disabled = false;
      status.textContent = "";
      importDialog.showModal();
    } catch {
      transferState.content = null;
      status.textContent = tr("Nieprawidłowa kopia postępu. Wybierz CSV lub JSON wyeksportowany z aplikacji (maks. 64 MB). Nic nie zmieniono.", "Invalid backup. Choose a CSV or JSON exported from this app (max. 64 MB). Nothing was changed.");
    } finally {
      transferState.busy = false;
      transferState.sync();
    }
  });
  function card(pl, en, className, ...elements) {
    const card = document.createElement("section");
    card.className = "transfer-card " + className;
    const heading = document.createElement("h4");heading.textContent = tr(pl, en);
    card.append(heading, ...elements);body.append(card);
  }
  card("Kopia postępu", "Progress backup", "transfer-backup", hint, exportLabel, exportButton);
  card("Import postępu", "Import progress", "transfer-import", warning, fileLabel, filename, importButton);
  card("Dziennik podróży", "Travel journal", "transfer-journal", journalHint, titleLabel, journalFormatLabel, plannedLabel, journalActions);
  card("Zdjęcia", "Photos", "transfer-photos", photosHint, photosButton);
  body.append(status);
  section.append(body);
  sync();
}

function renderSettingsUser(section, dateCard) {
  const body = document.createElement("div");
  body.className = "settings-user-form";
  const label = document.createElement("label");
  label.htmlFor = "settings-user-name";
  label.textContent = tr("Imię lub pseudonim", "Name or nickname");
  const input = document.createElement("input");
  input.id = "settings-user-name";
  input.type = "text";
  input.maxLength = 80;
  input.autocomplete = "nickname";
  input.value = layout.user_name || "";
  input.placeholder = tr("Jak Cię nazywać?", "What should we call you?");
  input.disabled = !ready;
  const hint = document.createElement("p");
  hint.className = "settings-section-description";
  hint.id = "settings-user-hint";
  hint.textContent = tr("Pojawi się w dzienniku oraz jego eksporcie. Pole jest dobrowolne, zapis tylko na tym urządzeniu.",
    "Shown in your journal and its exports. Optional and saved only on this device.");
  input.setAttribute("aria-describedby", hint.id);
  const persist = () => {
    clearTimeout(userNameTimer);
    byId("main-settings-status").textContent = "";
    saveLayout("user_name", input.value.trim());
  };
  input.addEventListener("input", () => {
    layout.user_name = input.value.trim();
    syncJournalUser();
    clearTimeout(userNameTimer);
    userNameTimer = setTimeout(persist, 350);
  });
  input.addEventListener("change", persist);
  body.append(label, input, hint);
  const dateSection=document.createElement('div');dateSection.className='settings-current-date';
  const dateInput=document.createElement('input');dateInput.type='date';dateInput.id='settings-current-date';dateInput.min='0001-01-01';dateInput.max='9999-12-31';
  const pauseLabel=document.createElement('label');pauseLabel.className='settings-date-pause';
  const pause=document.createElement('input');pause.type='checkbox';
  const pauseText=document.createElement('span');pauseText.textContent=tr('Zatrzymaj automatyczną aktualizację daty','Pause automatic date updates');pauseLabel.append(pause,pauseText);
  function syncDate(){dateInput.value=layout.current_date || '';pause.checked=layout.date_auto_update==='off';dateInput.disabled=!ready || !pause.checked;pause.disabled=!ready;}
  function persistDate(change){
    dateInput.disabled=true;pause.disabled=true;
    layoutQueue=layoutQueue.then(async()=> {
      try {
        const result=await request('/api/ustawienia',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({layout:change})});
        layout.current_date=result.layout.current_date;layout.date_auto_update=result.layout.date_auto_update;
        if(typeof refreshPersonalPlaces==='function')refreshPersonalPlaces().catch(()=>{});
        byId('main-settings-status').textContent='';
      } catch {byId('main-settings-status').textContent=tr('Nie udało się zapisać daty.','Could not save the date.');}
      finally {if(dateSection.isConnected)syncDate();}
    });
  }
  pause.addEventListener('change',()=>persistDate({date_auto_update:pause.checked?'off':'on'}));
  dateInput.addEventListener('change',()=> {if(dateInput.value && dateInput.checkValidity())persistDate({current_date:dateInput.value});else syncDate();});
  dateInput.setAttribute('aria-label',tr('Aktualna data','Current date'));
  dateSection.append(dateInput,pauseLabel);
  const dateBody=document.createElement('div');dateBody.className='settings-user-form settings-user-date';dateBody.append(dateSection);dateCard.append(dateBody);syncDate();
  section.append(body);
}

const journalPreviewState={file:null,url:null,sharing:false};

function journalExportUrl(format='pdf') {
  const params=new URLSearchParams({format,language:exportLanguage(),title:transferState.journalTitle.trim(),include_planned:transferState.journalPlanned?'1':'0'});
  return '/api/eksport-dziennika?'+params;
}

function saveJournalFile(file) {
  const url=URL.createObjectURL(file),link=document.createElement('a');
  link.href=url;link.download=file.name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}

function canShareJournal(file) {
  try {return typeof navigator.share==='function' && (!navigator.canShare || navigator.canShare({files:[file]}));}
  catch {return false;}
}

function openJournalPreview(file,message='') {
  const dialog=byId('journal-preview-dialog');
  if(journalPreviewState.url)URL.revokeObjectURL(journalPreviewState.url);
  journalPreviewState.file=file;journalPreviewState.url=URL.createObjectURL(file);
  byId('journal-preview-frame').src=journalPreviewState.url;
  byId('journal-preview-status').textContent=message;
  byId('journal-preview-share').hidden=!canShareJournal(file);
  if(!dialog.open)dialog.showModal();
}

async function shareJournalFile(file) {
  if(journalPreviewState.sharing)return;
  if(!canShareJournal(file)) {
    openJournalPreview(file,tr('Pobierz PDF, aby załączyć go do wiadomości. Ta przeglądarka nie obsługuje systemowego udostępniania plików.','Download the PDF to attach it to a message. This browser does not support system file sharing.'));
    return;
  }
  journalPreviewState.sharing=true;byId('journal-preview-share').disabled=true;
  try {await navigator.share({files:[file],title:transferState.journalTitle.trim() || tr('Dziennik podróży','Travel journal')});}
  catch(error) {
    if(error.name==='AbortError')return;
    openJournalPreview(file,tr('Plik jest gotowy. Kliknij Udostępnij lub pobierz PDF do wiadomości.','Your file is ready. Click Share or download the PDF to attach it to a message.'));
  } finally {journalPreviewState.sharing=false;byId('journal-preview-share').disabled=false;}
}

function syncJournalActions() {
  transferState.sync?.();
  for(const button of document.querySelectorAll('.journal-icon-action'))button.disabled=transferState.busy;
}

async function runJournalAction(action,status,format='pdf') {
  if(transferState.busy)return;
  transferState.busy=true;syncJournalActions();
  status.textContent=tr('Tworzenie pamiętnika…','Creating your journal…');
  try {
    await visitQueue;await layoutQueue;
    const response=await fetch(journalExportUrl(format));if(!response.ok)throw new Error('Journal export failed');
    const blob=await response.blob();
    const name=response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'travel-journal.'+format;
    const file=new File([blob],name,{type:blob.type});
    if(action==='preview')openJournalPreview(file);
    else if(action==='share')await shareJournalFile(file);
    else saveJournalFile(file);
    status.textContent='';
  } catch(error) {if(error.name!=='AbortError')status.textContent=tr('Nie udało się utworzyć dziennika. Spróbuj ponownie.','Could not create your journal. Please try again.');}
  finally {transferState.busy=false;syncJournalActions();}
}

for(const button of document.querySelectorAll('.journal-icon-actions [data-journal-action]')) {
  button.addEventListener('click',()=>runJournalAction(button.dataset.journalAction,byId('diary-status')));
}
byId('journal-preview-close').addEventListener('click',()=>byId('journal-preview-dialog').close());
byId('journal-preview-dialog').addEventListener('close',()=>{
  byId('journal-preview-frame').removeAttribute('src');
  if(journalPreviewState.url)URL.revokeObjectURL(journalPreviewState.url);
  journalPreviewState.url=null;journalPreviewState.file=null;
});
byId('journal-preview-download').addEventListener('click',()=>{if(journalPreviewState.file)saveJournalFile(journalPreviewState.file);});
byId('journal-preview-share').addEventListener('click',()=>{if(journalPreviewState.file)shareJournalFile(journalPreviewState.file);});

async function downloadFile(url, fallback) {
  const response = await fetch(url);
  if (!response.ok) throw new Error();
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || fallback;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

function openImportManager({title, items, remove}) {
  const dialog = document.createElement('dialog');dialog.className = 'card import-manager';
  const heading = document.createElement('h2');heading.id = 'import-manager-title';
  dialog.setAttribute('aria-labelledby',heading.id);
  const list = document.createElement('div');list.className = 'import-manager-list';
  const status = document.createElement('p');status.setAttribute('role','status');status.className = 'settings-section-description';
  const close = document.createElement('button');close.type = 'button';close.className = 'import-manager-close';
  let busy = false;
  function draw() {
    heading.textContent = title();close.textContent = tr('Zamknij', 'Close');list.replaceChildren();
    const current = items();
    if (!current.length) { const empty = document.createElement('p');empty.textContent = tr('Brak dodanych elementów.', 'No imported items.');list.append(empty); }
    for (const item of current) {
      const row = document.createElement('div');row.className = 'settings-language-row';
      const name = document.createElement('span');name.textContent = item.name;
      const button = document.createElement('button');button.type = 'button';button.textContent = tr('Usuń', 'Remove');
      button.setAttribute('aria-label',tr('Usuń: ', 'Remove: ') + item.name);button.disabled = busy;
      button.addEventListener('click', async () => {
        if (busy) return;busy = true;status.textContent = '';draw();
        try { if (await remove(item) !== false) status.textContent = tr('Usunięto.', 'Removed.'); }
        catch { status.textContent = tr('Nie udało się usunąć elementu.', 'Could not remove the item.'); }
        finally { busy = false;draw(); }
      });
      row.append(name,button);list.append(row);
    }
  }
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(),{once:true});
  dialog.append(heading,list,status,close);document.body.append(dialog);draw();dialog.showModal();
}

const importedLanguages = () => [...languagePacks.values()].filter(pack => !['pl','en'].includes(pack.code))
  .sort((a,b) => a.name.localeCompare(b.name));
async function removeImportedLanguage(pack) {
  if (languageImportState.busy) throw new Error();
  languageImportState.busy = true;
  try {
    await layoutQueue;
    const response = await request('/api/usun-jezyk', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:pack.code})});
    languagePacks.clear();registerLanguages(response.languages);layout.language = response.language;
    languageImportState.message = {name:pack.name, removed:true};
  } finally { languageImportState.busy = false; }
  syncLanguage();
}

function renderLanguageImport(section) {
  const body = document.createElement('section');
  body.className = 'transfer-card settings-language-import';
  const heading = document.createElement('h4');
  heading.textContent = tr('Własne języki', 'Custom languages');
  const hint = document.createElement('p');
  hint.className = 'transfer-hint settings-section-description';
  hint.textContent = tr('W szablonie zmień code i name oraz przetłumacz wartości. Importuj gotowy JSON. Brakujące teksty pozostają po angielsku. Zapis tylko na tym urządzeniu.',
    'Set code and name in the template and translate its values. Import the JSON file. Missing text stays in English. Saved only on this device.');
  const file = document.createElement('input');
  file.type = 'file'; file.accept = '.json,application/json';
  file.setAttribute('aria-label', tr('Wybierz plik języka', 'Choose language file'));
  file.disabled = languageImportState.busy || !ready;
  const actions = document.createElement('div');
  actions.className = 'settings-language-actions';
  const button = document.createElement('button');
  button.type = 'button';button.className = 'transfer-primary';button.textContent = tr('Importuj język', 'Import language');button.disabled = true;
  const template = document.createElement('button');
  template.type = 'button';
  template.textContent = tr('Pobierz szablon', 'Download template');
  const message = document.createElement('p');
  message.setAttribute('role', 'status');message.className = 'settings-section-description';
  message.textContent = typeof languageImportState.message === 'string' ? languageImportState.message
    : languageImportState.message.name + ' — ' + (languageImportState.message.removed
      ? tr('Język usunięty.', 'Language removed.') : tr('Język zaimportowany.', 'Language imported.'));
  template.addEventListener('click', async () => {
    template.disabled = true;
    try {
      await downloadFile('/language-template.json', 'language-template.json');
    } catch {
      message.textContent = tr('Nie udało się pobrać szablonu.', 'Could not download the template.');
    } finally { template.disabled = false; }
  });
  file.addEventListener('change', () => { button.disabled = !file.files.length || languageImportState.busy || !ready; });
  button.addEventListener('click', async () => {
    const selected = file.files[0];
    if (!selected || languageImportState.busy) return;
    languageImportState.busy = true;button.disabled = file.disabled = true;message.textContent = '';
    try {
      if (!selected.name.toLowerCase().endsWith('.json') || selected.size > 2 * 1024 * 1024) throw new Error();
      const pack = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(await selected.arrayBuffer()));
      Intl.getCanonicalLocales(pack.code);
      const saved = await request('/api/jezyki', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pack)});
      registerLanguages([saved]);
      languageImportState.message = {name:saved.name};
      languageImportState.busy = false;
      saveLayout('language', saved.code);
      await layoutQueue;
      syncLanguage();
    } catch {
      languageImportState.message = tr('Nieprawidłowy plik języka. Użyj szablonu JSON (maks. 2 MB).',
        'Invalid language file. Use the JSON template (max. 2 MB).');
      message.textContent = languageImportState.message;
    } finally {
      languageImportState.busy = false;file.disabled = false;button.disabled = !file.files.length;
    }
  });
  const languages = document.createElement('div');
  languages.className = 'settings-language-list';
  const customLanguages = importedLanguages();
  if (customLanguages.length > 1) {
    const manage = document.createElement('button');manage.type = 'button';
    manage.textContent = tr('Zarządzaj własnymi językami', 'Manage custom languages');
    manage.addEventListener('click', () => openImportManager({
      title:()=>tr('Własne języki', 'Custom languages'),items:importedLanguages,remove:removeImportedLanguage,
    }));languages.append(manage);
  }
  for (const pack of customLanguages.length === 1 ? customLanguages : []) {
    const row = document.createElement('div');row.className = 'settings-language-row';
    const name = document.createElement('span');name.textContent = pack.name;
    const remove = document.createElement('button');remove.type = 'button';
    remove.textContent = tr('Usuń', 'Remove');
    remove.setAttribute('aria-label', tr('Usuń język: ', 'Remove language: ') + pack.name);
    remove.disabled = languageImportState.busy || !ready;
    remove.addEventListener('click', async () => {
      if (languageImportState.busy) return;remove.disabled = true;
      try {
        await removeImportedLanguage(pack);
      } catch {
        message.textContent = tr('Nie udało się usunąć języka.', 'Could not remove the language.');
      } finally { languageImportState.busy = false;remove.disabled = false; }
    });
    row.append(name, remove);languages.append(row);
  }
  actions.append(button, template);body.append(heading, hint, file, actions, languages, message);section.append(body);
}

function renderSettingsInformation(section) {
  const body = document.createElement("div");
  body.className = "settings-information";
  const introTitle=document.createElement('h3');introTitle.className='settings-app-pitch';
  introTitle.textContent=tr('Google Maps, ale pamiętnik','Google Maps, but a diary');
  const intro=document.createElement('p');
  intro.textContent=tr('IKE Travel Tracker pozwala zaznaczać na mapie świata odwiedzone i planowane miejsca oraz zapisywać przy nich daty, oceny, notatki i zdjęcia. Wizyty łączysz w wycieczki i dziennik, który możesz pobrać lub udostępnić, a wyzwania podpowiadają kolejne miejsca do odkrycia; Twoje dane pozostają zapisane lokalnie na urządzeniu.',
    'IKE Travel Tracker lets you mark visited and planned places on a world map and add dates, ratings, notes and photos. Group visits into trips and a journal you can download or share, discover more places through challenges, and keep your data saved locally on your device.');
  body.append(introTitle,intro);
  const heading = document.createElement("h4");
  heading.textContent = "IKE Travel Tracker";
  const version = document.createElement('p');
  version.className = 'settings-app-version';
  version.textContent = tr('Wersja', 'Version') + ' —';
  request('/api/instance').then(info => {
    if (info.version) version.textContent = tr('Wersja', 'Version') + ' ' + info.version;
  }).catch(() => {});
  const copyright = document.createElement("p");
  copyright.textContent = "© 2026 Igor Pieper";
  const terms = document.createElement("p");
  terms.textContent = tr("Bezpłatne używanie i udostępnianie z uznaniem Igora Piepera za autora oraz linkiem do oryginału. Modyfikacje wymagają opisania zmian. Zarabianie na aplikacji wymaga zgody autora.",
    "Free to use and share with credit to Igor Pieper and a link to the original. Modified versions must describe their changes. Commercial use requires the author's permission.");
  const thirdParty = document.createElement("p");
  thirdParty.textContent = tr("Zewnętrzne biblioteki i dane zachowują własne licencje.", "Third-party libraries and data retain their own licences.");
  const links = document.createElement("div");
  links.className = "library-links";
  for (const [label, url] of [[tr("Oryginalne repozytorium", "Original repository"), "https://github.com/IgorPieper/IKE-Travel-Tracker"],
    [tr("Pełna licencja", "Full licence"), "/LICENSE.md"]]) {
    const link = document.createElement("a");link.textContent = label;link.href = url;link.target = "_blank";link.rel = "noopener";links.append(link);
  }
  body.append(heading, version, copyright, terms, thirdParty, links);
  section.append(body);
}

function dataSourceKey(source) {
  if(!source.url)return 'text:'+(source.name || '').trim().toLowerCase().replace(/\s+/g,' ');
  try {
    const url=new URL(source.url);
    if(!['http:','https:'].includes(url.protocol))return '';
    return url.hostname.toLowerCase().replace(/^www\./,'')+url.pathname.replace(/\/+$/,'')+url.search;
  }catch{return '';}
}

function renderDataSources(section) {
  const body=document.createElement('div');body.className='settings-information';section.append(body);
  const seen=new Set();
  request('/zrodla-wyzwan.json').then(groups=>{
    if(!body.isConnected)return;
    for(const entry of groups) {
      const references=entry.sources.filter(source=>{
        const key=dataSourceKey(source);
        if(!key || seen.has(key))return false;
        seen.add(key);return true;
      });
      if(!references.length)continue;
      const group=document.createElement('details');group.className='settings-source-group';
      const summary=document.createElement('summary');summary.textContent=tr(entry.name,entry.english);group.append(summary);
      const links=document.createElement('div');links.className='library-links';
      for(const source of references) {
        const item=document.createElement(source.url?'a':'span');item.textContent=source.name;
        if(source.url){item.href=source.url;item.target='_blank';item.rel='noopener noreferrer';}
        links.append(item);
      }
      group.append(links);body.append(group);
    }
  }).catch(()=>{
    if(!body.isConnected)return;
    const error=document.createElement('p');error.textContent=tr('Nie udało się wczytać źródeł.','Sources could not be loaded.');body.append(error);
  });
}

function renderAdditionalDataRemoval(section) {
  const actions=document.createElement('div');actions.className='additional-data-actions';section.append(actions);
  const message=document.createElement('p');message.setAttribute('role','status');actions.append(message);
  Promise.all([request('/api/jezyki'),request('/api/mapy-specjalne')]).then(([languages,maps])=> {
    if (!actions.isConnected) return;
    function add(pl,en,questionPL,questionEN,operation) {
      const button=document.createElement('button');button.type='button';button.className='reset-progress';
      button.textContent=tr(pl,en);button.disabled=!ready;
      button.addEventListener('click',async()=> {
        if (button.disabled || !confirm(tr(questionPL,questionEN))) return;
        const controls=[...actions.querySelectorAll('button')];controls.forEach(control=>control.disabled=true);message.textContent='';
        try { await operation();renderMainSettings(); }
        catch { message.textContent=tr('Nie udało się usunąć danych. Spróbuj ponownie.','Could not remove the data. Try again.');controls.forEach(control=>control.disabled=false); }
      });
      actions.insertBefore(button,message);
    }
    if (languages.some(pack=>!['pl','en'].includes(pack.code))) {
      add('Usuń wszystkie dodatkowe języki','Remove all custom languages',
        'Usunąć wszystkie dodatkowe języki? Wbudowane języki polski i angielski pozostaną.',
        'Remove all custom languages? Built-in Polish and English will be kept.',async()=> {
          if (languageImportState.busy) throw new Error('Language import is busy');
          languageImportState.busy=true;
          try {
            await layoutQueue;
            const result=await request('/api/usun-wszystkie-jezyki',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:true})});
            languagePacks.clear();registerLanguages(result.languages);layout.language=result.language;
          } finally { languageImportState.busy=false; }
          syncLanguage();
        });
    }
    if (maps.length) {
      add('Usuń wszystkie mapy specjalne','Remove all special maps',
        'Usunąć wszystkie mapy specjalne wraz z ich znacznikami, checklistami i językami?',
        'Remove all special maps with their markers, checklist answers and languages?',()=>removeAllSpecialMaps());
    }
  }).catch(()=> { if(actions.isConnected)message.textContent=tr('Nie udało się wczytać dodatkowych danych.','Could not load additional data.'); });
}

function renderDataManagement(journalSection,gallerySection,progressSection) {
  const journalList=document.createElement('div'),galleryList=document.createElement('div');
  journalList.className=galleryList.className='settings-data-tag-list';journalSection.append(journalList);gallerySection.append(galleryList);
  const photoButton=document.createElement('button');photoButton.type='button';photoButton.className='reset-progress';
  photoButton.textContent=tr('Usuń wszystkie zdjęcia','Remove all photos');photoButton.hidden=true;progressSection.insertBefore(photoButton,progressSection.querySelector('.additional-data-actions'));
  const status=document.createElement('p');status.setAttribute('role','status');progressSection.append(status);
  let data,busy=false;
  function draw(){
    if(!journalList.isConnected)return;
    for(const [list,tags,action] of [[journalList,data.journalTags,'remove-journal-tag'],[galleryList,data.galleryTags,'remove-gallery-tag']]) {
      list.replaceChildren();
      if(!tags.length){const empty=document.createElement('p');empty.className='settings-section-description';empty.textContent=tr('Brak tagów.','No tags.');list.append(empty);}
      for(const tag of tags){
        const row=document.createElement('div');row.className='settings-data-tag-row';
        const chip=document.createElement('span');chip.className='gallery-tag'+(tag.kind==='trip'?' is-trip':'');chip.textContent=tag.name || tr('Wycieczka','Trip');
        if(tag.color)chip.style.borderColor=tag.color;
        const count=document.createElement('small');count.textContent=String(tag.count);chip.append(count);
        const button=document.createElement('button');button.type='button';button.textContent=tr('Usuń','Remove');button.disabled=busy || !ready;
        button.setAttribute('aria-label',tr('Usuń tag: ','Remove tag: ')+(tag.name || tr('Wycieczka','Trip')));
        button.addEventListener('click',()=>mutate({action,id:tag.id},action==='remove-journal-tag'
          ? tr(`Usunąć tag „${tag.name}” ze wszystkich wpisów dziennika?`,`Remove “${tag.name}” from every journal entry?`)
          : tr(`Usunąć tag „${tag.name}” ze wszystkich zdjęć?`,`Remove “${tag.name}” from every photo?`)));
        row.append(chip,button);list.append(row);
      }
    }
    photoButton.hidden=!data.photoCount;photoButton.disabled=busy || !ready;
  }
  async function mutate(change,question){
    if(busy || !confirm(question))return;busy=true;status.textContent='';draw();
    try{
      await visitQueue;
      data=await request('/api/dane',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...change,confirm:true})});
      if(change.action==='remove-photos'){
        const [rows,pins]=await Promise.all([request('/api/odwiedzone'),request('/api/pinezki')]);readMarked(rows);renderCustomPins(pins);
        document.dispatchEvent(new Event('atlas-visits-change'));document.dispatchEvent(new Event('atlas-pins-change'));
      }
      document.dispatchEvent(new Event('atlas-journal-change'));document.dispatchEvent(new Event('atlas-gallery-change'));visitUpdates?.postMessage('photos');
    }catch{status.textContent=tr('Nie udało się usunąć danych. Spróbuj ponownie.','Could not remove the data. Try again.');}
    finally{busy=false;draw();}
  }
  photoButton.addEventListener('click',()=>mutate({action:'remove-photos'},tr('Usunąć trwale wszystkie dodane zdjęcia, również z kosza? Wpisy i wycieczki pozostaną.','Permanently remove all added photos, including deleted photos? Entries and trips will be kept.')));
  request('/api/dane').then(result=>{data=result;draw();}).catch(()=>{if(status.isConnected)status.textContent=tr('Nie udało się wczytać danych.','Could not load data.');});
}

function setupCollectionSorting(filters,onChange) {
  const wrapper=document.createElement('div');wrapper.className='collection-tools';filters.before(wrapper);wrapper.append(filters);
  const sorting=document.createElement('details');sorting.className='collection-sorting';
  const summary=document.createElement('summary');summary.textContent=tr('Sortuj','Sort');summary.dataset.en='Sort';sorting.append(summary);
  const panel=document.createElement('div');panel.className='collection-sort-panel';
  const label=document.createElement('label'),text=document.createElement('span');text.textContent=tr('Kolejność dat','Date order');text.dataset.en='Date order';
  const input=document.createElement('select');
  for(const [value,pl,en] of [['desc','Od najnowszych','Newest first'],['asc','Od najstarszych','Oldest first']]){const option=new Option(tr(pl,en),value);option.dataset.en=en;input.add(option);}
  label.append(text,input);panel.append(label);sorting.append(panel);wrapper.append(sorting);
  input.addEventListener('change',()=>onChange(input.value));
  for(const [current,other] of [[filters,sorting],[sorting,filters]])current.addEventListener('toggle',()=>{if(current.open)other.open=false;});
}

function addSettingDescription(row,description) {
  if(!description || row.querySelector('small') || row.querySelector('.settings-section-description'))return;
  const name=[...row.children].find(node=>node.tagName==='SPAN');
  const copy=document.createElement('span');copy.className='settings-field-copy';
  if(name){name.replaceWith(copy);copy.append(name);}else return;
  const hint=document.createElement('small');hint.textContent=description;copy.append(hint);
}

function describeSettings() {
  const descriptions=[
    ['Tryb ciemny','Dark mode','Zmienia kolory interfejsu i map na ciemne.','Uses dark colours for the interface and maps.'],
    ['Wysoki kontrast','High contrast','Wzmacnia tekst, obrysy i przyciski w interfejsie oraz na mapach.','Strengthens text, outlines and controls throughout the app and maps.'],
    ['Tryb dla osób z zaburzeniami widzenia barw','Colour vision support','Dopasowuje kolory oznaczeń do wybranego rodzaju widzenia barw.','Adapts marking colours to the selected type of colour vision.'],
    ['Ukryj Antarktydę','Hide Antarctica','Ukrywa kontynent i ogranicza przesuwanie mapy na południe.','Hides the continent and limits how far south you can pan.'],
    ['Uproszczone obrysy','Simplified outlines','Upraszcza obrysy mórz, aby mapa działała płynniej.','Uses simpler sea outlines to keep the map responsive.'],
    ['Ogranicz renderowanie sąsiednich miejsc','Limit rendering of neighboring places','W lupce i wyzwaniach ukrywa obrysy poza wybranym obszarem.','Hides outlines outside the selected area in focused maps and challenges.'],
    ['Zamykaj edytor po kliknięciu mapy','Close the editor when clicking the map','Zapisuje szczegóły i zamyka panel po kliknięciu poza nim.','Saves details and closes the editor when you click outside it.'],
    ['Kolor planowania ma pierwszeństwo przy obu rodzajach wizyt','Prefer planned colour for places with both visit types','Wybiera kolor miejsca z wizytami odwiedzonymi i planowanymi.','Chooses the colour of places with both visited and planned visits.'],
    ['Przyszła data przyjazdu automatycznie zaznacza Planowane','Automatically mark future arrivals as Planned','Porównuje datę przyjazdu z aktualną datą w Użytkowniku.','Compares arrival with the current date in User settings.'],
    ['Obrys miejsca urodzenia','Birthplace border','Pokazuje wyróżnienie wybranego miejsca urodzenia.','Highlights your chosen birthplace on the map.'],
    ['Obrysy miejsc zamieszkania','Residence borders','Wyróżnia miejsca zamieszkania; dawne oznacza kreskowaną linią.','Highlights residences; past residences use dashed lines.'],
    ['Obrysy ważnych miejsc','Important place borders','Wyróżnia ważne miejsca; przeszłe oznacza kreskowaną linią.','Highlights important places; past places use dashed lines.'],
    ['Odwiedzone miejsca','Visited places','Ustawia kolor odwiedzonych miejsc na mapach.','Sets the colour of visited places on maps.'],
    ['Zaplanowane miejsca','Planned places','Ustawia kolor planowanych miejsc na mapach.','Sets the colour of planned places on maps.'],
    ['Zatrzymaj automatyczną aktualizację daty','Pause automatic date updates','Zatrzymuje datę aplikacji i pozwala zmienić ją ręcznie.','Freezes the app date and lets you change it manually.'],
    ['Język','Language','Wybiera język całego interfejsu aplikacji.','Chooses the language used throughout the app.'],
    ['Więcej aplikacji','More apps','Pokazuje kafelek Więcej aplikacji na dole panelu bocznego.','Shows More apps at the bottom of the sidebar.'],
    ['Feedback','Feedback','Pokazuje kafelek kopiujący adres e-mail do kontaktu.','Shows the tile that copies the contact email address.'],
    ['Wesprzyj rozwój','Support development','Pokazuje kafelek wsparcia na dole panelu bocznego.','Shows Support development at the bottom of the sidebar.'],
    ['Tytuł pamiętnika','Journal title','Pojawia się na okładce eksportowanego dziennika.','Appears on the cover of your exported journal.'],
    ['Format dziennika','Journal format','Wybiera plik PDF lub edytowalny dokument Word.','Chooses a PDF or an editable Word document.'],
    ['Format eksportu','Export format','Wybiera format kopii postępu lub mapy dla Google My Maps.','Chooses a progress backup or Google My Maps format.'],
    ['Uwzględnij zaplanowane miejsca i wycieczki','Include planned places and trips','Dodaje plany do eksportowanego dziennika.','Includes plans in the exported journal.'],
    ['Miejsca mogą się powtarzać','Places may repeat','Pozwala generatorowi dopisywać kolejne wizyty do tego samego miejsca.','Allows the generator to add more visits to the same place.'],
  ];
  for(const row of byId('main-settings-categories').querySelectorAll('label')) {
    if(row.querySelector('small') || row.querySelector('.settings-section-description'))continue;
    const input=row.querySelector('input,select,textarea');if(!input)continue;
    const name=[...row.children].find(node=>node.tagName==='SPAN');if(!name)continue;
    const label=name.textContent.trim();const match=descriptions.find(item=>label===tr(item[0],item[1]));
    let text=match && tr(match[2],match[3]);
    if(!text && input.type==='color')text=tr('Wybiera kolor tego elementu na mapie.','Chooses this map element’s colour.');
    if(!text && input.type==='file')text=tr('Wybierz plik z urządzenia do importu.','Choose a file on your device to import.');
    if(!text && row.closest('.smart-rule'))text=tr('Określa, kiedy nowa wizyta otrzyma wybrany tag.','Defines when a new visit receives the selected tag.');
    if(!text && row.closest('.developer-fill'))text=tr('Określa dane wizyt dodawanych przez generator.','Controls the visits added by the generator.');
    if(!text && input.type==='checkbox')text=tr('Pokazuje lub ukrywa ten element na mapie.','Shows or hides this map element.');
    if(!text && input.tagName==='SELECT')text=tr('Wybierz sposób wyświetlania tej funkcji.','Choose how this feature is displayed.');
    if(!text && input.type==='date')text=tr('Ustawia datę używaną przez tę funkcję.','Sets the date used by this feature.');
    if(!text && input.type==='number')text=tr('Ustawia wartość używaną przez tę funkcję.','Sets the value used by this feature.');
    addSettingDescription(row,text);
  }
}

function settingsToggle(section,key,pl,en,onChange=()=>{}) {
  const row=document.createElement('label'),text=document.createElement('span'),input=document.createElement('input');
  text.textContent=tr(pl,en);input.type='checkbox';input.dataset.layoutSetting=key;input.checked=layout[key]!=='off';input.disabled=!ready;
  input.addEventListener('change',()=> {saveLayout(key,input.checked?'on':'off');onChange();});
  row.append(text,input);section.append(row);return input;
}
function settingsLayoutGroup(parent,pl,en) {
  const details=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');
  details.className='settings-layout-group';summary.textContent=tr(pl,en);details.append(summary,body);parent.append(details);return body;
}
function syncFooterVisibility() {
  for(const [key,name] of [['footer_customize','footerCustomize'],['footer_legend','footerLegend'],['footer_shortcuts','footerShortcuts']])
    document.documentElement.dataset[name]=layout[key]==='off'?'off':'on';
  for(const [key,button,panel] of [['footer_legend','toggle-legend','legend-panel'],['footer_shortcuts','toggle-shortcuts','shortcuts-panel']]) {
    if(layout[key]==='off') {byId(panel).hidden=true;byId(button).setAttribute('aria-expanded','false');}
  }
}
function addBorderColour(section,row,role,pl,en) {
  const group=document.createElement('div');group.className='settings-border-row';
  row.replaceWith(group);group.append(row);
  const colour=document.createElement('input');colour.type='color';colour.value=mapBorderColor(role);colour.disabled=!ready;
  colour.setAttribute('aria-label',tr('Kolor obrysu: ','Border colour: ')+tr(pl,en));
  colour.title=tr('Kolor obrysu','Border colour');
  colour.addEventListener('input',()=>{layout[role+'_border_color']=colour.value;refreshMapColours();});
  colour.addEventListener('change',()=>saveLayout(role+'_border_color',colour.value));
  group.append(colour);
}
function renderVisitColours(section) {
  settingsToggle(section,'mixed_visits_planned_color','Kolor planowania ma pierwszeństwo przy obu rodzajach wizyt','Prefer planned colour for places with both visit types',refreshMapColours);
  const inputs=new Map();
  for(const [key,pl,en] of [['visited_color','Odwiedzone miejsca','Visited places'],['planned_color','Zaplanowane miejsca','Planned places']]) {
    const row=document.createElement('label');row.className='settings-visit-colour';
    const text=document.createElement('span');text.textContent=tr(pl,en);
    const input=document.createElement('input');input.type='color';input.value=layout[key] || defaultVisitColours[key];input.disabled=!ready;
    input.addEventListener('input',()=>{layout[key]=input.value;refreshMapColours();});
    input.addEventListener('change',()=>saveLayout(key,input.value));
    row.append(text,input);section.append(row);inputs.set(key,input);
  }
  const pinRow = document.createElement("div");
  pinRow.className = "settings-visit-colour";
  const pinLabel = document.createElement("label");
  pinLabel.htmlFor = "settings-default-pin-colour";
  pinLabel.textContent = tr("Domyślny kolor pinezki", "Default pin colour");
  const pinInput = document.createElement("input");
  pinInput.id = pinLabel.htmlFor;
  pinInput.type = "color";
  pinInput.value = layout.pin_default_color || inputs.get("visited_color").value;
  pinInput.disabled = !ready;
  pinInput.addEventListener("input", () => {
    layout.pin_default_color = pinInput.value;
    syncVisitColours();
  });
  pinInput.addEventListener("change", () => saveLayout("pin_default_color", pinInput.value));
  inputs.get("visited_color").addEventListener("input", () => {
    if (!layout.pin_default_color) pinInput.value = inputs.get("visited_color").value;
  });
  const reset=document.createElement('button');reset.type='button';reset.disabled=!ready;
  reset.className='colour-reset';
  reset.title=tr('Przywróć domyślne kolory','Restore default colours');
  reset.setAttribute('aria-label',reset.title);
  const resetIcon = document.createElement('span');
  resetIcon.setAttribute('aria-hidden','true');
  resetIcon.textContent='↶';
  reset.append(resetIcon);
  reset.addEventListener('click',()=>{
    for(const [key,colour] of Object.entries(defaultVisitColours)){inputs.get(key).value=colour;saveLayout(key,colour);}
    saveLayout("pin_default_color", "");
    pinInput.value = defaultVisitColours.visited_color;
    refreshMapColours();
  });
  const controls = document.createElement("div");
  controls.className = "pin-colour-actions";
  controls.append(pinInput, reset);
  pinRow.append(pinLabel, controls);
  section.append(pinRow);
}
function renderSmartSettings(parent) {
  settingsToggle(parent,'smart_planned','Przyszła data przyjazdu automatycznie zaznacza Planowane','Automatically mark future arrivals as Planned');
  const section = settingsLayoutGroup(parent, "Automatyczne tagi", "Automatic tags");
  section.parentElement.classList.add("settings-smart-tags");
  const hint=document.createElement('p');hint.className='settings-section-description';hint.textContent=tr('Dodawaj tagi według daty przyjazdu. Dotyczy tylko nowych miejsc.','Add tags by arrival date. Applies only to new places.');section.append(hint);
  let rules;try {rules=JSON.parse(layout.smart_tag_rules || '[]');}catch {rules=[];}
  let catalog=[];
  const list=document.createElement('div');list.className='smart-rules';section.append(list);
  const suggestions=document.createElement('datalist');suggestions.id='smart-tag-suggestions';section.append(suggestions);
  request('/api/dane').then(data=> {if(!section.isConnected)return;catalog=data.journalTags || [];for(const tag of catalog)suggestions.append(new Option(tag.name));}).catch(()=>{});
  const persist=()=>saveLayout('smart_tag_rules',JSON.stringify(rules.filter(rule=>rule.date && rule.tag.name.trim()).map(rule=>({...rule,tag:{...rule.tag,name:rule.tag.name.trim()}}))));
  function draw(){
    list.replaceChildren();
    for(const rule of rules){
      const row=document.createElement('div');row.className='smart-rule';
      function field(pl,en,input){const label=document.createElement('label'),text=document.createElement('span');text.textContent=tr(pl,en);label.append(text,input);row.append(label);}
      const when=document.createElement('select');when.add(new Option(tr('Przed','Before'),'before'));when.add(new Option(tr('Po','After'),'after'));when.value=rule.when;field('Warunek','Condition',when);
      const date=document.createElement('input');date.type='date';date.min='0001-01-01';date.max='9999-12-31';date.value=rule.date;field('Data','Date',date);
      const name=document.createElement('input');name.type='text';name.maxLength=60;name.value=rule.tag.name;name.setAttribute('list',suggestions.id);name.placeholder=tr('Nazwa tagu','Tag name');field('Tag','Tag',name);
      when.addEventListener('change',()=>{rule.when=when.value;persist();});
      const saveRule=()=> {
        if(!date.checkValidity())return;
        rule.date=date.value;
        const value=name.value.trim();
        if(value!==rule.tag.name)rule.tag=catalog.find(tag=>tag.name.toLocaleLowerCase()===value.toLocaleLowerCase()) || {id:crypto.randomUUID(),name:value,color:''};
        rule.tag={id:rule.tag.id,name:rule.tag.name,color:rule.tag.color};persist();
      };
      date.addEventListener('input',saveRule);date.addEventListener('change',saveRule);
      name.addEventListener('change',saveRule);
      const remove=document.createElement('button');remove.type='button';remove.className='reset-progress';remove.textContent=tr('Usuń','Remove');remove.addEventListener('click',()=>{rules=rules.filter(item=>item!==rule);persist();draw();});row.append(remove);
      for(const input of row.querySelectorAll('input,select,button'))input.disabled=!ready;
      list.append(row);
    }
  }
  const add=document.createElement('button');add.type='button';add.className='settings-standard-action';add.textContent=tr('Dodaj regułę','Add rule');add.disabled=!ready;add.addEventListener('click',()=> {rules.push({when:'before',date:'',tag:{id:crypto.randomUUID(),name:'',color:''}});draw();list.lastElementChild.querySelector('input').focus();});section.append(add);draw();
}

function renderMainSettings() {
  if (byId("settings-view").hidden) return;
  const container = byId("main-settings-categories");
  const navigation = byId("settings-category-nav");
  container.dataset.settingsPage = settingsPage;
  container.replaceChildren();
  navigation.replaceChildren();
  mainSettingsMirrors = [];
  byId("settings-code-form").hidden = settingsPage !== "general";
  for (const [page, labels] of Object.entries(settingsPages)) {
    const button = document.createElement("button");
    button.type = "button";button.dataset.settingsPage = page;
    button.textContent = tr(...labels);
    button.setAttribute("aria-controls", container.id);
    if (page === settingsPage) button.setAttribute("aria-current", "page");
    button.addEventListener("click", () => {
      settingsPage = page;byId("main-settings-status").textContent = "";renderMainSettings();
      byId("main-settings-title").scrollIntoView({block:"start"});byId("main-settings-title").focus({preventScroll:true});
    });
    navigation.append(button);
  }
  const icons = {
    colours: '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4c-1-1 0-3 2-3h2a3 3 0 0 0 3-3c0-5-4-8-9-8Z"/><circle cx="7" cy="10" r="1"/><circle cx="10" cy="6" r="1"/><circle cx="15" cy="7" r="1"/>',
    general: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c5 5 5 11 0 16-5-5-5-11 0-16Z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
    rendering: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M6 10h8M10 6v8"/>',
    views: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    other: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
    progress: '<path d="M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6m4-6v6"/>',
    transfer: '<path d="M8 3v13m-4-4 4 4 4-4m4 9V8m-4 4 4-4 4 4"/>',
    internet: '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r="1"/>',
    developer: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
    notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    journal: '<path d="M4 4h6a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4V4Zm9 3a3 3 0 0 1 3-3h5v14h-5a3 3 0 0 0-3 3"/>',
    'journal-tags': '<path d="M3 3h7l11 11-7 7L3 10V3Z"/><circle cx="7" cy="7" r="1"/>',
    'gallery-tags': '<path d="M3 3h7l11 11-7 7L3 10V3Z"/><circle cx="7" cy="7" r="1"/>',
    'data-dates': '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    information: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  };
  function icon(id) {
    const element = document.createElement("span");
    element.className = "settings-icon";
    element.setAttribute("aria-hidden", "true");
    element.innerHTML = '<svg viewBox="0 0 24 24">' + (icons[id] || icons[({language:'general','user-date':'data-dates','journal-user':'journal',birthplace:'user'})[id]] || icons.information) + '</svg>';
    return element;
  }
  function category(id, pl, en, descriptionPl, descriptionEn) {
    const section = document.createElement("section");
    section.className = "main-settings-category";
    section.dataset.settingsCategory = id;
    section.id = "settings-" + id;
    const header = document.createElement("header");
    header.className = "settings-section-heading";
    const title = document.createElement("div");
    const heading = document.createElement("h3");
    heading.tabIndex = -1;
    heading.textContent = tr(pl, en);
    const description = document.createElement("p");
    description.className = "settings-section-description";
    description.textContent = tr(descriptionPl, descriptionEn);
    title.append(heading, description);
    header.append(icon(id), title);
    section.append(header);
    container.append(section);
    return section;
  }
  function mirror(section, source, label, description = "") {
    if(!description && [...visibilityInputs].some(([key,input])=>input===source && key in presets))description=tr('Pokazuje ten widok na liście widoków mapy.','Adds this view to the map view list.');
    if(!description && source.closest('#castle-options-categories'))description=tr('Pokazuje tę kategorię na polskiej mapie zamków.','Shows this category on the Polish castle map.');
    const row = document.createElement("label");
    const input = source.cloneNode(true);
    input.removeAttribute("id");
    const text = document.createElement("span");
    const copy = document.createElement("span");
    copy.className = "settings-field-copy";
    copy.append(text);
    if (description) {
      const hint = document.createElement("small");
      hint.textContent = description;
      copy.append(hint);
    }
    row.append(copy, input);
    input.addEventListener("change", () => {
      byId("main-settings-status").textContent = "";
      if (source.type === "checkbox") source.checked = input.checked;
      else source.value = input.value;
      source.dispatchEvent(new Event("change", { bubbles: true }));
      syncMainSettings();
    });
    mainSettingsMirrors.push({ source, input, text, label });
    section.append(row);
  }
  if (settingsPage === "transfer") {
    const transfer = category("transfer", ...settingsPages.transfer, "", "");
    renderProgressTransfer(transfer);
    const transferGrid = transfer.querySelector('.progress-transfer');
    renderLanguageImport(transferGrid);
    renderSpecialMapImport(transferGrid);
    syncMainSettings();return;
  }
  if(settingsPage==='shortcuts') {
    renderShortcutSettings(category('shortcuts','Skróty klawiszowe','Keyboard shortcuts','',''));
    syncMainSettings();return;
  }
  if (settingsPage === "data") {
    const journalTags=category('journal-tags','Tagi dziennika','Journal tags','','');
    const galleryTags=category('gallery-tags','Tagi galerii','Gallery tags','','');
    const progress = category("progress", "Dane i postęp", "Data and progress", "Reset wymaga potwierdzenia.", "Reset requires confirmation.");
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "reset-progress";
    reset.textContent = tr("Zresetuj cały postęp", "Reset all progress");
    reset.disabled = !ready;
    reset.setAttribute("aria-haspopup", "dialog");
    reset.addEventListener("click", openProgressReset);
    progress.append(reset);
    renderAdditionalDataRemoval(progress);
    renderDataManagement(journalTags,galleryTags,progress);
    renderDataDates();
    const dates=category('data-dates','Daty danych','Data dates','','');
    const copy=byId('data-dates-panel').querySelector('.data-dates').cloneNode(true);
    for(const node of [copy,...copy.querySelectorAll('[id]')])node.removeAttribute('id');
    dates.append(copy);syncMainSettings();return;
  }
  if (settingsPage === "information") {
    renderDataDates();renderSettingsInformation(category("information", ...settingsPages.information, "", ""));
    renderDataSources(category("sources","Źródła","Sources","",""));
    syncMainSettings();return;
  }
  if (settingsPage === "user") {
    const user = category("language", "Język", "Language", "", "");
    mirror(user, languageSelect, () => tr("Język", "Language"));
    const languageHint = document.createElement('p');
    languageHint.className = 'settings-section-description settings-language-hint';
    languageHint.textContent = tr('Własny język dodasz w zakładce Import i eksport.',
      'Add custom languages in Import and export.');
    user.append(languageHint);
    const appearance=category('appearance','Wygląd','Appearance','','');
    const updateAppearance=()=>{applyAppearance(layout);refreshMapColours();document.dispatchEvent(new Event('atlas-appearance-change'));};
    settingsToggle(appearance,'dark_mode','Tryb ciemny','Dark mode',updateAppearance);
    settingsToggle(appearance,'high_contrast','Wysoki kontrast','High contrast',updateAppearance);
    const visionToggle=settingsToggle(appearance,'colorblind_mode','Tryb dla osób z zaburzeniami widzenia barw','Colour vision support',()=>{visionType.disabled=!visionToggle.checked || !ready;updateAppearance();});
    const visionRow=document.createElement('label'),visionText=document.createElement('span'),visionType=document.createElement('select');
    visionText.textContent=tr('Rodzaj widzenia barw','Colour vision type');
    for(const [value,pl,en] of [
      ['deuteranopia','Deuteranopia — zielony / czerwony','Deuteranopia — green / red'],
      ['protanopia','Protanopia — czerwony / zielony','Protanopia — red / green'],
      ['tritanopia','Tritanopia — niebieski / żółty','Tritanopia — blue / yellow'],
      ['achromatopsia','Achromatopsja — skala szarości','Achromatopsia — greyscale'],
    ])visionType.add(new Option(tr(pl,en),value));
    visionType.value=layout.colorblind_type || 'deuteranopia';visionType.disabled=!visionToggle.checked || !ready;
    visionType.id='settings-colorblind-type';visionType.addEventListener('change',()=>{saveLayout('colorblind_type',visionType.value);updateAppearance();});
    visionRow.className='settings-vision-type';visionRow.append(visionText,visionType);appearance.append(visionRow);
    addSettingDescription(visionRow,tr('Zmienia kolory odwiedzin, planów i wyróżnień. Twoje własne kolory wrócą po wyłączeniu trybu.','Changes visit, plan and highlight colours. Your custom colours return when this mode is switched off.'));
    const dateCard=category('user-date','Aktualna data','Current date','','');
    if(typeof renderBirthplaceSettings==='function')renderBirthplaceSettings(category('birthplace','Miejsce urodzenia','Birthplace','',''));
    renderSettingsUser(category('journal-user','Dostosuj dziennik','Customize journal','',''),dateCard);
    syncMainSettings();return;
  }
  const notifications = category("notifications", "Powiadomienia", "Notifications", "", "");
  const visitsPanel=category('visits','Miejsca i wizyty','Places and visits','','');
  const dateOrderLabel=document.createElement('label'),dateOrderTitle=document.createElement('span'),dateOrderSelect=document.createElement('select');
  dateOrderTitle.textContent=tr('Format dat','Date format');dateOrderSelect.dataset.layoutSetting='date_order';
  for(const [value,name] of [['dmy',tr('Dzień/miesiąc/rok','Day/month/year')],['mdy',tr('Miesiąc/dzień/rok (USA)','Month/day/year (US)')]]){const option=document.createElement('option');option.value=value;option.textContent=name;dateOrderSelect.append(option);}
  dateOrderSelect.value=layout.date_order||'dmy';dateOrderSelect.disabled=!ready;
  dateOrderSelect.addEventListener('change',()=>{saveLayout('date_order',dateOrderSelect.value);document.dispatchEvent(new Event('atlas-date-format-change'));});
  dateOrderLabel.append(dateOrderTitle,dateOrderSelect);visitsPanel.append(dateOrderLabel);
  addSettingDescription(dateOrderLabel,tr('Skrócony zapis dat w aplikacji i dzienniku.','Compact dates throughout the app and journal.'));
  const autoMarks=settingsToggle(visitsPanel,'hide_auto_marks','Ukryj automatyczne oznaczenia','Hide automatic markings',reloadMapRecords);
  addSettingDescription(autoMarks.closest('label'),tr('Chowa oznaczenia powiatów, regionów i krajów dodane przez odwiedzone miejscowości. Postęp zostaje zapisany.','Hides counties, regions and countries marked from local visits. Their progress stays saved.'));
  const challengePins=settingsToggle(visitsPanel,'challenge_pins','Pinezki z wyzwań','Challenge pins',reloadMapRecords);
  addSettingDescription(challengePins.closest('label'),tr('Pokazuje odwiedzone obiekty z wyzwań jako pinezki na głównej mapie. Nie obejmuje mórz, wysp ani map specjalnych.','Shows visited point-challenge places as pins on the main map. Seas, islands and special maps are excluded.'));
  const backfill=document.createElement('button');backfill.type='button';backfill.className='settings-standard-action';backfill.textContent=tr('Dodaj zaległe miejsca z wyzwań','Add previous challenge places');
  backfill.addEventListener('click',async()=>{backfill.disabled=true;try{
    await layoutQueue;const pins=await request('/api/challenge-pins-sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});await reloadMapRecords();
    const count=pins.filter(pin=>pin.source_challenge).length;byId('main-settings-status').textContent=tr('Pinezki z wyzwań na mapie: ','Challenge pins on the map: ')+count;
  }catch{byId('main-settings-status').textContent=tr('Nie udało się dodać miejsc. Spróbuj ponownie.','Could not add places. Please try again.');}finally{backfill.disabled=false;}});visitsPanel.append(backfill);
  const ratingLabel=document.createElement('label'),ratingText=document.createElement('span'),ratingSelect=document.createElement('select');
  ratingText.textContent=tr('Ocena wizyty','Visit rating');
  for(const [value,pl,en] of [['extra','W funkcjach dodatkowych','In additional functions'],['outside','Zawsze widoczna','Always visible'],['hidden','Ukryta','Hidden']])ratingSelect.add(new Option(tr(pl,en),value));
  ratingSelect.value=layout.visit_rating||'extra';ratingSelect.disabled=!ready;
  ratingSelect.addEventListener('change',()=>{saveLayout('visit_rating',ratingSelect.value);syncRatingPlacement();});
  ratingLabel.append(ratingText,ratingSelect);visitsPanel.append(ratingLabel);
  mirror(notifications, achievementNotificationInput, () => tr("Powiadomienia o osiągnięciach", "Achievement notifications"),
    tr("Pokazuj zdobyte osiągnięcia w prawym górnym rogu.", "Show newly unlocked achievements in the top-right corner."));
  const optimization=category('optimization','Optymalizacja','Optimization','','');
  const wrapping=settingsToggle(optimization,'horizontal_map_wrapping','Przewijanie mapy w poziomie','Horizontal Map Wrapping',()=>{syncWorldCameraBounds();keepInBounds();scheduleDraw();});
  addSettingDescription(wrapping.closest('label'),tr('Pozwala płynnie przesuwać mapę przez lewą i prawą krawędź świata.','Lets you pan continuously across the left and right edges of the world map.'));
  settingsToggle(optimization,'hide_antarctica','Ukryj Antarktydę','Hide Antarctica',()=>{syncWorldOutlines();syncWorldCameraBounds();keepInBounds();scheduleDraw();});
  settingsToggle(optimization,'limit_neighbors','Ogranicz renderowanie sąsiednich miejsc','Limit rendering of neighboring places',()=>{
    if(basemapReady)syncAreaFocusLayers();scheduleDraw();document.dispatchEvent(new Event('atlas-context-change'));
  });
  mirror(optimization, mapSimpleInput, () => tr('Uproszczone obrysy lądów', 'Simplified land outlines'),
    tr('Upraszcza kontury państw i kontynentów, aby przyspieszyć mapę.', 'Simplifies country and continent outlines to speed up maps.'));
  const general = category("general", "Układ", "Layout", "", "");
  const topPanel=settingsLayoutGroup(general,'Panel górny','Top panel');
  const sidePanel=settingsLayoutGroup(general,'Panel boczny','Side panel');
  const bottomPanel=settingsLayoutGroup(general,'Panel dolny','Bottom panel');
  const autoCloseLabel = document.createElement("label");
  const autoCloseText = document.createElement("span");
  autoCloseText.textContent = tr("Zamykaj edytor po kliknięciu mapy", "Close the editor when clicking the map");
  const autoClose = document.createElement("input");
  autoClose.type = "checkbox";
  autoClose.checked = layout.editor_auto_close !== "off";
  autoClose.disabled = !ready;
  autoClose.addEventListener("change", () => {
    saveLayout("editor_auto_close", autoClose.checked ? "on" : "off");
    updateEditorSaveLabels();
  });
  autoCloseLabel.append(autoCloseText, autoClose);
  sidePanel.append(autoCloseLabel);
  renderNavigationSettings(topPanel);
  for(const [key,pl,en] of [['footer_customize','Dostosuj','Customize'],['footer_legend','Legenda','Legend'],['footer_shortcuts','Skróty','Shortcuts']]) {
    const input=settingsToggle(bottomPanel,key,pl,en,syncFooterVisibility);
    addSettingDescription(input.closest('label'),tr('Pokazuje ten przycisk na dolnym pasku map.','Shows this button in map bottom toolbars.'));
  }
  renderSmartSettings(category('smart','Inteligentne funkcje','Smart features','',''));
  const territories=category('territories','Dodatkowe państwa i terytoria','Additional countries and territories',
    'Wybierz obszary wyświetlane jako osobne państwa. Zmiana zachowuje zapisane wizyty.',
    'Choose areas displayed as separate countries. Changing this preserves saved visits.');
  for(const [pl,en,entries] of [
    ['Obszary o ograniczonym uznaniu','Areas with limited recognition',[
      ['kosovo','Kosowo','Kosovo'],['western_sahara','Sahara Zachodnia','Western Sahara'],['taiwan','Tajwan','Taiwan'],
      ['somaliland','Somaliland','Somaliland']]],
    ['Mikronacje','Micronations',[
      ['sealand','Sealand','Sealand'],['liberland','Liberland','Liberland'],['seborga','Seborga','Seborga']]],
    ['Regiony i terytoria','Regions and territories',[
      ['bougainville','Bougainville','Bougainville'],['iraqi_kurdistan','Kurdystan (Iracki)','Iraqi Kurdistan'],
      ['scotland','Szkocja','Scotland'],['greenland','Grenlandia','Greenland']]],
  ]) {
    const group=settingsLayoutGroup(territories,pl,en);
    for(const [key,name,english] of entries) {
      if(layout['territory_'+key]===undefined)layout['territory_'+key]=['kosovo','taiwan'].includes(key)?'on':'off';
      const input=settingsToggle(group,'territory_'+key,name,english,scheduleTerritoryRefresh);
      addSettingDescription(input.closest('label'),tr('Pokazuje ten obszar jako osobne państwo na mapie i w dzienniku.','Shows this area as a separate country on the map and in the journal.'));
    }
  }
  const unions=settingsLayoutGroup(territories,'Warianty granic','Border variants');
  for(const [key,pl,en,description,english] of [
    ['united_cyprus','Zjednoczony Cypr','United Cyprus','Łączy Cypr i Cypr Północny.','Combines Cyprus and Northern Cyprus.'],
    ['east_african_federation','Federacja Wschodnioafrykańska','East African Federation','Łączy Burundi, DR Konga, Kenię, Rwandę, Somalię, Sudan Południowy, Tanzanię i Ugandę.','Combines Burundi, DR Congo, Kenya, Rwanda, Somalia, South Sudan, Tanzania and Uganda.'],
    ['united_romania','Zjednoczona Rumunia','United Romania','Łączy Rumunię i Mołdawię.','Combines Romania and Moldova.'],
    ['united_ireland','Zjednoczona Irlandia','United Ireland','Pokazuje całą wyspę Irlandię jako jedno państwo.','Shows the whole island of Ireland as one country.'],
  ]) {
    const input=settingsToggle(unions,'territory_'+key,pl,en,scheduleTerritoryRefresh);
    addSettingDescription(input.closest('label'),tr(description,english));
  }
  const variantSelect=(key,pl,en,options,description,english)=>{
    const label=document.createElement('label'),text=document.createElement('span'),select=document.createElement('select');
    text.textContent=tr(pl,en);label.append(text,select);
    for(const [value,polish,eng] of options)select.add(new Option(tr(polish,eng),value));
    select.value=layout[key]||options[0][0];select.disabled=!ready;
    select.addEventListener('change',()=>{saveLayout(key,select.value);scheduleTerritoryRefresh();});
    unions.append(label);addSettingDescription(label,tr(description,english));
  };
  variantSelect('territory_israel_palestine','Izrael i Palestyna','Israel and Palestine',[
    ['separate','Izrael–Palestyna','Israel–Palestine'],['israel','Jednolity Izrael','Unified Israel'],['palestine','Jednolita Palestyna','Unified Palestine']],
    'Wybierz osobne państwa albo wspólny obszar.','Choose separate countries or a single combined area.');
  variantSelect('territory_expanded_japan','Rozszerzona Japonia','Expanded Japan',[
    ['off','Wyłączona','Off'],['northern','Cztery Terytoria Północne','Four Northern Territories'],['all','Kuryle i południowy Sachalin','Kuril Islands and southern Sakhalin']],
    'Dodaje wybrany obszar do Japonii na tej mapie.','Adds the selected area to Japan on this map.');
  const internet = category("internet", "Internet", "Internet", "Wyłącz te opcje, aby korzystać offline.", "Turn these options off to use the app offline.");
  const disableOnline = document.createElement("button");
  disableOnline.type = "button";
  disableOnline.className = "disable-online";
  disableOnline.textContent = tr("Wyłącz wszystkie", "Turn off all");
  disableOnline.disabled = !ready;
  disableOnline.addEventListener("click", () => {
    byId("main-settings-status").textContent = "";
    saveOnlineSettings(Object.fromEntries(Object.keys(onlineLabels).map((key) => [key, "off"])), true);
  });
  internet.append(disableOnline);
  mirror(internet, visibilityInputs.get("forests"), () => tr("Lasy", "Forests"), tr("Mapa i parki narodowe.", "Map and national parks."));
  for (const [key, input] of onlineInputs) {
    const description = key === "online_water"
      ? tr("Po wyłączeniu rzeki i jeziora są mniej szczegółowe.", "Rivers and lakes are less detailed when turned off.")
      : tr("Bez tej opcji mapa jest mniej szczegółowa.", "The map is less detailed when turned off.");
    mirror(internet, input, () => tr(...onlineLabels[key]), description);
  }
  const layers = category("layers", "Warstwy mapy", "Map layers", "", "");
  const views = sidePanel;
  const deprecatedPresets = new Map([["regions", "regions"], ["subregions", "subregions"], ["cities", "cities"], ["settlements", "villages"]]);
  for (const [key, input] of visibilityInputs) {
    if (deprecatedPresets.has(key) || key === 'capitals') continue;
    mirror(key in layerLabels ? layers : views, input, () => visibilityLabels.get(key).textContent,
      key==='warnings' ? tr('Różowe tło oznacza państwa z ostrzeżeniem Departamentu Stanu USA poziomu 4 („nie podróżuj”), według zapisanego odczytu.',
        'Pink shading marks countries with a U.S. Department of State Level 4 (“Do Not Travel”) advisory in the saved snapshot.') : '');
  }
  const deprecated = document.createElement("section");
  deprecated.className = "settings-deprecated";
  const deprecatedHeading = document.createElement("h4");
  deprecatedHeading.textContent = tr("Deprecated", "Deprecated");
  const deprecatedHint = document.createElement("p");
  deprecatedHint.className = "settings-section-description";
  deprecatedHint.textContent = tr(
    "Ze względów wydajnościowych docelowo korzystaj z lupki.",
    "For better performance, use the magnifier to access these features.");
  deprecated.append(deprecatedHeading, deprecatedHint);
  views.append(deprecated);
  for (const [preset, kind] of deprecatedPresets) {
    const group = document.createElement("div");
    group.className = "settings-deprecated-preset";
    deprecated.append(group);
    mirror(group, visibilityInputs.get(preset), () => visibilityLabels.get(preset).textContent);
    mirror(group, renderDistanceInputs.get(kind), () => tr("Zasięg generowania", "Render distance"),
      tr("Niższa wartość pokazuje obrysy z większej odległości.", "Lower values show boundaries from farther away."));
  }
  for(const [key,pl,en] of [['sidebar_link_support','Wesprzyj rozwój','Support development'],['sidebar_link_apps','Więcej aplikacji','More apps'],['sidebar_link_feedback','Feedback','Feedback']])
    settingsToggle(views,key,pl,en,syncSidebarTiles);
  renderVisitColours(category('colours','Kolory mapy','Map colours','',''));
  const rendering = category("rendering", "Obrysy mapy", "Map outlines", "", "");
  for(const [key,role,pl,en] of [['birthplace_border','birth','Obrys miejsca urodzenia','Birthplace border'],['residence_borders','residence','Obrysy miejsc zamieszkania','Residence borders'],['important_borders','important','Obrysy ważnych miejsc','Important place borders']]) {
    const input=settingsToggle(rendering,key,pl,en,()=> {if(typeof personalPlacesChanged==='function')personalPlacesChanged();});
    addBorderColour(rendering,input.parentElement,role,pl,en);
  }
  mirror(rendering, visibilityInputs.get('capitals'), () => visibilityLabels.get('capitals').textContent);
  addBorderColour(rendering,rendering.lastElementChild,'capital','Obrysy stolic','Capital boundaries');
  const other = category("other", "Wyzwania", "Challenges", "", "");
  const seasHeading = document.createElement('h4');
  seasHeading.className = 'settings-subheading';
  seasHeading.textContent = tr('Morza świata', 'World seas');
  other.append(seasHeading);
  mirror(other, byId('seas-simple'), () => tr('Uproszczone obrysy', 'Simplified outlines'));
  const islandsHeading = document.createElement("h4");
  islandsHeading.className = "settings-subheading";
  islandsHeading.textContent = tr("Greckie wyspy", "Greek islands");
  other.append(islandsHeading);
  mirror(other, byId("enable-cyprus"), () => tr("Cypr", "Cyprus"), tr("Nie wlicza się do postępu.", "Does not count towards progress."));
  const castlesHeading = document.createElement("h4");
  castlesHeading.className = "settings-subheading";
  castlesHeading.textContent = tr("Polskie zamki", "Polish castles");
  other.append(castlesHeading);
  for (const input of byId("castle-options-categories").querySelectorAll("input")) {
    mirror(other, input, () => input.parentElement.querySelector("span").textContent);
  }
  if (layout.developer_panel === "on") renderDeveloperTools(category("developer", "Panel developerski", "Developer panel", "", ""));
  byId("settings-code").disabled = !ready;
  byId("settings-code-unlock").disabled = !ready;
  syncMainSettings();
  scheduleSettingsCategory();
}

byId("settings-code-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("settings-code");
  const button = byId("settings-code-unlock");
  const message = byId("settings-code-message");
  if (!ready || button.disabled) return;
  if (!input.value.trim()) {
    saveLayout('developer_panel','off');renderMainSettings();message.textContent='';return;
  }
  if (input.value.trim() !== "Travel Tracker") {
    message.textContent = tr("Nieprawidłowy kod.", "Incorrect code.");
    return;
  }
  button.disabled = true;
  message.textContent = "";
  layoutQueue = layoutQueue.then(async () => {
    try {
      const response = await request("/api/ustawienia", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layout: { developer_panel: "on" } }),
      });
      layout.developer_panel = response.layout.developer_panel;
      input.value = "";
      renderMainSettings();
      message.textContent = tr("Panel developerski odblokowany.", "Developer panel unlocked.");
    } catch {
      message.textContent = tr("Nie udało się zapisać ustawienia. Spróbuj ponownie.", "Could not save the setting. Please try again.");
    } finally {
      button.disabled = false;
    }
  });
});
for (const input of document.querySelectorAll("[data-online-setting], [data-visibility-setting]")) {
  input.addEventListener("change", () => {
    const source = input.dataset.onlineSetting ? onlineInputs.get(input.dataset.onlineSetting) : visibilityInputs.get(input.dataset.visibilitySetting);
    const message = input.closest("dialog")?.querySelector('[role="status"]');
    if (message) message.textContent = "";
    source.checked = input.checked;
    source.dispatchEvent(new Event("change", { bubbles: true }));
    syncMainSettings();
    visibilityQueue.then(() => { if (message) message.textContent = visibilityMessage.textContent; });
  });
}
for (const button of document.querySelectorAll("[data-main-settings]")) {
  button.addEventListener("click", () => {
    for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
    openSettingsPage(settingsPage);
  });
}
document.addEventListener("atlas-settings-sync", syncMainSettings);
let settingsDescriptionQueued=false;
new MutationObserver(()=>{
  if(settingsDescriptionQueued || byId('settings-view').hidden)return;
  settingsDescriptionQueued=true;
  queueMicrotask(()=>{settingsDescriptionQueued=false;describeSettings();});
}).observe(byId('main-settings-categories'),{childList:true,subtree:true});
document.addEventListener("atlas-language-change", renderMainSettings);
document.addEventListener("atlas-language-change", syncJournalUser);
document.addEventListener("atlas-settings-loaded", syncJournalUser);
const settingsObserver = new MutationObserver(syncMainSettings);
for (const id of ["visibility-settings", "island-options", "castle-options", "seas-options"]) {
  settingsObserver.observe(byId(id), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["disabled"] });
}

translatePage(layout.language);
if (location.protocol !== "file:") start();
